import { createDecipheriv, createHash } from "node:crypto";
import { mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type {
  ChatReactionSummaryItem,
  MessageVersion,
  MigrationChatFetchResponse,
  MigrationChatMessageRow,
  MigrationCurrentCall,
  MigrationRtcDescription
} from "@afteru/shared";
import { resolveAuthenticatedUserEmail } from "./phpSession";
import { withStorageMutationLock } from "./storageMutationLock";
import { resolveStoragePath } from "./storagePaths";

interface StoredUser {
  email?: string;
}

interface StoredGroup {
  id?: string;
  name?: string;
  members?: string[];
  updated_at?: number;
}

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

export interface StoredMessageRow {
  id?: string;
  from?: string;
  time?: number;
  msg?: string;
  version?: string;
  ciphertext?: string;
  iv?: string;
  keys?: Record<string, string>;
  image?: StoredAttachment | null;
  video?: StoredAttachment | null;
  voice?: StoredAttachment | null;
  pdf?: StoredAttachment | null;
  audio?: StoredAttachment | null;
  reply_to_id?: string;
  reactions?: Record<string, string> | Array<{ email?: string; emoji?: string }>;
  reaction_updated_at?: number;
  reaction_updated_by?: string;
}

interface ThreadVisibilityState {
  clearBefore: number;
  hiddenIds: Set<string>;
}

interface StoredCallDescription {
  type?: string;
  sdp?: string;
}

interface StoredCallState {
  session_id?: string;
  participants?: string[];
  initiator?: string;
  recipient?: string;
  status?: string;
  media_mode?: string;
  offer?: StoredCallDescription | null;
  answer?: StoredCallDescription | null;
  created_at?: number;
  updated_at?: number;
  answered_at?: number;
  ended_at?: number;
  ended_by?: string;
  end_reason?: string;
}

function normalizeEmail(value: unknown) {
  const normalized = String(value || "").trim().toLowerCase();
  if (normalized === "" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(normalized)) {
    return "";
  }

  return normalized;
}

function normalizeEmailList(value: unknown) {
  const values = Array.isArray(value) ? value : [];
  return Array.from(new Set(values.map((entry) => normalizeEmail(entry)).filter(Boolean))).sort();
}

function normalizeName(value: unknown) {
  return String(value || "").trim().replace(/\s+/gu, " ");
}

function emailLocalPart(email: string) {
  return email.includes("@") ? email.slice(0, email.indexOf("@")) : email;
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

function conversationStorageKey(userOne: string, userTwo: string) {
  return [normalizeEmail(userOne), normalizeEmail(userTwo)]
    .filter(Boolean)
    .sort()
    .join("")
    .replace(/[^a-z0-9]/gu, "");
}

function directThreadReadKey(userOne: string, userTwo: string) {
  return [normalizeEmail(userOne), normalizeEmail(userTwo)].filter(Boolean).sort().join("|");
}

function groupThreadReadKey(groupId: string) {
  return groupId === "" ? "" : `group:${groupId}`;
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

function buildCid(userOne: string, userTwo: string) {
  const pair = [normalizeEmail(userOne), normalizeEmail(userTwo)].filter(Boolean).sort();
  return Buffer.from(`${pair[0]}|${pair[1]}`, "utf8").toString("base64");
}

function messageCursorTime(message: StoredMessageRow) {
  return Math.max(0, Number(message.reaction_updated_at || 0), Number(message.time || 0));
}

function normalizeVisibilityState(payload: unknown): ThreadVisibilityState {
  const record = payload && typeof payload === "object" ? (payload as Record<string, unknown>) : {};
  const clearBefore = Math.max(0, Number(record.clear_before || 0));
  const hiddenIds = new Set(
    Array.isArray(record.hidden_ids)
      ? record.hidden_ids.map((value) => normalizeMessageId(value)).filter(Boolean)
      : []
  );

  return {
    clearBefore,
    hiddenIds
  };
}

function isMessageVisible(visibility: ThreadVisibilityState, messageId: string, messageTime: number) {
  if (messageId !== "" && visibility.hiddenIds.has(messageId)) {
    return false;
  }

  return !(visibility.clearBefore > 0 && messageTime > 0 && messageTime <= visibility.clearBefore);
}

function isValidBase64(value: unknown, maxLength: number) {
  const normalized = String(value || "").trim();
  if (normalized === "" || normalized.length > maxLength || normalized.length % 4 !== 0) {
    return false;
  }

  try {
    return Buffer.from(normalized, "base64").toString("base64") === normalized.replace(/\s+/gu, "");
  } catch {
    return false;
  }
}

function normalizeMessageVersion(value: unknown): MessageVersion | "" {
  const normalized = String(value || "").trim().toLowerCase();
  return normalized === "server-v1" || normalized === "e2ee-v1" ? normalized : "";
}

function normalizeReactionEmoji(value: unknown) {
  const normalized = String(value || "").trim().replace(/\s+/gu, "");
  return normalized === "" || Array.from(normalized).length > 8 ? "" : normalized;
}

function normalizeMessageReactions(
  reactions: StoredMessageRow["reactions"]
): Record<string, string> {
  if (!reactions || typeof reactions !== "object") {
    return {};
  }

  const normalized: Record<string, string> = {};
  if (Array.isArray(reactions)) {
    reactions.forEach((entry) => {
      const email = normalizeEmail(entry?.email);
      const emoji = normalizeReactionEmoji(entry?.emoji);
      if (email !== "" && emoji !== "") {
        normalized[email] = emoji;
      }
    });
  } else {
    Object.entries(reactions).forEach(([email, emoji]) => {
      const normalizedEmail = normalizeEmail(email);
      const normalizedEmoji = normalizeReactionEmoji(emoji);
      if (normalizedEmail !== "" && normalizedEmoji !== "") {
        normalized[normalizedEmail] = normalizedEmoji;
      }
    });
  }

  return Object.fromEntries(Object.entries(normalized).sort(([left], [right]) => left.localeCompare(right)));
}

function buildReactionSummary(
  message: StoredMessageRow,
  readerEmail: string,
  userLabelMap: ReadonlyMap<string, string>
) {
  const reactions = normalizeMessageReactions(message.reactions);
  const counts = new Map<string, (ChatReactionSummaryItem & { userSet: Set<string> })>();
  let ownReaction = "";

  Object.entries(reactions).forEach(([email, emoji]) => {
    const current = counts.get(emoji) || {
      emoji,
      count: 0,
      reacted: false,
      userSet: new Set<string>(),
      users: []
    };
    current.count += 1;
    if (email === readerEmail) {
      current.reacted = true;
      ownReaction = emoji;
    }
    current.userSet.add(email === readerEmail ? "شما" : (userLabelMap.get(email) || emailLocalPart(email)));
    counts.set(emoji, current);
  });

  return {
    items: Array.from(counts.values()).map((item) => ({
      count: item.count,
      emoji: item.emoji,
      reacted: item.reacted,
      users: Array.from(item.userSet)
    })).sort((left, right) => {
      if (left.reacted !== right.reacted) {
        return Number(right.reacted) - Number(left.reacted);
      }
      if (left.count !== right.count) {
        return right.count - left.count;
      }
      return left.emoji.localeCompare(right.emoji);
    }),
    ownReaction
  };
}

function messageParticipants(message: StoredMessageRow) {
  const participants = new Set<string>();
  const from = normalizeEmail(message.from);
  if (from !== "") {
    participants.add(from);
  }

  Object.keys(message.keys || {}).forEach((email) => {
    const normalized = normalizeEmail(email);
    if (normalized !== "") {
      participants.add(normalized);
    }
  });

  [message.image, message.video, message.voice, message.pdf, message.audio].forEach((attachment) => {
    normalizeEmailList(attachment?.readers).forEach((email) => {
      participants.add(email);
    });
    const recipientEmail = normalizeEmail(attachment?.recipient_email);
    if (recipientEmail !== "") {
      participants.add(recipientEmail);
    }
  });

  return Array.from(participants);
}

function createFallbackMessageId(message: StoredMessageRow, index: number) {
  return createHash("sha256").update(JSON.stringify({
    ciphertext: String(message.ciphertext || ""),
    from: normalizeEmail(message.from),
    index,
    msg: String(message.msg || ""),
    time: Math.max(0, Number(message.time || 0)),
    version: String(message.version || "")
  })).digest("hex").slice(0, 32);
}

function resolveMessageId(message: StoredMessageRow, index: number) {
  return normalizeMessageId(message.id) || createFallbackMessageId(message, index);
}

async function readJsonFile<T>(path: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await readFile(path, "utf8")) as T;
  } catch {
    return fallback;
  }
}

async function pathExists(path: string) {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

async function writeJsonFile(path: string, payload: unknown) {
  await mkdir(dirname(path), { recursive: true });
  const tempPath = `${path}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(tempPath, JSON.stringify(payload), "utf8");
  await rename(tempPath, path);
}

async function readUsers() {
  const users = await readJsonFile<StoredUser[]>(resolveStoragePath("users.json"), []);
  return users.map((user) => normalizeEmail(user.email)).filter(Boolean);
}

async function readUserLabelMap() {
  const users = await readJsonFile<Array<StoredUser & { name?: string }>>(resolveStoragePath("users.json"), []);
  return new Map(
    users
      .map((user) => {
        const email = normalizeEmail(user.email);
        return email === ""
          ? null
          : ([email, normalizeName(user.name) || emailLocalPart(email)] as const);
      })
      .filter((entry): entry is readonly [string, string] => entry !== null)
  );
}

async function readGroups() {
  return readJsonFile<StoredGroup[]>(resolveStoragePath("groups.json"), []);
}

async function readVisibilityMap(myEmail: string) {
  return readJsonFile<Record<string, unknown>>(
    resolveStoragePath("visibility", `${createHash("md5").update(myEmail).digest("hex")}.json`),
    {}
  );
}

async function readReadMap(myEmail: string) {
  return readJsonFile<Record<string, number>>(
    resolveStoragePath("read", `${createHash("md5").update(myEmail).digest("hex")}.json`),
    {}
  );
}

async function readThreadMessages(path: string) {
  const rows = await readJsonFile<StoredMessageRow[]>(path, []);
  return Array.isArray(rows) ? rows.filter((row) => row && typeof row === "object") : [];
}

async function readEncryptionKey() {
  const configuredKey = String(process.env.CHAT_ENCRYPTION_KEY || "").trim();
  if (configuredKey !== "") {
    return createHash("sha256").update(configuredKey).digest();
  }

  const configuredKeyFile = String(process.env.CHAT_ENCRYPTION_KEY_FILE || "").trim();
  if (configuredKeyFile !== "") {
    try {
      const storedKey = String(await readFile(configuredKeyFile, "utf8")).trim();
      if (storedKey !== "") {
        return createHash("sha256").update(storedKey).digest();
      }
    } catch {
    }
  }

  try {
    const storedKey = String(await readFile(resolveStoragePath("server_fallback.key"), "utf8")).trim();
    if (storedKey !== "") {
      return createHash("sha256").update(storedKey).digest();
    }
  } catch {
  }

  return createHash("sha256").update("fallback").digest();
}

function decryptLegacyMessageValue(encoded: string, binaryKey: Buffer) {
  if (encoded.startsWith("v2:")) {
    const payload = Buffer.from(encoded.slice(3), "base64");
    if (payload.length < 29) {
      return null;
    }

    const iv = payload.subarray(0, 12);
    const tag = payload.subarray(12, 28);
    const ciphertext = payload.subarray(28);
    const decipher = createDecipheriv("aes-256-gcm", binaryKey, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
  }

  const payload = Buffer.from(encoded, "base64");
  if (payload.length < 17) {
    return null;
  }

  const iv = payload.subarray(0, 16);
  const ciphertext = payload.subarray(16);
  const decipher = createDecipheriv("aes-256-cbc", binaryKey, iv);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
}

function normalizeRtcDescription(value: unknown, expectedType: "offer" | "answer"): MigrationRtcDescription | null {
  const record = value && typeof value === "object" ? (value as Record<string, unknown>) : null;
  const type = String(record?.type || "").trim().toLowerCase();
  let sdp = String(record?.sdp || "");

  if (type !== expectedType || sdp.trim() === "" || sdp.length > 120000) {
    return null;
  }

  sdp = sdp.replace(/\r\n|\r|\n/gu, "\r\n");
  if (!sdp.endsWith("\r\n")) {
    sdp += "\r\n";
  }

  return {
    type: expectedType,
    sdp
  };
}

function normalizeCurrentCall(state: unknown, chatPair: [string, string]): MigrationCurrentCall | null {
  const record = state && typeof state === "object" ? (state as StoredCallState) : null;
  if (!record) {
    return null;
  }

  const participants = normalizeEmailList(record.participants);
  if (participants.length !== 2 || participants[0] !== chatPair[0] || participants[1] !== chatPair[1]) {
    return null;
  }

  const sessionId = normalizeUploadToken(record.session_id);
  const initiator = normalizeEmail(record.initiator);
  const recipient = normalizeEmail(record.recipient);
  let status = String(record.status || "").trim().toLowerCase();
  const mediaMode = String(record.media_mode || "").trim().toLowerCase();
  const offer = normalizeRtcDescription(record.offer, "offer");
  const answer = normalizeRtcDescription(record.answer, "answer");
  const createdAt = Math.max(0, Number(record.created_at || 0));
  const updatedAt = Math.max(createdAt, Number(record.updated_at || 0));
  const answeredAt = Math.max(0, Number(record.answered_at || 0));
  let endedAt = Math.max(0, Number(record.ended_at || 0));
  let endedBy = normalizeEmail(record.ended_by);
  let endReason = String(record.end_reason || "").trim().toLowerCase();

  if (
    sessionId === ""
    || initiator === ""
    || recipient === ""
    || initiator === recipient
    || !participants.includes(initiator)
    || !participants.includes(recipient)
    || !["ringing", "active", "declined", "ended"].includes(status)
    || !["voice_relay", "video_webrtc", "video_relay"].includes(mediaMode)
    || offer === null
    || createdAt <= 0
    || !["", "declined", "hangup", "missed", "replaced", "busy", "failed"].includes(endReason)
  ) {
    return null;
  }

  if (status === "active" && answer === null) {
    return null;
  }

  const now = Math.floor(Date.now() / 1000);
  if (status === "ringing" && updatedAt > 0 && (now - updatedAt) > 90) {
    status = "ended";
    endReason = "missed";
    endedAt = updatedAt;
    endedBy = "";
  }

  if ((status === "declined" || status === "ended") && endedAt === 0) {
    endedAt = Math.max(updatedAt, createdAt);
  }

  if ((status === "declined" || status === "ended") && endedAt > 0 && (now - endedAt) > 120) {
    return null;
  }

  return {
    sessionId,
    initiator,
    recipient,
    status,
    mediaMode,
    offer,
    answer,
    createdAt,
    updatedAt,
    answeredAt,
    endedAt,
    endedBy,
    endReason
  };
}

function normalizeImageAttachment(value: unknown) {
  const record = value && typeof value === "object" ? (value as StoredAttachment) : null;
  const token = normalizeUploadToken(record?.token);
  const mime = String(record?.mime || "").trim();
  const ext = String(record?.ext || "").trim().toLowerCase();
  const size = Math.max(0, Number(record?.size || 0));
  const uploadedAt = Math.max(0, Number(record?.uploaded_at || 0));
  const expiresAt = Math.max(0, Number(record?.expires_at || 0));
  const readers = normalizeEmailList(record?.readers);

  if (
    token === ""
    || mime === ""
    || ext === ""
    || size <= 0
    || uploadedAt <= 0
    || expiresAt <= uploadedAt
    || readers.length === 0
  ) {
    return null;
  }

  return {
    ext,
    expiresAt,
    mime,
    readers,
    token
  };
}

function normalizeVideoAttachment(value: unknown) {
  const image = normalizeImageAttachment(value);
  return image;
}

function normalizePdfAttachment(value: unknown) {
  const record = value && typeof value === "object" ? (value as StoredAttachment) : null;
  const token = normalizeUploadToken(record?.token);
  const size = Math.max(0, Number(record?.size || 0));
  const uploadedAt = Math.max(0, Number(record?.uploaded_at || 0));
  const expiresAt = Math.max(0, Number(record?.expires_at || 0));
  const readers = normalizeEmailList(record?.readers);
  const name = String(record?.name || "").trim();

  if (token === "" || size <= 0 || uploadedAt <= 0 || expiresAt <= uploadedAt || readers.length === 0) {
    return null;
  }

  return {
    expiresAt,
    name,
    readers,
    size,
    token
  };
}

function normalizeAudioAttachment(value: unknown) {
  const record = value && typeof value === "object" ? (value as StoredAttachment) : null;
  const token = normalizeUploadToken(record?.token);
  const mime = String(record?.mime || "").trim().toLowerCase();
  const ext = String(record?.ext || "").trim().toLowerCase();
  const size = Math.max(0, Number(record?.size || 0));
  const uploadedAt = Math.max(0, Number(record?.uploaded_at || 0));
  const expiresAt = Math.max(0, Number(record?.expires_at || 0));
  const readers = normalizeEmailList(record?.readers);
  const name = String(record?.name || "").trim();

  if (
    token === ""
    || mime === ""
    || ext === ""
    || size <= 0
    || uploadedAt <= 0
    || expiresAt <= uploadedAt
    || readers.length === 0
  ) {
    return null;
  }

  return {
    expiresAt,
    ext,
    mime,
    name,
    readers,
    size,
    token
  };
}

function normalizeVoiceAttachment(value: unknown) {
  const record = value && typeof value === "object" ? (value as StoredAttachment) : null;
  const token = normalizeUploadToken(record?.token);
  const mime = String(record?.mime || "").trim().toLowerCase();
  const ext = String(record?.ext || "").trim().toLowerCase();
  const size = Math.max(0, Number(record?.size || 0));
  const uploadedAt = Math.max(0, Number(record?.uploaded_at || 0));
  const durationMs = Math.max(0, Number(record?.duration_ms || 0));
  const readers = normalizeEmailList(record?.readers);
  const recipientEmail = normalizeEmail(record?.recipient_email);
  const recipientSeenAt = Math.max(0, Number(record?.recipient_seen_at || 0));
  const recipientPlayedAt = Math.max(0, Number(record?.recipient_played_at || 0));
  const deleteAfter = Math.max(0, Number(record?.delete_after || 0));
  const expiresAt = Math.max(0, Number(record?.expires_at || 0));

  if (
    token === ""
    || mime === ""
    || ext === ""
    || size <= 0
    || uploadedAt <= 0
    || durationMs <= 0
    || readers.length < 2
    || (expiresAt > 0 && expiresAt <= uploadedAt)
  ) {
    return null;
  }

  return {
    deleteAfter: deleteAfter > 0 && recipientPlayedAt === 0 ? 0 : deleteAfter,
    durationMs,
    expiresAt,
    ext,
    mime,
    readers,
    recipientEmail,
    recipientPlayedAt,
    recipientSeenAt,
    token
  };
}

function messageHasMediaAttachment(message: StoredMessageRow) {
  return (
    normalizeImageAttachment(message.image) !== null
    || normalizeVideoAttachment(message.video) !== null
    || normalizeVoiceAttachment(message.voice) !== null
    || normalizePdfAttachment(message.pdf) !== null
    || normalizeAudioAttachment(message.audio) !== null
  );
}

function buildApiUrl(params: Record<string, string | undefined>) {
  const searchParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (typeof value === "string" && value !== "") {
      searchParams.set(key, value);
    }
  });
  return `api?${searchParams.toString()}`;
}

function safePdfDownloadName(attachment: NonNullable<ReturnType<typeof normalizePdfAttachment>>) {
  const candidate = attachment.name.trim();
  if (/^[\w\s\-\.()]+$/u.test(candidate) && candidate.length <= 100) {
    return /\.pdf$/i.test(candidate) ? candidate : `${candidate}.pdf`;
  }

  return `${attachment.token.slice(0, 8)}.pdf`;
}

function safeAudioDownloadName(attachment: NonNullable<ReturnType<typeof normalizeAudioAttachment>>) {
  const candidate = attachment.name.trim();
  if (/^[\w\s\-\.()]+$/u.test(candidate) && candidate.length <= 100) {
    return new RegExp(`\\.${attachment.ext}$`, "i").test(candidate) ? candidate : `${candidate}.${attachment.ext}`;
  }

  return `${attachment.token.slice(0, 8)}.${attachment.ext}`;
}

async function fileStillAvailable(path: string, expiresAt: number, deleteAfter = 0) {
  const now = Math.floor(Date.now() / 1000);
  if ((expiresAt > 0 && expiresAt <= now) || (deleteAfter > 0 && deleteAfter <= now)) {
    return false;
  }

  return pathExists(path);
}

function extractMessageForReader(message: StoredMessageRow, readerEmail: string, threadType: "direct" | "group") {
  const version = normalizeMessageVersion(message.version);
  const ciphertext = String(message.ciphertext || "");
  const iv = String(message.iv || "");
  const keys = message.keys && typeof message.keys === "object" ? message.keys : {};

  if (
    version !== "e2ee-v1"
    || !isValidBase64(ciphertext, 40000)
    || !isValidBase64(iv, 256)
    || Object.keys(keys).length === 0
  ) {
    return null;
  }

  const wrappedKey = keys[readerEmail];
  if (!isValidBase64(wrappedKey, 12000)) {
    if (String(message.msg || "") !== "") {
      return null;
    }

    let text = "این پیام برای حساب شما قابل خواندن نیست.";
    if (threadType === "group") {
      text = "این پیام قبل از اضافه شدن شما به گروه ارسال شده و برای حساب شما قابل خواندن نیست.";
    } else if (normalizeEmail(message.from) === readerEmail) {
      text = "کلید خواندن این پیام برای حساب شما ذخیره نشده است.";
    }

    return {
      from: normalizeEmail(message.from),
      text,
      time: Math.max(0, Number(message.time || 0))
    };
  }

  return {
    ciphertext,
    from: normalizeEmail(message.from),
    iv,
    keys: { [readerEmail]: wrappedKey },
    time: Math.max(0, Number(message.time || 0)),
    version: "e2ee-v1" as const
  };
}

async function appendAttachmentFields(
  row: MigrationChatMessageRow,
  message: StoredMessageRow,
  messageId: string,
  threadParams: { cid?: string; gid?: string },
  readerEmail: string,
  userLabelMap: ReadonlyMap<string, string>
) {
  const replyToId = normalizeMessageId(message.reply_to_id);
  if (replyToId !== "") {
    row.replyToId = replyToId;
  }

  const cursorTime = messageCursorTime(message);
  if (cursorTime > 0) {
    row.cursorTime = cursorTime;
  }

  const reactionSummary = buildReactionSummary(message, readerEmail, userLabelMap);
  if (reactionSummary.items.length > 0) {
    row.reactions = reactionSummary.items;
  }
  if (reactionSummary.ownReaction !== "") {
    row.ownReaction = reactionSummary.ownReaction;
  }

  const baseParams = threadParams.gid
    ? { gid: threadParams.gid, mid: messageId }
    : { cid: threadParams.cid || "", mid: messageId };

  const image = normalizeImageAttachment(message.image);
  if (image && image.readers.includes(readerEmail)) {
    row.imageExpiresAt = image.expiresAt;
    if (await fileStillAvailable(resolveStoragePath("uploads", `${image.token}.${image.ext}`), image.expiresAt)) {
      row.imageUrl = buildApiUrl({ action: "image", ...baseParams });
      row.imageDownloadUrl = buildApiUrl({
        action: "image",
        ...baseParams,
        download: "1",
        name: `${image.token.slice(0, 8)}.${image.ext}`
      });
      row.imageDownloadName = `${image.token.slice(0, 8)}.${image.ext}`;
      row.imageMime = image.mime;
    } else {
      row.imageExpired = true;
    }
  }

  const video = normalizeVideoAttachment(message.video);
  if (video && video.readers.includes(readerEmail)) {
    row.videoExpiresAt = video.expiresAt;
    if (await fileStillAvailable(resolveStoragePath("videos", `${video.token}.${video.ext}`), video.expiresAt)) {
      row.videoUrl = buildApiUrl({ action: "video", ...baseParams });
      row.videoDownloadUrl = buildApiUrl({
        action: "video",
        ...baseParams,
        download: "1",
        name: `${video.token.slice(0, 8)}.${video.ext}`
      });
      row.videoDownloadName = `${video.token.slice(0, 8)}.${video.ext}`;
      row.videoMime = video.mime;
    } else {
      row.videoExpired = true;
    }
  }

  const voice = normalizeVoiceAttachment(message.voice);
  if (voice && voice.readers.includes(readerEmail)) {
    row.voiceDurationMs = voice.durationMs;
    if (await fileStillAvailable(
      resolveStoragePath("voices", `${voice.token}.${voice.ext}`),
      voice.expiresAt,
      voice.deleteAfter
    )) {
      row.voiceUrl = buildApiUrl({ action: "voice", ...baseParams });
      row.voiceMime = voice.mime;
      row.voiceDeleteAfter = voice.deleteAfter;
      row.voiceNeedsRecipientPlayAck = voice.recipientEmail === readerEmail && voice.recipientPlayedAt === 0;
    } else {
      row.voiceExpired = true;
    }
  }

  const pdf = normalizePdfAttachment(message.pdf);
  if (pdf && pdf.readers.includes(readerEmail)) {
    row.pdfExpiresAt = pdf.expiresAt;
    if (await fileStillAvailable(resolveStoragePath("pdfs", `${pdf.token}.pdf`), pdf.expiresAt)) {
      const downloadName = safePdfDownloadName(pdf);
      row.pdfUrl = buildApiUrl({ action: "pdf", ...baseParams });
      row.pdfDownloadUrl = buildApiUrl({
        action: "pdf",
        ...baseParams,
        download: "1",
        name: downloadName
      });
      row.pdfDownloadName = downloadName;
      row.pdfSize = pdf.size;
    } else {
      row.pdfExpired = true;
    }
  }

  const audio = normalizeAudioAttachment(message.audio);
  if (audio && audio.readers.includes(readerEmail)) {
    row.audioExpiresAt = audio.expiresAt;
    if (await fileStillAvailable(resolveStoragePath("audios", `${audio.token}.${audio.ext}`), audio.expiresAt)) {
      const downloadName = safeAudioDownloadName(audio);
      row.audioUrl = buildApiUrl({ action: "audio", ...baseParams });
      row.audioDownloadUrl = buildApiUrl({
        action: "audio",
        ...baseParams,
        download: "1",
        name: downloadName
      });
      row.audioDownloadName = downloadName;
      row.audioSize = audio.size;
      row.audioMime = audio.mime;
    } else {
      row.audioExpired = true;
    }
  }

  return row;
}

function buildBaseRow(messageId: string, message: StoredMessageRow, canDelete: boolean, canEdit: boolean) {
  return {
    canDelete,
    canEdit,
    from: normalizeEmail(message.from),
    id: messageId,
    time: Math.max(0, Number(message.time || 0))
  } as MigrationChatMessageRow;
}

export async function buildChatMessageRowFromStorage(
  message: StoredMessageRow,
  messageId: string,
  readerEmail: string,
  threadType: "direct" | "group",
  threadParams: { cid?: string; gid?: string },
  includeDirectMeta = false
) {
  const userLabelMap = await readUserLabelMap();
  const encryptionKey = await readEncryptionKey();
  const canDelete = true;
  const canEdit = normalizeEmail(message.from) === readerEmail && !messageHasMediaAttachment(message);
  const extracted = extractMessageForReader(message, readerEmail, threadType);
  const row = buildBaseRow(messageId, message, canDelete, canEdit);

  if (includeDirectMeta) {
    row.seenByPeer = false;
  }

  if (extracted) {
    if (extracted.version === "e2ee-v1") {
      row.version = extracted.version;
      row.ciphertext = extracted.ciphertext;
      row.iv = extracted.iv;
      row.keys = extracted.keys;
    } else {
      row.text = extracted.text;
    }
  } else {
    const legacyCiphertext = String(message.msg || "");
    if (legacyCiphertext === "" && !messageHasMediaAttachment(message)) {
      return null;
    }

    row.version = "server-v1";
    row.text = legacyCiphertext === ""
      ? ""
      : (decryptLegacyMessageValue(legacyCiphertext, encryptionKey) || "پیام رمزگشایی نشد");
  }

  return appendAttachmentFields(row, message, messageId, threadParams, readerEmail, userLabelMap);
}

function markVoiceSeen(message: StoredMessageRow, readerEmail: string) {
  const voice = normalizeVoiceAttachment(message.voice);
  if (!voice || voice.recipientEmail !== readerEmail || voice.recipientSeenAt > 0) {
    return {
      changed: false,
      message
    };
  }

  return {
    changed: true,
    message: {
      ...message,
      voice: {
        ...(message.voice || {}),
        recipient_seen_at: Math.floor(Date.now() / 1000)
      }
    }
  };
}

async function updateThreadVoiceSeen(messagePath: string, messageIds: Set<string>, readerEmail: string) {
  if (messageIds.size === 0) {
    return;
  }

  await withStorageMutationLock(async () => {
    const messages = await readThreadMessages(messagePath);
    let changed = false;
    const nextMessages = messages.map((message, index) => {
      const messageId = resolveMessageId(message, index);
      if (!messageIds.has(messageId)) {
        return message;
      }

      const nextMessage = markVoiceSeen(message, readerEmail);
      changed = changed || nextMessage.changed;
      return nextMessage.message;
    });

    if (changed) {
      await writeJsonFile(messagePath, nextMessages);
    }
  });
}

async function touchRecentThreadsVersion(myEmail: string) {
  const versionPath = resolveStoragePath("cache", `recent-threads-version-${createHash("md5").update(myEmail).digest("hex")}.json`);
  const currentPayload = await readJsonFile<{ version?: number }>(versionPath, {});
  const nextVersion = Math.max(Date.now(), Math.max(0, Number(currentPayload.version || 0)) + 1);
  await writeJsonFile(versionPath, { version: nextVersion });
}

async function updateThreadReadTimestamp(myEmail: string, threadKey: string, nextReadTime: number) {
  if (threadKey === "" || nextReadTime <= 0) {
    return;
  }

  await withStorageMutationLock(async () => {
    const readPath = resolveStoragePath("read", `${createHash("md5").update(myEmail).digest("hex")}.json`);
    const readMap = await readJsonFile<Record<string, number>>(readPath, {});
    const currentReadTime = Math.max(0, Number(readMap[threadKey] || 0));
    if (nextReadTime <= currentReadTime) {
      return;
    }

    await writeJsonFile(readPath, {
      ...readMap,
      [threadKey]: nextReadTime
    });
    await touchRecentThreadsVersion(myEmail);
  });
}

function buildFetchedMessageSlice(messages: StoredMessageRow[], lastTime: number, beforeTime: number, limit: number) {
  const indexedMessages = messages.map((message, index) => ({ index, message }));

  if (lastTime > 0) {
    return indexedMessages.filter(({ message }) => messageCursorTime(message) > lastTime);
  }

  if (beforeTime > 0) {
    const older = indexedMessages.filter(({ message }) => messageCursorTime(message) < beforeTime);
    return limit > 0 && older.length > limit ? older.slice(-limit) : older;
  }

  if (limit > 0 && indexedMessages.length > limit) {
    return indexedMessages.slice(-limit);
  }

  return indexedMessages;
}

function hasOlderMessages(messages: StoredMessageRow[], oldestLoadedCursorTime: number) {
  if (oldestLoadedCursorTime <= 0) {
    return false;
  }

  return messages.some((message) => messageCursorTime(message) < oldestLoadedCursorTime);
}

async function resolveGroupAccess(groupId: string, myEmail: string) {
  const groups = await readGroups();
  const group = groups.find((entry) => normalizeGroupId(entry.id) === groupId) || null;
  if (group) {
    return normalizeEmailList(group.members).includes(myEmail);
  }

  const path = resolveStoragePath("messages", `group_${groupId}.json`);
  const messages = await readThreadMessages(path);
  if (messages.length === 0) {
    return false;
  }

  const members = Array.from(new Set(messages.flatMap((message) => messageParticipants(message))));
  return members.includes(myEmail);
}

export async function buildChatFetchResponse(
  cookieHeader: string | undefined,
  query: { cid?: string; gid?: string; last?: string; before?: string; limit?: string }
): Promise<MigrationChatFetchResponse> {
  const myEmail = await resolveAuthenticatedUserEmail(cookieHeader);
  if (myEmail === "") {
    throw new Error("UNAUTHENTICATED");
  }

  const lastTime = Math.max(0, Number(query.last || 0));
  const beforeTime = Math.max(0, Number(query.before || 0));
  const limit = Math.min(200, Math.max(0, Number(query.limit || (beforeTime > 0 ? 100 : 150))));

  const visibilityMap = await readVisibilityMap(myEmail);
  const userLabelMap = await readUserLabelMap();

  const groupId = normalizeGroupId(query.gid);
  if (groupId !== "") {
    const hasAccess = await resolveGroupAccess(groupId, myEmail);
    if (!hasAccess) {
      throw new Error("FORBIDDEN");
    }

    const messagePath = resolveStoragePath("messages", `group_${groupId}.json`);
    const threadMessages = await readThreadMessages(messagePath);
    const visibleMessages = buildFetchedMessageSlice(threadMessages, lastTime, beforeTime, limit);
    const visibility = normalizeVisibilityState(visibilityMap[groupThreadReadKey(groupId)]);
    const encryptionKey = await readEncryptionKey();
    const messages: MigrationChatMessageRow[] = [];
    let latestSeenTime = lastTime;
    let oldestLoadedCursorTime = 0;

    for (const { index, message } of visibleMessages) {
      const messageId = resolveMessageId(message, index);
      const messageTime = Math.max(0, Number(message.time || 0));
      const cursorTime = messageCursorTime(message);

      if (!isMessageVisible(visibility, messageId, messageTime) || cursorTime <= lastTime) {
        continue;
      }

      const canDelete = true;
      const canEdit = normalizeEmail(message.from) === myEmail && !messageHasMediaAttachment(message);
      const extracted = extractMessageForReader(message, myEmail, "group");
      const row = buildBaseRow(messageId, message, canDelete, canEdit);

      if (extracted) {
        if (extracted.version === "e2ee-v1") {
          row.version = extracted.version;
          row.ciphertext = extracted.ciphertext;
          row.iv = extracted.iv;
          row.keys = extracted.keys;
        } else {
          row.text = extracted.text;
        }
      } else {
        const legacyCiphertext = String(message.msg || "");
        if (legacyCiphertext === "" && !messageHasMediaAttachment(message)) {
          continue;
        }

        row.version = "server-v1";
        row.text = legacyCiphertext === ""
          ? ""
          : (decryptLegacyMessageValue(legacyCiphertext, encryptionKey) || "پیام رمزگشایی نشد");
      }

      messages.push(await appendAttachmentFields(row, message, messageId, { gid: groupId }, myEmail, userLabelMap));
      latestSeenTime = Math.max(latestSeenTime, cursorTime);
      if (cursorTime > 0 && (oldestLoadedCursorTime === 0 || cursorTime < oldestLoadedCursorTime)) {
        oldestLoadedCursorTime = cursorTime;
      }
    }

    await updateThreadReadTimestamp(myEmail, groupThreadReadKey(groupId), latestSeenTime);

    return {
      currentCall: undefined,
      hasOlder: hasOlderMessages(threadMessages, oldestLoadedCursorTime),
      messages,
      peerLastRead: null
    };
  }

  const chatPair = decodeCid(String(query.cid || ""));
  if (!chatPair || !chatPair.includes(myEmail)) {
    throw new Error("FORBIDDEN");
  }

  const users = await readUsers();
  const messagePath = resolveStoragePath("messages", `${conversationStorageKey(chatPair[0], chatPair[1])}.json`);
  const chatAccessible = users.includes(chatPair[0]) && users.includes(chatPair[1]);
  if (!chatAccessible && !(await pathExists(messagePath))) {
    throw new Error("NOT_FOUND");
  }

  const threadMessages = await readThreadMessages(messagePath);
  const visibility = normalizeVisibilityState(visibilityMap[directThreadReadKey(chatPair[0], chatPair[1])]);
  const otherEmail = myEmail === chatPair[0] ? chatPair[1] : chatPair[0];
  const peerReadMap = await readReadMap(otherEmail);
  const peerLastRead = Math.max(0, Number(peerReadMap[directThreadReadKey(chatPair[0], chatPair[1])] || 0));
  const currentCall = normalizeCurrentCall(
    await readJsonFile<StoredCallState | null>(resolveStoragePath("calls", `${conversationStorageKey(chatPair[0], chatPair[1])}.json`), null),
    chatPair
  );
  const visibleMessages = buildFetchedMessageSlice(threadMessages, lastTime, beforeTime, limit);
  const encryptionKey = await readEncryptionKey();
  const messages: MigrationChatMessageRow[] = [];
  const voiceSeenMessageIds = new Set<string>();
  let latestSeenTime = lastTime;
  let oldestLoadedCursorTime = 0;

  for (const { index, message: originalMessage } of visibleMessages) {
    const messageId = resolveMessageId(originalMessage, index);
    const messageTime = Math.max(0, Number(originalMessage.time || 0));
    const cursorTime = messageCursorTime(originalMessage);

    if (!isMessageVisible(visibility, messageId, messageTime) || cursorTime <= lastTime) {
      continue;
    }

    let message = originalMessage;
    const seenVoiceUpdate = markVoiceSeen(message, myEmail);
    if (seenVoiceUpdate.changed) {
      message = seenVoiceUpdate.message;
      voiceSeenMessageIds.add(messageId);
    }

    const canDelete = true;
    const canEdit = normalizeEmail(message.from) === myEmail && !messageHasMediaAttachment(message);
    const extracted = extractMessageForReader(message, myEmail, "direct");
    const row = buildBaseRow(messageId, message, canDelete, canEdit);
    row.seenByPeer = normalizeEmail(message.from) === myEmail && messageTime <= peerLastRead;

    if (extracted) {
      if (extracted.version === "e2ee-v1") {
        row.version = extracted.version;
        row.ciphertext = extracted.ciphertext;
        row.iv = extracted.iv;
        row.keys = extracted.keys;
      } else {
        row.text = extracted.text;
      }
    } else {
      const legacyCiphertext = String(message.msg || "");
      if (legacyCiphertext === "" && !messageHasMediaAttachment(message)) {
        continue;
      }

      row.version = "server-v1";
      row.text = legacyCiphertext === ""
        ? ""
        : (decryptLegacyMessageValue(legacyCiphertext, encryptionKey) || "پیام رمزگشایی نشد");
    }

    messages.push(
      await appendAttachmentFields(
        row,
        message,
        messageId,
        { cid: String(query.cid || buildCid(chatPair[0], chatPair[1])) },
        myEmail,
        userLabelMap
      )
    );

    latestSeenTime = Math.max(latestSeenTime, cursorTime);
    if (cursorTime > 0 && (oldestLoadedCursorTime === 0 || cursorTime < oldestLoadedCursorTime)) {
      oldestLoadedCursorTime = cursorTime;
    }
  }

  if (voiceSeenMessageIds.size > 0) {
    await updateThreadVoiceSeen(messagePath, voiceSeenMessageIds, myEmail);
  }

  await updateThreadReadTimestamp(myEmail, directThreadReadKey(chatPair[0], chatPair[1]), latestSeenTime);

  return {
    currentCall,
    hasOlder: hasOlderMessages(threadMessages, oldestLoadedCursorTime),
    messages,
    peerLastRead
  };
}
