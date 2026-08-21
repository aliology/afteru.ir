import { access, mkdir, rename, rm, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { resolveStoragePath } from "./storagePaths";

export type ProductionFrontendMode = "php" | "react";

const REACT_MODE_MARKER = ".afteru-react-enabled";

export function productionFrontendModeMarkerPath() {
  return resolveStoragePath(REACT_MODE_MARKER);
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
    await rm(markerPath, { force: true });
    return normalizedMode;
  }

  await mkdir(dirname(markerPath), { recursive: true });
  const temporaryPath = `${markerPath}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(temporaryPath, "react\n", { encoding: "utf8", mode: 0o600 });
  await rename(temporaryPath, markerPath);
  return normalizedMode;
}
