import { createDecipheriv, createHash } from "node:crypto";
import { readdir, readFile, stat, writeFile } from "node:fs/promises";
import { basename } from "node:path";
import { migrationApiRoutes } from "@afteru/shared";
import type { RecentThreadItem } from "@afteru/shared";
import type { MigrationRecentThreadsResponse } from "@afteru/shared";
import { resolveAuthenticatedUserEmail } from "./phpSession";
import { resolveStoragePath } from "./storagePaths";

interface StoredUser {
  email?: string;
  name?: string;
  profile_image?: {
    token?: string;
    ext?: string;
    uploaded_at?: number;
  } | null;
}

interface StoredGroup {
  id?: string;
  name?: string;
  members?: string[];
  avatar?: {
    token?: string;
    ext?: string;
    uploaded_at?: number;
  } | null;
  updated_at?: number;
}

interface StoredMessageRow {
  id?: string;
  from?: string;
  time?: number;
  msg?: string;
  keys?: Record<string, string>;
  image?: { readers?: string[] } | null;
  video?: { readers?: string[] } | null;
  voice?: { readers?: string[] } | null;
  pdf?: { readers?: string[] } | null;
  audio?: { readers?: string[] } | null;
  reactions?: Record<string, string>;
  reaction_updated_at?: number;
  reaction_updated_by?: string;
}

interface ThreadVisibilityState {
  clearBefore: number;
  hiddenIds: Set<string>;
}

interface ThreadStats {
  unreadCount: number;
  lastActivityTime: number;
  latestUnreadTime: number;
  latestUnreadSender: string;
  latestUnreadMessage: StoredMessageRow | null;
  latestReactionTime: number;
}

type NormalizedGroup = NonNullable<ReturnType<typeof normalizeGroupRecord>>;

type RecentThreadCandidate = {
  label: string;
  latestTime: number;
} & (
  | { type: "direct"; otherEmail: string }
  | { type: "group"; group: NormalizedGroup }
);

function normalizeEmail(value: unknown) {
  const normalized = String(value || "").trim().toLowerCase();
  if (normalized === "" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(normalized)) {
    return "";
  }

  return normalized;
}

function normalizeName(value: unknown) {
  return String(value || "").trim().replace(/\s+/gu, " ");
}

function normalizeGroupId(value: unknown) {
  const normalized = String(value || "").trim().toLowerCase();
  return /^[a-f0-9]{16}$/u.test(normalized) ? normalized : "";
}

function normalizeMessageId(value: unknown) {
  const normalized = String(value || "").trim().toLowerCase();
  return /^[a-f0-9]{16,64}$/u.test(normalized) ? normalized : "";
}

function normalizeEmailList(value: unknown) {
  const values = Array.isArray(value) ? value : [];
  return Array.from(new Set(values.map((entry) => normalizeEmail(entry)).filter(Boolean))).sort();
}

function emailLocalPart(email: string) {
  return email.includes("@") ? email.slice(0, email.indexOf("@")) : email;
}

function avatarInitial(value: string, fallback = "؟") {
  let normalized = value.trim();
  if (normalized === "") {
    return fallback;
  }

  if (normalized.includes("@")) {
    normalized = normalized.slice(0, normalized.indexOf("@"));
  }

  normalized = normalized.replace(/^[^\p{L}\p{N}]+/u, "");
  return normalized === "" ? fallback : Array.from(normalized)[0] || fallback;
}

function buildCid(userOne: string, userTwo: string) {
  const pair = [normalizeEmail(userOne), normalizeEmail(userTwo)].filter(Boolean).sort();
  return Buffer.from(`${pair[0]}|${pair[1]}`, "utf8").toString("base64");
}

function directThreadReadKey(userOne: string, userTwo: string) {
  return [normalizeEmail(userOne), normalizeEmail(userTwo)].filter(Boolean).sort().join("|");
}

function groupThreadReadKey(groupId: string) {
  return groupId === "" ? "" : `group:${groupId}`;
}

function messageCursorTime(message: StoredMessageRow) {
  return Math.max(0, Number(message.reaction_updated_at || 0), Number(message.time || 0));
}

function conversationStorageKey(userOne: string, userTwo: string) {
  return [normalizeEmail(userOne), normalizeEmail(userTwo)]
    .filter(Boolean)
    .sort()
    .join("")
    .replace(/[^a-z0-9]/gu, "");
}

