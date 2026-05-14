import { readdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import type { FastifyBaseLogger } from "fastify";
import { cleanupExpiredChatMessages } from "./migration/settingsFromStorage";
import { resolveStoragePath, resolveStorageRoot } from "./migration/storagePaths";

interface MaintenanceStamp {
  last_run?: number;
  summary?: Record<string, unknown>;
}

interface CallMediaManifest {
  chunks?: Array<{
    created_at?: number;
  }>;
}

const DEFAULT_MAINTENANCE_INTERVAL_MS = 5 * 60 * 1000;
const DEFAULT_UPLOAD_CLEANUP_INTERVAL_SECONDS = 20 * 60;
const DEFAULT_CHAT_CLEANUP_INTERVAL_SECONDS = 2 * 60 * 60;
const DEFAULT_CALL_MEDIA_CLEANUP_INTERVAL_SECONDS = 5 * 60;
const CALL_MEDIA_TTL_SECONDS = 30 * 60;
const TEMP_FILE_TTL_SECONDS = 30 * 60;

let maintenanceStarted = false;
let maintenanceInFlight = false;

function nowSeconds() {
  return Math.floor(Date.now() / 1000);
}

function normalizePositiveNumber(value: unknown, fallback: number) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function uploadCleanupIntervalSeconds() {
  return normalizePositiveNumber(process.env.AFTERU_UPLOAD_CLEANUP_INTERVAL_SECONDS, DEFAULT_UPLOAD_CLEANUP_INTERVAL_SECONDS);
}

function chatCleanupIntervalSeconds() {
  return normalizePositiveNumber(process.env.AFTERU_CHAT_CLEANUP_INTERVAL_SECONDS, DEFAULT_CHAT_CLEANUP_INTERVAL_SECONDS);
}

function callMediaCleanupIntervalSeconds() {
  return normalizePositiveNumber(process.env.AFTERU_CALL_MEDIA_CLEANUP_INTERVAL_SECONDS, DEFAULT_CALL_MEDIA_CLEANUP_INTERVAL_SECONDS);
}

function maintenanceIntervalMs() {
  return normalizePositiveNumber(process.env.AFTERU_MAINTENANCE_INTERVAL_MS, DEFAULT_MAINTENANCE_INTERVAL_MS);
}

function storageScopedPath(path: string) {
  const storageRoot = resolveStorageRoot();
  const normalizedRoot = resolve(storageRoot);
  const normalizedPath = resolve(path);
  return normalizedPath === normalizedRoot || normalizedPath.startsWith(`${normalizedRoot}/`);
}

async function readJsonFile<T>(path: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await readFile(path, "utf8")) as T;
  } catch {
    return fallback;
  }
}

