import { createCipheriv, createHash, randomBytes } from "node:crypto";
import { mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { MigrationOkResponse } from "@afteru/shared";
import { resolveAuthenticatedUserEmail, verifyPhpCsrfToken } from "./phpSession";
import { withStorageMutationLock } from "./storageMutationLock";
import { resolveStoragePath } from "./storagePaths";

const MESSAGE_MAX_LENGTH = 4000;

interface StoredUser {
  email?: string;
}

interface StoredGroup {
  id?: string;
  members?: string[];
}

interface StoredMessageRow {
  audio?: unknown;
  ciphertext?: string;
  edited_at?: number;
  from?: string;
  id?: string;
  image?: unknown;
  iv?: string;
  keys?: Record<string, string>;
  msg?: string;
  pdf?: unknown;
  time?: number;
  version?: string;
  video?: unknown;
  voice?: unknown;
}

interface ValidatedEncryptedMessagePayload {
  ciphertext: string;
  iv: string;
  keys: Record<string, string>;
  version: "e2ee-v1";
}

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
    id: normalizeGroupId(group.id),
    members: normalizeEmailList(group.members)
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

  const rawIv = Buffer.from(iv, "base64");
  if (rawIv.length !== 12) {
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

function messageHasMediaAttachment(message: StoredMessageRow) {
  return !!(message.image || message.video || message.voice || message.pdf || message.audio);
}

async function resolveEditableThread(myEmail: string, body: Record<string, unknown>) {
  const groupId = normalizeGroupId(body.gid);
  if (groupId !== "") {
    const groups = await readGroups();
    const group = groups.find((entry) => entry.id === groupId);
    if (!group || !group.members.includes(myEmail)) {
      throw new Error("CHAT");
    }

    return {
      messagePath: resolveStoragePath("messages", `group_${groupId}.json`),
      participants: group.members
    };
  }

  const chatPair = decodeCid(String(body.cid || ""));
  if (!chatPair || !chatPair.includes(myEmail)) {
    throw new Error("REQUEST");
  }

  const messagePath = resolveStoragePath("messages", `${conversationStorageKey(chatPair[0], chatPair[1])}.json`);
  const users = await readUsers();
  if ((!users.includes(chatPair[0]) || !users.includes(chatPair[1])) && !(await fileExists(messagePath))) {
    throw new Error("CHAT");
  }

  return {
    messagePath,
    participants: chatPair
  };
}

async function touchRecentThreadsVersions(emails: string[]) {
  const uniqueEmails = normalizeEmailList(emails);
  await Promise.all(uniqueEmails.map(async (email) => {
    const versionPath = resolveStoragePath("cache", `recent-threads-version-${createHash("md5").update(email).digest("hex")}.json`);
    const currentPayload = await readJsonFile<{ version?: number }>(versionPath, {});
    const nextVersion = Math.max(Date.now(), Math.max(0, Number(currentPayload.version || 0)) + 1);
    await writeJsonFile(versionPath, { version: nextVersion });
  }));
}

async function editOwnMessageUnlocked(
  cookieHeader: string | undefined,
  body: Record<string, unknown>
): Promise<MigrationOkResponse> {
  const myEmail = await resolveAuthenticatedUserEmail(cookieHeader);
  if (myEmail === "") {
    throw new Error("UNAUTHENTICATED");
  }
  if (!await verifyPhpCsrfToken(cookieHeader, body.csrf_token)) {
    throw new Error("CSRF");
  }

  const messageId = normalizeMessageId(body.message_id);
  if (messageId === "") {
    throw new Error("REQUEST");
  }

  const targetThread = await resolveEditableThread(myEmail, body);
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
  if (encryptedPayload === null && legacyMessage === "") {
    throw new Error("PAYLOAD");
  }

  const storedMessages = await readJsonFile<StoredMessageRow[]>(targetThread.messagePath, []);
  const messages = Array.isArray(storedMessages) ? storedMessages : [];
  let updated = false;
  const nextMessages = messages.map((message, index) => {
    if (resolveMessageId(message, index) !== messageId) {
      return message;
    }
    if (normalizeEmail(message.from) !== myEmail || messageHasMediaAttachment(message)) {
      return message;
    }

    updated = true;
    if (encryptedPayload) {
      const { msg: _oldMessage, ...messageWithoutLegacyText } = message;
      void _oldMessage;
      return {
        ...messageWithoutLegacyText,
        ciphertext: encryptedPayload.ciphertext,
        edited_at: Math.floor(Date.now() / 1000),
        id: normalizeMessageId(message.id) || messageId,
        iv: encryptedPayload.iv,
        keys: encryptedPayload.keys,
        version: encryptedPayload.version
      };
    }

    const {
      ciphertext: _oldCiphertext,
      iv: _oldIv,
      keys: _oldKeys,
      ...messageWithoutEncryptedPayload
    } = message;
    void _oldCiphertext;
    void _oldIv;
    void _oldKeys;
    return {
      ...messageWithoutEncryptedPayload,
      edited_at: Math.floor(Date.now() / 1000),
      id: normalizeMessageId(message.id) || messageId,
      msg: legacyMessage,
      version: "server-v1"
    };
  });

  if (!updated) {
    throw new Error("MESSAGE");
  }

  await writeJsonFile(targetThread.messagePath, nextMessages);
  await touchRecentThreadsVersions(targetThread.participants);
  return { ok: true };
}

export async function editOwnMessageFromStorage(
  cookieHeader: string | undefined,
  body: Record<string, unknown>
): Promise<MigrationOkResponse> {
  return withStorageMutationLock(() => editOwnMessageUnlocked(cookieHeader, body));
}
