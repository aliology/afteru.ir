import { spawn } from "node:child_process";

const host = process.env.AFTERU_SMOKE_HOST || "127.0.0.1";
const port = Number(process.env.AFTERU_SMOKE_PORT || 3210);
const baseUrl = `http://${host}:${port}`;
const startupTimeoutMs = Number(process.env.AFTERU_SMOKE_STARTUP_TIMEOUT_MS || 15000);

const serverEnv = {
  ...process.env,
  AFTERU_MAINTENANCE_DISABLED: process.env.AFTERU_MAINTENANCE_DISABLED || "1",
  AFTERU_PUBLIC_ORIGIN: process.env.AFTERU_PUBLIC_ORIGIN || "https://afteru.invalid",
  AFTERU_TRUST_PROXY: process.env.AFTERU_TRUST_PROXY || "1",
  HOST: host,
  PORT: String(port)
};

function sleep(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function fail(message) {
  throw new Error(message);
}

async function request(path, init = {}) {
  return fetch(`${baseUrl}${path}`, {
    redirect: "manual",
    ...init
  });
}

async function waitForServer(child) {
  const startedAt = Date.now();
  let lastError = "";

  while (Date.now() - startedAt < startupTimeoutMs) {
    if (child.exitCode !== null) {
      fail(`server exited before smoke checks could run with code ${child.exitCode}`);
    }

    try {
      const response = await request("/health", { method: "HEAD" });
      if (response.status === 200) {
        return;
      }
      lastError = `HTTP ${response.status}`;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }

    await sleep(250);
  }

  fail(`server did not become healthy within ${startupTimeoutMs}ms${lastError ? ` (${lastError})` : ""}`);
}

function expectStatus(response, expectedStatus, label) {
  if (response.status !== expectedStatus) {
    fail(`${label}: expected HTTP ${expectedStatus}, got ${response.status}`);
  }
}

function expectHeader(response, header, expectedValue, label) {
  const actualValue = response.headers.get(header) || "";
  if (expectedValue instanceof RegExp) {
    if (!expectedValue.test(actualValue)) {
      fail(`${label}: expected header ${header} to match ${expectedValue}, got ${actualValue || "<missing>"}`);
    }
    return;
  }

  if (actualValue !== expectedValue) {
    fail(`${label}: expected header ${header}=${expectedValue}, got ${actualValue || "<missing>"}`);
  }
}

async function checkHtmlRoute(path) {
  const response = await request(path, { method: "HEAD" });
  expectStatus(response, 200, path);
  expectHeader(response, "content-type", /text\/html/iu, path);
  expectHeader(response, "cache-control", "no-store", path);
  expectHeader(response, "x-content-type-options", "nosniff", path);
}

async function checkRedirect(path, location) {
  const response = await request(path, { method: "HEAD" });
  expectStatus(response, 302, path);
  expectHeader(response, "location", location, path);
}

async function checkStaticRoute(path, expectedContentType) {
  const response = await request(path, { method: "HEAD" });
  expectStatus(response, 200, path);
  expectHeader(response, "content-type", expectedContentType, path);
}

async function runSmokeChecks() {
  await Promise.all([
    checkHtmlRoute("/"),
    checkHtmlRoute("/home"),
    checkHtmlRoute("/chat?cid=smoke"),
    checkHtmlRoute("/settings")
  ]);

  await Promise.all([
    checkRedirect("/index.php?next=1", "/?next=1"),
    checkRedirect("/home.php?tab=recent", "/home?tab=recent"),
    checkRedirect("/chat.php?cid=smoke", "/chat?cid=smoke"),
    checkRedirect("/settings.php", "/settings")
  ]);

  await Promise.all([
    checkStaticRoute("/manifest.webmanifest", "application/manifest+json; charset=utf-8"),
    checkStaticRoute("/sw.js", "text/javascript; charset=utf-8"),
    checkStaticRoute("/icon.png", "image/png"),
    checkStaticRoute("/legacy-assets/crypto.js", "text/javascript; charset=utf-8")
  ]);

  const settingsBootstrap = await request("/api/migration/settings/bootstrap", { method: "HEAD" });
  expectStatus(settingsBootstrap, 403, "unauthenticated settings bootstrap");

  const migrationHealth = await request("/api/migration/health", { method: "GET" });
  expectStatus(migrationHealth, 200, "migration health");
  const migrationHealthPayload = await migrationHealth.json();
  if (!migrationHealthPayload || migrationHealthPayload.ok !== true) {
    fail("migration health: expected ok=true");
  }

  const ready = await request("/ready", { method: "GET" });
  if (ready.status !== 200 && ready.status !== 503) {
    fail(`/ready: expected HTTP 200 or 503, got ${ready.status}`);
  }
  const readyPayload = await ready.json();
  if (!readyPayload || !Array.isArray(readyPayload.checks)) {
    fail("/ready: expected readiness payload with checks[]");
  }
}

const child = spawn("npm", ["run", "start", "--workspace", "backend"], {
  env: serverEnv,
  stdio: ["ignore", "pipe", "pipe"]
});

let serverOutput = "";
child.stdout.on("data", (chunk) => {
  serverOutput += String(chunk);
});
child.stderr.on("data", (chunk) => {
  serverOutput += String(chunk);
});

try {
  await waitForServer(child);
  await runSmokeChecks();
  console.log(`Production smoke checks passed at ${baseUrl}`);
} catch (error) {
  console.error("Production smoke checks failed.");
  console.error(error instanceof Error ? error.message : error);
  if (serverOutput.trim() !== "") {
    console.error("\nServer output:");
    console.error(serverOutput.trim());
  }
  process.exitCode = 1;
} finally {
  if (child.exitCode === null) {
    child.kill("SIGTERM");
    await Promise.race([
      new Promise((resolve) => child.once("exit", resolve)),
      sleep(2000).then(() => {
        if (child.exitCode === null) {
          child.kill("SIGKILL");
        }
      })
    ]);
  }
}