async function writeJsonFile(path: string, payload: unknown) {
  const tempPath = `${path}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(tempPath, JSON.stringify(payload), "utf8");
  await rename(tempPath, path);
}

async function readStamp(path: string) {
  return readJsonFile<MaintenanceStamp>(path, {});
}

async function shouldRun(stampPath: string, intervalSeconds: number) {
  const stamp = await readStamp(stampPath);
  return nowSeconds() - Math.max(0, Number(stamp.last_run || 0)) >= intervalSeconds;
}

async function writeStamp(path: string, summary: Record<string, unknown>) {
  await writeJsonFile(path, {
    last_run: nowSeconds(),
    summary
  });
}

async function cleanupExpiredMediaIndex() {
  const indexPath = resolveStoragePath("media-expirations.json");
  const entries = await readJsonFile<Record<string, number>>(indexPath, {});
  const now = nowSeconds();
  const nextEntries: Record<string, number> = {};
  let deleted = 0;
  let skipped = 0;

  for (const [path, expiresAtValue] of Object.entries(entries)) {
    const expiresAt = Math.max(0, Number(expiresAtValue || 0));
    if (!storageScopedPath(path)) {
      skipped += 1;
      continue;
    }

    if (expiresAt > now) {
      nextEntries[path] = expiresAt;
      continue;
    }

    await rm(path, { force: true }).catch(() => undefined);
    deleted += 1;
  }

  await writeJsonFile(indexPath, nextEntries).catch(() => undefined);
  return {
    deleted,
    remaining: Object.keys(nextEntries).length,
    skipped
  };
}

async function cleanupStaleTempFiles(directoryPath: string) {
  const entries = await readdir(directoryPath, { withFileTypes: true }).catch(() => []);
  const cutoffMs = Date.now() - (TEMP_FILE_TTL_SECONDS * 1000);
  let deleted = 0;

  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.includes(".tmp")) {
      continue;
    }

    const path = resolve(directoryPath, entry.name);
    const info = await stat(path).catch(() => null);
    if (info && info.mtimeMs <= cutoffMs) {
      await rm(path, { force: true }).catch(() => undefined);
      deleted += 1;
    }
  }

  return deleted;
}

async function latestCallMediaActivity(directoryPath: string) {
  const manifest = await readJsonFile<CallMediaManifest>(resolve(directoryPath, "manifest.json"), {});
  const chunkActivity = Array.isArray(manifest.chunks)
    ? manifest.chunks.reduce((latest, chunk) => Math.max(latest, Number(chunk.created_at || 0)), 0)
    : 0;
  if (chunkActivity > 0) {
    return chunkActivity;
  }

  const info = await stat(directoryPath).catch(() => null);
  return info ? Math.floor(info.mtimeMs / 1000) : 0;
}

async function cleanupCallMediaKind(kind: "audio" | "video") {
  const root = resolveStoragePath(kind === "audio" ? "call-audio" : "call-video");
  const entries = await readdir(root, { withFileTypes: true }).catch(() => []);
  const cutoff = nowSeconds() - CALL_MEDIA_TTL_SECONDS;
  let deleted = 0;
  let scanned = 0;

  for (const entry of entries) {
    if (!entry.isDirectory()) {
      continue;
    }

    scanned += 1;
    const path = resolve(root, entry.name);
    const latestActivity = await latestCallMediaActivity(path);
    if (latestActivity <= 0 || latestActivity <= cutoff) {
      await rm(path, { force: true, recursive: true }).catch(() => undefined);
      deleted += 1;
    }
  }

  return {
    deleted,
    scanned
  };
}

async function cleanupCallMedia() {
  const [audio, video] = await Promise.all([
    cleanupCallMediaKind("audio"),
    cleanupCallMediaKind("video")
  ]);

  return {
    audio,
    video
  };
}

async function cleanupTempFiles() {
  const directories = [
    resolveStoragePath("cache"),
    resolveStoragePath("messages"),
    resolveStoragePath("recent"),
    resolveStoragePath("sessions"),
    resolveStoragePath("uploads"),
    resolveStoragePath("videos"),
    resolveStoragePath("voices")
  ];
  const results = await Promise.all(directories.map((directoryPath) => cleanupStaleTempFiles(directoryPath)));
  return {
    deleted: results.reduce((total, count) => total + count, 0)
  };
}

async function runProductionMaintenanceCycle(logger: FastifyBaseLogger) {
  if (maintenanceInFlight) {
    return;
  }

  maintenanceInFlight = true;
  try {
    const summaries: Record<string, unknown> = {};

    const uploadStampPath = resolveStoragePath(".upload-cleanup.json");
    if (await shouldRun(uploadStampPath, uploadCleanupIntervalSeconds())) {
      const summary = {
        media: await cleanupExpiredMediaIndex(),
        temp: await cleanupTempFiles()
      };
      summaries.uploads = summary;
      await writeStamp(uploadStampPath, summary);
    }

    const callMediaStampPath = resolveStoragePath(".call-media-cleanup.json");
    if (await shouldRun(callMediaStampPath, callMediaCleanupIntervalSeconds())) {
      const summary = await cleanupCallMedia();
      summaries.callMedia = summary;
      await writeStamp(callMediaStampPath, summary);
    }

    const chatStamp = await readStamp(resolveStoragePath(".chat-retention-cleanup.json"));
    if (nowSeconds() - Math.max(0, Number(chatStamp.last_run || 0)) >= chatCleanupIntervalSeconds()) {
      summaries.chatRetention = await cleanupExpiredChatMessages(false);
    }

    if (Object.keys(summaries).length > 0) {
      logger.info({ summaries }, "Production maintenance cycle completed");
    }
  } catch (error) {
    logger.error({ error }, "Production maintenance cycle failed");
  } finally {
    maintenanceInFlight = false;
  }
}

export function startProductionMaintenance(logger: FastifyBaseLogger) {
  if (maintenanceStarted || String(process.env.AFTERU_MAINTENANCE_DISABLED || "").trim() === "1") {
    return;
  }

  maintenanceStarted = true;
  const runSoon = setTimeout(() => {
    void runProductionMaintenanceCycle(logger);
  }, 15_000);
  runSoon.unref?.();

  const interval = setInterval(() => {
    void runProductionMaintenanceCycle(logger);
  }, maintenanceIntervalMs());
  interval.unref?.();
}
