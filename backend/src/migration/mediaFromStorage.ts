import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { createReadStream } from "node:fs";
import { mkdir, readFile, rename, rm, stat } from "node:fs/promises";
import { dirname } from "node:path";
import type { FastifyReply } from "fastify";
import { resolveAuthenticatedUserEmail } from "./phpSession";
import { resolveStoragePath } from "./storagePaths";

interface StoredAttachment {
  token?: string;
  mime?: string;
  ext?: string;
  size?: number;
  name?: string;
  uploaded_at?: number;
  expires_at?: number;
  readers?: string[];
  recipient_email?: string;
  recipient_seen_at?: number;
  recipient_played_at?: number;
  delete_after?: number;
  duration_ms?: number;
}

interface StoredMessageRow {
  id?: string;
  from?: string;
  time?: number;
  msg?: string;
  version?: string;
  ciphertext?: string;
  image?: StoredAttachment | null;
  video?: StoredAttachment | null;
  voice?: StoredAttachment | null;
  pdf?: StoredAttachment | null;
  audio?: StoredAttachment | null;
}

interface StoredGroup {
  id?: string;
  members?: string[];
}

type MediaKind = "audio" | "image" | "pdf" | "video" | "voice";

const mediaDirectories: Record<MediaKind, string> = {
  audio: "audios",
  image: "uploads",
  pdf: "pdfs",
  video: "videos",
  voice: "voices"
};

function normalizeEmail(value: unknown) {
  const normalized = String(value || "").trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(normalized) ? normalized : "";
}

function normalizeEmailList(value: unknown) {
  const values = Array.isArray(value) ? value : [];
  return Array.from(new Set(values.map((entry) => normalizeEmail(entry)).filter(Boolean))).sort();
}

function normalizeGroupId(value: unknown) {
  const normalized = String(value || "").trim().toLowerCase();
  return /^[a-f0-9]{16}$/u.test(normalized) ? normalized : "";
}

function normalizeMessageId(value: unknown) {
  const normalized = String(value || "").trim().toLowerCase();
  return /^[a-f0-9]{16,64}$/u.test(normalized) ? normalized : "";
}

function normalizeUploadToken(value: unknown) {
  const normalized = String(value || "").trim().toLowerCase();
  return /^[a-f0-9]{32}$/u.test(normalized) ? normalized : "";
}

function decodeCid(cid: string) {
  try {
    const decoded = Buffer.from(cid, "base64").toString("utf8");
    const [userOne, userTwo] = decoded.split("|");
    const pair = [normalizeEmail(userOne), normalizeEmail(userTwo)].filter(Boolean).sort();
    return pair.length === 2 && pair[0] !== pair[1] ? (pair as [string, string]) : null;
  } catch {
    return null;
  }
}

function conversationStorageKey(userOne: string, userTwo: string) {
  return [normalizeEmail(userOne), normalizeEmail(userTwo)]
    .filter(Boolean)
    .sort()
    .join("")
    .replace(/[^a-z0-9]/gu, "");
}

function resolveMessageId(message: StoredMessageRow, index: number) {
  const existingId = normalizeMessageId(message.id);
  if (existingId !== "") {
    return existingId;
  }

  return createHash("sha256").update(JSON.stringify({
    ciphertext: String(message.ciphertext || ""),
    from: normalizeEmail(message.from),
    index,
    msg: String(message.msg || ""),
    time: Math.max(0, Number(message.time || 0)),
    version: String(message.version || "")
  })).digest("hex").slice(0, 32);
}

async function readJsonFile<T>(path: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await readFile(path, "utf8")) as T;
  } catch {
    return fallback;
  }
}

function normalizeMediaKind(value: unknown): MediaKind {
  const normalized = String(value || "").trim().toLowerCase();
  if (normalized === "audio" || normalized === "image" || normalized === "pdf" || normalized === "video" || normalized === "voice") {
    return normalized;
  }
  return "image";
}

