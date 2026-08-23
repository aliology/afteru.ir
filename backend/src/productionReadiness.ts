import { spawn } from "node:child_process";
import { constants } from "node:fs";
import { access, mkdir, realpath, stat, writeFile, rm } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { resolveLegacyStorageRoot, resolveStoragePath, resolveStorageRoot } from "./migration/storagePaths";
import { runtimeConfig, startupReadinessRequired } from "./runtimeConfig";
import { buildStorageIntegrityReport } from "./storageIntegrity";
import { auditCompatibleUserStore } from "./migration/userStore";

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

async function pathsResolveToSameDirectory(leftPath: string, rightPath: string) {
  if (leftPath.trim() === "" || rightPath.trim() === "") {
    return false;
  }
  try {
    const [left, right] = await Promise.all([realpath(leftPath), realpath(rightPath)]);
    return left === right && await pathIsDirectory(left);
  } catch {
    return false;
  }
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
  const writerInstances = String(process.env.AFTERU_WRITER_INSTANCES || "1").trim();
  const requireReadyOnStart = startupReadinessRequired();
  const storageRoot = resolveStorageRoot();
  const legacyStorageRoot = resolveLegacyStorageRoot();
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

  const [staticResults, storageDirectoryResults, writableResults, hasEncryptionKey, hasFfmpeg, storageIntegrity, userStorage] = await Promise.all([
    Promise.all(requiredStaticFiles.map(async (path) => check(`static:${path.replace(`${repoRoot}/`, "")}`, await pathIsFile(path), "error", path))),
    Promise.all(requiredStorageDirectories.map(async (path) => check(`storage:${path.replace(`${storageRoot}/`, "")}`, await pathIsDirectory(path), "error", path))),
    Promise.all(writableStorageDirectories.map(async (path) => check(`writable:${path.replace(`${storageRoot}/`, "")}`, await pathIsWritableDirectory(path), "error", path))),
    encryptionKeyConfigured(),
    commandRuns(ffmpegBinary(), ["-version"]),
    buildStorageIntegrityReport(),
    auditCompatibleUserStore()
  ]);

  const checks: ProductionReadinessCheck[] = [
    check("nodeEnvironmentIsProduction", process.env.NODE_ENV === "production", "error", "NODE_ENV=production"),
    check(
      "nodeAndPhpUseSameStorageRoot",
      await pathsResolveToSameDirectory(storageRoot, legacyStorageRoot),
      "error",
      "The Node and PHP storage roots must resolve to the same physical directory."
    ),
    check("startupReadinessGateEnabled", requireReadyOnStart, "error", "AFTERU_REQUIRE_READY_ON_START=1"),
    check("storageRootReadable", await pathIsDirectory(storageRoot), "error", storageRoot),
    ...staticResults,
    ...storageDirectoryResults,
    ...writableResults,
    check("usersFileReadable", await pathIsFile(resolveStoragePath("users.json")), "error", resolveStoragePath("users.json")),
    check(
      "userStorageModeResolved",
      ["json", "db", "hybrid"].includes(userStorage.mode),
      "error",
      "The PHP-compatible user-storage mode must resolve to json, db, or hybrid."
    ),
    check(
      "userStorageBackendReady",
      userStorage.ok,
      "error",
      userStorage.detail
    ),
    check(
      "singleFlatFileWriterConfigured",
      writerInstances === "1",
      "error",
      "Set AFTERU_WRITER_INSTANCES=1 and run exactly one Node process while flat-file storage is active."
    ),
    check("groupsFileReadable", await pathIsFile(resolveStoragePath("groups.json")), "error", resolveStoragePath("groups.json")),
    check("serverEncryptionKeyAvailable", hasEncryptionKey, "error", "CHAT_ENCRYPTION_KEY, CHAT_ENCRYPTION_KEY_FILE, or storage/server_fallback.key"),
    check("storageIntegrityHasNoBlockingErrors", storageIntegrity.errorCount === 0, "error", `${storageIntegrity.errorCount} errors, ${storageIntegrity.warningCount} warnings`),
    check("bodyLimitAllowsVoiceAndMediaUploads", config.bodyLimitBytes >= 32 * 1024 * 1024, "error", `${config.bodyLimitBytes} bytes`),
    check("publicOriginConfigured", config.publicOrigin !== "", "error", "AFTERU_PUBLIC_ORIGIN"),
    check("proxyTrustConfiguredForHttpsCookies", config.trustProxy || config.secureCookieMode === "always", "error", "AFTERU_TRUST_PROXY=1 or AFTERU_SECURE_COOKIES=always behind HTTPS"),
    check("ffmpegAvailableForVoiceStreaming", hasFfmpeg, "error", ffmpegBinary())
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
      storageRootSource: String(process.env.CHAT_STORAGE_DIR || "").trim() !== "" ? "CHAT_STORAGE_DIR" : "php-compatible-default",
      writerInstances,
      userStorage: {
        databaseCount: userStorage.databaseCount,
        detail: userStorage.detail,
        jsonCount: userStorage.jsonCount,
        mode: userStorage.mode
      },
      storageIntegrity: {
        errorCount: storageIntegrity.errorCount,
        warningCount: storageIntegrity.warningCount,
        summary: storageIntegrity.summary
      },
      trustProxy: config.trustProxy
    }
  };
}

export function publicProductionReadinessReport(report: Awaited<ReturnType<typeof buildProductionReadinessReport>>) {
  return {
    ok: report.ok,
    blockingFailures: report.blockingFailures,
    checks: report.checks.map(({ name, ok, severity }) => ({ name, ok, severity })),
    config: {
      publicOriginConfigured: report.config.publicOrigin !== "",
      secureCookieMode: report.config.secureCookieMode,
      storageIntegrity: {
        errorCount: report.config.storageIntegrity.errorCount,
        warningCount: report.config.storageIntegrity.warningCount,
        summary: {
          groups: report.config.storageIntegrity.summary.groups,
          messages: report.config.storageIntegrity.summary.messages,
          messageFiles: report.config.storageIntegrity.summary.messageFiles,
          users: report.config.storageIntegrity.summary.users
        }
      },
      trustProxy: report.config.trustProxy,
      singleWriterConfigured: report.config.writerInstances === "1",
      userStorage: {
        mode: report.config.userStorage.mode,
        ready: !report.blockingFailures.includes("userStorageBackendReady")
      }
    }
  };
}
