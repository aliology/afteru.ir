import { createHash } from "node:crypto";
import { mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { MigrationOkResponse } from "@afteru/shared";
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

interface StoredMessageRow {
  ciphertext?: string;
  from?: string;
  id?: string;
  msg?: string;
  reaction_updated_at?: number;
  time?: number;
  version?: string;
}

interface StoredVisibilityState {
  clear_before?: number;
  hidden_ids?: string[];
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

function directThreadReadKey(userOne: string, userTwo: string) {
  return [normalizeEmail(userOne), normalizeEmail(userTwo)].filter(Boolean).sort().join("|");
}

function groupThreadReadKey(groupId: string) {
  return groupId === "" ? "" : `group:${groupId}`;
}

function messageCursorTime(message: StoredMessageRow) {
  return Math.max(0, Number(message.time || 0), Number(message.reaction_updated_at || 0));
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

async function readThreadMessages(path: string) {
  const rows = await readJsonFile<StoredMessageRow[]>(path, []);
  return Array.isArray(rows) ? rows.filter((row) => row && typeof row === "object") : [];
}

function normalizeVisibilityState(value: unknown) {
  const record = value && typeof value === "object" ? value as StoredVisibilityState : {};
  return {
    clear_before: Math.max(0, Number(record.clear_before || 0)),
    hidden_ids: Array.from(new Set(
      (Array.isArray(record.hidden_ids) ? record.hidden_ids : [])
        .map((entry) => normalizeMessageId(entry))
        .filter(Boolean)
    ))
  };
}

function visibilityStateIsEmpty(visibility: StoredVisibilityState) {
  const normalized = normalizeVisibilityState(visibility);
  return normalized.clear_before <= 0 && normalized.hidden_ids.length === 0;
}

async function updateChatVisibility(
  myEmail: string,
  threadKey: string,
  mutator: (visibility: StoredVisibilityState) => StoredVisibilityState
) {
  const visibilityPath = resolveStoragePath("visibility", `${createHash("md5").update(myEmail).digest("hex")}.json`);
  const visibilityMap = await readJsonFile<Record<string, unknown>>(visibilityPath, {});
  const currentVisibility = normalizeVisibilityState(visibilityMap[threadKey]);
  const nextVisibility = normalizeVisibilityState(mutator(currentVisibility));

  if (visibilityStateIsEmpty(nextVisibility)) {
    delete visibilityMap[threadKey];
  } else {
    visibilityMap[threadKey] = nextVisibility;
  }

  await writeJsonFile(visibilityPath, visibilityMap);
}

async function touchRecentThreadsVersion(myEmail: string) {
  const versionPath = resolveStoragePath("cache", `recent-threads-version-${createHash("md5").update(myEmail).digest("hex")}.json`);
  const currentPayload = await readJsonFile<{ version?: number }>(versionPath, {});
  const nextVersion = Math.max(Date.now(), Math.max(0, Number(currentPayload.version || 0)) + 1);
  await writeJsonFile(versionPath, { version: nextVersion });
}

async function resolveTargetThread(myEmail: string, body: Record<string, unknown>) {
  const groupId = normalizeGroupId(body.gid);
  if (groupId !== "") {
    const groups = await readGroups();
    const group = groups.find((entry) => entry.id === groupId);
    if (!group || !group.members.includes(myEmail)) {
      throw new Error("CHAT");
    }

    return {
      messagePath: resolveStoragePath("messages", `group_${groupId}.json`),
      threadKey: groupThreadReadKey(groupId)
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
    threadKey: directThreadReadKey(chatPair[0], chatPair[1])
  };
}

async function assertAuthenticatedRequest(cookieHeader: string | undefined, body: Record<string, unknown>) {
  const myEmail = await resolveAuthenticatedUserEmail(cookieHeader);
  if (myEmail === "") {
    throw new Error("UNAUTHENTICATED");
  }
  if (!await verifyPhpCsrfToken(cookieHeader, body.csrf_token)) {
    throw new Error("CSRF");
  }

  return myEmail;
}

async function deleteMessageForMeUnlocked(
  cookieHeader: string | undefined,
  body: Record<string, unknown>
): Promise<MigrationOkResponse> {
  const myEmail = await assertAuthenticatedRequest(cookieHeader, body);
  const messageId = normalizeMessageId(body.message_id);
  if (messageId === "") {
    throw new Error("REQUEST");
  }

  const targetThread = await resolveTargetThread(myEmail, body);
  if (targetThread.threadKey === "") {
    throw new Error("MESSAGE");
  }

  const messages = await readThreadMessages(targetThread.messagePath);
  const messageExists = messages.some((message, index) => resolveMessageId(message, index) === messageId);
  if (!messageExists) {
    throw new Error("MESSAGE");
  }

  await updateChatVisibility(myEmail, targetThread.threadKey, (visibility) => ({
    ...visibility,
    hidden_ids: Array.from(new Set([...(visibility.hidden_ids || []), messageId]))
  }));
  await touchRecentThreadsVersion(myEmail);

  return { ok: true };
}

async function clearChatForMeUnlocked(
  cookieHeader: string | undefined,
  body: Record<string, unknown>
): Promise<MigrationOkResponse> {
  const myEmail = await assertAuthenticatedRequest(cookieHeader, body);
  const targetThread = await resolveTargetThread(myEmail, body);
  if (targetThread.threadKey === "") {
    throw new Error("THREAD");
  }

  const messages = await readThreadMessages(targetThread.messagePath);
  const latestCursorTime = messages.reduce((latest, message) => Math.max(latest, messageCursorTime(message)), 0);
  await updateChatVisibility(myEmail, targetThread.threadKey, (visibility) => ({
    clear_before: Math.max(Math.max(0, Number(visibility.clear_before || 0)), latestCursorTime),
    hidden_ids: []
  }));
  await touchRecentThreadsVersion(myEmail);

  return { ok: true };
}

export async function deleteMessageForMeFromStorage(
  cookieHeader: string | undefined,
  body: Record<string, unknown>
): Promise<MigrationOkResponse> {
  return withStorageMutationLock(() => deleteMessageForMeUnlocked(cookieHeader, body));
}

export async function clearChatForMeFromStorage(
  cookieHeader: string | undefined,
  body: Record<string, unknown>
): Promise<MigrationOkResponse> {
  return withStorageMutationLock(() => clearChatForMeUnlocked(cookieHeader, body));
}
