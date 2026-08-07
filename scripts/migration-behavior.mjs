import { createHash } from "node:crypto";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import argon2 from "argon2";
import bcrypt from "bcryptjs";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function responseCookies(response) {
  const value = response.headers["set-cookie"];
  return (Array.isArray(value) ? value : value ? [value] : [])
    .flatMap((header) => String(header).split(/,(?=[^;,]+=)/u));
}

function cookieHeader(cookies) {
  return cookies.map((cookie) => cookie.split(";", 1)[0]).join("; ");
}

const storageRoot = await mkdtemp(resolve(tmpdir(), "afteru-migration-behavior-"));
for (const directory of ["cache", "messages", "push-queue", "recent", "sessions", "voices"]) {
  await mkdir(resolve(storageRoot, directory), { recursive: true });
}

const existingEmail = "existing@example.com";
const argonEmail = "argon@example.com";
await writeFile(resolve(storageRoot, "users.json"), JSON.stringify([
  {
    email: existingEmail,
    name: "Existing",
    password: await bcrypt.hash("correct-password", 10)
  },
  {
    email: argonEmail,
    name: "Argon",
    password: await argon2.hash("argon-password", { type: argon2.argon2id })
  }
]), "utf8");
await writeFile(resolve(storageRoot, "groups.json"), "[]", "utf8");
await writeFile(resolve(storageRoot, "server_fallback.key"), "behavior-test-key", "utf8");

process.env.AFTERU_MAINTENANCE_DISABLED = "1";
process.env.AFTERU_PUBLIC_ORIGIN = "https://afteru.invalid";
process.env.AFTERU_SECURE_COOKIES = "never";
process.env.AFTERU_USER_STORAGE_MODE = "json";
process.env.AFTERU_WRITER_INSTANCES = "1";
process.env.CHAT_STORAGE_DIR = storageRoot;

const { createApp } = await import("../backend/dist/app.js");
const app = createApp();

