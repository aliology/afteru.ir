import { createCipheriv, createHash, randomBytes } from "node:crypto";
import { mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { MigrationChatMessageMutationResponse } from "@afteru/shared";
import type { FastifyRequest } from "fastify";
import { buildChatMessageRowFromStorage } from "./chatFetchFromStorage";
import type { StoredMessageRow } from "./chatFetchFromStorage";
import { storeUploadedMessageAttachments } from "./mediaAttachmentsFromStorage";
import type { StoredMessageAttachments } from "./mediaAttachmentsFromStorage";
import { parseMultipartFormDataRequest, type ParsedMultipartFormData } from "./multipartFormData";
import {
  queueDirectMessageNotificationFromStorage,
  queueGroupMessageNotificationsFromStorage
} from "./notificationPushFromStorage";
import { resolveAuthenticatedUserEmail, verifyPhpCsrfToken } from "./phpSession";
import { resolveStoragePath } from "./storagePaths";
import { withStorageMutationLock } from "./storageMutationLock";

const MESSAGE_MAX_LENGTH = 4000;

interface StoredUser {
  email?: string;
}

interface StoredGroup {
  id?: string;
  members?: string[];
  name?: string;
  updated_at?: number;
}

interface ValidatedEncryptedMessagePayload {
  ciphertext: string;
  iv: string;
  keys: Record<string, string>;
  version: "e2ee-v1";
}

const emptyMessageAttachments: StoredMessageAttachments = {
  audio: null,
  image: null,
  pdf: null,
  video: null,
  voice: null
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

function normalizeMessageText(value: unknown) {
  const normalized = String(value || "").trim();
  return normalized.length > MESSAGE_MAX_LENGTH ? normalized.slice(0, MESSAGE_MAX_LENGTH) : normalized;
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

async function readGroups() {
  const groups = await readJsonFile<StoredGroup[]>(resolveStoragePath("groups.json"), []);
  return groups.map((group) => ({
    ...group,
    id: normalizeGroupId(group.id),
    members: normalizeEmailList(group.members),
    name: String(group.name || "").trim(),
    updated_at: Math.max(0, Number(group.updated_at || 0))
  })).filter((group) => group.id !== "" && group.members.length >= 2);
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

function normalizeMessagePayloadKeys(value: unknown) {
  const record = value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
  const normalizedKeys: Record<string, string> = {};
  Object.entries(record).forEach(([email, wrappedKey]) => {
    const normalizedEmail = normalizeEmail(email);
    if (normalizedEmail !== "" && !(normalizedEmail in normalizedKeys) && typeof wrappedKey !== "object") {
      normalizedKeys[normalizedEmail] = String(wrappedKey || "");
    }
  });
  return normalizedKeys;
}

function validateEncryptedMessagePayload(value: unknown, participants: string[]): ValidatedEncryptedMessagePayload | null {
  const payload = value && typeof value === "object" ? value as Record<string, unknown> : null;
  const normalizedParticipants = normalizeEmailList(participants);
  if (!payload || normalizedParticipants.length < 2) {
    return null;
  }

  const version = String(payload.version || "");
  const ciphertext = String(payload.ciphertext || "");
  const iv = String(payload.iv || "");
  const keys = normalizeMessagePayloadKeys(payload.keys);
  if (version !== "e2ee-v1" || !isValidBase64(ciphertext, 40000) || !isValidBase64(iv, 256)) {
    return null;
  }

  if (Buffer.from(iv, "base64").length !== 12) {
    return null;
  }

  const normalizedKeys: Record<string, string> = {};
  for (const email of normalizedParticipants) {
    const wrappedKey = keys[email];
    if (!isValidBase64(wrappedKey, 12000)) {
      return null;
    }
    normalizedKeys[email] = wrappedKey;
  }

  return {
    ciphertext,
    iv,
    keys: normalizedKeys,
    version: "e2ee-v1"
  };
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

  const fallbackKeyPath = resolveStoragePath("server_fallback.key");
  try {
    const storedKey = String(await readFile(fallbackKeyPath, "utf8")).trim();
    if (storedKey !== "") {
      return createHash("sha256").update(storedKey).digest();
    }
  } catch {
  }

  const generatedKey = randomBytes(32).toString("base64");
  await mkdir(dirname(fallbackKeyPath), { recursive: true });
  await writeFile(fallbackKeyPath, generatedKey, { encoding: "utf8", flag: "wx" }).catch(() => undefined);
  const storedKey = String(await readFile(fallbackKeyPath, "utf8")).trim();
  return createHash("sha256").update(storedKey || generatedKey).digest();
}

async function encryptLegacyMessageValue(plaintext: string) {
  const encryptionKey = await readEncryptionKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v2:${Buffer.concat([iv, tag, ciphertext]).toString("base64")}`;
}

async function resolveSendThread(myEmail: string, body: Record<string, unknown>) {
  const groupId = normalizeGroupId(body.gid);
  if (groupId !== "") {
    const groups = await readGroups();
    const group = groups.find((entry) => entry.id === groupId);
    if (!group || !group.members.includes(myEmail)) {
      throw new Error("DENIED");
    }

    return {
      groupName: String(group.name || "").trim(),
      includeDirectMeta: false,
      messagePath: resolveStoragePath("messages", `group_${groupId}.json`),
      participants: group.members,
      threadParams: { gid: groupId },
      threadType: "group" as const
    };
  }

  const cid = String(body.cid || "");
  const chatPair = decodeCid(cid);
  if (!chatPair || !chatPair.includes(myEmail)) {
    throw new Error("DENIED");
  }

  const messagePath = resolveStoragePath("messages", `${conversationStorageKey(chatPair[0], chatPair[1])}.json`);
  const users = await readUsers();
  if ((!users.includes(chatPair[0]) || !users.includes(chatPair[1])) && !(await fileExists(messagePath))) {
    throw new Error("CHAT");
  }

  return {
    groupName: "",
    includeDirectMeta: true,
    messagePath,
    participants: chatPair,
    threadParams: { cid },
    threadType: "direct" as const
  };
}

function resolveReplyToId(messages: StoredMessageRow[], candidateId: unknown) {
  const normalizedCandidateId = normalizeMessageId(candidateId);
  if (normalizedCandidateId === "") {
    return "";
  }

  return messages.some((message, index) => resolveMessageId(message, index) === normalizedCandidateId)
    ? normalizedCandidateId
    : "";
}

async function appendMessage(messagePath: string, message: StoredMessageRow) {
  const storedMessages = await readJsonFile<StoredMessageRow[]>(messagePath, []);
  const messages = Array.isArray(storedMessages) ? storedMessages : [];
  const nextMessages = [...messages, message];
  await writeJsonFile(messagePath, nextMessages);
  return nextMessages;
}

async function updateDirectRecentChats(myEmail: string, otherEmail: string) {
  const pairs = [[myEmail, otherEmail], [otherEmail, myEmail]];
  await Promise.all(pairs.map(async ([ownerEmail, peerEmail]) => {
    const recentPath = resolveStoragePath("recent", `${createHash("md5").update(ownerEmail).digest("hex")}.json`);
    const recentChats = normalizeEmailList(await readJsonFile<string[]>(recentPath, []))
      .filter((email) => email !== peerEmail);
    await writeJsonFile(recentPath, [peerEmail, ...recentChats].slice(0, 200));
  }));
}

async function updateGroupTimestamp(groupId: string, timestamp: number) {
  if (groupId === "") {
    return;
  }

  const groups = await readJsonFile<StoredGroup[]>(resolveStoragePath("groups.json"), []);
  if (!Array.isArray(groups)) {
    return;
  }

  let changed = false;
  const nextGroups = groups.map((group) => {
    if (normalizeGroupId(group.id) !== groupId) {
      return group;
    }
    changed = true;
    return {
      ...group,
      updated_at: timestamp
    };
  });
  if (changed) {
    await writeJsonFile(resolveStoragePath("groups.json"), nextGroups);
  }
}

async function touchRecentThreadsVersions(emails: string[]) {
  await Promise.all(normalizeEmailList(emails).map(async (email) => {
    const versionPath = resolveStoragePath("cache", `recent-threads-version-${createHash("md5").update(email).digest("hex")}.json`);
    const currentPayload = await readJsonFile<{ version?: number }>(versionPath, {});
    const nextVersion = Math.max(Date.now(), Math.max(0, Number(currentPayload.version || 0)) + 1);
    await writeJsonFile(versionPath, { version: nextVersion });
  }));
}

function messageAttachmentsHaveAny(attachments: StoredMessageAttachments) {
  return !!(attachments.image || attachments.video || attachments.voice || attachments.pdf || attachments.audio);
}

function notificationPreviewForMessage(legacyText: string, attachments: StoredMessageAttachments) {
  if (legacyText.trim() !== "") {
    return legacyText.trim();
  }
  if (attachments.voice) {
    return "پیام صوتی";
  }
  if (attachments.image) {
    return "تصویر";
  }
  if (attachments.video) {
    return "ویدیو";
  }
  if (attachments.audio) {
    return "فایل صوتی";
  }
  if (attachments.pdf) {
    return "PDF";
  }
  return "پیام جدید";
}

function voiceMessageHasMixedContent(attachments: StoredMessageAttachments, hasEncryptedPayload: boolean, hasLegacyMessage: boolean) {
  return !!attachments.voice && (
    hasEncryptedPayload
    || hasLegacyMessage
    || !!attachments.image
    || !!attachments.video
    || !!attachments.pdf
    || !!attachments.audio
  );
}

async function sendMessageFromStorageFields(
  cookieHeader: string | undefined,
  body: Record<string, unknown>,
  files?: Awaited<ReturnType<typeof parseMultipartFormDataRequest>>["files"]
): Promise<MigrationChatMessageMutationResponse> {
  const myEmail = await resolveAuthenticatedUserEmail(cookieHeader);
  if (myEmail === "") {
    throw new Error("UNAUTHENTICATED");
  }
  if (!await verifyPhpCsrfToken(cookieHeader, body.csrf_token)) {
    throw new Error("CSRF");
  }

  const targetThread = await resolveSendThread(myEmail, body);
  const storedMessages = await readJsonFile<StoredMessageRow[]>(targetThread.messagePath, []);
  const existingMessages = Array.isArray(storedMessages) ? storedMessages : [];
  let parsedPayload: unknown = null;
  try {
    parsedPayload = typeof body.payload === "string" && body.payload.trim() !== "" ? JSON.parse(body.payload) : null;
  } catch {
    parsedPayload = null;
  }

  const encryptedPayload = validateEncryptedMessagePayload(parsedPayload, targetThread.participants);
  const legacyText = encryptedPayload === null ? normalizeMessageText(body.msg) : "";
  const legacyMessage = encryptedPayload === null && legacyText !== ""
    ? await encryptLegacyMessageValue(legacyText)
    : "";

  const directRecipientEmail = targetThread.threadType === "direct"
    ? targetThread.participants.find((email) => email !== myEmail) || ""
    : "";
  const attachments = files
    ? await storeUploadedMessageAttachments(
        files,
        targetThread.participants,
        myEmail,
        directRecipientEmail,
        Number(body.voice_duration_ms || 0)
      )
    : emptyMessageAttachments;
  const hasEncryptedPayload = encryptedPayload !== null;
  const hasLegacyMessage = legacyMessage !== "";

  if (voiceMessageHasMixedContent(attachments, hasEncryptedPayload, hasLegacyMessage)) {
    throw new Error("PAYLOAD");
  }

  if (encryptedPayload === null && legacyMessage === "" && !messageAttachmentsHaveAny(attachments)) {
    throw new Error("PAYLOAD");
  }

  const messageId = randomBytes(8).toString("hex");
  const timestamp = Math.floor(Date.now() / 1000);
  const replyToId = resolveReplyToId(existingMessages, body.reply_to_id);
  const storedMessage: StoredMessageRow = encryptedPayload
    ? {
        ciphertext: encryptedPayload.ciphertext,
        from: myEmail,
        id: messageId,
        iv: encryptedPayload.iv,
        keys: encryptedPayload.keys,
        reply_to_id: replyToId,
        time: timestamp,
        version: encryptedPayload.version,
        ...attachments
      }
    : {
        from: myEmail,
        id: messageId,
        msg: legacyMessage,
        reply_to_id: replyToId,
        time: timestamp,
        version: "server-v1",
        ...attachments
      };

  await appendMessage(targetThread.messagePath, storedMessage);
  await touchRecentThreadsVersions(targetThread.participants);

  if (targetThread.threadType === "group") {
    await updateGroupTimestamp(targetThread.threadParams.gid || "", timestamp);
    await queueGroupMessageNotificationsFromStorage(
      myEmail,
      targetThread.participants,
      targetThread.threadParams.gid || "",
      targetThread.groupName,
      notificationPreviewForMessage(legacyText, attachments)
    ).catch(() => undefined);
  } else {
    const otherEmail = targetThread.participants.find((email) => email !== myEmail) || "";
    if (otherEmail !== "") {
      await updateDirectRecentChats(myEmail, otherEmail);
      await queueDirectMessageNotificationFromStorage(
        myEmail,
        otherEmail,
        targetThread.threadParams.cid || "",
        notificationPreviewForMessage(legacyText, attachments)
      ).catch(() => undefined);
    }
  }

  const responseRow = await buildChatMessageRowFromStorage(
    storedMessage,
    messageId,
    myEmail,
    targetThread.threadType,
    targetThread.threadParams,
    targetThread.includeDirectMeta
  );
  if (!responseRow) {
    throw new Error("MESSAGE");
  }

  return {
    message: responseRow,
    ok: true
  };
}

export async function sendMessageFromStorage(
  cookieHeader: string | undefined,
  body: Record<string, unknown>
): Promise<MigrationChatMessageMutationResponse> {
  return withStorageMutationLock(() => sendMessageFromStorageFields(cookieHeader, body));
}

export async function sendMultipartMessageFromStorage(
  request: FastifyRequest
): Promise<MigrationChatMessageMutationResponse> {
  const parsedForm = await parseMultipartFormDataRequest(request);
  return sendParsedMultipartMessageFromStorage(request.headers.cookie, parsedForm);
}

export async function sendParsedMultipartMessageFromStorage(
  cookieHeader: string | undefined,
  parsedForm: ParsedMultipartFormData
): Promise<MigrationChatMessageMutationResponse> {
  return withStorageMutationLock(() => sendMessageFromStorageFields(cookieHeader, parsedForm.fields, parsedForm.files));
}
