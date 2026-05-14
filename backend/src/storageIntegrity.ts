import { readdir, readFile, stat } from "node:fs/promises";
import { basename } from "node:path";
import { resolveStoragePath, resolveStorageRoot } from "./migration/storagePaths";

export interface StorageIntegrityIssue {
  detail: string;
  severity: "error" | "warning";
  type: string;
}

interface StoredMedia {
  ext?: unknown;
  token?: unknown;
}

interface StoredMessage {
  audio?: StoredMedia | null;
  from?: unknown;
  image?: StoredMedia | null;
  pdf?: StoredMedia | null;
  video?: StoredMedia | null;
  voice?: StoredMedia | null;
}

interface StoredUser {
  email?: unknown;
  profile_image?: StoredMedia | null;
}

interface StoredGroup {
  admins?: unknown;
  avatar?: StoredMedia | null;
  id?: unknown;
  members?: unknown;
}

function normalizeEmail(value: unknown) {
  const normalized = String(value || "").trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(normalized) ? normalized : "";
}

function normalizeToken(value: unknown) {
  const normalized = String(value || "").trim().toLowerCase();
  return /^[a-f0-9]{32}$/u.test(normalized) ? normalized : "";
}

function normalizeExtension(value: unknown) {
  const normalized = String(value || "").trim().toLowerCase();
  return /^[a-z0-9]{1,8}$/u.test(normalized) ? normalized : "";
}

function normalizeEmailList(value: unknown) {
  return Array.isArray(value) ? value.map(normalizeEmail).filter(Boolean) : [];
}

function issue(type: string, severity: "error" | "warning", detail: string): StorageIntegrityIssue {
  return { detail, severity, type };
}

