import { createHash, randomBytes } from "node:crypto";
import { link, mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import { dirname, extname, basename } from "node:path";
import type { ParsedMultipartFile } from "./multipartFormData";
import { resolveStoragePath } from "./storagePaths";

const IMAGE_UPLOAD_MAX_BYTES = 20 * 1024 * 1024;
const VIDEO_UPLOAD_MAX_BYTES = 200 * 1024 * 1024;
const PDF_UPLOAD_MAX_BYTES = 20 * 1024 * 1024;
const AUDIO_UPLOAD_MAX_BYTES = 20 * 1024 * 1024;
const VOICE_UPLOAD_MAX_BYTES = 2 * 1024 * 1024;
const ELEVATED_MEDIA_UPLOAD_MULTIPLIER = 5;
const IMAGE_TTL_SECONDS = 24 * 60 * 60;
const VOICE_TTL_SECONDS = 24 * 60 * 60;
const EXTENDED_MEDIA_TTL_SECONDS = 3 * 24 * 60 * 60;
const VOICE_MAX_DURATION_SECONDS = 90;

export interface StoredMediaAttachment {
  token: string;
  mime: string;
  ext: string;
  size: number;
  name?: string;
  uploaded_at: number;
  expires_at: number;
  readers: string[];
  recipient_email?: string;
  recipient_seen_at?: number;
  recipient_played_at?: number;
  delete_after?: number;
  duration_ms?: number;
}

export interface StoredMessageAttachments {
  audio: StoredMediaAttachment | null;
  image: StoredMediaAttachment | null;
  pdf: StoredMediaAttachment | null;
  video: StoredMediaAttachment | null;
  voice: StoredMediaAttachment | null;
}

const allowedImageTypes: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/heic": "heic",
  "image/heif": "heif"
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

const allowedAudioTypes: Record<string, string> = {
  "audio/mpeg": "mp3",
  "audio/mp3": "mp3",
  "audio/mp4": "m4a",
  "audio/x-m4a": "m4a",
  "video/mp4": "m4a",
  "audio/aac": "m4a"
};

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

function normalizeEmail(value: unknown) {
  const normalized = String(value || "").trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(normalized) ? normalized : "";
}

function normalizeEmailList(value: unknown) {
  const values = Array.isArray(value) ? value : [];
  return Array.from(new Set(values.map((entry) => normalizeEmail(entry)).filter(Boolean))).sort();
}

function normalizeUploadToken(value: unknown) {
  const normalized = String(value || "").trim().toLowerCase();
  return /^[a-f0-9]{32}$/u.test(normalized) ? normalized : "";
}

function sanitizeOriginalName(value: unknown) {
  return basename(String(value || "").trim()).slice(0, 140);
}

function normalizeExtensionFromName(filename: string) {
  const extension = extname(filename).replace(/^\./u, "").toLowerCase();
  if (extension === "jpeg") {
    return "jpg";
  }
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

function detectImageMime(file: ParsedMultipartFile) {
  const content = file.content;
  if (content.length >= 3 && content[0] === 0xff && content[1] === 0xd8 && content[2] === 0xff) return "image/jpeg";
  if (content.length >= 8 && content.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (content.length >= 12 && content.subarray(0, 4).toString("ascii") === "RIFF" && content.subarray(8, 12).toString("ascii") === "WEBP") return "image/webp";
  if (content.length >= 6) {
    const header = content.subarray(0, 6).toString("ascii");
    if (header === "GIF87a" || header === "GIF89a") return "image/gif";
  }
  if (content.length >= 12 && content.subarray(4, 8).toString("ascii") === "ftyp") {
    const brand = content.subarray(8, 12).toString("ascii").toLowerCase();
    if (["heic", "heix", "hevc", "hevx"].includes(brand)) return "image/heic";
    if (["heif", "heim", "heis", "mif1", "msf1"].includes(brand)) return "image/heif";
  }
  return "";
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

async function pathExists(path: string) {
  try {
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
}

async function readVideoUploadAllowedEmails() {
  const entries = await readJsonFile<Array<string | { email?: string }>>(resolveStoragePath("video-upload-allowed-emails.json"), []);
  return normalizeEmailList(entries.map((entry) => typeof entry === "string" ? entry : entry.email));
}

async function globalVideoUploadEnabled() {
  const flags = await readJsonFile<{ global_video_upload_enabled?: boolean }>(resolveStoragePath("site-flags.json"), {});
  return !!flags.global_video_upload_enabled;
}

async function userHasElevatedMedia(email: string) {
  return (await readVideoUploadAllowedEmails()).includes(normalizeEmail(email));
}

async function canUserUploadVideo(email: string) {
  return await globalVideoUploadEnabled() || (await userHasElevatedMedia(email));
}

async function mediaTtlSeconds(email: string, isVoice: boolean) {
  if (await userHasElevatedMedia(email)) {
    return EXTENDED_MEDIA_TTL_SECONDS;
  }
  return isVoice ? VOICE_TTL_SECONDS : IMAGE_TTL_SECONDS;
}

async function maxImageUploadBytes(email: string) {
  return IMAGE_UPLOAD_MAX_BYTES * (await userHasElevatedMedia(email) ? ELEVATED_MEDIA_UPLOAD_MULTIPLIER : 1);
}

async function maxVideoUploadBytes(email: string) {
  return VIDEO_UPLOAD_MAX_BYTES * (await userHasElevatedMedia(email) ? ELEVATED_MEDIA_UPLOAD_MULTIPLIER : 1);
}

async function registerMediaExpiration(path: string, expiresAt: number) {
  const indexPath = resolveStoragePath("media-expirations.json");
  const entries = await readJsonFile<Record<string, number>>(indexPath, {});
  entries[path] = expiresAt;
  await writeJsonFile(indexPath, entries).catch(() => undefined);
}

function dedupKey(kind: "image" | "video", uploaderEmail: string, sourceHash: string, sourceSize: number) {
  const normalizedUploaderEmail = normalizeEmail(uploaderEmail);
  if (normalizedUploaderEmail === "" || !/^[a-f0-9]{64}$/u.test(sourceHash) || sourceSize <= 0) {
    return "";
  }
  return `${createHash("sha256").update(normalizedUploaderEmail).digest("hex")}:${kind}:${sourceHash}:${sourceSize}`;
}

function mediaPath(kind: "image" | "video", attachment: StoredMediaAttachment) {
  return resolveStoragePath(kind === "image" ? "uploads" : "videos", `${attachment.token}.${attachment.ext}`);
}

async function findReusableUploadedMedia(kind: "image" | "video", uploaderEmail: string, sourceHash: string, sourceSize: number) {
  const key = dedupKey(kind, uploaderEmail, sourceHash, sourceSize);
  if (key === "") {
    return null;
  }

  const index = await readJsonFile<Record<string, { record?: StoredMediaAttachment }>>(resolveStoragePath("media-dedup-index.json"), {});
  const record = index[key]?.record;
  const token = normalizeUploadToken(record?.token);
  if (!record || token === "" || Math.max(0, Number(record.expires_at || 0)) <= Math.floor(Date.now() / 1000)) {
    return null;
  }

  return await pathExists(mediaPath(kind, record)) ? record : null;
}

async function rememberReusableUploadedMedia(kind: "image" | "video", uploaderEmail: string, sourceHash: string, sourceSize: number, record: StoredMediaAttachment) {
  const key = dedupKey(kind, uploaderEmail, sourceHash, sourceSize);
  if (key === "") {
    return;
  }

  const indexPath = resolveStoragePath("media-dedup-index.json");
  const index = await readJsonFile<Record<string, unknown>>(indexPath, {});
  index[key] = {
    kind,
    record,
    updated_at: Math.floor(Date.now() / 1000)
  };
  await writeJsonFile(indexPath, index).catch(() => undefined);
}

async function cloneReusableUploadedMedia(kind: "image" | "video", existingRecord: StoredMediaAttachment, readers: string[], uploaderEmail: string) {
  const sourcePath = mediaPath(kind, existingRecord);
  if (!await pathExists(sourcePath)) {
    return null;
  }

  const uploadedAt = Math.floor(Date.now() / 1000);
  const expiresAt = uploadedAt + await mediaTtlSeconds(uploaderEmail, false);
  const token = randomBytes(16).toString("hex");
  const clonedRecord: StoredMediaAttachment = {
    token,
    mime: existingRecord.mime,
    ext: existingRecord.ext,
    size: existingRecord.size,
    uploaded_at: uploadedAt,
    expires_at: expiresAt,
    readers
  };
  const targetPath = mediaPath(kind, clonedRecord);
  await mkdir(dirname(targetPath), { recursive: true });
  try {
    await link(sourcePath, targetPath);
  } catch {
    return null;
  }
  await registerMediaExpiration(targetPath, expiresAt);
  return clonedRecord;
}

async function storeFile(path: string, content: Buffer) {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, content, { flag: "wx", mode: 0o600 });
}

async function storeImageOrVideoFile(
  kind: "image" | "video",
  file: ParsedMultipartFile | undefined,
  readers: string[],
  uploaderEmail: string
) {
  if (!file) {
    return null;
  }

  if (file.content.length <= 0) {
    throw new Error(kind === "image" ? "حجم تصویر معتبر نیست." : "حجم ویدیو معتبر نیست.");
  }

  const maxBytes = kind === "image" ? await maxImageUploadBytes(uploaderEmail) : await maxVideoUploadBytes(uploaderEmail);
  if (file.content.length > maxBytes) {
    throw new Error(kind === "image" ? "حجم تصویر بیشتر از حد مجاز است." : "حجم ویدیو بیشتر از حد مجاز است.");
  }

  if (kind === "video" && !await canUserUploadVideo(uploaderEmail)) {
    throw new Error("VIDEO_DENIED");
  }

  const allowedTypes = kind === "image" ? allowedImageTypes : allowedVideoTypes;
  const mime = kind === "image" ? detectImageMime(file) : resolveMimeFromUpload(file, allowedTypes);
  if (mime === "") {
    throw new Error(kind === "image" ? "فرمت تصویر پشتیبانی نمی‌شود." : "فرمت ویدیو پشتیبانی نمی‌شود.");
  }

  const sourceHash = createHash("sha256").update(file.content).digest("hex");
  const reusableRecord = await findReusableUploadedMedia(kind, uploaderEmail, sourceHash, file.content.length);
  if (reusableRecord) {
    const clonedRecord = await cloneReusableUploadedMedia(kind, reusableRecord, readers, uploaderEmail);
    if (clonedRecord) {
      await rememberReusableUploadedMedia(kind, uploaderEmail, sourceHash, file.content.length, clonedRecord);
      return clonedRecord;
    }
  }

  const uploadedAt = Math.floor(Date.now() / 1000);
  const expiresAt = uploadedAt + await mediaTtlSeconds(uploaderEmail, false);
  const token = randomBytes(16).toString("hex");
  const ext = allowedTypes[mime];
  const record: StoredMediaAttachment = {
    token,
    mime,
    ext,
    size: file.content.length,
    uploaded_at: uploadedAt,
    expires_at: expiresAt,
    readers
  };
  const path = mediaPath(kind, record);
  await storeFile(path, file.content);
  await registerMediaExpiration(path, expiresAt);
  await rememberReusableUploadedMedia(kind, uploaderEmail, sourceHash, file.content.length, record);
  return record;
}

async function storePdfFile(file: ParsedMultipartFile | undefined, readers: string[], uploaderEmail: string) {
  if (!file) {
    return null;
  }
  if (file.content.length <= 0 || file.content.length > PDF_UPLOAD_MAX_BYTES) {
    throw new Error("حجم فایل PDF بیشتر از حد مجاز است.");
  }
  if (file.content.subarray(0, 4).toString("latin1") !== "%PDF") {
    throw new Error("فرمت فایل پشتیبانی نمی‌شود. فقط فایل PDF مجاز است.");
  }

  const uploadedAt = Math.floor(Date.now() / 1000);
  const expiresAt = uploadedAt + await mediaTtlSeconds(uploaderEmail, false);
  const token = randomBytes(16).toString("hex");
  const path = resolveStoragePath("pdfs", `${token}.pdf`);
  await storeFile(path, file.content);
  await registerMediaExpiration(path, expiresAt);
  return {
    token,
    mime: "application/pdf",
    ext: "pdf",
    size: file.content.length,
    name: sanitizeOriginalName(file.filename),
    uploaded_at: uploadedAt,
    expires_at: expiresAt,
    readers
  };
}

async function storeAudioFile(file: ParsedMultipartFile | undefined, readers: string[], uploaderEmail: string) {
  if (!file) {
    return null;
  }
  if (file.content.length <= 0 || file.content.length > AUDIO_UPLOAD_MAX_BYTES) {
    throw new Error("حجم فایل صوتی بیشتر از حد مجاز است.");
  }

  const mime = resolveMimeFromUpload(file, allowedAudioTypes);
  if (mime === "") {
    throw new Error("فرمت فایل پشتیبانی نمی‌شود. فقط فایل‌های MP3 و M4A مجاز هستند.");
  }

  const uploadedAt = Math.floor(Date.now() / 1000);
  const expiresAt = uploadedAt + await mediaTtlSeconds(uploaderEmail, false);
  const token = randomBytes(16).toString("hex");
  const ext = allowedAudioTypes[mime];
  const path = resolveStoragePath("audios", `${token}.${ext}`);
  await storeFile(path, file.content);
  await registerMediaExpiration(path, expiresAt);
  return {
    token,
    mime,
    ext,
    size: file.content.length,
    name: sanitizeOriginalName(file.filename),
    uploaded_at: uploadedAt,
    expires_at: expiresAt,
    readers
  };
}

async function storeVoiceFile(
  file: ParsedMultipartFile | undefined,
  readers: string[],
  recipientEmail: string,
  durationMs: number,
  uploaderEmail: string
) {
  if (!file) {
    return null;
  }
  if (file.content.length <= 0 || file.content.length > VOICE_UPLOAD_MAX_BYTES) {
    throw new Error("حجم پیام صوتی بیشتر از حد مجاز است.");
  }
  if (durationMs <= 0 || durationMs > VOICE_MAX_DURATION_SECONDS * 1000) {
    throw new Error("مدت پیام صوتی معتبر نیست.");
  }

  const mime = resolveMimeFromUpload(file, allowedVoiceTypes);
  if (mime === "") {
    throw new Error("فرمت پیام صوتی پشتیبانی نمی‌شود.");
  }

  const uploadedAt = Math.floor(Date.now() / 1000);
  const expiresAt = uploadedAt + await mediaTtlSeconds(uploaderEmail, true);
  const token = randomBytes(16).toString("hex");
  const ext = allowedVoiceTypes[mime];
  const path = resolveStoragePath("voices", `${token}.${ext}`);
  await storeFile(path, file.content);
  await registerMediaExpiration(path, expiresAt);
  return {
    token,
    mime,
    ext,
    size: file.content.length,
    uploaded_at: uploadedAt,
    duration_ms: durationMs,
    readers,
    recipient_email: recipientEmail,
    recipient_seen_at: 0,
    recipient_played_at: 0,
    delete_after: 0,
    expires_at: expiresAt
  };
}

export async function storeUploadedMessageAttachments(
  files: Record<string, ParsedMultipartFile>,
  readersInput: string[],
  uploaderEmail: string,
  recipientEmail: string,
  voiceDurationMs: number
): Promise<StoredMessageAttachments> {
  const readers = normalizeEmailList(readersInput);
  return {
    audio: await storeAudioFile(files.audio, readers, uploaderEmail),
    image: await storeImageOrVideoFile("image", files.image, readers, uploaderEmail),
    pdf: await storePdfFile(files.pdf, readers, uploaderEmail),
    video: await storeImageOrVideoFile("video", files.video, readers, uploaderEmail),
    voice: await storeVoiceFile(files.voice, readers, normalizeEmail(recipientEmail), Math.max(0, Math.round(voiceDurationMs)), uploaderEmail)
  };
}
