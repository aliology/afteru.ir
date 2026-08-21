const rawBaseUrl = String(process.env.AFTERU_PRODUCTION_URL || "").trim();

if (rawBaseUrl === "") {
  console.error("AFTERU_PRODUCTION_URL is required, for example: AFTERU_PRODUCTION_URL=https://afteru.ir npm run check:production-url");
  process.exit(1);
}

const baseUrl = new URL(rawBaseUrl);
baseUrl.pathname = baseUrl.pathname.replace(/\/+$/u, "");
baseUrl.search = "";
baseUrl.hash = "";

function absoluteUrl(path) {
  return new URL(path, `${baseUrl.toString().replace(/\/$/u, "")}/`).toString();
}

function fail(message) {
  throw new Error(message);
}

async function request(path, init = {}) {
  return fetch(absoluteUrl(path), {
    redirect: "manual",
    ...init
  });
}

function expectStatus(response, expectedStatus, label) {
  if (response.status !== expectedStatus) {
    fail(`${label}: expected HTTP ${expectedStatus}, got ${response.status}`);
  }
}

function expectStatusOneOf(response, expectedStatuses, label) {
  if (!expectedStatuses.includes(response.status)) {
    fail(`${label}: expected one of ${expectedStatuses.join(", ")}, got ${response.status}`);
  }
}

function expectHeader(response, header, expectedValue, label) {
  const actualValue = response.headers.get(header) || "";
  if (expectedValue instanceof RegExp) {
    if (!expectedValue.test(actualValue)) {
      fail(`${label}: expected ${header} to match ${expectedValue}, got ${actualValue || "<missing>"}`);
    }
    return;
  }
  if (actualValue !== expectedValue) {
    fail(`${label}: expected ${header}=${expectedValue}, got ${actualValue || "<missing>"}`);
  }
}

async function checkHtmlRoute(path) {
  const response = await request(path, { method: "HEAD" });
  expectStatus(response, 200, path);
  expectHeader(response, "content-type", /text\/html/iu, path);
  expectHeader(response, "x-content-type-options", "nosniff", path);
}

async function checkRedirect(path, targetPath) {
  const response = await request(path, { method: "HEAD" });
  expectStatus(response, 302, path);
  const location = response.headers.get("location") || "";
  const expectedUrl = absoluteUrl(targetPath);
  if (location !== targetPath && location !== expectedUrl) {
    fail(`${path}: expected Location ${targetPath} or ${expectedUrl}, got ${location || "<missing>"}`);
  }
}

async function checkStatic(path, expectedContentType) {
  const response = await request(path, { method: "HEAD" });
  expectStatus(response, 200, path);
  expectHeader(response, "content-type", expectedContentType, path);
}

async function checkJson(path, expectedStatuses) {
  const response = await request(path, { method: "GET" });
  expectStatusOneOf(response, expectedStatuses, path);
  expectHeader(response, "content-type", /application\/json/iu, path);
  await response.json();
}

try {
  await Promise.all([
    checkHtmlRoute("/"),
    checkHtmlRoute("/home"),
    checkHtmlRoute("/chat?cid=production-check"),
    checkHtmlRoute("/settings")
  ]);

  await Promise.all([
    checkRedirect("/index.php?from=production-check", "/?from=production-check"),
    checkRedirect("/home.php", "/home"),
    checkRedirect("/chat.php?cid=production-check", "/chat?cid=production-check"),
    checkRedirect("/settings.php", "/settings")
  ]);

  await Promise.all([
    checkStatic("/manifest.webmanifest", "application/manifest+json; charset=utf-8"),
    checkStatic("/sw.js", "text/javascript; charset=utf-8"),
    checkStatic("/icon.png", "image/png"),
    checkStatic("/legacy-assets/crypto.js", "text/javascript; charset=utf-8")
  ]);

  await Promise.all([
    checkJson("/health", [200]),
    checkJson("/api/migration/settings/bootstrap", [401, 403])
  ]);

  for (const path of ["/ready", "/api/migration/health"]) {
    const response = await request(path, { method: "GET" });
    expectStatus(response, 200, path);
    expectHeader(response, "content-type", /application\/json/iu, path);
    const payload = await response.json();
    if (!payload || payload.ok !== true) {
      fail(`${path}: expected ok=true`);
    }
  }

  console.log(`Production URL checks passed for ${baseUrl.toString().replace(/\/$/u, "")}`);
} catch (error) {
  console.error("Production URL checks failed.");
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
