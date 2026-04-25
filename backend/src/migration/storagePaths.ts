import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const moduleDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(moduleDir, "../../../");

export function resolveStorageRoot() {
  const configuredRoot = String(process.env.CHAT_STORAGE_DIR || "").trim();
  return configuredRoot !== "" ? configuredRoot : resolve(repoRoot, "storage");
}

export function resolveStoragePath(...segments: string[]) {
  return resolve(resolveStorageRoot(), ...segments);
}