async function pathIsFile(path: string) {
  try {
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
}

async function readJsonFile<T>(
  path: string,
  fallback: T,
  issues: StorageIntegrityIssue[],
  label: string,
  severity: "error" | "warning" = "error"
): Promise<T> {
  try {
    return JSON.parse(await readFile(path, "utf8")) as T;
  } catch (error) {
    issues.push(issue("json_read_failed", severity, `${label}: ${error instanceof Error ? error.message : String(error)}`));
    return fallback;
  }
}

function mediaPathFor(directory: string, media: StoredMedia | null | undefined, forcedExtension = "") {
  const token = normalizeToken(media?.token);
  const extension = forcedExtension || normalizeExtension(media?.ext);
  if (token === "" || extension === "") {
    return "";
  }
  return resolveStoragePath(directory, `${token}.${extension}`);
}

async function auditMediaReference(
  issues: StorageIntegrityIssue[],
  label: string,
  directory: string,
  media: StoredMedia | null | undefined,
  forcedExtension = ""
) {
  if (!media) {
    return;
  }

  const token = normalizeToken(media.token);
  const extension = forcedExtension || normalizeExtension(media.ext);
  if (token === "" || extension === "") {
    issues.push(issue("invalid_media_reference", "warning", `${label}: invalid token or extension`));
    return;
  }

  const path = mediaPathFor(directory, media, forcedExtension);
  if (!await pathIsFile(path)) {
    issues.push(issue("missing_media_file", "warning", `${label}: ${path}`));
  }
}

async function auditMessageFile(issues: StorageIntegrityIssue[], filename: string) {
  const path = resolveStoragePath("messages", filename);
  const messages = await readJsonFile<StoredMessage[]>(path, [], issues, `messages/${filename}`);
  if (!Array.isArray(messages)) {
    issues.push(issue("invalid_message_file", "error", `messages/${filename}: expected array`));
    return 0;
  }

  for (let index = 0; index < messages.length; index += 1) {
    const label = `messages/${filename}#${index}`;
    const message = messages[index] || {};
    if (message.from !== undefined && normalizeEmail(message.from) === "") {
      issues.push(issue("invalid_message_sender", "warning", `${label}: ${String(message.from || "")}`));
    }
    await auditMediaReference(issues, `${label}.image`, "uploads", message.image);
    await auditMediaReference(issues, `${label}.video`, "videos", message.video);
    await auditMediaReference(issues, `${label}.voice`, "voices", message.voice);
    await auditMediaReference(issues, `${label}.pdf`, "pdfs", message.pdf, "pdf");
    await auditMediaReference(issues, `${label}.audio`, "audios", message.audio);
  }

  return messages.length;
}

export async function buildStorageIntegrityReport() {
  const issues: StorageIntegrityIssue[] = [];
  const storageRoot = resolveStorageRoot();
  const users = await readJsonFile<StoredUser[]>(resolveStoragePath("users.json"), [], issues, "users.json");
  const groups = await readJsonFile<StoredGroup[]>(resolveStoragePath("groups.json"), [], issues, "groups.json", "warning");
  const normalizedUsers = Array.isArray(users) ? users : [];
  const normalizedGroups = Array.isArray(groups) ? groups : [];
  const userEmails = new Set<string>();
  let messageCount = 0;

  if (!Array.isArray(users)) {
    issues.push(issue("invalid_users_file", "error", "users.json: expected array"));
  }
  if (!Array.isArray(groups)) {
    issues.push(issue("invalid_groups_file", "error", "groups.json: expected array"));
  }

  for (let index = 0; index < normalizedUsers.length; index += 1) {
    const user = normalizedUsers[index] || {};
    const email = normalizeEmail(user.email);
    if (email === "") {
      issues.push(issue("invalid_user_email", "warning", `users.json#${index}: ${String(user.email || "")}`));
      continue;
    }
    if (userEmails.has(email)) {
      issues.push(issue("duplicate_user_email", "error", `users.json#${index}: ${email}`));
    }
    userEmails.add(email);
    await auditMediaReference(issues, `users.json#${index}.profile_image`, "profiles", user.profile_image);
  }

  for (let index = 0; index < normalizedGroups.length; index += 1) {
    const group = normalizedGroups[index] || {};
    const groupId = String(group.id || "").trim().toLowerCase();
    const members = normalizeEmailList(group.members);
    const admins = normalizeEmailList(group.admins);
    if (groupId === "") {
      issues.push(issue("invalid_group_id", "error", `groups.json#${index}`));
    }
    if (members.length < 2) {
      issues.push(issue("invalid_group_members", "warning", `groups.json#${index}: fewer than 2 members`));
    }
    members.forEach((email) => {
      if (!userEmails.has(email)) {
        issues.push(issue("group_member_missing_user", "warning", `groups.json#${index}: ${email}`));
      }
    });
    admins.forEach((email) => {
      if (!members.includes(email)) {
        issues.push(issue("group_admin_not_member", "warning", `groups.json#${index}: ${email}`));
      }
    });
    await auditMediaReference(issues, `groups.json#${index}.avatar`, "group-profiles", group.avatar);
  }

  const messageEntries = await readdir(resolveStoragePath("messages"), { withFileTypes: true }).catch((error) => {
    issues.push(issue("messages_directory_read_failed", "error", error instanceof Error ? error.message : String(error)));
    return [];
  });
  const messageFiles = messageEntries
    .filter((entry) => entry.isFile() && entry.name.endsWith(".json"))
    .map((entry) => basename(entry.name))
    .sort((left, right) => left.localeCompare(right));

  for (const filename of messageFiles) {
    messageCount += await auditMessageFile(issues, filename);
  }

  const errorCount = issues.filter((entry) => entry.severity === "error").length;
  const warningCount = issues.filter((entry) => entry.severity === "warning").length;
  return {
    ok: errorCount === 0,
    errorCount,
    warningCount,
    issues,
    summary: {
      groups: normalizedGroups.length,
      messages: messageCount,
      messageFiles: messageFiles.length,
      storageRoot,
      users: userEmails.size
    }
  };
}
