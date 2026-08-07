import { spawn } from "node:child_process";
import { constants } from "node:fs";
import { access, mkdir, stat, writeFile, rm } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { resolveStoragePath, resolveStorageRoot } from "./migration/storagePaths";
import { runtimeConfig } from "./runtimeConfig";
import { buildStorageIntegrityReport } from "./storageIntegrity";

export interface ProductionReadinessCheck {
  detail?: string;
  name: string;
  ok: boolean;
  severity: "error" | "warning";
}

const moduleDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(moduleDir, "../..");
const frontendDistRoot = resolve(repoRoot, "frontend/dist");

function check(name: string, ok: boolean, severity: "error" | "warning" = "error", detail = ""): ProductionReadinessCheck {
  return {
    name,
    ok,
    severity,
    ...(detail !== "" ? { detail } : {})
  };
}

async function pathIsFile(path: string) {
  try {
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
}

async function pathIsDirectory(path: string) {
  try {
    return (await stat(path)).isDirectory();
  } catch {
    return false;
  }
}

async function pathIsWritableDirectory(path: string) {
  try {
    await mkdir(path, { recursive: true });
    await access(path, constants.R_OK | constants.W_OK);
    const probePath = resolve(path, `.afteru-write-probe-${process.pid}-${Date.now()}`);
    await writeFile(probePath, "ok", "utf8");
    await rm(probePath, { force: true });
    return true;
  } catch {
    return false;
  }
}

async function commandRuns(command: string, args: string[]) {
  return new Promise<boolean>((resolvePromise) => {
    const child = spawn(command, args, {
      stdio: "ignore"
    });
    const timeout = setTimeout(() => {
      child.kill("SIGKILL");
      resolvePromise(false);
    }, 2500);

    child.once("error", () => {
      clearTimeout(timeout);
      resolvePromise(false);
    });
    child.once("close", (code) => {
      clearTimeout(timeout);
      resolvePromise(code === 0);
    });
  });
}

function ffmpegBinary() {
  return String(process.env.CHAT_FFMPEG_BIN || "ffmpeg").trim() || "ffmpeg";
}

async function encryptionKeyConfigured() {
  const configuredKey = String(process.env.CHAT_ENCRYPTION_KEY || "").trim();
  if (configuredKey !== "") {
    return true;
  }

  const configuredKeyFile = String(process.env.CHAT_ENCRYPTION_KEY_FILE || "").trim();
  if (configuredKeyFile !== "" && await pathIsFile(configuredKeyFile)) {
    return true;
  }

  return pathIsFile(resolveStoragePath("server_fallback.key"));
}

export async function buildProductionReadinessReport() {
  const config = runtimeConfig();
  const storageRoot = resolveStorageRoot();
  const configuredUserStorageMode = String(process.env.AFTERU_USER_STORAGE_MODE || "").trim().toLowerCase();
  const userStorageModeIsExplicit = ["json", "db", "hybrid"].includes(configuredUserStorageMode);
  const requiredStaticFiles = [
    resolve(frontendDistRoot, "index.html"),
    resolve(repoRoot, "manifest.webmanifest"),
    resolve(repoRoot, "sw.js"),
    resolve(repoRoot, "icon.png"),
    resolve(repoRoot, "icon-192.png"),
    resolve(repoRoot, "icon-512.png"),
    resolve(repoRoot, "apple-touch-icon.png")
  ];
  const requiredStorageDirectories = [
    resolveStoragePath("messages"),
    resolveStoragePath("sessions"),
    resolveStoragePath("recent")
  ];
  const writableStorageDirectories = [
    resolveStoragePath("cache"),
    resolveStoragePath("sessions"),
    resolveStoragePath("voices"),
    resolveStoragePath("push-queue")
  ];

  const [staticResults, storageDirectoryResults, writableResults, hasEncryptionKey, hasFfmpeg, storageIntegrity] = await Promise.all([
    Promise.all(requiredStaticFiles.map(async (path) => check(`static:${path.replace(`${repoRoot}/`, "")}`, await pathIsFile(path), "error", path))),
    Promise.all(requiredStorageDirectories.map(async (path) => check(`storage:${path.replace(`${storageRoot}/`, "")}`, await pathIsDirectory(path), "error", path))),
    Promise.all(writableStorageDirectories.map(async (path) => check(`writable:${path.replace(`${storageRoot}/`, "")}`, await pathIsWritableDirectory(path), "error", path))),
    encryptionKeyConfigured(),
    commandRuns(ffmpegBinary(), ["-version"]),
    buildStorageIntegrityReport()
  ]);

  const checks: ProductionReadinessCheck[] = [
    check("storageRootReadable", await pathIsDirectory(storageRoot), "error", storageRoot),
    ...staticResults,
    ...storageDirectoryResults,
    ...writableResults,
    check("usersFileReadable", await pathIsFile(resolveStoragePath("users.json")), "error", resolveStoragePath("users.json")),
    check(
      "userStorageModeExplicitlyConfigured",
      userStorageModeIsExplicit,
      "error",
      "Set AFTERU_USER_STORAGE_MODE to the production PHP user-storage mode (json, db, or hybrid)."
    ),
    check(
      "nodeUserStorageModeSupported",
      configuredUserStorageMode === "json",
      "error",
      configuredUserStorageMode === "db" || configuredUserStorageMode === "hybrid"
        ? `The Node backend does not yet support the production ${configuredUserStorageMode} user store.`
        : "Only json is currently supported by the Node backend."
    ),
    check("groupsFileReadable", await pathIsFile(resolveStoragePath("groups.json")), "warning", resolveStoragePath("groups.json")),
    check("serverEncryptionKeyAvailable", hasEncryptionKey, "error", "CHAT_ENCRYPTION_KEY, CHAT_ENCRYPTION_KEY_FILE, or storage/server_fallback.key"),
    check("storageIntegrityHasNoBlockingErrors", storageIntegrity.errorCount === 0, "error", `${storageIntegrity.errorCount} errors, ${storageIntegrity.warningCount} warnings`),
    check("bodyLimitAllowsVoiceAndMediaUploads", config.bodyLimitBytes >= 32 * 1024 * 1024, "error", `${config.bodyLimitBytes} bytes`),
    check("publicOriginConfigured", config.publicOrigin !== "", "warning", "AFTERU_PUBLIC_ORIGIN"),
    check("proxyTrustConfiguredForHttpsCookies", config.trustProxy || config.secureCookieMode === "always", "warning", "AFTERU_TRUST_PROXY=1 or AFTERU_SECURE_COOKIES=always behind HTTPS"),
    check("ffmpegAvailableForVoiceStreaming", hasFfmpeg, "warning", ffmpegBinary())
  ];

  const blockingFailures = checks.filter((entry) => !entry.ok && entry.severity === "error");
  return {
    ok: blockingFailures.length === 0,
    blockingFailures: blockingFailures.map((entry) => entry.name),
    checks,
    config: {
      ffmpegBinary: ffmpegBinary(),
      frontendDistRoot,
      publicOrigin: config.publicOrigin,
      secureCookieMode: config.secureCookieMode,
      storageRoot,
      storageRootSource: String(process.env.CHAT_STORAGE_DIR || "").trim() !== "" ? "CHAT_STORAGE_DIR" : "default",
      userStorageMode: configuredUserStorageMode || "unconfigured",
      storageIntegrity: {
        errorCount: storageIntegrity.errorCount,
        warningCount: storageIntegrity.warningCount,
        summary: storageIntegrity.summary
      },
      trustProxy: config.trustProxy
    }
  };
}