function decryptMessageValue(encoded: string, binaryKey: Buffer) {
  if (encoded.startsWith("v2:")) {
    const payload = Buffer.from(encoded.slice(3), "base64");
    if (payload.length < 29) {
      return "";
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
    return "";
  }

  const iv = payload.subarray(0, 16);
  const ciphertext = payload.subarray(16);
  const decipher = createDecipheriv("aes-256-cbc", binaryKey, iv);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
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

async function storageMtimeSeconds(path: string) {
  try {
    const info = await stat(path);
    return Math.max(0, Math.floor(info.mtimeMs / 1000));
  } catch {
    return 0;
  }
}

async function readUsers() {
  const users = await readJsonFile<StoredUser[]>(resolveStoragePath("users.json"), []);
  return users.filter((user) => normalizeEmail(user.email) !== "");
}

async function readGroups() {
  const groups = await readJsonFile<StoredGroup[]>(resolveStoragePath("groups.json"), []);
  return groups
    .map((group) => ({
      ...group,
      id: normalizeGroupId(group.id),
      name: normalizeName(group.name),
      members: normalizeEmailList(group.members),
      updated_at: Math.max(0, Number(group.updated_at || 0))
    }))
    .filter((group) => group.id !== "" && group.name !== "" && group.members.length >= 2);
}

async function readThreadMessages(path: string) {
  const rows = await readJsonFile<StoredMessageRow[]>(path, []);
  return Array.isArray(rows) ? rows.filter((row) => row && typeof row === "object") : [];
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
  });

  return Array.from(participants);
}