function normalizeAttachment(value: unknown) {
  const record = value && typeof value === "object" ? value as StoredAttachment : null;
  const token = normalizeUploadToken(record?.token);
  const mime = String(record?.mime || "").trim().toLowerCase();
  const ext = String(record?.ext || "").trim().toLowerCase();
  const size = Math.max(0, Number(record?.size || 0));
  const uploadedAt = Math.max(0, Number(record?.uploaded_at || 0));
  const expiresAt = Math.max(0, Number(record?.expires_at || 0));
  const deleteAfter = Math.max(0, Number(record?.delete_after || 0));
  const readers = normalizeEmailList(record?.readers);
  const name = String(record?.name || "").trim();

  if (token === "" || mime === "" || ext === "" || size <= 0 || uploadedAt <= 0 || readers.length === 0) {
    return null;
  }

  return {
    deleteAfter,
    expiresAt,
    ext,
    mime,
    name,
    readers,
    size,
    token
  };
}

async function resolveMessagePathForRequest(myEmail: string, query: Record<string, unknown>) {
  const groupId = normalizeGroupId(query.gid);
  if (groupId !== "") {
    const groups = await readJsonFile<StoredGroup[]>(resolveStoragePath("groups.json"), []);
    const group = groups.find((entry) => normalizeGroupId(entry.id) === groupId);
    if (!group || !normalizeEmailList(group.members).includes(myEmail)) {
      throw new Error("DENIED");
    }
    return resolveStoragePath("messages", `group_${groupId}.json`);
  }

  const cid = String(query.cid || "");
  const chatPair = decodeCid(cid);
  if (!chatPair || !chatPair.includes(myEmail)) {
    throw new Error("DENIED");
  }

  return resolveStoragePath("messages", `${conversationStorageKey(chatPair[0], chatPair[1])}.json`);
}

function safeDownloadName(kind: MediaKind, attachment: NonNullable<ReturnType<typeof normalizeAttachment>>, requestedName: unknown) {
  const requested = String(requestedName || "").trim();
  if (kind === "pdf" && /^[a-z0-9._\- ]+\.pdf$/iu.test(requested)) {
    return requested;
  }
  if (kind === "audio" && /^[a-z0-9._\- ]+\.(mp3|m4a)$/iu.test(requested)) {
    return requested;
  }
  if ((kind === "image" || kind === "video") && /^[a-z0-9._-]{1,64}$/iu.test(requested)) {
    return requested;
  }

  const storedName = attachment.name.trim();
  if ((kind === "pdf" || kind === "audio") && /^[\w\s\-\.()]{1,100}$/u.test(storedName)) {
    const expectedExtension = kind === "pdf" ? "pdf" : attachment.ext;
    return new RegExp(`\\.${expectedExtension}$`, "iu").test(storedName)
      ? storedName
      : `${storedName}.${expectedExtension}`;
  }

  return `${attachment.token.slice(0, 8)}.${kind === "pdf" ? "pdf" : attachment.ext}`;
}

async function sendMediaFile(reply: FastifyReply, path: string, mime: string, downloadName: string, contentDisposition: "attachment" | "inline", rangeHeader: string) {
  const fileStat = await stat(path);
  const size = fileStat.size;
  if (size <= 0) {
    throw new Error("MEDIA");
  }

  let start = 0;
  let end = size - 1;
  let statusCode = 200;
  if (rangeHeader !== "") {
    const match = /^bytes=(\d*)-(\d*)$/iu.exec(rangeHeader);
    if (!match || (match[1] === "" && match[2] === "")) {
      reply.code(416).header("content-range", `bytes */${size}`);
      return reply.send();
    }

    if (match[1] === "") {
      const suffixLength = Math.max(0, Number(match[2] || 0));
      start = Math.max(0, size - suffixLength);
    } else {
      start = Math.max(0, Number(match[1] || 0));
      end = match[2] === "" ? end : Math.min(end, Number(match[2] || end));
    }

    if (start > end || start >= size) {
      reply.code(416).header("content-range", `bytes */${size}`);
      return reply.send();
    }
    statusCode = 206;
  }

  const contentLength = end - start + 1;
  reply
    .code(statusCode)
    .header("accept-ranges", "bytes")
    .header("cache-control", "private, max-age=43200")
    .header("content-disposition", `${contentDisposition}; filename="${downloadName}"; filename*=UTF-8''${encodeURIComponent(downloadName)}`)
    .header("content-length", String(contentLength))
    .header("content-type", mime)
    .header("cross-origin-resource-policy", "same-origin")
    .header("x-content-type-options", "nosniff");
  if (statusCode === 206) {
    reply.header("content-range", `bytes ${start}-${end}/${size}`);
  }

  return reply.send(createReadStream(path, { start, end }));
}

