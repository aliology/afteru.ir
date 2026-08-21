import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const moduleDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(moduleDir, "../../../");

export function resolveDefaultStorageRoot() {
  // Matches PHP bootstrap.php: APP_STORAGE_DIR defaults to __DIR__/storage.
  return resolve(repoRoot, "storage");
}

export function resolveStorageRoot() {
  const configuredRoot = String(process.env.CHAT_STORAGE_DIR || "").trim();
  return configuredRoot !== "" ? configuredRoot : resolveDefaultStorageRoot();
}

export function resolveLegacyStorageRoot() {
  const configuredRoot = String(process.env.AFTERU_LEGACY_STORAGE_DIR || "").trim();
  return configuredRoot !== "" ? configuredRoot : resolveDefaultStorageRoot();
}

export function resolveStoragePath(...segments: string[]) {
  return resolve(resolveStorageRoot(), ...segments);
}