function normalizeVisibilityState(payload: unknown): ThreadVisibilityState {
  const record = payload && typeof payload === "object" ? payload as Record<string, unknown> : {};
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

function unseenReactionActivityTime(message: StoredMessageRow, readerEmail: string, lastRead: number) {
  const reactionUpdatedAt = Math.max(0, Number(message.reaction_updated_at || 0));
  if (reactionUpdatedAt <= lastRead) {
    return 0;
  }

  const reactions = message.reactions && typeof message.reactions === "object" ? message.reactions : {};
  const hasReactionFromOtherUser = Object.entries(reactions).some(([email, emoji]) => {
    const reactionEmail = normalizeEmail(email);
    return reactionEmail !== "" && reactionEmail !== readerEmail && String(emoji || "").trim() !== "";
  });
  if (!hasReactionFromOtherUser) {
    return 0;
  }

  return normalizeEmail(message.reaction_updated_by) === readerEmail ? 0 : reactionUpdatedAt;
}

function isVisibleToReaders(readers: unknown, readerEmail: string) {
  return normalizeEmailList(readers).includes(readerEmail);
}

function createEncryptionKey(rawValue: string) {
  return createHash("sha256").update(rawValue.trim(), "utf8").digest();
}

async function readEncryptionKey() {
  const configuredKey = String(process.env.CHAT_ENCRYPTION_KEY || "").trim();
  if (configuredKey !== "") {
    return createEncryptionKey(configuredKey);
  }

  const configuredFile = String(process.env.CHAT_ENCRYPTION_KEY_FILE || "").trim();
  if (configuredFile !== "") {
    try {
      return createEncryptionKey(await readFile(configuredFile, "utf8"));
    } catch {
    }
  }

  try {
    return createEncryptionKey(await readFile(resolveStoragePath("server_fallback.key"), "utf8"));
  } catch {
    return null;
  }
}

function messageNotificationPreview(message: StoredMessageRow, readerEmail: string, encryptionKey: Buffer | null) {
  if (isVisibleToReaders(message.image?.readers, readerEmail)) {
    return "تصویر";
  }

  if (isVisibleToReaders(message.video?.readers, readerEmail)) {
    return "ویدیو";
  }

  if (isVisibleToReaders(message.pdf?.readers, readerEmail)) {
    return "PDF";
  }

  if (isVisibleToReaders(message.audio?.readers, readerEmail)) {
    return "فایل صوتی";
  }

  if (isVisibleToReaders(message.voice?.readers, readerEmail)) {
    return "پیام صوتی";
  }

  const legacyCiphertext = String(message.msg || "").trim();
  if (legacyCiphertext !== "" && encryptionKey) {
    try {
      const decrypted = decryptMessageValue(legacyCiphertext, encryptionKey).trim();
      if (decrypted !== "") {
        return decrypted;
      }
    } catch {
    }
  }

  return "پیام جدید";
}

function directAvatarUrl(user: StoredUser | null) {
  const image = user?.profile_image;
  const email = normalizeEmail(user?.email);
  const token = String(image?.token || "").trim();
  const uploadedAt = Math.max(0, Number(image?.uploaded_at || 0));
  return email !== "" && token !== "" && uploadedAt > 0
    ? `${migrationApiRoutes.profileImage}?email=${encodeURIComponent(email)}&v=${uploadedAt}`
    : "";
}

function groupAvatarUrl(group: StoredGroup | null) {
  const avatar = group?.avatar;
  const groupId = normalizeGroupId(group?.id);
  const token = String(avatar?.token || "").trim();
  const uploadedAt = Math.max(0, Number(avatar?.uploaded_at || 0));
  return groupId !== "" && token !== "" && uploadedAt > 0
    ? `${migrationApiRoutes.groupAvatar}?gid=${encodeURIComponent(groupId)}&v=${uploadedAt}`
    : "";
}

function buildInitialStats(initialLastActivityTime = 0): ThreadStats {
  return {
    unreadCount: 0,
    lastActivityTime: initialLastActivityTime,
    latestUnreadTime: 0,
    latestUnreadSender: "",
    latestUnreadMessage: null,
    latestReactionTime: 0
  };
}

function messageIdFromRow(message: StoredMessageRow, index: number) {
  const normalizedId = normalizeMessageId(message.id);
  if (normalizedId !== "") {
    return normalizedId;
  }

  const seed = JSON.stringify({
    ciphertext: String(message.msg || ""),
    from: normalizeEmail(message.from),
    index,
    time: Math.max(0, Number(message.time || 0))
  });

  return createHash("sha256").update(seed).digest("hex").slice(0, 32);
}

function updateThreadStats(
  messages: StoredMessageRow[],
  myEmail: string,
  lastRead: number,
  visibility: ThreadVisibilityState,
  isUnreadMessage: (message: StoredMessageRow) => boolean,
  encryptionKey: Buffer | null,
  initialLastActivityTime = 0
) {
  const stats = buildInitialStats(initialLastActivityTime);

  messages.forEach((message, index) => {
    const messageId = messageIdFromRow(message, index);
    const messageTime = Math.max(0, Number(message.time || 0));
    if (!isMessageVisible(visibility, messageId, messageTime)) {
      return;
    }

    const cursorTime = messageCursorTime(message);
    if (cursorTime > stats.lastActivityTime) {
      stats.lastActivityTime = cursorTime;
    }

    if (messageTime > lastRead && isUnreadMessage(message)) {
      stats.unreadCount += 1;
      if (messageTime >= stats.latestUnreadTime) {
        stats.latestUnreadTime = messageTime;
        stats.latestUnreadSender = normalizeEmail(message.from);
        stats.latestUnreadMessage = message;
      }
    }

    const reactionTime = unseenReactionActivityTime(message, myEmail, lastRead);
    if (reactionTime > stats.latestReactionTime) {
      stats.latestReactionTime = reactionTime;
    }
  });

  const preview = stats.latestUnreadMessage
    ? messageNotificationPreview(stats.latestUnreadMessage, myEmail, encryptionKey)
    : (stats.latestReactionTime > 0 ? "واکنش جدید" : "پیام جدید");

  return {
    preview,
    stats
  };
}

async function readRecentDirectEmails(myEmail: string, users: StoredUser[]) {
  const recentEmails: string[] = [];
  const recentPath = resolveStoragePath("recent", `${createHash("md5").update(myEmail).digest("hex")}.json`);
  const recentList = normalizeEmailList(await readJsonFile<string[]>(recentPath, []));

  if (recentList.length > 0) {
    const activeRecentEmails = [];
    for (const email of recentList) {
      const directPath = resolveStoragePath("messages", `${conversationStorageKey(myEmail, email)}.json`);
      if (users.some((user) => normalizeEmail(user.email) === email) || await pathExists(directPath)) {
        activeRecentEmails.push(email);
      }
    }

    if (activeRecentEmails.length > 0) {
      return activeRecentEmails;
    }
  }

  try {
    const recentDirEntries = await readdir(resolveStoragePath("recent"));
    for (const entry of recentDirEntries) {
      if (!entry.endsWith(".json") || entry === `${createHash("md5").update(myEmail).digest("hex")}.json`) {
        continue;
      }

      const members = normalizeEmailList(await readJsonFile<string[]>(resolveStoragePath("recent", entry), []));
      if (!members.includes(myEmail)) {
        continue;
      }

      const otherHash = entry.slice(0, -5);
      const matchingUser = users.find((user) => createHash("md5").update(normalizeEmail(user.email)).digest("hex") === otherHash);
      const otherEmail = normalizeEmail(matchingUser?.email);
      if (otherEmail !== "" && !recentEmails.includes(otherEmail)) {
        recentEmails.push(otherEmail);
      }
    }
  } catch {
  }

  try {
    const messageEntries = await readdir(resolveStoragePath("messages"));
    for (const entry of messageEntries) {
      if (!entry.endsWith(".json") || entry.startsWith("group_")) {
        continue;
      }

      const messages = await readThreadMessages(resolveStoragePath("messages", entry));
      const participants = Array.from(new Set(messages.flatMap((message) => messageParticipants(message))));
      if (!participants.includes(myEmail)) {
        continue;
      }

      const otherParticipants = participants.filter((email) => email !== myEmail);
      if (otherParticipants.length === 1 && !recentEmails.includes(otherParticipants[0])) {
        recentEmails.push(otherParticipants[0]);
      }
    }
  } catch {
  }

  return Array.from(new Set(recentEmails)).sort();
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

function normalizeGroupRecord(group: StoredGroup) {
  const id = normalizeGroupId(group.id);
  const name = normalizeName(group.name);
  const members = normalizeEmailList(group.members);
  if (id === "" || name === "" || members.length < 2) {
    return null;
  }

  return {
    ...group,
    id,
    members,
    name,
    updated_at: Math.max(0, Number(group.updated_at || 0))
  };
}

async function buildRecoveredGroups(existingGroups: StoredGroup[]) {
  const knownGroupIds = new Set(existingGroups.map((group) => normalizeGroupId(group.id)).filter(Boolean));
  const recoveredGroups = [...existingGroups];

  try {
    const messageEntries = await readdir(resolveStoragePath("messages"));
    for (const entry of messageEntries) {
      if (!entry.startsWith("group_") || !entry.endsWith(".json")) {
        continue;
      }

      const groupId = normalizeGroupId(entry.slice(6, -5));
      if (groupId === "" || knownGroupIds.has(groupId)) {
        continue;
      }

      const messages = await readThreadMessages(resolveStoragePath("messages", entry));
      const members = Array.from(new Set(messages.flatMap((message) => messageParticipants(message))));
      if (members.length < 2) {
        continue;
      }

      const updatedAt = messages.reduce((latest, message) => Math.max(latest, Math.max(0, Number(message.time || 0))), 0);
      recoveredGroups.push({
        id: groupId,
        members,
        name: `گروه بازیابی‌شده ${groupId.slice(0, 6)}`,
        updated_at: updatedAt
      });
      knownGroupIds.add(groupId);
    }
  } catch {
  }

  return recoveredGroups;
}

async function currentRecentThreadVersion(myEmail: string) {
  const versionPath = resolveStoragePath("cache", `recent-threads-version-${createHash("md5").update(myEmail).digest("hex")}.json`);
  const payload = await readJsonFile<{ version?: number }>(versionPath, {});
  const currentVersion = Math.max(0, Number(payload.version || 0));
  if (currentVersion > 0) {
    return currentVersion;
  }

  const initialVersion = Date.now();
  try {
    await writeFile(versionPath, JSON.stringify({ version: initialVersion }), "utf8");
  } catch {
  }
  return initialVersion;
}

function sortRecentThreadCandidates(candidates: RecentThreadCandidate[]) {
  return candidates.sort((left, right) => (
    right.latestTime === left.latestTime
      ? left.label.localeCompare(right.label, "fa")
      : right.latestTime - left.latestTime
  ));
}

async function buildRecentThreadPage(myEmail: string, limit: number, offset: number): Promise<{ threads: RecentThreadItem[]; total: number }> {
  const [users, rawGroups, readMap, visibilityMap, encryptionKey] = await Promise.all([
    readUsers(),
    readGroups(),
    readReadMap(myEmail),
    readVisibilityMap(myEmail),
    readEncryptionKey()
  ]);
  const groups = (await buildRecoveredGroups(rawGroups))
    .map(normalizeGroupRecord)
    .filter((group): group is NonNullable<ReturnType<typeof normalizeGroupRecord>> => group !== null);
  const directEmails = await readRecentDirectEmails(myEmail, users);
  const userMap = new Map(users.map((user) => [normalizeEmail(user.email), user]));
  const candidates: RecentThreadCandidate[] = [];

  for (const otherEmail of directEmails) {
    const user = userMap.get(otherEmail) || null;
    const label = normalizeName(user?.name) || emailLocalPart(otherEmail);
    candidates.push({
      label: `چت با ${label}`,
      latestTime: await storageMtimeSeconds(resolveStoragePath("messages", `${conversationStorageKey(myEmail, otherEmail)}.json`)),
      otherEmail,
      type: "direct"
    });
  }

  for (const group of groups) {
    if (!group.members.includes(myEmail)) {
      continue;
    }

    candidates.push({
      group,
      label: group.name,
      latestTime: Math.max(
        Math.max(0, Number(group.updated_at || 0)),
        await storageMtimeSeconds(resolveStoragePath("messages", `group_${group.id}.json`))
      ),
      type: "group"
    });
  }

  const pageCandidates = sortRecentThreadCandidates(candidates).slice(offset, offset + limit);
  const items: RecentThreadItem[] = [];

  for (const candidate of pageCandidates) {
    if (candidate.type === "direct") {
      const otherEmail = candidate.otherEmail;
      const readKey = directThreadReadKey(myEmail, otherEmail);
      const messages = await readThreadMessages(resolveStoragePath("messages", `${conversationStorageKey(myEmail, otherEmail)}.json`));
      const { preview, stats } = updateThreadStats(
        messages,
        myEmail,
        Math.max(0, Number(readMap[readKey] || 0)),
        normalizeVisibilityState(visibilityMap[readKey]),
        (message) => normalizeEmail(message.from) === otherEmail,
        encryptionKey,
        candidate.latestTime
      );
      const user = userMap.get(otherEmail) || null;
      const label = normalizeName(user?.name) || emailLocalPart(otherEmail);

      items.push({
        avatarInitial: avatarInitial(label),
        avatarUrl: directAvatarUrl(user),
        hasUnseenReaction: stats.latestReactionTime > 0,
        label: `چت با ${label}`,
        latestReactionAt: stats.latestReactionTime,
        latestUnreadAt: stats.latestUnreadTime,
        notificationPreview: preview,
        notificationSenderLabel: label,
        threadId: `direct:${otherEmail}`,
        type: "direct",
        unread: stats.unreadCount,
        updatedAt: stats.lastActivityTime,
        url: `chat?cid=${encodeURIComponent(buildCid(myEmail, otherEmail))}`
      });
      continue;
    }

    const group = candidate.group;
    const readKey = groupThreadReadKey(group.id);
    const messages = await readThreadMessages(resolveStoragePath("messages", `group_${group.id}.json`));
    const { preview, stats } = updateThreadStats(
      messages,
      myEmail,
      Math.max(0, Number(readMap[readKey] || 0)),
      normalizeVisibilityState(visibilityMap[readKey]),
      (message) => {
        const sender = normalizeEmail(message.from);
        return sender !== "" && sender !== myEmail;
      },
      encryptionKey,
      candidate.latestTime
    );
    const latestUnreadSenderLabel = stats.latestUnreadSender !== ""
      ? normalizeName(userMap.get(stats.latestUnreadSender)?.name) || emailLocalPart(stats.latestUnreadSender)
      : "";

    items.push({
      avatarInitial: avatarInitial(group.name, "گ"),
      avatarUrl: groupAvatarUrl(group),
      hasUnseenReaction: stats.latestReactionTime > 0,
      label: group.name,
      latestReactionAt: stats.latestReactionTime,
      latestUnreadAt: stats.latestUnreadTime,
      notificationPreview: preview,
      notificationSenderLabel: latestUnreadSenderLabel,
      threadId: `group:${group.id}`,
      type: "group",
      unread: stats.unreadCount,
      updatedAt: stats.lastActivityTime,
      url: `chat?gid=${encodeURIComponent(group.id)}`
    });
  }

  const threads = items.sort((left, right) => (
    right.updatedAt === left.updatedAt
      ? left.label.localeCompare(right.label, "fa")
      : right.updatedAt - left.updatedAt
  ));

  return {
    threads,
    total: candidates.length
  };
}

export async function buildRecentThreadsResponse(cookieHeader: string | undefined, since: number, limit = 10, offset = 0) {
  const myEmail = await resolveAuthenticatedUserEmail(cookieHeader);
  if (myEmail === "") {
    throw new Error("UNAUTHENTICATED");
  }

  const version = await currentRecentThreadVersion(myEmail);
  const normalizedLimit = Math.max(1, Math.min(1000, Math.floor(Number(limit) || 10)));
  const normalizedOffset = Math.max(0, Math.floor(Number(offset) || 0));
  if (normalizedOffset === 0 && since > 0 && since === version) {
    const unchangedResponse: MigrationRecentThreadsResponse = {
      hasMore: false,
      limit: normalizedLimit,
      ok: true,
      offset: normalizedOffset,
      unchanged: true,
      version,
      threads: [],
      total: 0
    };

    return unchangedResponse;
  }

  const { threads, total } = await buildRecentThreadPage(myEmail, normalizedLimit, normalizedOffset);
  const response: MigrationRecentThreadsResponse = {
    hasMore: normalizedOffset + threads.length < total,
    limit: normalizedLimit,
    ok: true,
    offset: normalizedOffset,
    unchanged: false,
    version,
    threads,
    total
  };

  return response;
}
