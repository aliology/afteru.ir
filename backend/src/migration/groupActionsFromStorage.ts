import { createHash } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type {
  MigrationChatGroupActionBody,
  MigrationChatGroupActionResponse
} from "@afteru/shared";
import { resolveAuthenticatedUserEmail, verifyPhpCsrfToken } from "./phpSession";
import { withStorageMutationLock } from "./storageMutationLock";
import { resolveStoragePath } from "./storagePaths";

interface StoredMedia {
  ext?: string;
  token?: string;
}

interface StoredMessageRow {
  audio?: StoredMedia | null;
  image?: StoredMedia | null;
  pdf?: StoredMedia | null;
  video?: StoredMedia | null;
  voice?: StoredMedia | null;
}

interface StoredGroup {
  admins?: string[];
  avatar?: StoredMedia | null;
  id?: string;
  members?: string[];
  name?: string;
  updated_at?: number;
}

interface StoredUser {
  email?: string;
}

function normalizeEmail(value: unknown) {
  const normalized = String(value || "").trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(normalized) ? normalized : "";
}

function normalizeEmailList(value: unknown) {
  const values = Array.isArray(value)
    ? value
    : String(value || "").split(/[\s,;،]+/u);
  return Array.from(new Set(values.map((entry) => normalizeEmail(entry)).filter(Boolean))).sort();
}

function normalizeGroupId(value: unknown) {
  const normalized = String(value || "").trim().toLowerCase();
  return /^[a-f0-9]{16}$/u.test(normalized) ? normalized : "";
}

function normalizeGroupName(value: unknown) {
  return String(value || "").trim().replace(/\s+/gu, " ").slice(0, 120);
}

function normalizeToken(value: unknown) {
  const normalized = String(value || "").trim().toLowerCase();
  return /^[a-f0-9]{32}$/u.test(normalized) ? normalized : "";
}

