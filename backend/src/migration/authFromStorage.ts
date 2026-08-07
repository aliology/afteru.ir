import { createHash, pbkdf2Sync, randomBytes, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type {
  MigrationAuthSessionResponse,
  MigrationAuthSubmitResponse
} from "@afteru/shared";
import { shouldUseSecureCookies } from "../runtimeConfig";
import { hashCompatiblePassword, verifyCompatiblePasswordHash } from "./passwordHash";
import { resolveAuthenticatedUserEmail, resolvePhpSessionValues } from "./phpSession";
import { withStorageMutationLock } from "./storageMutationLock";
import { resolveStoragePath } from "./storagePaths";
import { writeUsersCompat } from "./userStore";

const LOGIN_ATTEMPT_LIMIT = 8;
const LOGIN_ATTEMPT_WINDOW_SECONDS = 900;
const PASSWORD_MIN_LENGTH = 6;
const SESSION_LIFETIME_SECONDS = 2_592_000;
const REMEMBER_LOGIN_LIFETIME_SECONDS = 7_776_000;
const LOGIN_BRIDGE_LIFETIME_SECONDS = 600;
const REMEMBER_COOKIE_NAME = "afteru_remember";

interface StoredUser {
  email?: string;
  password?: string;
  auth_hash?: string;
  name?: string;
}

interface StoredRememberToken {
  created_at?: number;
  email?: string;
  expires_at?: number;
  kind?: "bridge" | "remember";
  validator_hash?: string;
}

let rememberTokenWriteQueue: Promise<void> = Promise.resolve();

function normalizeEmail(value: unknown) {
  const normalized = String(value || "").trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(normalized) ? normalized : "";
}

function normalizeName(value: unknown) {
  return String(value || "").trim().replace(/\s+/gu, " ").slice(0, 80);
}

function normalizeAuthHash(value: unknown) {
  const normalized = String(value || "").trim();
  if (normalized === "" || normalized.length > 128 || !/^[A-Za-z0-9+/]+={0,2}$/u.test(normalized)) {
    return "";
  }

  try {
    return Buffer.from(normalized, "base64").length === 32 ? normalized : "";
  } catch {
    return "";
  }
}

function parseCookieValue(cookieHeader: string | undefined, name: string) {
  return String(cookieHeader || "")
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`))
    ?.slice(name.length + 1)
    .trim() || "";
}

function phpSerializedString(key: string, value: string) {
  return `${key}|s:${Buffer.byteLength(value, "utf8")}:"${value}";`;
}

function sessionCookie(sessionId: string, maxAgeSeconds: number, secure: boolean) {
  return [
    `PHPSESSID=${sessionId}`,
    `Max-Age=${maxAgeSeconds}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    ...(secure ? ["Secure"] : [])
  ].join("; ");
}

function clearSessionCookie(secure: boolean) {
  return [
    "PHPSESSID=",
    "Max-Age=0",
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    ...(secure ? ["Secure"] : [])
  ].join("; ");
}

