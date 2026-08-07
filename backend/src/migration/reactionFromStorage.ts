import { createHash } from "node:crypto";
import { mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { MigrationChatMessageMutationResponse } from "@afteru/shared";
import { buildChatMessageRowFromStorage } from "./chatFetchFromStorage";
import type { StoredMessageRow } from "./chatFetchFromStorage";
import { resolveAuthenticatedUserEmail, verifyPhpCsrfToken } from "./phpSession";
import { withStorageMutationLock } from "./storageMutationLock";
import { resolveStoragePath } from "./storagePaths";

interface StoredUser {
  email?: string;
}

interface StoredGroup {
  id?: string;
  members?: string[];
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

function normalizeReactionEmoji(value: unknown) {
  const normalized = String(value || "").trim().replace(/\s+/gu, "");
  return normalized !== "" && Array.from(normalized).length <= 8 ? normalized : "";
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

function normalizeMessageReactions(reactions: StoredMessageRow["reactions"]) {
  const normalized: Record<string, string> = {};
  if (!reactions || typeof reactions !== "object") {
    return normalized;
  }

  if (Array.isArray(reactions)) {
    reactions.forEach((entry) => {
      const record = entry && typeof entry === "object" ? entry as { email?: unknown; emoji?: unknown } : null;
      const email = normalizeEmail(record?.email);
      const emoji = normalizeReactionEmoji(record?.emoji);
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

function applyMessageReaction(message: StoredMessageRow, email: string, emoji: unknown) {
  const normalizedEmail = normalizeEmail(email);
  if (normalizedEmail === "") {
    return message;
  }

  const normalizedEmoji = normalizeReactionEmoji(emoji);
  const reactions = normalizeMessageReactions(message.reactions);
  if (normalizedEmoji === "" || reactions[normalizedEmail] === normalizedEmoji) {
    delete reactions[normalizedEmail];
  } else {
    reactions[normalizedEmail] = normalizedEmoji;
  }

  const nextMessage: StoredMessageRow = {
    ...message,
    reaction_updated_at: Math.floor(Date.now() / 1000),
    reaction_updated_by: normalizedEmail
  };

  if (Object.keys(reactions).length === 0) {
    delete nextMessage.reactions;
  } else {
    nextMessage.reactions = Object.fromEntries(Object.entries(reactions).sort(([left], [right]) => left.localeCompare(right)));
  }

  return nextMessage;
}

async function touchRecentThreadsVersions(emails: string[]) {
  await Promise.all(normalizeEmailList(emails).map(async (email) => {
    const versionPath = resolveStoragePath("cache", `recent-threads-version-${createHash("md5").update(email).digest("hex")}.json`);
    const currentPayload = await readJsonFile<{ version?: number }>(versionPath, {});
    const nextVersion = Math.max(Date.now(), Math.max(0, Number(currentPayload.version || 0)) + 1);
    await writeJsonFile(versionPath, { version: nextVersion });
  }));
}

async function resolveReactionThread(myEmail: string, body: Record<string, unknown>) {
  const groupId = normalizeGroupId(body.gid);
  if (groupId !== "") {
    const groups = await readGroups();
    const group = groups.find((entry) => entry.id === groupId);
    if (!group || !group.members.includes(myEmail)) {
      throw new Error("CHAT");
    }

    return {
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
    throw new Error("REQUEST");
  }

  const messagePath = resolveStoragePath("messages", `${conversationStorageKey(chatPair[0], chatPair[1])}.json`);
  const users = await readUsers();
  if ((!users.includes(chatPair[0]) || !users.includes(chatPair[1])) && !(await fileExists(messagePath))) {
    throw new Error("CHAT");
  }

  return {
    includeDirectMeta: true,
    messagePath,
    participants: chatPair,
    threadParams: { cid },
    threadType: "direct" as const
  };
}

async function reactToMessageUnlocked(
  cookieHeader: string | undefined,
  body: Record<string, unknown>
): Promise<MigrationChatMessageMutationResponse> {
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

  const targetThread = await resolveReactionThread(myEmail, body);
  const storedMessages = await readJsonFile<StoredMessageRow[]>(targetThread.messagePath, []);
  const messages = Array.isArray(storedMessages) ? storedMessages : [];
  let updatedMessage: StoredMessageRow | null = null;

  const nextMessages = messages.map((message, index) => {
    if (resolveMessageId(message, index) !== messageId) {
      return message;
    }

    updatedMessage = {
      ...applyMessageReaction(message, myEmail, body.emoji),
      id: normalizeMessageId(message.id) || messageId
    };
    return updatedMessage;
  });

  if (!updatedMessage) {
    throw new Error("MESSAGE");
  }

  await writeJsonFile(targetThread.messagePath, nextMessages);
  await touchRecentThreadsVersions(targetThread.participants);

  const responseRow = await buildChatMessageRowFromStorage(
    updatedMessage,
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

export async function reactToMessageFromStorage(
  cookieHeader: string | undefined,
  body: Record<string, unknown>
): Promise<MigrationChatMessageMutationResponse> {
  return withStorageMutationLock(() => reactToMessageUnlocked(cookieHeader, body));
}
