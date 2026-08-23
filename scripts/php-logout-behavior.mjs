import { spawn } from "node:child_process";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { resolve } from "node:path";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function cookiesFrom(response, current = new Map()) {
  const values = typeof response.headers.getSetCookie === "function"
    ? response.headers.getSetCookie()
    : [response.headers.get("set-cookie") || ""];
  for (const raw of values) {
    for (const match of raw.matchAll(/(PHPSESSID|afteru_remember)=([^;,\s]*)/gu)) {
      current.set(match[1], match[2]);
    }
  }
  return current;
}

function cookieHeader(cookies) {
  return [...cookies].map(([name, value]) => `${name}=${value}`).join("; ");
}

async function availablePort() {
  return new Promise((resolvePort, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      server.close((error) => error ? reject(error) : resolvePort(port));
    });
  });
}

const repoRoot = resolve(new URL("..", import.meta.url).pathname);
const storageRoot = await mkdtemp(resolve(tmpdir(), "afteru-php-logout-"));
for (const directory of ["sessions", "messages", "cache", "push-queue", "voices"]) {
  await mkdir(resolve(storageRoot, directory), { recursive: true });
}
await writeFile(resolve(storageRoot, "users.json"), "[]", "utf8");
await writeFile(resolve(storageRoot, "groups.json"), "[]", "utf8");
await writeFile(resolve(storageRoot, "server_fallback.key"), "php-logout-test-key", "utf8");

const port = await availablePort();
const origin = `http://127.0.0.1:${port}`;
const php = spawn("php", ["-S", `127.0.0.1:${port}`, "-t", repoRoot], {
  cwd: repoRoot,
  env: {
    ...process.env,
    AFTERU_USER_STORAGE_MODE: "json",
    CHAT_STORAGE_DIR: storageRoot
  },
  stdio: "ignore"
});

try {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    try {
      const response = await fetch(`${origin}/index.php`, { redirect: "manual" });
      if (response.status === 200) break;
    } catch {
      await new Promise((resolveWait) => setTimeout(resolveWait, 50));
    }
  }

  const cookies = new Map();
  const loginPage = await fetch(`${origin}/index.php`, { redirect: "manual" });
  cookiesFrom(loginPage, cookies);
  const loginHtml = await loginPage.text();
  const csrfToken = loginHtml.match(/name="csrf_token" value="([a-f0-9]{64})"/u)?.[1] || "";
  assert(csrfToken !== "", "PHP login CSRF token was not rendered");

  const loginBody = new URLSearchParams({
    auth_mode: "register",
    csrf_token: csrfToken,
    email: "logout-test@example.com",
    password: "logout-test-password",
    response_format: "json",
    stay_logged_in: "1"
  });
  const login = await fetch(`${origin}/index.php`, {
    method: "POST",
    body: loginBody,
    headers: { cookie: cookieHeader(cookies) },
    redirect: "manual"
  });
  cookiesFrom(login, cookies);
  const loginPayload = await login.json();
  assert(
    login.status === 200 && loginPayload.ok === true && /home/u.test(loginPayload.redirect_url || ""),
    `PHP fixture login failed (${login.status})`
  );
  assert(cookies.has("PHPSESSID") && cookies.has("afteru_remember"), "PHP login cookies were not issued");

  const authenticatedHome = await fetch(`${origin}/home.php`, {
    headers: { cookie: cookieHeader(cookies) },
    redirect: "manual"
  });
  assert(
    authenticatedHome.status === 200,
    `PHP login cookies did not authenticate home (${authenticatedHome.status}; ${[...cookies].map(([name, value]) => `${name}:${value.length}`).join(", ")}; set-cookie: ${login.headers.getSetCookie().map((header) => header.replace(/=(.*?);/u, (_, value) => `=<${value.length}>;`)).join(" | ")})`
  );

  const bootstrap = await fetch(`${origin}/api.php?action=react_recent_preview_bootstrap`, {
    headers: { cookie: cookieHeader(cookies) },
    redirect: "manual"
  });
  cookiesFrom(bootstrap, cookies);
  const bootstrapText = await bootstrap.text();
  assert(bootstrapText !== "", `PHP React bootstrap returned an empty response (${bootstrap.status})`);
  const bootstrapPayload = JSON.parse(bootstrapText);
  assert(bootstrap.status === 200 && bootstrapPayload.ok === true, "PHP React bootstrap failed");

  const staleAuthenticatedCookies = new Map(cookies);
  const logout = await fetch(`${origin}/api.php`, {
    method: "POST",
    body: new URLSearchParams({ action: "react_logout", csrf_token: bootstrapPayload.csrf_token }),
    headers: { cookie: cookieHeader(cookies) },
    redirect: "manual"
  });
  const logoutPayload = await logout.json();
  const logoutCookieHeaders = logout.headers.get("set-cookie") || "";
  assert(logout.status === 200 && logoutPayload.redirect_url === "/", "PHP logout response is invalid");
  assert(logoutCookieHeaders.includes("PHPSESSID=") && logoutCookieHeaders.includes("afteru_remember="), "PHP logout did not expire both authentication cookies");

  const afterLogout = await fetch(`${origin}/index.php`, {
    headers: { cookie: cookieHeader(staleAuthenticatedCookies) },
    redirect: "manual"
  });
  assert(afterLogout.status === 200, "invalidated PHP cookies authenticated again after logout");
  console.log("PHP logout behavior checks passed.");
} finally {
  php.kill("SIGTERM");
  await rm(storageRoot, { recursive: true, force: true });
}
