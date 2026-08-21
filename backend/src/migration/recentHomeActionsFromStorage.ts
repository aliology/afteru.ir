import { createHash, randomBytes } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type {
  MigrationHomeChatLinkResponse,
  MigrationHomeRedirectResponse
} from "@afteru/shared";
import { resolveAuthenticatedUserEmail, verifyPhpCsrfToken } from "./phpSession";
import { withStorageMutationLock } from "./storageMutationLock";
import { resolveStoragePath } from "./storagePaths";

interface StoredUser {
  email?: string;
}

interface StoredGroup {
  id?: string;
  name?: string;
  members?: string[];
  admins?: string[];
  created_by?: string;
  created_at?: number;
  updated_at?: number;
}

function normalizeEmail(value: unknown) {
  const normalized = String(value || "").trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(normalized) ? normalized : "";
}

function normalizeEmailList(value: unknown) {
  const values = Array.isArray(value)
    ? value
    : String(value || "").split(/[\s,;]+/u);
  return Array.from(new Set(values.map((entry) => normalizeEmail(entry)).filter(Boolean))).sort();
}

function normalizeGroupId(value: unknown) {
  const normalized = String(value || "").trim().toLowerCase();
  return /^[a-f0-9]{16}$/u.test(normalized) ? normalized : "";
}

function normalizeGroupName(value: unknown) {
  return String(value || "").trim().replace(/\s+/gu, " ").slice(0, 120);
}

function buildCid(userOne: string, userTwo: string) {
  const pair = [normalizeEmail(userOne), normalizeEmail(userTwo)].filter(Boolean).sort();
  return pair.length === 2 ? Buffer.from(`${pair[0]}|${pair[1]}`, "utf8").toString("base64") : "";
}

function buildPreviewChatUrl(params: Record<string, string>) {
  const searchParams = new URLSearchParams(params);
  return `chat?${searchParams.toString()}`;
}

function parseCookieValue(cookieHeader: string | undefined, name: string) {
  return String(cookieHeader || "")
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`))
    ?.slice(name.length + 1)
    .trim() || "";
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
  const users = await readJsonFile<StoredUser[]>(resolveStoragePath("users.json"), []);
  return new Set(users.map((user) => normalizeEmail(user.email)).filter(Boolean));
}

async function readGroups() {
  const groups = await readJsonFile<StoredGroup[]>(resolveStoragePath("groups.json"), []);
  return Array.isArray(groups) ? groups : [];
}

async function touchRecentThreadsVersions(emails: string[]) {
  await Promise.all(normalizeEmailList(emails).map(async (email) => {
    const versionPath = resolveStoragePath("cache", `recent-threads-version-${createHash("md5").update(email).digest("hex")}.json`);
    const currentPayload = await readJsonFile<{ version?: number }>(versionPath, {});
    const nextVersion = Math.max(Date.now(), Math.max(0, Number(currentPayload.version || 0)) + 1);
    await writeJsonFile(versionPath, { version: nextVersion });
  }));
}

async function requireValidRecentHomeRequest(cookieHeader: string | undefined, csrfToken: unknown) {
  const myEmail = await resolveAuthenticatedUserEmail(cookieHeader);
  if (myEmail === "") {
    throw new Error("UNAUTHENTICATED");
  }
  if (!await verifyPhpCsrfToken(cookieHeader, csrfToken)) {
    throw new Error("CSRF");
  }
  return myEmail;
}

export async function searchRecentHomeUserFromStorage(
  cookieHeader: string | undefined,
  body: Record<string, unknown>
): Promise<MigrationHomeChatLinkResponse> {
  const myEmail = await requireValidRecentHomeRequest(cookieHeader, body.csrf_token);
  const searchEmail = normalizeEmail(body.search);
  if (searchEmail === "") {
    throw new Error("ایمیل مخاطب را وارد کنید.");
  }
  if (searchEmail === myEmail) {
    throw new Error("برای شروع گفتگو، ایمیل کاربر دیگری را وارد کنید.");
  }

  const users = await readUsers();
  if (!users.has(searchEmail)) {
    throw new Error("هیچ کاربری با این ایمیل یافت نشد.");
  }

  return {
    ok: true,
    chatUrl: buildPreviewChatUrl({ cid: buildCid(myEmail, searchEmail) })
  };
}

export async function searchLegacyUserFromStorage(cookieHeader: string | undefined, query: unknown) {
  const myEmail = await resolveAuthenticatedUserEmail(cookieHeader);
  if (myEmail === "") {
    throw new Error("UNAUTHENTICATED");
  }
  const searchEmail = normalizeEmail(query);
  if (searchEmail === "" || searchEmail === myEmail) {
    return [];
  }
  return (await readUsers()).has(searchEmail) ? [searchEmail] : [];
}

async function createRecentHomeGroupUnlocked(
  cookieHeader: string | undefined,
  body: Record<string, unknown>
): Promise<MigrationHomeChatLinkResponse> {
  const myEmail = await requireValidRecentHomeRequest(cookieHeader, body.csrf_token);
  const groupName = normalizeGroupName(body.group_name);
  let parsedMembers: unknown = [];
  try {
    parsedMembers = typeof body.group_members_json === "string" ? JSON.parse(body.group_members_json) : [];
  } catch {
    parsedMembers = [];
  }

  const requestedMembers = normalizeEmailList(parsedMembers);
  const allMembers = normalizeEmailList([myEmail, ...requestedMembers]);
  if (groupName === "") {
    throw new Error("نام گروه را وارد کنید.");
  }
  if (allMembers.length < 2) {
    throw new Error("حداقل یک عضو دیگر برای گروه وارد کنید.");
  }

  const users = await readUsers();
  const missingUsers = requestedMembers.filter((email) => email !== myEmail && !users.has(email));
  if (missingUsers.length > 0) {
    throw new Error(`این کاربران در سیستم وجود ندارند: ${missingUsers.join("، ")}`);
  }

  const groups = await readGroups();
  let groupId = randomBytes(8).toString("hex");
  const existingGroupIds = new Set(groups.map((group) => normalizeGroupId(group.id)).filter(Boolean));
  while (existingGroupIds.has(groupId)) {
    groupId = randomBytes(8).toString("hex");
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const nextGroup: StoredGroup = {
    admins: [myEmail],
    created_at: timestamp,
    created_by: myEmail,
    id: groupId,
    members: allMembers,
    name: groupName,
    updated_at: timestamp
  };
  await writeJsonFile(resolveStoragePath("groups.json"), [...groups, nextGroup]);
  await touchRecentThreadsVersions(allMembers);

  return {
    ok: true,
    chatUrl: buildPreviewChatUrl({ gid: groupId })
  };
}

export async function createRecentHomeGroupFromStorage(
  cookieHeader: string | undefined,
  body: Record<string, unknown>
): Promise<MigrationHomeChatLinkResponse> {
  return withStorageMutationLock(() => createRecentHomeGroupUnlocked(cookieHeader, body));
}

export async function logoutRecentHomeFromStorage(
  cookieHeader: string | undefined,
  body: Record<string, unknown>
): Promise<MigrationHomeRedirectResponse> {
  await requireValidRecentHomeRequest(cookieHeader, body.csrf_token);
  const sessionId = parseCookieValue(cookieHeader, "PHPSESSID");
  if (/^[A-Za-z0-9,-]{8,128}$/u.test(sessionId)) {
    await rm(resolveStoragePath("sessions", `sess_${sessionId}`), { force: true }).catch(() => undefined);
  }

  return {
    ok: true,
    redirectUrl: "/"
  };
}
