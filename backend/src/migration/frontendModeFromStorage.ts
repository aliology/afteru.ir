import { access, mkdir, rename, rm, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { resolveStoragePath } from "./storagePaths";

export type ProductionFrontendMode = "php" | "react";

const REACT_MODE_MARKER = ".afteru-react-enabled";
const NODE_PROXY_MARKER = ".afteru-node-proxy-enabled";

export function productionFrontendModeMarkerPath() {
  return resolveStoragePath(REACT_MODE_MARKER);
}

export function productionNodeProxyMarkerPath() {
  return resolveStoragePath(NODE_PROXY_MARKER);
}

export async function readProductionFrontendMode(): Promise<ProductionFrontendMode> {
  try {
    await access(productionFrontendModeMarkerPath());
    return "react";
  } catch {
    return "php";
  }
}

export async function writeProductionFrontendMode(mode: unknown): Promise<ProductionFrontendMode> {
  const normalizedMode: ProductionFrontendMode = String(mode || "").trim().toLowerCase() === "php" ? "php" : "react";
  const markerPath = productionFrontendModeMarkerPath();
  if (normalizedMode === "php") {
    await Promise.all([
      rm(markerPath, { force: true }),
      rm(productionNodeProxyMarkerPath(), { force: true })
    ]);
    return normalizedMode;
  }

  await mkdir(dirname(markerPath), { recursive: true });
  for (const [path, payload] of [
    [markerPath, "react\n"],
    [productionNodeProxyMarkerPath(), "node\n"]
  ] as const) {
    const temporaryPath = `${path}.${process.pid}.${Date.now()}.tmp`;
    await writeFile(temporaryPath, payload, { encoding: "utf8", mode: 0o600 });
    await rename(temporaryPath, path);
  }
  return normalizedMode;
}
