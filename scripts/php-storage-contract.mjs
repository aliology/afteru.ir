import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const scriptsRoot = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(scriptsRoot, "..");
const expectedStorageRoot = resolve(repoRoot, "storage");
const bootstrapSource = await readFile(resolve(repoRoot, "bootstrap.php"), "utf8");
const apacheRoutingSource = await readFile(resolve(repoRoot, ".htaccess"), "utf8");
const settingsSource = await readFile(resolve(repoRoot, "settings.php"), "utf8");
const nodeLauncherSource = await readFile(resolve(repoRoot, "deploy/start-afteru-node.sh"), "utf8");
const homeSource = await readFile(resolve(repoRoot, "home.php"), "utf8");
const chatSource = await readFile(resolve(repoRoot, "chat.php"), "utf8");

assert(
  bootstrapSource.includes("getenv('CHAT_STORAGE_DIR') ?: (__DIR__ . '/storage')"),
  "PHP APP_STORAGE_DIR no longer uses the expected <project>/storage default"
);
assert(bootstrapSource.includes("APP_STORAGE_DIR . '/.afteru-react-enabled'"), "PHP production frontend marker path changed");
assert(bootstrapSource.includes("APP_STORAGE_DIR . '/.afteru-node-proxy-enabled'"), "PHP Node proxy marker path changed");
assert(apacheRoutingSource.includes("storage/.afteru-node-proxy-enabled -f"), "Apache Node proxy switch is missing");
assert(apacheRoutingSource.includes("http://127.0.0.1:3000%{REQUEST_URI}"), "Apache React-mode Node proxy is missing");
assert(bootstrapSource.includes("function app_node_production_autostart()"), "PHP Node autostart helper is missing");
assert(bootstrapSource.includes("function_exists('proc_open')"), "PHP Node autostart lost its shell_exec-disabled fallback");
assert(settingsSource.includes("app_node_production_autostart()"), "Admin React switch no longer starts Node automatically");
assert(homeSource.includes("react_recent_preview.php") && chatSource.includes("react_chat_preview.php"), "PHP-compatible React production fallback is missing");
assert(nodeLauncherSource.includes("export PORT=3000"), "Automatic Node launcher and Apache proxy ports differ");
assert(nodeLauncherSource.includes(".afteru-react-enabled"), "Automatic Node launcher does not activate React mode after readiness");
assert(nodeLauncherSource.includes(".afteru-node-proxy-enabled"), "Automatic Node launcher does not activate the Node proxy after readiness");
assert(nodeLauncherSource.includes(".afteru-node-process.lock"), "Automatic Node launcher is missing its single-writer lock");

for (const variable of [
  "AFTERU_LEGACY_STORAGE_DIR",
  "AFTERU_PUBLIC_ORIGIN",
  "AFTERU_REQUIRE_READY_ON_START",
  "AFTERU_TRUST_PROXY",
  "AFTERU_USER_STORAGE_MODE",
  "AFTERU_WRITER_INSTANCES",
  "CHAT_ENCRYPTION_KEY",
  "CHAT_ENCRYPTION_KEY_FILE",
  "CHAT_STORAGE_DIR"
]) {
  delete process.env[variable];
}
process.env.NODE_ENV = "production";

const [{ resolveLegacyStorageRoot, resolveStoragePath, resolveStorageRoot }, { configuredUserStorageMode }, frontendMode, runtime] = await Promise.all([
  import("../backend/dist/migration/storagePaths.js"),
  import("../backend/dist/migration/userStore.js"),
  import("../backend/dist/migration/frontendModeFromStorage.js"),
  import("../backend/dist/runtimeConfig.js")
]);

assert(resolveStorageRoot() === expectedStorageRoot, "Node storage root does not match PHP <project>/storage");
assert(resolveLegacyStorageRoot() === expectedStorageRoot, "Node legacy storage root does not match PHP <project>/storage");
for (const relativePath of [
  "users.json",
  "groups.json",
  "site-flags.json",
  "video-upload-allowed-emails.json",
  "messages",
  "recent",
  "read",
  "visibility",
  "sessions",
  "remember-tokens.json",
  "push-subscriptions.json",
  "push-vapid.json",
  "push-queue",
  "uploads",
  "videos",
  "pdfs",
  "audios",
  "voices",
  "profiles",
  "group-profiles",
  "calls",
  "call-audio",
  "call-video",
  "server_fallback.key"
]) {
  assert(
    resolveStoragePath(relativePath) === resolve(expectedStorageRoot, relativePath),
    `${relativePath} path differs from PHP`
  );
}
assert(configuredUserStorageMode() === "json", "Node default user mode does not match PHP json default");
assert(frontendMode.productionFrontendModeMarkerPath() === resolve(expectedStorageRoot, ".afteru-react-enabled"), "Node production frontend marker differs from PHP");
assert(frontendMode.productionNodeProxyMarkerPath() === resolve(expectedStorageRoot, ".afteru-node-proxy-enabled"), "Node proxy marker differs from PHP");

const config = runtime.runtimeConfig();
assert(config.host === "127.0.0.1" && config.port === 3000, "production listen defaults changed");
assert(config.publicOrigin === "https://afteru.ir", "production public origin default changed");
assert(config.trustProxy === true, "production reverse-proxy trust must default on");
assert(runtime.startupReadinessRequired() === true, "production startup readiness must default on");

console.log("PHP/Node shared storage contract checks passed.");