try {
  const shell = await app.inject({ method: "GET", url: "/" });
  assert(shell.statusCode === 200, "React shell must return 200");
  assert(shell.headers["content-security-policy"]?.includes("default-src 'self'"), "CSP header is missing");
  assert(shell.headers["x-frame-options"] === "DENY", "frame protection must match production");

  const readiness = await app.inject({ method: "GET", url: "/ready" });
  assert(readiness.statusCode === 200, `fixture readiness failed with ${readiness.statusCode}`);
  assert(!readiness.body.includes(storageRoot), "public readiness response leaked its storage path");

  const anonymousSession = await app.inject({ method: "GET", url: "/api/migration/auth/session" });
  assert(anonymousSession.statusCode === 200, "anonymous auth session must return 200");
  const anonymousPayload = anonymousSession.json();
  const anonymousCookies = responseCookies(anonymousSession);
  assert(anonymousPayload.authenticated === false, "anonymous session must not be authenticated");
  assert(typeof anonymousPayload.csrfToken === "string" && anonymousPayload.csrfToken.length === 64, "anonymous CSRF token must be persisted");
  assert(anonymousCookies.some((cookie) => cookie.startsWith("PHPSESSID=")), "anonymous session cookie is missing");
  const anonymousCookieHeader = cookieHeader(anonymousCookies);

  const rejectedLogin = await app.inject({
    method: "POST",
    url: "/api/migration/auth/submit",
    headers: { cookie: anonymousCookieHeader },
    payload: { authMode: "login", email: existingEmail, password: "correct-password", csrfToken: "wrong" }
  });
  assert(rejectedLogin.statusCode === 403 && rejectedLogin.json().error === "CSRF", "login must reject an invalid CSRF token");

  const login = await app.inject({
    method: "POST",
    url: "/api/migration/auth/submit",
    headers: { cookie: anonymousCookieHeader },
    payload: {
      authMode: "login",
      csrfToken: anonymousPayload.csrfToken,
      email: existingEmail,
      password: "correct-password",
      stayLoggedIn: true
    }
  });
  assert(login.statusCode === 200, `valid login failed with ${login.statusCode}`);
  const loginPayload = login.json();
  const loginCookies = responseCookies(login);
  assert(loginCookies.some((cookie) => cookie.startsWith("PHPSESSID=")), "authenticated session cookie is missing");
  assert(loginCookies.some((cookie) => cookie.startsWith("afteru_remember=")), "persistent login cookie is missing");

  const argonSession = await app.inject({ method: "GET", url: "/api/migration/auth/session" });
  const argonLogin = await app.inject({
    method: "POST",
    url: "/api/migration/auth/submit",
    headers: { cookie: cookieHeader(responseCookies(argonSession)) },
    payload: {
      authMode: "login",
      csrfToken: argonSession.json().csrfToken,
      email: argonEmail,
      password: "argon-password"
    }
  });
  assert(argonLogin.statusCode === 200, "PHP-compatible Argon2id login failed");

  const rememberOnlyCookie = loginCookies.find((cookie) => cookie.startsWith("afteru_remember="));
  const restored = await app.inject({
    method: "GET",
    url: "/api/migration/auth/session",
    headers: { cookie: cookieHeader([rememberOnlyCookie]) }
  });
  assert(restored.statusCode === 200 && restored.json().authenticated === true, "persistent login must restore an authenticated session");
  assert(responseCookies(restored).some((cookie) => cookie.startsWith("afteru_remember=")), "persistent login must rotate its token");
  const restoredPayload = restored.json();
  const restoredCookieHeader = cookieHeader(responseCookies(restored));

  const authenticatedCookieHeader = cookieHeader(loginCookies);
  const rejectedLogout = await app.inject({
    method: "POST",
    url: "/api/migration/home/logout",
    headers: { cookie: restoredCookieHeader },
    payload: { csrf_token: "wrong" }
  });
  assert(rejectedLogout.statusCode === 403, "logout must reject an invalid CSRF token");

  const endpoint = "https://push.example.test/subscription/one";
  const endpointHash = createHash("sha256").update(endpoint).digest("hex");
  await writeFile(resolve(storageRoot, "push-subscriptions.json"), JSON.stringify({
    [endpointHash]: { email: existingEmail, endpoint }
  }), "utf8");
  const unsubscribe = await app.inject({
    method: "POST",
    url: "/api/migration/notification/push-unsubscribe",
    headers: { cookie: authenticatedCookieHeader },
    payload: {
      action: "push_unsubscribe",
      csrf_token: loginPayload.csrfToken,
      subscription: JSON.stringify({ endpoint })
    }
  });
  assert(unsubscribe.statusCode === 200, "notification unsubscribe failed");
  assert(JSON.parse(await readFile(resolve(storageRoot, "push-subscriptions.json"), "utf8"))[endpointHash] === undefined, "subscription was not removed");

  const logout = await app.inject({
    method: "POST",
    url: "/api/migration/home/logout",
    headers: { cookie: restoredCookieHeader },
    payload: { csrf_token: restoredPayload.csrfToken }
  });
  assert(logout.statusCode === 200, "valid logout failed");
  assert(responseCookies(logout).some((cookie) => cookie.startsWith("afteru_remember=") && cookie.includes("Max-Age=0")), "logout must clear persistent login");

  const registrationSession = await app.inject({ method: "GET", url: "/api/migration/auth/session" });
  const registrationSessionPayload = registrationSession.json();
  const registration = await app.inject({
    method: "POST",
    url: "/api/migration/auth/submit",
    headers: { cookie: cookieHeader(responseCookies(registrationSession)) },
    payload: {
      authMode: "register",
      csrfToken: registrationSessionPayload.csrfToken,
      email: "new-user@example.com",
      name: "New User",
      password: "new-password",
      stayLoggedIn: false
    }
  });
  assert(registration.statusCode === 200, "registration failed");
  const concurrentSessions = await Promise.all([
    app.inject({ method: "GET", url: "/api/migration/auth/session" }),
    app.inject({ method: "GET", url: "/api/migration/auth/session" })
  ]);
  const concurrentRegistrations = await Promise.all(concurrentSessions.map((session, index) => app.inject({
    method: "POST",
    url: "/api/migration/auth/submit",
    headers: { cookie: cookieHeader(responseCookies(session)) },
    payload: {
      authMode: "register",
      csrfToken: session.json().csrfToken,
      email: `concurrent-${index + 1}@example.com`,
      name: `Concurrent ${index + 1}`,
      password: "new-password",
      stayLoggedIn: false
    }
  })));
  assert(concurrentRegistrations.every((response) => response.statusCode === 200), "concurrent registrations failed");

  const storedUsers = JSON.parse(await readFile(resolve(storageRoot, "users.json"), "utf8"));
  assert(storedUsers.some((user) => user.email === "new-user@example.com"), "registration did not persist the new user");
  assert(storedUsers.find((user) => user.email === "new-user@example.com")?.password?.startsWith("$argon2id$"), "registration did not use PHP-compatible Argon2id");
  assert(storedUsers.some((user) => user.email === "concurrent-1@example.com"), "first concurrent user was lost");
  assert(storedUsers.some((user) => user.email === "concurrent-2@example.com"), "second concurrent user was lost");

  console.log("Migration behavior checks passed.");
} finally {
  await app.close();
  await rm(storageRoot, { recursive: true, force: true });
}
