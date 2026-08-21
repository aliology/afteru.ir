import { randomBytes } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { migrationApiRoutes } from "@afteru/shared";
import type { FastifyReply, FastifyRequest } from "fastify";
import type { MigrationCallMediaChunksResponse } from "@afteru/shared";
import type { ParsedMultipartFile } from "./multipartFormData";
import { parseMultipartFormDataRequest, type ParsedMultipartFormData } from "./multipartFormData";
import { resolveAuthenticatedUserEmail, verifyPhpCsrfToken } from "./phpSession";
import { withStorageMutationLock } from "./storageMutationLock";
import { resolveStoragePath } from "./storagePaths";

type CallMediaKind = "audio" | "video";

interface StoredUser {
  email?: string;
}

interface StoredCallState {
  session_id?: string;
  participants?: string[];
  status?: string;
  media_mode?: string;
}

interface StoredCallMediaChunk {
  id?: string;
  seq?: number;
  from?: string;
  mime?: string;
  ext?: string;
  size?: number;
  duration_ms?: number;
  created_at?: number;
}

interface StoredCallMediaManifest {
  next_seq?: number;
  chunks?: StoredCallMediaChunk[];
}

const CALL_AUDIO_MAX_BYTES = 1572864;
const CALL_AUDIO_MAX_DURATION_SECONDS = 20;
const CALL_AUDIO_TTL_SECONDS = 1800;
const CALL_VIDEO_MAX_BYTES = 3145728;
const CALL_VIDEO_MAX_DURATION_SECONDS = 4;
const CALL_VIDEO_TTL_SECONDS = 1800;

const allowedVoiceTypes: Record<string, string> = {
  "audio/webm": "webm",
  "video/webm": "webm",
  "audio/ogg": "ogg",
  "application/ogg": "ogg",
  "audio/mp4": "m4a",
  "video/mp4": "m4a",
  "audio/x-m4a": "m4a",
  "audio/aac": "aac",
  "audio/mpeg": "mp3",
  "audio/mp3": "mp3"
};

const allowedVideoTypes: Record<string, string> = {
  "video/mp4": "mp4",
  "video/x-m4v": "m4v",
  "video/webm": "webm",
  "video/ogg": "ogv",
  "application/ogg": "ogv",
  "video/quicktime": "mov",
  "video/3gpp": "3gp",
  "video/3gpp2": "3g2",
  "video/x-matroska": "mkv",
  "video/x-msvideo": "avi",
  "video/x-ms-wmv": "wmv",
  "video/mpeg": "mpeg",
  "video/mp2t": "ts"
};

function normalizeEmail(value: unknown) {
  const normalized = String(value || "").trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(normalized) ? normalized : "";
}

function normalizeEmailList(value: unknown) {
  const values = Array.isArray(value) ? value : [];
  return Array.from(new Set(values.map((entry) => normalizeEmail(entry)).filter(Boolean))).sort();
}

function normalizeCallSessionId(value: unknown) {
  const normalized = String(value || "").trim().toLowerCase();
  return /^[a-f0-9]{32}$/u.test(normalized) ? normalized : "";
}