function normalizeExt(value: unknown) {
  const normalized = String(value || "").trim().toLowerCase();
  return /^[a-z0-9]{1,8}$/u.test(normalized) ? normalized : "";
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

async function readGroups() {
  const groups = await readJsonFile<StoredGroup[]>(resolveStoragePath("groups.json"), []);
  return Array.isArray(groups) ? groups : [];
}

async function readUserEmails() {
  const users = await readJsonFile<StoredUser[]>(resolveStoragePath("users.json"), []);
  return new Set((Array.isArray(users) ? users : []).map((user) => normalizeEmail(user.email)).filter(Boolean));
}

async function touchRecentThreadsVersions(emails: string[]) {
  await Promise.all(normalizeEmailList(emails).map(async (email) => {
    const versionPath = resolveStoragePath("cache", `recent-threads-version-${createHash("md5").update(email).digest("hex")}.json`);
    const currentPayload = await readJsonFile<{ version?: number }>(versionPath, {});
    const nextVersion = Math.max(Date.now(), Math.max(0, Number(currentPayload.version || 0)) + 1);
    await writeJsonFile(versionPath, { version: nextVersion });
  }));
}

async function deleteMediaFile(directory: string, media: StoredMedia | null | undefined, forcedExtension?: string) {
  const token = normalizeToken(media?.token);
  const extension = forcedExtension || normalizeExt(media?.ext);
  if (token === "" || extension === "") {
    return;
  }

  const path = resolveStoragePath(directory, `${token}.${extension}`);
  await rm(path, { force: true }).catch(() => undefined);
  await rm(`${path}.xpr`, { force: true }).catch(() => undefined);
  if (directory === "voices") {
    const streamCachePath = resolveStoragePath(directory, `${token}.stream.m4a`);
    await rm(streamCachePath, { force: true }).catch(() => undefined);
    await rm(`${streamCachePath}.xpr`, { force: true }).catch(() => undefined);
  }
}

async function deleteGroupMessagesAndMedia(groupId: string, group: StoredGroup) {
  const messages = await readJsonFile<StoredMessageRow[]>(resolveStoragePath("messages", `group_${groupId}.json`), []);
  await Promise.all((Array.isArray(messages) ? messages : []).flatMap((message) => [
    deleteMediaFile("uploads", message.image),
    deleteMediaFile("videos", message.video),
    deleteMediaFile("voices", message.voice),
    deleteMediaFile("pdfs", message.pdf, "pdf"),
    deleteMediaFile("audios", message.audio)
  ]));
  await deleteMediaFile("group-profiles", group.avatar);
  await rm(resolveStoragePath("messages", `group_${groupId}.json`), { force: true }).catch(() => undefined);
}

async function requireGroupActionUser(cookieHeader: string | undefined, csrfToken: unknown) {
  const myEmail = await resolveAuthenticatedUserEmail(cookieHeader);
  if (myEmail === "") {
    throw new Error("UNAUTHENTICATED");
  }
  if (!await verifyPhpCsrfToken(cookieHeader, csrfToken)) {
    throw new Error("CSRF");
  }
  return myEmail;
}

function normalizedGroup(group: StoredGroup): StoredGroup {
  return {
    ...group,
    admins: normalizeEmailList(group.admins),
    id: normalizeGroupId(group.id),
    members: normalizeEmailList(group.members),
    name: normalizeGroupName(group.name),
    updated_at: Math.max(0, Number(group.updated_at || 0))
  };
}

async function submitGroupActionUnlocked(
  cookieHeader: string | undefined,
  body: MigrationChatGroupActionBody
): Promise<MigrationChatGroupActionResponse> {
  const myEmail = await requireGroupActionUser(cookieHeader, body.csrf_token);
  const groupId = normalizeGroupId(body.gid);
  if (groupId === "") {
    throw new Error("GROUP");
  }

  const rawGroups = await readGroups();
  const groupIndex = rawGroups.findIndex((entry) => normalizeGroupId(entry.id) === groupId);
  if (groupIndex < 0) {
    throw new Error("GROUP");
  }

  const group = normalizedGroup(rawGroups[groupIndex]);
  const originalMembers = normalizeEmailList(group.members);
  if (!originalMembers.includes(myEmail)) {
    throw new Error("DENIED");
  }

  const action = String(body.action || "");
  const isAdmin = normalizeEmailList(group.admins).includes(myEmail);
  const now = Math.floor(Date.now() / 1000);
  let nextGroups = rawGroups.slice();
  let redirectUrl = `chat?gid=${encodeURIComponent(groupId)}`;
  let touchedEmails = originalMembers;

  if (action === "rename_group") {
    if (!isAdmin) {
      throw new Error("فقط مدیر گروه می‌تواند نام گروه را تغییر دهد.");
    }
    const groupName = normalizeGroupName(body.group_name);
    if (groupName === "") {
      throw new Error("نام جدید گروه را وارد کنید.");
    }
    nextGroups[groupIndex] = { ...rawGroups[groupIndex], name: groupName, updated_at: now };
  } else if (action === "add_group_members") {
    if (!isAdmin) {
      throw new Error("فقط مدیر گروه می‌تواند عضو جدید اضافه کند.");
    }
    const requestedMembers = normalizeEmailList(body.group_members);
    const membersToAdd = requestedMembers.filter((email) => !originalMembers.includes(email));
    if (membersToAdd.length === 0) {
      throw new Error("ایمیل عضو جدیدی وارد نشده است.");
    }
    const users = await readUserEmails();
    const missingUsers = membersToAdd.filter((email) => !users.has(email));
    if (missingUsers.length > 0) {
      throw new Error(`این کاربران در سیستم وجود ندارند: ${missingUsers.join("، ")}`);
    }
    const members = normalizeEmailList([...originalMembers, ...membersToAdd]);
    nextGroups[groupIndex] = { ...rawGroups[groupIndex], members, updated_at: now };
    touchedEmails = members;
  } else if (action === "remove_group_member") {
    if (!isAdmin) {
      throw new Error("فقط مدیر گروه می‌تواند اعضا را حذف کند.");
    }
    const targetEmail = normalizeEmail(body.member_email);
    if (targetEmail === "" || !originalMembers.includes(targetEmail)) {
      throw new Error("عضو انتخاب‌شده در این گروه وجود ندارد.");
    }
    if (targetEmail === myEmail) {
      throw new Error("برای خروج از گروه از دکمه ترک گروه استفاده کنید.");
    }
    const members = originalMembers.filter((email) => email !== targetEmail);
    const admins = normalizeEmailList(group.admins).filter((email) => email !== targetEmail);
    nextGroups[groupIndex] = {
      ...rawGroups[groupIndex],
      admins: admins.length > 0 ? admins : [members[0]],
      members,
      updated_at: now
    };
    touchedEmails = normalizeEmailList([...originalMembers, targetEmail]);
  } else if (action === "leave_group") {
    if (isAdmin) {
      throw new Error("مدیر گروه نمی‌تواند گروه را ترک کند. در صورت نیاز، گروه را حذف کنید.");
    }
    const members = originalMembers.filter((email) => email !== myEmail);
    const admins = normalizeEmailList(group.admins).filter((email) => email !== myEmail);
    if (members.length === 0) {
      nextGroups.splice(groupIndex, 1);
    } else {
      nextGroups[groupIndex] = {
        ...rawGroups[groupIndex],
        admins: admins.length > 0 ? admins : [members[0]],
        members,
        updated_at: now
      };
    }
    redirectUrl = "/home";
  } else if (action === "delete_group") {
    if (!isAdmin) {
      throw new Error("فقط مدیر گروه می‌تواند گروه را حذف کند.");
    }
    nextGroups.splice(groupIndex, 1);
    redirectUrl = "/home";
    await deleteGroupMessagesAndMedia(groupId, group);
  } else {
    throw new Error("REQUEST");
  }

  await writeJsonFile(resolveStoragePath("groups.json"), nextGroups);
  await touchRecentThreadsVersions(touchedEmails);
  return {
    ok: true,
    redirectUrl
  };
}

export async function submitGroupActionFromStorage(
  cookieHeader: string | undefined,
  body: MigrationChatGroupActionBody
): Promise<MigrationChatGroupActionResponse> {
  return withStorageMutationLock(() => submitGroupActionUnlocked(cookieHeader, body));
}