async function fileExistsWithContent(path: string) {
  const fileStat = await stat(path).catch(() => null);
  return !!fileStat && fileStat.isFile() && fileStat.size > 0;
}

function ffmpegBinary() {
  return String(process.env.CHAT_FFMPEG_BIN || "ffmpeg").trim() || "ffmpeg";
}

async function buildVoiceStreamCache(sourcePath: string, cachePath: string) {
  await mkdir(dirname(cachePath), { recursive: true });
  const tempPath = `${cachePath}.${process.pid}.${Date.now()}.tmp`;
  await rm(tempPath, { force: true }).catch(() => undefined);

  await new Promise<void>((resolve, reject) => {
    const child = spawn(ffmpegBinary(), [
      "-y",
      "-hide_banner",
      "-loglevel",
      "error",
      "-nostats",
      "-threads",
      "1",
      "-i",
      sourcePath,
      "-map",
      "0:a:0",
      "-vn",
      "-c:a",
      "aac",
      "-b:a",
      "64k",
      "-movflags",
      "+faststart",
      "-f",
      "mp4",
      tempPath
    ], {
      stdio: "ignore"
    });

    const timeout = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new Error("VOICE_TRANSCODE_TIMEOUT"));
    }, 12000);

    child.once("error", (error) => {
      clearTimeout(timeout);
      reject(error);
    });
    child.once("close", (code) => {
      clearTimeout(timeout);
      if (code === 0) {
        resolve();
        return;
      }
      reject(new Error("VOICE_TRANSCODE_FAILED"));
    });
  });

  if (!await fileExistsWithContent(tempPath)) {
    await rm(tempPath, { force: true }).catch(() => undefined);
    throw new Error("VOICE_TRANSCODE_EMPTY");
  }

  await rename(tempPath, cachePath).catch(async () => {
    await rm(cachePath, { force: true }).catch(() => undefined);
    await rename(tempPath, cachePath);
  });
}

export async function streamChatMediaFromStorage(
  cookieHeader: string | undefined,
  query: Record<string, unknown>,
  rangeHeader: string,
  reply: FastifyReply
) {
  const myEmail = await resolveAuthenticatedUserEmail(cookieHeader);
  if (myEmail === "") {
    throw new Error("UNAUTHENTICATED");
  }

  const mediaKind = normalizeMediaKind(query.action);
  const messageId = normalizeMessageId(query.mid);
  if (messageId === "") {
    throw new Error("REQUEST");
  }

  const messagePath = await resolveMessagePathForRequest(myEmail, query);
  const messages = await readJsonFile<StoredMessageRow[]>(messagePath, []);
  const message = messages.find((entry, index) => resolveMessageId(entry, index) === messageId);
  const attachment = normalizeAttachment(message?.[mediaKind]);
  if (!message || !attachment || !attachment.readers.includes(myEmail)) {
    throw new Error(mediaKind.toUpperCase());
  }

  const now = Math.floor(Date.now() / 1000);
  if ((attachment.expiresAt > 0 && attachment.expiresAt <= now) || (attachment.deleteAfter > 0 && attachment.deleteAfter <= now)) {
    throw new Error(mediaKind.toUpperCase());
  }

  let mediaPath = resolveStoragePath(
    mediaDirectories[mediaKind],
    `${attachment.token}.${mediaKind === "pdf" ? "pdf" : attachment.ext}`
  );
  let mediaMime = attachment.mime;
  if (mediaKind === "voice" && attachment.mime !== "audio/mp4") {
    const streamCachePath = resolveStoragePath("voices", `${attachment.token}.stream.m4a`);
    if (!await fileExistsWithContent(streamCachePath)) {
      await buildVoiceStreamCache(mediaPath, streamCachePath).catch(() => undefined);
    }
    if (await fileExistsWithContent(streamCachePath)) {
      mediaPath = streamCachePath;
      mediaMime = "audio/mp4";
    }
  }
  const downloadName = safeDownloadName(mediaKind, attachment, query.name);
  const contentDisposition = mediaKind === "pdf" || String(query.download || "") === "1" ? "attachment" : "inline";
  return sendMediaFile(reply, mediaPath, mediaMime, downloadName, contentDisposition, rangeHeader);
}