function normalizeCallChunkId(value: unknown) {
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

function normalizeExtensionFromName(filename: string) {
  const extension = filename.split(".").pop()?.trim().toLowerCase() || "";
  if (extension === "mpg") {
    return "mpeg";
  }
  if (extension === "m2ts") {
    return "ts";
  }
  return extension;
}

function resolveMimeFromUpload(file: ParsedMultipartFile, allowedTypes: Record<string, string>) {
  const contentType = file.contentType.trim().toLowerCase();
  if (allowedTypes[contentType]) {
    return contentType;
  }

  const extension = normalizeExtensionFromName(file.filename);
  const found = Object.entries(allowedTypes).find(([, allowedExtension]) => allowedExtension === extension);
  return found?.[0] || "";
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

async function readUsers() {
  return normalizeEmailList((await readJsonFile<StoredUser[]>(resolveStoragePath("users.json"), [])).map((user) => user.email));
}

async function directChatIsAccessible(chatPair: [string, string]) {
  const users = await readUsers();
  return users.includes(chatPair[0]) && users.includes(chatPair[1]);
}

function callStoragePath(chatPair: [string, string]) {
  return resolveStoragePath("calls", `${conversationStorageKey(chatPair[0], chatPair[1])}.json`);
}

function callDirectory(kind: CallMediaKind, sessionId: string) {
  return resolveStoragePath(kind === "audio" ? "call-audio" : "call-video", sessionId);
}

function callManifestPath(kind: CallMediaKind, sessionId: string) {
  return resolveStoragePath(kind === "audio" ? "call-audio" : "call-video", sessionId, "manifest.json");
}

function callChunkPath(kind: CallMediaKind, sessionId: string, chunk: StoredCallMediaChunk) {
  const chunkId = normalizeCallChunkId(chunk.id);
  const ext = String(chunk.ext || "").trim().toLowerCase();
  if (chunkId === "" || ext === "") {
    return "";
  }
  return resolveStoragePath(kind === "audio" ? "call-audio" : "call-video", sessionId, `${chunkId}.${ext}`);
}

async function resolveCallMediaRequest(myEmail: string, body: Record<string, unknown>) {
  const chatPair = decodeCid(String(body.cid || ""));
  const sessionId = normalizeCallSessionId(body.session_id);
  if (!chatPair || !chatPair.includes(myEmail) || sessionId === "") {
    throw new Error("REQUEST");
  }
  if (!await directChatIsAccessible(chatPair)) {
    throw new Error("CHAT");
  }
  return {
    chatPair,
    sessionId
  };
}

async function readActiveCallState(chatPair: [string, string], sessionId: string, kind: CallMediaKind) {
  const callState = await readJsonFile<StoredCallState | null>(callStoragePath(chatPair), null);
  const participants = normalizeEmailList(callState?.participants);
  if (
    !callState
    || normalizeCallSessionId(callState.session_id) !== sessionId
    || participants.length !== 2
    || String(callState.status || "").trim().toLowerCase() !== "active"
    || String(callState.media_mode || "voice_relay").trim().toLowerCase() !== (kind === "audio" ? "voice_relay" : "video_relay")
  ) {
    throw new Error("STATE");
  }
  return {
    participants
  };
}

async function readCallStateForReader(chatPair: [string, string], sessionId: string, readerEmail: string, kind: CallMediaKind) {
  const callState = await readJsonFile<StoredCallState | null>(callStoragePath(chatPair), null);
  const participants = normalizeEmailList(callState?.participants);
  if (
    !callState
    || normalizeCallSessionId(callState.session_id) !== sessionId
    || !participants.includes(readerEmail)
    || String(callState.media_mode || "voice_relay").trim().toLowerCase() !== (kind === "audio" ? "voice_relay" : "video_relay")
  ) {
    throw new Error("DENIED");
  }
}

function normalizeStoredChunk(value: unknown) {
  const record = value && typeof value === "object" ? value as StoredCallMediaChunk : null;
  const id = normalizeCallChunkId(record?.id);
  const seq = Math.max(0, Number(record?.seq || 0));
  const from = normalizeEmail(record?.from);
  const mime = String(record?.mime || "").trim().toLowerCase();
  const ext = String(record?.ext || "").trim().toLowerCase();
  const size = Math.max(0, Number(record?.size || 0));
  const durationMs = Math.max(0, Number(record?.duration_ms || 0));
  const createdAt = Math.max(0, Number(record?.created_at || 0));
  if (id === "" || seq <= 0 || from === "" || mime === "" || ext === "" || size <= 0 || durationMs <= 0 || createdAt <= 0) {
    return null;
  }
  return {
    id,
    seq,
    from,
    mime,
    ext,
    size,
    duration_ms: durationMs,
    created_at: createdAt
  };
}

function streamRouteForKind(kind: CallMediaKind) {
  return kind === "audio" ? migrationApiRoutes.callAudioStream : migrationApiRoutes.callVideoStream;
}

function buildStreamUrl(kind: CallMediaKind, cid: string, sessionId: string, chunkId: string) {
  const searchParams = new URLSearchParams({
    cid,
    chunk_id: chunkId,
    session_id: sessionId
  });
  return `${streamRouteForKind(kind)}?${searchParams.toString()}`;
}

async function writeCallChunk(kind: CallMediaKind, sessionId: string, senderEmail: string, file: ParsedMultipartFile, durationMs: number) {
  const maxBytes = kind === "audio" ? CALL_AUDIO_MAX_BYTES : CALL_VIDEO_MAX_BYTES;
  const maxDurationMs = (kind === "audio" ? CALL_AUDIO_MAX_DURATION_SECONDS : CALL_VIDEO_MAX_DURATION_SECONDS) * 1000;
  const allowedTypes = kind === "audio" ? allowedVoiceTypes : allowedVideoTypes;
  if (file.content.length <= 0 || file.content.length > maxBytes) {
    throw new Error(kind === "audio" ? "حجم صدای تماس بیشتر از حد مجاز است." : "حجم ویدیوی تماس بیشتر از حد مجاز است.");
  }
  if (durationMs <= 0 || durationMs > maxDurationMs) {
    throw new Error(kind === "audio" ? "مدت صدای تماس معتبر نیست." : "مدت ویدیوی تماس معتبر نیست.");
  }

  const mime = resolveMimeFromUpload(file, allowedTypes);
  if (mime === "") {
    throw new Error(kind === "audio" ? "فرمت صدای تماس پشتیبانی نمی‌شود." : "فرمت ویدیوی تماس پشتیبانی نمی‌شود.");
  }

  const directory = callDirectory(kind, sessionId);
  await mkdir(directory, { recursive: true });
  const chunkId = randomBytes(16).toString("hex");
  const ext = allowedTypes[mime];
  const path = resolveStoragePath(kind === "audio" ? "call-audio" : "call-video", sessionId, `${chunkId}.${ext}`);
  await writeFile(path, file.content, { flag: "wx", mode: 0o600 });

  const manifestPath = callManifestPath(kind, sessionId);
  const manifest = await readJsonFile<StoredCallMediaManifest>(manifestPath, { next_seq: 1, chunks: [] });
  const nextSeq = Math.max(1, Number(manifest.next_seq || 1));
  const createdAt = Math.floor(Date.now() / 1000);
  const ttlSeconds = kind === "audio" ? CALL_AUDIO_TTL_SECONDS : CALL_VIDEO_TTL_SECONDS;
  const chunk: StoredCallMediaChunk = {
    id: chunkId,
    seq: nextSeq,
    from: senderEmail,
    mime,
    ext,
    size: file.content.length,
    duration_ms: durationMs,
    created_at: createdAt
  };
  const chunks = Array.isArray(manifest.chunks) ? manifest.chunks : [];
  await writeJsonFile(manifestPath, {
    next_seq: nextSeq + 1,
    chunks: [...chunks, chunk].filter((entry) => {
      const storedChunk = normalizeStoredChunk(entry);
      return storedChunk && createdAt - storedChunk.created_at <= ttlSeconds;
    })
  });

  return chunk;
}

async function pushCallMediaChunkUnlocked(cookieHeader: string | undefined, parsedForm: ParsedMultipartFormData) {
  const action = String(parsedForm.fields.action || "").trim();
  const kind: CallMediaKind = action === "call_video_push" ? "video" : "audio";
  if (action !== "call_audio_push" && action !== "call_video_push") {
    throw new Error("REQUEST");
  }
  const myEmail = await resolveAuthenticatedUserEmail(cookieHeader);
  if (myEmail === "") {
    throw new Error("UNAUTHENTICATED");
  }
  if (!await verifyPhpCsrfToken(cookieHeader, parsedForm.fields.csrf_token)) {
    throw new Error("CSRF");
  }

  const { chatPair, sessionId } = await resolveCallMediaRequest(myEmail, parsedForm.fields);
  await readActiveCallState(chatPair, sessionId, kind);
  const file = kind === "audio" ? parsedForm.files.voice : parsedForm.files.video;
  if (!file) {
    throw new Error(kind === "audio" ? "VOICE" : "VIDEO");
  }

  const chunk = await writeCallChunk(
    kind,
    sessionId,
    myEmail,
    file,
    Math.max(0, Number(parsedForm.fields[kind === "audio" ? "voice_duration_ms" : "video_duration_ms"] || 0))
  );
  return {
    ok: true,
    chunk: {
      id: chunk.id,
      seq: chunk.seq
    }
  };
}

export async function pushCallMediaChunkFromStorage(request: FastifyRequest) {
  const parsedForm = await parseMultipartFormDataRequest(request);
  return pushParsedCallMediaChunkFromStorage(request.headers.cookie, parsedForm);
}

export async function pushParsedCallMediaChunkFromStorage(
  cookieHeader: string | undefined,
  parsedForm: ParsedMultipartFormData
) {
  return withStorageMutationLock(() => pushCallMediaChunkUnlocked(cookieHeader, parsedForm));
}

export async function buildCallMediaChunksResponse(
  cookieHeader: string | undefined,
  query: Record<string, unknown>,
  kind: CallMediaKind
): Promise<MigrationCallMediaChunksResponse> {
  const myEmail = await resolveAuthenticatedUserEmail(cookieHeader);
  if (myEmail === "") {
    throw new Error("UNAUTHENTICATED");
  }

  const { chatPair, sessionId } = await resolveCallMediaRequest(myEmail, query);
  await readCallStateForReader(chatPair, sessionId, myEmail, kind);
  const afterSeq = Math.max(0, Number(query.after_seq || 0));
  const cid = String(query.cid || "").trim();
  const now = Math.floor(Date.now() / 1000);
  const ttlSeconds = kind === "audio" ? CALL_AUDIO_TTL_SECONDS : CALL_VIDEO_TTL_SECONDS;
  const manifest = await readJsonFile<StoredCallMediaManifest>(callManifestPath(kind, sessionId), { chunks: [] });
  const chunks = (Array.isArray(manifest.chunks) ? manifest.chunks : [])
    .map(normalizeStoredChunk)
    .filter((chunk): chunk is NonNullable<ReturnType<typeof normalizeStoredChunk>> => !!chunk)
    .filter((chunk) => (
      chunk.seq > afterSeq
      && chunk.from !== myEmail
      && now - chunk.created_at <= ttlSeconds
    ))
    .sort((left, right) => left.seq - right.seq)
    .map((chunk) => ({
      id: chunk.id,
      seq: chunk.seq,
      from: chunk.from,
      mime: chunk.mime,
      durationMs: Math.max(0, Number(chunk.duration_ms || 0)),
      streamUrl: buildStreamUrl(kind, cid, sessionId, chunk.id)
    }));

  return {
    chunks
  };
}

export async function streamCallMediaChunkFromStorage(
  cookieHeader: string | undefined,
  query: Record<string, unknown>,
  kind: CallMediaKind,
  reply: FastifyReply
) {
  const myEmail = await resolveAuthenticatedUserEmail(cookieHeader);
  if (myEmail === "") {
    throw new Error("UNAUTHENTICATED");
  }

  const { chatPair, sessionId } = await resolveCallMediaRequest(myEmail, query);
  await readCallStateForReader(chatPair, sessionId, myEmail, kind);
  const chunkId = normalizeCallChunkId(query.chunk_id);
  if (chunkId === "") {
    throw new Error("REQUEST");
  }

  const manifest = await readJsonFile<StoredCallMediaManifest>(callManifestPath(kind, sessionId), { chunks: [] });
  const chunk = (Array.isArray(manifest.chunks) ? manifest.chunks : [])
    .map(normalizeStoredChunk)
    .find((entry) => entry?.id === chunkId);
  if (!chunk) {
    throw new Error(kind === "audio" ? "VOICE" : "VIDEO");
  }

  const path = callChunkPath(kind, sessionId, chunk);
  if (path === "") {
    throw new Error(kind === "audio" ? "VOICE" : "VIDEO");
  }

  const fileStat = await stat(path);
  if (fileStat.size <= 0) {
    throw new Error(kind === "audio" ? "VOICE" : "VIDEO");
  }

  return reply
    .header("cache-control", "private, no-store, max-age=0")
    .header("content-disposition", "inline")
    .header("content-length", String(fileStat.size))
    .header("content-type", chunk.mime)
    .header("cross-origin-resource-policy", "same-origin")
    .header("x-content-type-options", "nosniff")
    .send(createReadStream(path));
}
