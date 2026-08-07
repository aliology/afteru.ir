import { createHash } from "node:crypto";
import { mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { MigrationVoicePlayedResponse } from "@afteru/shared";
import { resolveAuthenticatedUserEmail, verifyPhpCsrfToken } from "./phpSession";
import { withStorageMutationLock } from "./storageMutationLock";
import { resolveStoragePath } from "./storagePaths";

const VOICE_DELETE_AFTER_PLAY_SECONDS = 21600;
const VOICE_UPLOAD_MAX_BYTES = 2 * 1024 * 1024;
const VOICE_MAX_DURATION_MS = 90 * 1000;

interface StoredUser {
  email?: string;
}

interface StoredVoiceAttachment {
  delete_after?: number;
  duration_ms?: number;
  expires_at?: number;
  ext?: string;
  mime?: string;
  readers?: string[];
  recipient_email?: string;
  recipient_played_at?: number;
  recipient_seen_at?: number;
  size?: number;
  token?: string;
  uploaded_at?: number;
}

interface StoredMessageRow {
  ciphertext?: string;
  from?: string;
  id?: string;
  msg?: string;
  time?: number;
  version?: string;
  voice?: StoredVoiceAttachment | null;
}

function normalizeEmail(value: unknown) {
  const normalized = String(value || "").trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(normalized) ? normalized : "";
}

function normalizeEmailList(value: unknown) {
  const values = Array.isArray(value) ? value : [];
  return Array.from(new Set(values.map((entry) => normalizeEmail(entry)).filter(Boolean))).sort();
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

async function writeJsonFile(path: string, payload: unknown) {
  await mkdir(dirname(path), { recursive: true });
  const tempPath = `${path}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(tempPath, JSON.stringify(payload), "utf8");
  await rename(tempPath, path);
}

async function fileExists(path: string) {
  try {
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
}

async function readUsers() {
  const users = await readJsonFile<StoredUser[]>(resolveStoragePath("users.json"), []);
  return users.map((user) => normalizeEmail(user.email)).filter(Boolean);
}

function normalizeVoiceAttachment(voice: StoredVoiceAttachment | null | undefined) {
  const allowedTypes: Record<string, string> = {
    "audio/mp4": "m4a",
    "audio/ogg": "ogg",
    "audio/ogg;codecs=opus": "ogg",
    "audio/webm": "webm",
    "audio/webm;codecs=opus": "webm",
    "video/webm": "webm",
    "video/webm;codecs=opus": "webm"
  };
  const token = normalizeUploadToken(voice?.token);
  const mime = String(voice?.mime || "").trim().toLowerCase();
  const ext = String(voice?.ext || "").trim().toLowerCase();
  const size = Math.max(0, Number(voice?.size || 0));
  const uploadedAt = Math.max(0, Number(voice?.uploaded_at || 0));
  const durationMs = Math.max(0, Number(voice?.duration_ms || 0));
  const readers = normalizeEmailList(voice?.readers);
  const recipientEmail = normalizeEmail(voice?.recipient_email);
  let recipientSeenAt = Math.max(0, Number(voice?.recipient_seen_at || 0));
  const recipientPlayedAt = Math.max(0, Number(voice?.recipient_played_at || 0));
  let deleteAfter = Math.max(0, Number(voice?.delete_after || 0));
  const expiresAt = Math.max(0, Number(voice?.expires_at || 0));

  if (
    token === ""
    || allowedTypes[mime] !== ext
    || size <= 0
    || size > VOICE_UPLOAD_MAX_BYTES
    || uploadedAt <= 0
    || durationMs <= 0
    || durationMs > VOICE_MAX_DURATION_MS
    || readers.length < 2
    || (recipientEmail !== "" && !readers.includes(recipientEmail))
    || (expiresAt > 0 && expiresAt <= uploadedAt)
  ) {
    return null;
  }

  if (recipientPlayedAt > 0 && recipientSeenAt === 0) {
    recipientSeenAt = uploadedAt;
  }
  if (deleteAfter > 0 && recipientPlayedAt === 0) {
    deleteAfter = 0;
  }

  return {
    deleteAfter,
    durationMs,
    expiresAt,
    ext,
    mime,
    readers,
    recipientEmail,
    recipientPlayedAt,
    recipientSeenAt,
    size,
    token,
    uploadedAt
  };
}

function markVoicePlayed(voice: StoredVoiceAttachment, readerEmail: string) {
  const normalizedVoice = normalizeVoiceAttachment(voice);
  if (!normalizedVoice || normalizedVoice.recipientEmail !== readerEmail) {
    return null;
  }

  const now = Math.floor(Date.now() / 1000);
  const recipientSeenAt = normalizedVoice.recipientSeenAt || now;
  const recipientPlayedAt = normalizedVoice.recipientPlayedAt || now;
  const deleteAfter = normalizedVoice.recipientPlayedAt === 0 && normalizedVoice.expiresAt <= 0
    ? now + VOICE_DELETE_AFTER_PLAY_SECONDS
    : normalizedVoice.deleteAfter;

  return {
    ...voice,
    delete_after: deleteAfter,
    recipient_played_at: recipientPlayedAt,
    recipient_seen_at: recipientSeenAt
  };
}

async function markVoicePlayedUnlocked(
  cookieHeader: string | undefined,
  body: Record<string, unknown>
): Promise<MigrationVoicePlayedResponse> {
  const myEmail = await resolveAuthenticatedUserEmail(cookieHeader);
  if (myEmail === "") {
    throw new Error("UNAUTHENTICATED");
  }
  if (!await verifyPhpCsrfToken(cookieHeader, body.csrf_token)) {
    throw new Error("CSRF");
  }

  const chatPair = decodeCid(String(body.cid || ""));
  const messageId = normalizeMessageId(body.message_id);
  if (!chatPair || !chatPair.includes(myEmail) || messageId === "") {
    throw new Error("REQUEST");
  }

  const messagePath = resolveStoragePath("messages", `${conversationStorageKey(chatPair[0], chatPair[1])}.json`);
  const users = await readUsers();
  if ((!users.includes(chatPair[0]) || !users.includes(chatPair[1])) && !(await fileExists(messagePath))) {
    throw new Error("CHAT");
  }

  const messages = await readJsonFile<StoredMessageRow[]>(messagePath, []);
  let deleteAfter = 0;
  let updated = false;
  const nextMessages = messages.map((message, index) => {
    if (resolveMessageId(message, index) !== messageId || !message.voice) {
      return message;
    }

    const nextVoice = markVoicePlayed(message.voice, myEmail);
    if (!nextVoice) {
      return message;
    }

    deleteAfter = Math.max(0, Number(nextVoice.delete_after || 0));
    updated = true;
    return {
      ...message,
      id: normalizeMessageId(message.id) || messageId,
      voice: nextVoice
    };
  });

  if (!updated) {
    throw new Error("VOICE");
  }

  await writeJsonFile(messagePath, nextMessages);
  return {
    deleteAfter,
    ok: true
  };
}

export async function markVoicePlayedFromStorage(
  cookieHeader: string | undefined,
  body: Record<string, unknown>
): Promise<MigrationVoicePlayedResponse> {
  return withStorageMutationLock(() => markVoicePlayedUnlocked(cookieHeader, body));
}