function rememberCookie(value: string, maxAgeSeconds: number, secure: boolean) {
  return [
    `${REMEMBER_COOKIE_NAME}=${value}`,
    `Max-Age=${maxAgeSeconds}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    ...(secure ? ["Secure"] : [])
  ].join("; ");
}

function clearRememberCookie(secure: boolean) {
  return [
    `${REMEMBER_COOKIE_NAME}=`,
    "Max-Age=0",
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    ...(secure ? ["Secure"] : [])
  ].join("; ");
}

function passwordValidationError(password: string) {
  if (password === "") {
    return "لطفاً رمز عبور را وارد کنید.";
  }
  if (password.length > 255) {
    return "رمز عبور نامعتبر است.";
  }
  if (password.length < PASSWORD_MIN_LENGTH) {
    return `رمز عبور باید حداقل ${PASSWORD_MIN_LENGTH} کاراکتر باشد.`;
  }
  return "";
}

function deriveAccountAuthHash(password: string, email: string) {
  if (password === "" || email === "") {
    return "";
  }

  return pbkdf2Sync(password, `afteru-auth-v1:${email}`, 210000, 32, "sha256").toString("base64");
}

async function readJsonFile<T>(path: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await readFile(path, "utf8")) as T;
  } catch {
    return fallback;
  }
}

async function writeJsonFile(path: string, payload: unknown) {
  await mkdir(dirname(path), { recursive: true });
  const tempPath = `${path}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(tempPath, JSON.stringify(payload), "utf8");
  await rename(tempPath, path);
}

function rememberTokenComponents(cookieHeader: string | undefined) {
  const value = parseCookieValue(cookieHeader, REMEMBER_COOKIE_NAME);
  const [selector = "", validator = ""] = value.split(":", 2);
  return /^[a-f0-9]{24}$/u.test(selector) && /^[a-f0-9]{64}$/u.test(validator)
    ? { selector, validator }
    : null;
}

async function updateRememberTokens(
  mutator: (tokens: Record<string, StoredRememberToken>) => Record<string, StoredRememberToken>
) {
  const operation = rememberTokenWriteQueue.then(async () => {
    const path = resolveStoragePath("remember-tokens.json");
    const tokens = await readJsonFile<Record<string, StoredRememberToken>>(path, {});
    await writeJsonFile(path, mutator(tokens && typeof tokens === "object" && !Array.isArray(tokens) ? tokens : {}));
  });
  rememberTokenWriteQueue = operation.catch(() => undefined);
  await operation;
}

async function issuePersistentLogin(email: string, lifetimeSeconds: number, kind: "bridge" | "remember", secure: boolean) {
  const selector = randomBytes(12).toString("hex");
  const validator = randomBytes(32).toString("hex");
  const now = Math.floor(Date.now() / 1000);
  const expiresAt = now + Math.max(60, lifetimeSeconds);
  await updateRememberTokens((tokens) => {
    const nextTokens = { ...tokens };
    for (const [storedSelector, row] of Object.entries(nextTokens)) {
      if (Number(row.expires_at || 0) <= now || normalizeEmail(row.email) === email) {
        delete nextTokens[storedSelector];
      }
    }
    nextTokens[selector] = {
      created_at: now,
      email,
      expires_at: expiresAt,
      kind,
      validator_hash: createHash("sha256").update(validator).digest("hex")
    };
    return nextTokens;
  });
  return rememberCookie(`${selector}:${validator}`, Math.max(60, lifetimeSeconds), secure);
}

async function forgetPersistentLogin(cookieHeader: string | undefined) {
  const components = rememberTokenComponents(cookieHeader);
  if (!components) {
    return;
  }
  await updateRememberTokens((tokens) => {
    const nextTokens = { ...tokens };
    delete nextTokens[components.selector];
    return nextTokens;
  });
}

async function restorePersistentLogin(cookieHeader: string | undefined, headers: Record<string, unknown>) {
  const components = rememberTokenComponents(cookieHeader);
  if (!components) {
    return null;
  }

  const tokens = await readJsonFile<Record<string, StoredRememberToken>>(resolveStoragePath("remember-tokens.json"), {});
  const token = tokens[components.selector];
  const email = normalizeEmail(token?.email);
  const expiresAt = Math.max(0, Number(token?.expires_at || 0));
  const validatorHash = String(token?.validator_hash || "").trim().toLowerCase();
  const candidateHash = createHash("sha256").update(components.validator).digest("hex");
  const hashesMatch = validatorHash.length === candidateHash.length
    && timingSafeEqual(Buffer.from(validatorHash), Buffer.from(candidateHash));
  const users = await readUsers();
  const userExists = users.some((user) => normalizeEmail(user.email) === email);
  const now = Math.floor(Date.now() / 1000);
  if (!token || email === "" || expiresAt <= now || !hashesMatch || !userExists) {
    await forgetPersistentLogin(cookieHeader);
    return null;
  }

  const session = await establishSession(email, headers);
  const kind = token.kind === "bridge" ? "bridge" : "remember";
  const rotatedCookie = await issuePersistentLogin(email, Math.max(60, expiresAt - now), kind, shouldUseSecureCookies(headers));
  return {
    cookies: [session.cookie, rotatedCookie],
    csrfToken: session.csrfToken,
    email
  };
}

async function readUsers() {
  const users = await readJsonFile<StoredUser[]>(resolveStoragePath("users.json"), []);
  return Array.isArray(users) ? users : [];
}

async function writeUsers(users: StoredUser[]) {
  await writeUsersCompat(users);
}

function rateLimitPath(scope: string, bucket: string) {
  return resolveStoragePath("ratelimits", `${scope.replace(/[^a-z0-9_-]/giu, "")}_${createHash("sha256").update(bucket).digest("hex")}.json`);
}

async function rateLimitAttempts(scope: string, bucket: string) {
  const path = rateLimitPath(scope, bucket);
  const cutoff = Math.floor(Date.now() / 1000) - LOGIN_ATTEMPT_WINDOW_SECONDS;
  const data = await readJsonFile<{ attempts?: number[] }>(path, { attempts: [] });
  const attempts = Array.isArray(data.attempts) ? data.attempts.map(Number).filter((attempt) => attempt >= cutoff) : [];
  if (attempts.length !== (data.attempts || []).length) {
    await writeJsonFile(path, { attempts });
  }
  return attempts;
}

async function rateLimitIsBlocked(scope: string, bucket: string) {
  return (await rateLimitAttempts(scope, bucket)).length >= LOGIN_ATTEMPT_LIMIT;
}

async function rateLimitRecordFailure(scope: string, bucket: string) {
  const attempts = await rateLimitAttempts(scope, bucket);
  await writeJsonFile(rateLimitPath(scope, bucket), {
    attempts: [...attempts, Math.floor(Date.now() / 1000)]
  });
}

async function rateLimitClear(scope: string, bucket: string) {
  await rm(rateLimitPath(scope, bucket), { force: true }).catch(() => undefined);
}

async function establishSession(email: string, headers: Record<string, unknown>) {
  const sessionId = randomBytes(24).toString("hex");
  const csrfToken = randomBytes(32).toString("hex");
  await mkdir(resolveStoragePath("sessions"), { recursive: true });
  await writeFile(
    resolveStoragePath("sessions", `sess_${sessionId}`),
    `${email !== "" ? phpSerializedString("user", email) : ""}${phpSerializedString("csrf_token", csrfToken)}`,
    "utf8"
  );

  return {
    cookie: sessionCookie(sessionId, SESSION_LIFETIME_SECONDS, shouldUseSecureCookies(headers)),
    csrfToken
  };
}

export async function buildAuthSessionFromStorage(
  cookieHeader: string | undefined,
  headers: Record<string, unknown>
): Promise<MigrationAuthSessionResponse & { cookies?: string[] }> {
  const email = await resolveAuthenticatedUserEmail(cookieHeader);
  if (email === "") {
    const sessionValues = await resolvePhpSessionValues(cookieHeader);
    if (typeof sessionValues.csrf_token === "string" && sessionValues.csrf_token !== "") {
      return {
        authenticated: false,
        csrfToken: sessionValues.csrf_token,
        email: "",
        ok: true,
        redirectUrl: ""
      };
    }

    const restored = await restorePersistentLogin(cookieHeader, headers);
    if (restored) {
      return {
        authenticated: true,
        cookies: restored.cookies,
        csrfToken: restored.csrfToken,
        email: restored.email,
        ok: true,
        redirectUrl: "/home"
      };
    }

    const anonymousSession = await establishSession("", headers);
    return {
      authenticated: false,
      cookies: [anonymousSession.cookie],
      csrfToken: anonymousSession.csrfToken,
      email: "",
      ok: true,
      redirectUrl: ""
    };
  }

  return {
    authenticated: true,
    csrfToken: String((await resolvePhpSessionValues(cookieHeader)).csrf_token || ""),
    email,
    ok: true,
    redirectUrl: "/home"
  };
}

async function submitAuthUnlocked(
  cookieHeader: string | undefined,
  body: Record<string, unknown>,
  headers: Record<string, unknown>,
  remoteAddress: string
): Promise<MigrationAuthSubmitResponse & { cookies: string[] }> {
  const authMode = body.authMode === "register" || body.auth_mode === "register" ? "register" : "login";
  const email = normalizeEmail(body.email);
  const password = String(body.password || "");
  const authHash = normalizeAuthHash(body.authHash || body.auth_hash);
  const name = normalizeName(body.name);
  const stayLoggedIn = body.stayLoggedIn === true || body.stay_logged_in === "1";
  const loginBucket = `${String(body.email || "").trim().toLowerCase()}|${remoteAddress || "unknown"}`;

  const sessionValues = await resolvePhpSessionValues(cookieHeader);
  const expectedCsrfToken = String(sessionValues.csrf_token || "");
  const suppliedCsrfToken = String(body.csrfToken || body.csrf_token || "");
  if (expectedCsrfToken === "" || suppliedCsrfToken === "" || expectedCsrfToken !== suppliedCsrfToken) {
    throw new Error("CSRF");
  }

  if (email === "" || (password === "" && authHash === "")) {
    throw new Error("لطفاً همه فیلدها را پر کنید.");
  }
  if (password.length > 255) {
    throw new Error("رمز عبور نامعتبر است.");
  }

  const users = await readUsers();
  const existingUserIndex = users.findIndex((user) => normalizeEmail(user.email) === email);

  if (authMode === "login") {
    if (await rateLimitIsBlocked("login", loginBucket)) {
      throw new Error("RATE_LIMIT");
    }

    const user = existingUserIndex >= 0 ? users[existingUserIndex] : null;
    let verified = false;
    if (user) {
      if (authHash !== "" && user.auth_hash) {
        verified = await verifyCompatiblePasswordHash(authHash, user.auth_hash);
      }
      if (!verified && password !== "" && user.password) {
        verified = await verifyCompatiblePasswordHash(password, user.password);
        if (verified && !user.auth_hash) {
          const nextAuthHash = deriveAccountAuthHash(password, email);
          if (nextAuthHash !== "") {
            users[existingUserIndex] = {
              ...user,
              auth_hash: await hashCompatiblePassword(nextAuthHash)
            };
            await writeUsers(users);
          }
        }
      }
    }

    if (!verified) {
      await rateLimitRecordFailure("login", loginBucket);
      throw new Error("LOGIN_FAILED");
    }

    await rateLimitClear("login", loginBucket);
    const session = await establishSession(email, headers);
    const persistentCookie = await issuePersistentLogin(
      email,
      stayLoggedIn ? REMEMBER_LOGIN_LIFETIME_SECONDS : LOGIN_BRIDGE_LIFETIME_SECONDS,
      stayLoggedIn ? "remember" : "bridge",
      shouldUseSecureCookies(headers)
    );
    return {
      cookies: [session.cookie, persistentCookie],
      csrfToken: session.csrfToken,
      email,
      ok: true,
      redirectUrl: "/home"
    };
  }

  const validationError = passwordValidationError(password);
  if (validationError !== "") {
    throw new Error(validationError);
  }
  if (existingUserIndex >= 0) {
    throw new Error("EMAIL_EXISTS");
  }

  const nextAuthHash = authHash || deriveAccountAuthHash(password, email);
  users.push({
    email,
    name: name || undefined,
    password: await hashCompatiblePassword(password),
    ...(nextAuthHash !== "" ? { auth_hash: await hashCompatiblePassword(nextAuthHash) } : {})
  });
  await writeUsers(users);
  await rateLimitClear("login", loginBucket);

  const session = await establishSession(email, headers);
  const persistentCookie = await issuePersistentLogin(
    email,
    stayLoggedIn ? REMEMBER_LOGIN_LIFETIME_SECONDS : LOGIN_BRIDGE_LIFETIME_SECONDS,
    stayLoggedIn ? "remember" : "bridge",
    shouldUseSecureCookies(headers)
  );
  return {
    cookies: [session.cookie, persistentCookie],
    csrfToken: session.csrfToken,
    email,
    ok: true,
    redirectUrl: "/home"
  };
}

export async function submitAuthFromStorage(
  cookieHeader: string | undefined,
  body: Record<string, unknown>,
  headers: Record<string, unknown>,
  remoteAddress: string
): Promise<MigrationAuthSubmitResponse & { cookies: string[] }> {
  return withStorageMutationLock(() => submitAuthUnlocked(cookieHeader, body, headers, remoteAddress));
}

export async function destroyAuthSessionFromStorage(
  cookieHeader: string | undefined,
  headers: Record<string, unknown>,
  csrfToken: unknown
) {
  const sessionValues = await resolvePhpSessionValues(cookieHeader);
  if (String(sessionValues.csrf_token || "") === "" || String(sessionValues.csrf_token) !== String(csrfToken || "")) {
    throw new Error("CSRF");
  }
  const sessionId = parseCookieValue(cookieHeader, "PHPSESSID");
  if (/^[A-Za-z0-9,-]{8,128}$/u.test(sessionId)) {
    await rm(resolveStoragePath("sessions", `sess_${sessionId}`), { force: true }).catch(() => undefined);
  }

  await forgetPersistentLogin(cookieHeader);
  const secure = shouldUseSecureCookies(headers);
  return {
    cookies: [clearSessionCookie(secure), clearRememberCookie(secure)],
    ok: true,
    redirectUrl: "/"
  };
}
