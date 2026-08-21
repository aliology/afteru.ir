import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const mode = String(process.argv[2] || "").trim().toLowerCase();
if (mode !== "react" && mode !== "php") {
  console.error("Usage: node scripts/frontend-mode.mjs react|php");
  process.exit(1);
}

const scriptsRoot = dirname(fileURLToPath(import.meta.url));
const projectRoot = resolve(scriptsRoot, "..");
const configuredStorageRoot = String(process.env.CHAT_STORAGE_DIR || "").trim();
const storageRoot = configuredStorageRoot !== "" ? resolve(configuredStorageRoot) : resolve(projectRoot, "storage");
const markerPath = resolve(storageRoot, ".afteru-react-enabled");

if (mode === "php") {
  await rm(markerPath, { force: true });
  console.log(`PHP backup mode selected (${markerPath} removed).`);
  process.exit(0);
}

try {
  const response = await fetch("http://127.0.0.1:3000/ready", {
    signal: AbortSignal.timeout(2500)
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || payload?.ok !== true) {
    throw new Error("readiness returned a blocking result");
  }
} catch (error) {
  console.error(`React mode was not activated because Node is not ready: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}

await mkdir(storageRoot, { recursive: true });
const temporaryPath = `${markerPath}.${process.pid}.${Date.now()}.tmp`;
await writeFile(temporaryPath, "react\n", { encoding: "utf8", mode: 0o600 });
await rename(temporaryPath, markerPath);
console.log(`React/TypeScript production mode selected (${markerPath} created).`);
