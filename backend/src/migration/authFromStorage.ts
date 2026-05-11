import { createHash, pbkdf2Sync, randomBytes } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import bcrypt from "bcryptjs";
import type {
  MigrationAuthSessionResponse,
  MigrationAuthSubmitResponse
} from "@afteru/shared";
import { resolveAuthenticatedUserEmail, resolvePhpSessionValues } from "./phpSession";
import { resolveStoragePath } from "./storagePaths";

const LOGIN_ATTEMPT_LIMIT = 8;
const LOGIN_ATTEMPT_WINDOW_SECONDS = 900;
const PASSWORD_MIN_LENGTH = 6;
const SESSION_LIFETIME_SECONDS = 2_592_000;
const REMEMBER_LOGIN_LIFETIME_SECONDS = 7_776_000;

interface StoredUser {
  email?: string;
  password?: string;
  auth_hash?: string;
  name?: string;
}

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

function normalizeBcryptHash(hash: unknown) {
  const normalized = String(hash || "").trim();
  return normalized.startsWith("$2y$") ? `$2b$${normalized.slice(4)}` : normalized;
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

function requestIsSecure(headers: Record<string, unknown>) {
  return String(headers["x-forwarded-proto"] || "").split(",")[0]?.trim().toLowerCase() === "https";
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

async function readUsers() {
  const users = await readJsonFile<StoredUser[]>(resolveStoragePath("users.json"), []);
  return Array.isArray(users) ? users : [];
}

async function writeUsers(users: StoredUser[]) {
  await writeJsonFile(resolveStoragePath("users.json"), users);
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

async function establishSession(email: string, headers: Record<string, unknown>, stayLoggedIn: boolean) {
  const sessionId = randomBytes(24).toString("hex");
  const csrfToken = randomBytes(32).toString("hex");
  await mkdir(resolveStoragePath("sessions"), { recursive: true });
  await writeFile(
    resolveStoragePath("sessions", `sess_${sessionId}`),
    `${phpSerializedString("user", email)}${phpSerializedString("csrf_token", csrfToken)}`,
    "utf8"
  );

  return {
    cookie: sessionCookie(sessionId, stayLoggedIn ? REMEMBER_LOGIN_LIFETIME_SECONDS : SESSION_LIFETIME_SECONDS, requestIsSecure(headers)),
    csrfToken
  };
}

export async function buildAuthSessionFromStorage(
  cookieHeader: string | undefined,
  headers: Record<string, unknown>
): Promise<MigrationAuthSessionResponse & { cookie?: string }> {
  const email = await resolveAuthenticatedUserEmail(cookieHeader);
  if (email === "") {
    const sessionValues = await resolvePhpSessionValues(cookieHeader);
    const csrfToken = typeof sessionValues.csrf_token === "string" && sessionValues.csrf_token !== ""
      ? sessionValues.csrf_token
      : randomBytes(32).toString("hex");
    return {
      authenticated: false,
      csrfToken,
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
    redirectUrl: "react-recent-preview?backend=api"
  };
}

export async function submitAuthFromStorage(
  body: Record<string, unknown>,
  headers: Record<string, unknown>,
  remoteAddress: string
): Promise<MigrationAuthSubmitResponse & { cookie: string }> {
  const authMode = body.authMode === "register" || body.auth_mode === "register" ? "register" : "login";
  const email = normalizeEmail(body.email);
  const password = String(body.password || "");
  const authHash = normalizeAuthHash(body.authHash || body.auth_hash);
  const name = normalizeName(body.name);
  const stayLoggedIn = body.stayLoggedIn === true || body.stay_logged_in === "1";
  const loginBucket = `${String(body.email || "").trim().toLowerCase()}|${remoteAddress || "unknown"}`;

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
        verified = await bcrypt.compare(authHash, normalizeBcryptHash(user.auth_hash));
      }
      if (!verified && password !== "" && user.password) {
        verified = await bcrypt.compare(password, normalizeBcryptHash(user.password));
        if (verified && !user.auth_hash) {
          const nextAuthHash = deriveAccountAuthHash(password, email);
          if (nextAuthHash !== "") {
            users[existingUserIndex] = {
              ...user,
              auth_hash: await bcrypt.hash(nextAuthHash, 10)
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
    const session = await establishSession(email, headers, stayLoggedIn);
    return {
      cookie: session.cookie,
      csrfToken: session.csrfToken,
      email,
      ok: true,
      redirectUrl: "react-recent-preview?backend=api"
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
    password: await bcrypt.hash(password, 10),
    ...(nextAuthHash !== "" ? { auth_hash: await bcrypt.hash(nextAuthHash, 10) } : {})
  });
  await writeUsers(users);
  await rateLimitClear("login", loginBucket);

  const session = await establishSession(email, headers, stayLoggedIn);
  return {
    cookie: session.cookie,
    csrfToken: session.csrfToken,
    email,
    ok: true,
    redirectUrl: "react-recent-preview?backend=api"
  };
}

export async function destroyAuthSessionFromStorage(cookieHeader: string | undefined, headers: Record<string, unknown>) {
  const sessionId = parseCookieValue(cookieHeader, "PHPSESSID");
  if (/^[A-Za-z0-9,-]{8,128}$/u.test(sessionId)) {
    await rm(resolveStoragePath("sessions", `sess_${sessionId}`), { force: true }).catch(() => undefined);
  }

  return {
    cookie: clearSessionCookie(requestIsSecure(headers)),
    ok: true,
    redirectUrl: "/"
  };
}
