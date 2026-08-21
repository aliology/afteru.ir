import { createHash, pbkdf2Sync, randomBytes } from "node:crypto";
import { mkdir, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import { dirname, basename } from "node:path";
import type {
  CurrentUserCryptoState,
  MigrationSettingsBootstrapResponse,
  MigrationSettingsChatCleanupStatus,
  MigrationSettingsCleanupOldMessagesBody,
  MigrationSettingsAdminDeleteUserBody,
  MigrationSettingsAdminDeleteUserResponse,
  MigrationSettingsDeleteAccountBody,
  MigrationSettingsDeleteAccountResponse,
  MigrationSettingsGlobalVideoUploadsBody,
  MigrationSettingsFrontendModeBody,
  MigrationSettingsFrontendModeResponse,
  MigrationSettingsPasswordBody,
  MigrationSettingsProfileBody,
  MigrationSettingsSwitchAccountBody,
  MigrationSettingsSwitchAccountResponse,
  MigrationSettingsStorageModeBody,
  MigrationSettingsStorageModeResponse,
  MigrationSettingsUserDirectoryResponse,
  MigrationSettingsVideoUploadAllowlistActionBody
} from "@afteru/shared";
import { migrationApiRoutes } from "@afteru/shared";
import type { FastifyRequest } from "fastify";
import { parseMultipartFormDataRequest, type ParsedMultipartFile } from "./multipartFormData";
import { hashCompatiblePassword, verifyCompatiblePasswordHash } from "./passwordHash";
import { resolveAuthenticatedUserEmail, resolvePhpSessionValues, rewritePhpSessionUser, verifyPhpCsrfToken } from "./phpSession";
import { buildSiteNoticePayload } from "./siteNoticeFromStorage";
import { withStorageMutationLock } from "./storageMutationLock";
import { resolveStoragePath } from "./storagePaths";
import { configuredUserStorageMode, writeUsersCompat } from "./userStore";
import { readProductionFrontendMode, writeProductionFrontendMode } from "./frontendModeFromStorage";
import { buildProductionReadinessReport } from "../productionReadiness";

const PASSWORD_MIN_LENGTH = 6;
const PROFILE_IMAGE_MAX_BYTES = 3 * 1024 * 1024;
const SETTINGS_ADMIN_EMAILS = ["aliologys@gmail.com", "admin@afteru.ir"];
const USER_STORAGE_MODES = ["json", "db", "hybrid"] as const;
const CHAT_RETENTION_SECONDS = 604800;
const CHAT_RETENTION_TIME_BUDGET_MS = 5500;
const CHAT_RETENTION_STALE_SECONDS = 900;
const ADMIN_DELETE_TIME_BUDGET_MS = 4500;
const ADMIN_DELETE_DIRECT_CHAT_BATCH_SIZE = 20;

interface StoredProfileImage {
  token?: string;
  mime?: string;
  ext?: string;
  size?: number;
  uploaded_at?: number;
}

interface StoredUser {
  email?: string;
  password?: string;
  auth_hash?: string;
  crypto_version?: string;
  name?: string;
  private_key_box?: unknown;
  public_key?: unknown;
  profile_image?: StoredProfileImage | null;
}

interface StoredGroup {
  id?: string;
  name?: string;
  members?: string[];
  admins?: string[];
  created_by?: string;
  updated_at?: number;
  avatar?: StoredProfileImage | null;
}

interface StoredMessageRow {
  from?: string;
  time?: number;
  image?: StoredMedia | null;
  video?: StoredMedia | null;
  voice?: StoredMedia | null;
  pdf?: StoredMedia | null;
  audio?: StoredMedia | null;
}

interface StoredMedia {
  token?: string;
  ext?: string;
}

interface ManagedEmailEntry {
  email?: string;
  note?: string;
}

interface SiteFlags {
  global_video_upload_enabled?: boolean;
}

interface UserStorageModeState {
  mode?: string;
  updated_at?: number;
}

interface ChatCleanupState {
  is_running?: boolean;
  completed?: boolean;
  trigger?: string;
  cutoff?: number;
  files?: string[];
  next_index?: number;
  processed_files?: number;
  total_files?: number;
  messages_removed?: number;
  threads_changed?: number;
  threads_deleted?: number;
  started_at?: number;
  updated_at?: number;
}

interface ChatCleanupStamp {
  last_run?: number;
  summary?: Partial<MigrationSettingsChatCleanupStatus["last_summary"]>;
}

interface AdminAccountDeleteState {
  direct_chat_emails?: string[];
  groups_done?: boolean;
  next_direct_index?: number;
  profile_done?: boolean;
  sessions_done?: boolean;
  side_files_done?: boolean;
  started_at?: number;
  target_email?: string;
  updated_at?: number;
  users_done?: boolean;
}

function normalizeEmail(value: unknown) {
  const normalized = String(value || "").trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(normalized) ? normalized : "";
}

function normalizeName(value: unknown) {
  return String(value || "").trim().replace(/\s+/gu, " ").slice(0, 80);
}

function normalizeAdminNote(value: unknown, maxLength = 160) {
  return String(value || "").trim().replace(/\s+/gu, " ").slice(0, Math.max(1, maxLength));
}

function normalizeAuthHash(value: unknown) {
  const normalized = String(value || "").trim();
  if (normalized === "" || normalized.length > 128 || !/^[A-Za-z0-9+/]+={0,2}$/u.test(normalized)) {
    return "";
  }

  try {
    return Buffer.from(normalized, "base64").length === 32 ? normalized : "";
  } catch {
    return "";
  }
}

function normalizeUserStorageMode(value: unknown) {
  const mode = String(value || "").trim().toLowerCase();
  return USER_STORAGE_MODES.includes(mode as typeof USER_STORAGE_MODES[number]) ? mode : "json";
}

function userStorageModeLabel(mode: string) {
  return mode === "db" ? "MariaDB" : mode === "hybrid" ? "Hybrid" : "JSON";
}

function normalizeUploadToken(value: unknown) {
  const normalized = String(value || "").trim().toLowerCase();
  return /^[a-f0-9]{32}$/u.test(normalized) ? normalized : "";
}

function normalizeMediaExtension(value: unknown) {
  const normalized = String(value || "").trim().toLowerCase();
  return /^[a-z0-9]{1,8}$/u.test(normalized) ? normalized : "";
}

function profileImageExtensionForMime(mime: string) {
  if (mime === "image/jpeg") {
    return "jpg";
  }
  if (mime === "image/png") {
    return "png";
  }
  if (mime === "image/webp") {
    return "webp";
  }
  if (mime === "image/gif") {
    return "gif";
  }
  return "";
}

function detectProfileImageMime(file: ParsedMultipartFile) {
  const content = file.content;
  if (content.length >= 3 && content[0] === 0xff && content[1] === 0xd8 && content[2] === 0xff) {
    return "image/jpeg";
  }
  if (content.length >= 8 && content.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return "image/png";
  }
  if (content.length >= 12 && content.subarray(0, 4).toString("ascii") === "RIFF" && content.subarray(8, 12).toString("ascii") === "WEBP") {
    return "image/webp";
  }
  if (content.length >= 6) {
    const header = content.subarray(0, 6).toString("ascii");
    if (header === "GIF87a" || header === "GIF89a") {
      return "image/gif";
    }
  }
  return "";
}

function avatarInitial(value: string) {
  const normalized = value.trim();
  return normalized !== "" ? normalized.charAt(0).toUpperCase() : "؟";
}

function userDisplayName(user: StoredUser | undefined, fallbackEmail: string) {
  return normalizeName(user?.name) || normalizeEmail(user?.email) || fallbackEmail;
}

function passwordValidationError(password: string) {
  if (password === "") {
    return "لطفاً رمز عبور جدید را وارد کنید.";
  }
  if (password.length > 255) {
    return "رمز عبور جدید نامعتبر است.";
  }
  if (password.length < PASSWORD_MIN_LENGTH) {
    return `رمز عبور جدید باید حداقل ${PASSWORD_MIN_LENGTH} کاراکتر باشد.`;
  }
  return "";
}

function deriveAccountAuthHash(password: string, email: string) {
  if (password === "" || email === "") {
    return "";
  }

  return pbkdf2Sync(password, `afteru-auth-v1:${email}`, 210000, 32, "sha256").toString("base64");
}

function isValidBase64(value: unknown, maxLength: number) {
  const normalized = String(value || "").trim();
  if (normalized === "" || normalized.length > maxLength || !/^[A-Za-z0-9+/]+={0,2}$/u.test(normalized)) {
    return false;
  }
  try {
    return Buffer.from(normalized, "base64").length > 0;
  } catch {
    return false;
  }
}

function validatePrivateKeyBox(value: unknown) {
  if (!value || typeof value !== "object") {
    return null;
  }

  const box = value as {
    version?: unknown;
    salt?: unknown;
    iv?: unknown;
    ciphertext?: unknown;
    iterations?: unknown;
  };
  const version = String(box.version || "");
  const salt = String(box.salt || "");
  const iv = String(box.iv || "");
  const ciphertext = String(box.ciphertext || "");
  const iterations = Number(box.iterations || 0);
  const rawSalt = isValidBase64(salt, 256) ? Buffer.from(salt, "base64") : Buffer.alloc(0);
  const rawIv = isValidBase64(iv, 256) ? Buffer.from(iv, "base64") : Buffer.alloc(0);
  if (
    version !== "pbkdf2-aes-gcm-v1"
    || rawSalt.length < 16
    || rawIv.length !== 12
    || !isValidBase64(ciphertext, 40000)
    || !Number.isFinite(iterations)
    || iterations < 100000
    || iterations > 1000000
  ) {
    return null;
  }

  return {
    ciphertext,
    iterations,
    iv,
    salt,
    version
  };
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

async function readUserStorageMode() {
  const configuredMode = configuredUserStorageMode();
  if (configuredMode !== "") {
    return configuredMode;
  }
  const state = await readJsonFile<UserStorageModeState>(resolveStoragePath("user-storage-mode.json"), {});
  return typeof state === "object" && state && "mode" in state
    ? normalizeUserStorageMode(state.mode)
    : "json";
}

async function writeUserStorageMode(mode: string) {
  await writeJsonFile(resolveStoragePath("user-storage-mode.json"), {
    mode: normalizeUserStorageMode(mode),
    updated_at: Math.floor(Date.now() / 1000)
  });
}

async function readUsers() {
  const users = await readJsonFile<StoredUser[]>(resolveStoragePath("users.json"), []);
  return Array.isArray(users) ? users : [];
}

async function writeUsers(users: StoredUser[]) {
  await writeUsersCompat(users);
}

async function readGroups() {
  const groups = await readJsonFile<StoredGroup[]>(resolveStoragePath("groups.json"), []);
  return Array.isArray(groups) ? groups : [];
}

async function writeGroups(groups: StoredGroup[]) {
  await writeJsonFile(resolveStoragePath("groups.json"), groups);
}

async function readSiteFlags() {
  const flags = await readJsonFile<SiteFlags>(resolveStoragePath("site-flags.json"), {});
  return flags && typeof flags === "object" ? flags : {};
}

async function writeSiteFlags(flags: SiteFlags) {
  await writeJsonFile(resolveStoragePath("site-flags.json"), flags);
}

async function messageFileBasenames() {
  const directory = resolveStoragePath("messages");
  const entries = await readdir(directory, { withFileTypes: true }).catch(() => []);
  return entries
    .filter((entry) => entry.isFile() && entry.name.endsWith(".json"))
    .map((entry) => basename(entry.name))
    .sort((left, right) => left.localeCompare(right));
}

function chatCleanupStateIsStale(state: ChatCleanupState, now: number) {
  if (!state.is_running) {
    return false;
  }
  const updatedAt = Math.max(0, Number(state.updated_at || 0), Number(state.started_at || 0));
  return updatedAt <= 0 || updatedAt <= now - CHAT_RETENTION_STALE_SECONDS;
}

async function readChatCleanupStatus(): Promise<MigrationSettingsChatCleanupStatus> {
  const stamp = await readJsonFile<ChatCleanupStamp>(resolveStoragePath(".chat-retention-cleanup.json"), {});
  const state = await readJsonFile<ChatCleanupState>(resolveStoragePath(".chat-retention-cleanup-state.json"), {});
  const baseStatus: MigrationSettingsChatCleanupStatus = {
    completed: false,
    cutoff: 0,
    is_running: false,
    last_run: Math.max(0, Number(stamp.last_run || 0)),
    last_summary: typeof stamp.summary === "object" && stamp.summary ? stamp.summary : {},
    messages_removed: 0,
    processed_files: 0,
    remaining_files: 0,
    threads_changed: 0,
    threads_deleted: 0,
    total_files: 0,
    trigger: ""
  };

  const now = Math.floor(Date.now() / 1000);
  if (!state || !state.is_running || chatCleanupStateIsStale(state, now)) {
    return baseStatus;
  }

  const processedFiles = Math.max(0, Number(state.processed_files || 0));
  const totalFiles = Math.max(0, Number(state.total_files || 0));
  return {
    ...baseStatus,
    cutoff: Math.max(0, Number(state.cutoff || 0)),
    is_running: true,
    messages_removed: Math.max(0, Number(state.messages_removed || 0)),
    processed_files: processedFiles,
    remaining_files: Math.max(0, totalFiles - processedFiles),
    threads_changed: Math.max(0, Number(state.threads_changed || 0)),
    threads_deleted: Math.max(0, Number(state.threads_deleted || 0)),
    total_files: totalFiles,
    trigger: String(state.trigger || "").trim()
  };
}

function shouldSkipRetentionFile(filename: string, messages: StoredMessageRow[]) {
  const strippedAdmin = SETTINGS_ADMIN_EMAILS.map((email) => email.replace(/[^a-z0-9]/giu, ""));
  if (strippedAdmin.some((adminKey) => adminKey !== "" && filename.includes(adminKey))) {
    return true;
  }
  return messages.some((message) => SETTINGS_ADMIN_EMAILS.includes(normalizeEmail(message.from)));
}

async function deleteAttachmentsFromMessages(messages: StoredMessageRow[]) {
  await deleteMessageAttachments(messages);
}

async function finishChatCleanupState(state: ChatCleanupState, completedAt: number) {
  const summary = {
    completed: true,
    cutoff: Math.max(0, Number(state.cutoff || 0)),
    messages_removed: Math.max(0, Number(state.messages_removed || 0)),
    processed_files: Math.max(0, Number(state.processed_files || 0)),
    remaining_files: 0,
    run_at: completedAt,
    threads_changed: Math.max(0, Number(state.threads_changed || 0)),
    threads_deleted: Math.max(0, Number(state.threads_deleted || 0)),
    total_files: Math.max(0, Number(state.total_files || 0)),
    trigger: String(state.trigger || "").trim()
  };

  await writeJsonFile(resolveStoragePath(".chat-retention-cleanup.json"), {
    last_cutoff: summary.cutoff,
    last_run: completedAt,
    summary
  });
  await rm(resolveStoragePath(".chat-retention-cleanup-state.json"), { force: true }).catch(() => undefined);
  return {
    ...summary,
    ran: true
  };
}

async function cleanupExpiredChatMessagesUnlocked(force: boolean) {
  const now = Math.floor(Date.now() / 1000);
  const cutoff = Math.max(0, now - CHAT_RETENTION_SECONDS);
  const statePath = resolveStoragePath(".chat-retention-cleanup-state.json");
  let state = await readJsonFile<ChatCleanupState>(statePath, {});
  if (chatCleanupStateIsStale(state, now)) {
    state = {};
  }

  if (!state.is_running || !Array.isArray(state.files)) {
    const files = await messageFileBasenames();
    state = {
      cutoff,
      files,
      is_running: true,
      messages_removed: 0,
      next_index: 0,
      processed_files: 0,
      started_at: now,
      threads_changed: 0,
      threads_deleted: 0,
      total_files: files.length,
      trigger: force ? "manual" : "auto",
      updated_at: now
    };
    await writeJsonFile(statePath, state);
  }

  const files = Array.isArray(state.files) ? state.files.map(String) : [];
  const totalFiles = files.length;
  state.total_files = totalFiles;
  if (totalFiles <= 0) {
    return finishChatCleanupState(state, now);
  }

  const batchStart = Math.max(0, Number(state.next_index || 0));
  const startedAt = Date.now();
  let processedThisBatch = 0;

  for (let index = batchStart; index < totalFiles; index += 1) {
    const filename = basename(files[index]);
    const path = resolveStoragePath("messages", filename);
    const messages = await readJsonFile<StoredMessageRow[]>(path, []);
    if (Array.isArray(messages) && messages.length > 0 && !shouldSkipRetentionFile(filename, messages)) {
      const keptMessages = messages.filter((message) => Math.max(0, Number(message.time || 0)) >= Math.max(0, Number(state.cutoff || cutoff)));
      const removedMessages = messages.filter((message) => Math.max(0, Number(message.time || 0)) < Math.max(0, Number(state.cutoff || cutoff)));
      if (removedMessages.length > 0) {
        await deleteAttachmentsFromMessages(removedMessages);
        if (keptMessages.length > 0) {
          await writeJsonFile(path, keptMessages);
        } else {
          await rm(path, { force: true }).catch(() => undefined);
          state.threads_deleted = Math.max(0, Number(state.threads_deleted || 0)) + 1;
        }
        state.messages_removed = Math.max(0, Number(state.messages_removed || 0)) + removedMessages.length;
        state.threads_changed = Math.max(0, Number(state.threads_changed || 0)) + 1;
      }
    }

    processedThisBatch += 1;
    state.next_index = batchStart + processedThisBatch;
    state.processed_files = state.next_index;
    state.updated_at = Math.floor(Date.now() / 1000);
    if (Date.now() - startedAt >= CHAT_RETENTION_TIME_BUDGET_MS) {
      break;
    }
  }

  await writeJsonFile(statePath, state);
  if (Math.max(0, Number(state.next_index || 0)) >= totalFiles) {
    return finishChatCleanupState(state, now);
  }

  return {
    completed: false,
    cutoff: Math.max(0, Number(state.cutoff || 0)),
    messages_removed: Math.max(0, Number(state.messages_removed || 0)),
    processed_files: Math.max(0, Number(state.processed_files || 0)),
    processed_this_batch: processedThisBatch,
    ran: true,
    remaining_files: Math.max(0, totalFiles - Math.max(0, Number(state.processed_files || 0))),
    run_at: now,
    threads_changed: Math.max(0, Number(state.threads_changed || 0)),
    threads_deleted: Math.max(0, Number(state.threads_deleted || 0)),
    total_files: totalFiles,
    trigger: String(state.trigger || "").trim()
  };
}

function normalizeManagedEmailEntries(items: unknown) {
  const entries = Array.isArray(items) ? items : [];
  const seenEmails = new Set<string>();
  const normalizedEntries: Required<ManagedEmailEntry>[] = [];

  entries.forEach((item) => {
    const email = normalizeEmail(typeof item === "object" && item ? (item as ManagedEmailEntry).email : item);
    const note = normalizeAdminNote(typeof item === "object" && item ? (item as ManagedEmailEntry).note : "");
    if (email === "" || seenEmails.has(email)) {
      return;
    }
    seenEmails.add(email);
    normalizedEntries.push({ email, note });
  });

  return normalizedEntries.sort((left, right) => left.email.localeCompare(right.email));
}

async function readVideoUploadAllowlistEntries() {
  return normalizeManagedEmailEntries(await readJsonFile<unknown>(resolveStoragePath("video-upload-allowed-emails.json"), []));
}

async function writeVideoUploadAllowlistEntries(entries: ManagedEmailEntry[]) {
  await writeJsonFile(resolveStoragePath("video-upload-allowed-emails.json"), normalizeManagedEmailEntries(entries));
}

export function canAccessSettingsAdminPanel(email: string) {
  return SETTINGS_ADMIN_EMAILS.includes(normalizeEmail(email));
}

function switchAccountTargetEmail(myEmail: string, users: StoredUser[]) {
  const normalizedMyEmail = normalizeEmail(myEmail);
  const existingEmails = new Set(users.map((user) => normalizeEmail(user.email)).filter(Boolean));
  return SETTINGS_ADMIN_EMAILS.find((email) => email !== normalizedMyEmail && existingEmails.has(email)) || "";
}

async function requireSettingsUser(cookieHeader: string | undefined, csrfToken?: unknown) {
  const myEmail = await resolveAuthenticatedUserEmail(cookieHeader);
  if (myEmail === "") {
    throw new Error("UNAUTHENTICATED");
  }
  if (csrfToken !== undefined && !await verifyPhpCsrfToken(cookieHeader, csrfToken)) {
    throw new Error("CSRF");
  }
  return myEmail;
}

async function requireSettingsAdmin(cookieHeader: string | undefined, csrfToken?: unknown) {
  const myEmail = await requireSettingsUser(cookieHeader, csrfToken);
  if (!canAccessSettingsAdminPanel(myEmail)) {
    throw new Error("DENIED");
  }
  return myEmail;
}

function profileImageUrl(user: StoredUser | undefined) {
  const token = normalizeUploadToken(user?.profile_image?.token);
  const extension = normalizeMediaExtension(user?.profile_image?.ext);
  const uploadedAt = Math.max(0, Number(user?.profile_image?.uploaded_at || 0));
  return token !== "" && extension !== ""
    ? `${migrationApiRoutes.profileImage}?email=${encodeURIComponent(normalizeEmail(user?.email))}${uploadedAt > 0 ? `&v=${uploadedAt}` : ""}`
    : "";
}

async function updateUser(email: string, mutator: (user: StoredUser) => StoredUser): Promise<StoredUser> {
  const normalizedEmail = normalizeEmail(email);
  const users = await readUsers();
  let updatedUser: StoredUser | null = null;
  const nextUsers = users.map((user) => {
    if (normalizeEmail(user.email) !== normalizedEmail) {
      return user;
    }
    updatedUser = mutator({ ...user, email: normalizedEmail });
    return updatedUser;
  });

  if (!updatedUser) {
    throw new Error("USER");
  }

  await writeUsers(nextUsers);
  return updatedUser;
}

async function verifyUserSecret(user: StoredUser, email: string, password: string, authHash: string) {
  if (authHash !== "" && user.auth_hash) {
    return await verifyCompatiblePasswordHash(authHash, user.auth_hash);
  }
  if (password !== "" && user.password) {
    return await verifyCompatiblePasswordHash(password, user.password);
  }
  return false;
}

async function deleteMediaFile(directory: string, media: StoredMedia | null | undefined, forcedExtension?: string) {
  const token = normalizeUploadToken(media?.token);
  const extension = forcedExtension || normalizeMediaExtension(media?.ext);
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

async function deleteMessageAttachments(messages: StoredMessageRow[]) {
  await Promise.all(messages.flatMap((message) => [
    deleteMediaFile("uploads", message.image),
    deleteMediaFile("videos", message.video),
    deleteMediaFile("voices", message.voice),
    deleteMediaFile("pdfs", message.pdf, "pdf"),
    deleteMediaFile("audios", message.audio)
  ]));
}

function conversationStorageKey(userOne: string, userTwo: string) {
  return [normalizeEmail(userOne), normalizeEmail(userTwo)]
    .sort()
    .join("")
    .replace(/[^a-z0-9]/giu, "");
}

async function deleteDirectChatForPair(email: string, otherEmail: string) {
  const messagePath = resolveStoragePath("messages", `${conversationStorageKey(email, otherEmail)}.json`);
  const messages = await readJsonFile<StoredMessageRow[]>(messagePath, []);
  await deleteMessageAttachments(Array.isArray(messages) ? messages : []);
  await rm(messagePath, { force: true }).catch(() => undefined);
  await rm(resolveStoragePath("calls", `${conversationStorageKey(email, otherEmail)}.json`), { force: true }).catch(() => undefined);
}

async function deleteOrRewriteGroupsForUser(email: string) {
  const groups = await readGroups();
  const nextGroups: StoredGroup[] = [];
  const now = Math.floor(Date.now() / 1000);

  for (const group of groups) {
    const members = Array.isArray(group.members) ? group.members.map(normalizeEmail).filter(Boolean) : [];
    if (!members.includes(email)) {
      nextGroups.push(group);
      continue;
    }

    const groupPath = resolveStoragePath("messages", `group_${String(group.id || "").trim().toLowerCase()}.json`);
    const messages = await readJsonFile<StoredMessageRow[]>(groupPath, []);
    const keptMessages = Array.isArray(messages)
      ? messages.filter((message) => normalizeEmail(message.from) !== email)
      : [];
    const removedMessages = Array.isArray(messages)
      ? messages.filter((message) => normalizeEmail(message.from) === email)
      : [];
    await deleteMessageAttachments(removedMessages);

    const nextMembers = members.filter((memberEmail) => memberEmail !== email);
    const nextAdmins = (Array.isArray(group.admins) ? group.admins.map(normalizeEmail).filter(Boolean) : [])
      .filter((adminEmail) => adminEmail !== email);

    if (nextMembers.length < 2) {
      await deleteMessageAttachments(keptMessages);
      await deleteMediaFile("group-profiles", group.avatar);
      await rm(groupPath, { force: true }).catch(() => undefined);
      continue;
    }

    const admins = nextAdmins.length > 0 ? nextAdmins : [nextMembers[0]];
    nextGroups.push({
      ...group,
      admins,
      created_by: normalizeEmail(group.created_by) === email ? admins[0] : group.created_by,
      members: nextMembers,
      updated_at: now
    });
    await writeJsonFile(groupPath, keptMessages);
  }

  await writeGroups(nextGroups);
}

async function deleteAccountSideFiles(email: string) {
  await Promise.all([
    rm(resolveStoragePath("recent", `${createHash("md5").update(email).digest("hex")}.json`), { force: true }),
    rm(resolveStoragePath("read", `${createHash("md5").update(email).digest("hex")}.json`), { force: true }),
    rm(resolveStoragePath("visibility", `${createHash("md5").update(email).digest("hex")}.json`), { force: true })
  ].map((promise) => promise.catch(() => undefined)));
}

async function deleteProfileImage(user: StoredUser | undefined) {
  await deleteMediaFile("profiles", user?.profile_image);
}

function adminDeleteStatePath(email: string) {
  return resolveStoragePath(".admin-account-delete", `${createHash("md5").update(email).digest("hex")}.json`);
}

function adminDeleteRemainingBreakdown(state: AdminAccountDeleteState) {
  const directEmails = Array.isArray(state.direct_chat_emails) ? state.direct_chat_emails : [];
  const directRemaining = Math.max(0, directEmails.length - Math.max(0, Number(state.next_direct_index || 0)));
  return {
    directChats: directRemaining,
    groups: state.groups_done ? 0 : 1,
    profile: state.profile_done ? 0 : 1,
    sessions: state.sessions_done ? 0 : 1,
    sideFiles: state.side_files_done ? 0 : 1,
    userRecord: state.users_done ? 0 : 1
  };
}

function accountDeleteProgressResponse(state: AdminAccountDeleteState, completed: boolean) {
  const remainingBreakdown = completed
    ? { directChats: 0, groups: 0, profile: 0, sessions: 0, sideFiles: 0, userRecord: 0 }
    : adminDeleteRemainingBreakdown(state);
  const remaining = Object.values(remainingBreakdown).reduce((total, value) => total + Math.max(0, Number(value || 0)), 0);
  return {
    completed,
    ok: true as const,
    remaining,
    remainingBreakdown
  };
}

async function deleteSessionsForUser(email: string) {
  const sessionEntries = await readdir(resolveStoragePath("sessions")).catch(() => []);
  await Promise.all(sessionEntries.map(async (entry) => {
    const sessionPath = resolveStoragePath("sessions", basename(entry));
    const sessionPayload = await readFile(sessionPath, "utf8").catch(() => "");
    if (sessionPayload.includes(`"${email}"`)) {
      await rm(sessionPath, { force: true }).catch(() => undefined);
    }
  }));
}

async function readOrInitializeAdminDeleteState(targetEmail: string, users: StoredUser[]) {
  const statePath = adminDeleteStatePath(targetEmail);
  const existingState = await readJsonFile<AdminAccountDeleteState>(statePath, {});
  if (normalizeEmail(existingState.target_email) === targetEmail && Array.isArray(existingState.direct_chat_emails)) {
    return existingState;
  }

  const now = Math.floor(Date.now() / 1000);
  const state: AdminAccountDeleteState = {
    direct_chat_emails: users
      .map((user) => normalizeEmail(user.email))
      .filter((email) => email !== "" && email !== targetEmail),
    groups_done: false,
    next_direct_index: 0,
    profile_done: false,
    sessions_done: false,
    side_files_done: false,
    started_at: now,
    target_email: targetEmail,
    updated_at: now,
    users_done: false
  };
  await writeJsonFile(statePath, state);
  return state;
}

async function processAccountDeleteBatch(targetEmail: string, targetUser: StoredUser, users: StoredUser[]) {
  const statePath = adminDeleteStatePath(targetEmail);
  const state = await readOrInitializeAdminDeleteState(targetEmail, users);
  const directEmails = Array.isArray(state.direct_chat_emails) ? state.direct_chat_emails : [];
  const startedAt = Date.now();
  let processedDirectChats = 0;

  while (Math.max(0, Number(state.next_direct_index || 0)) < directEmails.length) {
    if (processedDirectChats >= ADMIN_DELETE_DIRECT_CHAT_BATCH_SIZE || Date.now() - startedAt >= ADMIN_DELETE_TIME_BUDGET_MS) {
      break;
    }
    const otherEmail = normalizeEmail(directEmails[Math.max(0, Number(state.next_direct_index || 0))]);
    if (otherEmail !== "") {
      await deleteDirectChatForPair(targetEmail, otherEmail);
    }
    state.next_direct_index = Math.max(0, Number(state.next_direct_index || 0)) + 1;
    processedDirectChats += 1;
    state.updated_at = Math.floor(Date.now() / 1000);
  }

  if (Math.max(0, Number(state.next_direct_index || 0)) < directEmails.length) {
    await writeJsonFile(statePath, state);
    return accountDeleteProgressResponse(state, false);
  }

  if (!state.groups_done) {
    if (Date.now() - startedAt >= ADMIN_DELETE_TIME_BUDGET_MS) {
      await writeJsonFile(statePath, state);
      return accountDeleteProgressResponse(state, false);
    }
    await deleteOrRewriteGroupsForUser(targetEmail);
    state.groups_done = true;
    state.updated_at = Math.floor(Date.now() / 1000);
  }

  if (!state.side_files_done) {
    await deleteAccountSideFiles(targetEmail);
    state.side_files_done = true;
  }

  if (!state.profile_done) {
    await deleteProfileImage(targetUser);
    state.profile_done = true;
  }

  if (!state.sessions_done) {
    await deleteSessionsForUser(targetEmail);
    state.sessions_done = true;
  }

  if (!state.users_done) {
    await writeUsers(users.filter((entry) => normalizeEmail(entry.email) !== targetEmail));
    state.users_done = true;
  }

  await rm(statePath, { force: true }).catch(() => undefined);
  return accountDeleteProgressResponse(state, true);
}

async function storeProfileImage(file: ParsedMultipartFile | undefined): Promise<StoredProfileImage | null> {
  if (!file || file.filename.trim() === "" || file.content.length === 0) {
    return null;
  }
  if (file.content.length > PROFILE_IMAGE_MAX_BYTES) {
    throw new Error("حجم عکس پروفایل بیشتر از حد مجاز است.");
  }

  const mime = detectProfileImageMime(file);
  const extension = profileImageExtensionForMime(mime);
  if (mime === "" || extension === "") {
    throw new Error("فرمت عکس پروفایل پشتیبانی نمی‌شود.");
  }

  await mkdir(resolveStoragePath("profiles"), { recursive: true });
  const token = randomBytes(16).toString("hex");
  const path = resolveStoragePath("profiles", `${token}.${extension}`);
  await writeFile(path, file.content, { mode: 0o600 });

  return {
    ext: extension,
    mime,
    size: file.content.length,
    token,
    uploaded_at: Math.floor(Date.now() / 1000)
  };
}

export async function buildSettingsBootstrapFromStorage(
  cookieHeader: string | undefined,
  userAgent: unknown = ""
): Promise<MigrationSettingsBootstrapResponse> {
  const myEmail = await requireSettingsUser(cookieHeader);
  const users = await readUsers();
  const user = users.find((entry) => normalizeEmail(entry.email) === myEmail);
  if (!user) {
    throw new Error("USER");
  }

  const csrfToken = String((await resolvePhpSessionValues(cookieHeader)).csrf_token || "");
  const displayName = normalizeName(user.name) || myEmail;
  const flags = await readSiteFlags();
  const canAccessAdmin = canAccessSettingsAdminPanel(myEmail);
  const currentUserStorageMode = canAccessAdmin ? await readUserStorageMode() : "json";
  const productionFrontendMode = canAccessAdmin ? await readProductionFrontendMode() : "php";
  const chatCleanupStatus = canAccessAdmin ? await readChatCleanupStatus() : null;
  const switchTargetEmail = canAccessAdmin ? switchAccountTargetEmail(myEmail, users) : "";
  const websiteUserCount = canAccessAdmin
    ? users.filter((entry) => normalizeEmail(entry.email) !== "").length
    : 0;
  return {
    avatarInitial: avatarInitial(displayName),
    avatarUrl: profileImageUrl(user),
    csrfToken,
    currentUserCrypto: {
      cryptoVersion: String(user.crypto_version || ""),
      email: myEmail,
      privateKeyBox: validatePrivateKeyBox(user.private_key_box) as CurrentUserCryptoState["privateKeyBox"],
      publicKey: (user.public_key && typeof user.public_key === "object" ? user.public_key : null) as CurrentUserCryptoState["publicKey"]
    },
    displayName,
    email: myEmail,
    canManageStorage: canAccessAdmin,
    canManageFrontendMode: canAccessAdmin,
    canManageVideoUploads: canAccessAdmin,
    canSwitchAccount: canAccessAdmin && switchTargetEmail !== "",
    canViewUserDirectory: canAccessAdmin,
    canViewWebsiteStats: canAccessAdmin,
    chatCleanupStatus,
    currentUserStorageMode,
    currentUserStorageModeLabel: userStorageModeLabel(currentUserStorageMode),
    productionFrontendMode,
    displayWebsiteUserCount: websiteUserCount > 0 ? Math.round(websiteUserCount * 21.53) : 0,
    globalVideoUploadsEnabled: flags.global_video_upload_enabled === true,
    hasAuthHash: !!user.auth_hash,
    hasPrivateKeyBox: validatePrivateKeyBox(user.private_key_box) !== null,
    name: normalizeName(user.name),
    ok: true,
    recentUrl: "/home",
    siteNotice: await buildSiteNoticePayload(myEmail, userAgent),
    switchTargetEmail,
    websiteUserCount
  };
}

export async function switchSettingsAccountFromStorage(
  cookieHeader: string | undefined,
  body: MigrationSettingsSwitchAccountBody
): Promise<MigrationSettingsSwitchAccountResponse> {
  const myEmail = await requireSettingsAdmin(cookieHeader, body.csrf_token);
  const targetEmail = switchAccountTargetEmail(myEmail, await readUsers());
  if (targetEmail === "") {
    throw new Error("امکان جابه‌جایی سریع بین این حساب‌ها برای شما فعال نیست.");
  }

  const session = await rewritePhpSessionUser(cookieHeader, targetEmail);
  return {
    csrfToken: session.csrfToken,
    email: session.email,
    ok: true,
    redirectUrl: "/settings"
  };
}

async function updateSettingsStorageModeUnlocked(
  cookieHeader: string | undefined,
  body: MigrationSettingsStorageModeBody
): Promise<MigrationSettingsStorageModeResponse> {
  await requireSettingsAdmin(cookieHeader, body.csrf_token);
  const mode = normalizeUserStorageMode(body.user_storage_mode);
  const configuredMode = configuredUserStorageMode();
  if (configuredMode !== "" && mode !== configuredMode) {
    throw new Error("برای تغییر منبع کاربران، تنظیمات سرور و راه‌اندازی مجدد لازم است. حالت پنل باید با AFTERU_USER_STORAGE_MODE یکسان بماند.");
  }
  await writeUserStorageMode(mode);
  return {
    label: userStorageModeLabel(mode),
    mode,
    ok: true
  };
}

export async function cleanupSettingsOldMessagesFromStorage(
  cookieHeader: string | undefined,
  body: MigrationSettingsCleanupOldMessagesBody
) {
  await requireSettingsAdmin(cookieHeader, body.csrf_token);
  const result = await cleanupExpiredChatMessages(true);
  return {
    ok: true,
    result,
    status: await readChatCleanupStatus()
  };
}

export async function buildSettingsUserDirectoryFromStorage(
  cookieHeader: string | undefined,
  query: { page?: string; q?: string }
): Promise<MigrationSettingsUserDirectoryResponse> {
  await requireSettingsAdmin(cookieHeader);
  const search = String(query.q || "").trim().toLowerCase();
  const page = Math.max(1, Number(query.page || 1));
  const perPage = 10;
  const rows = (await readUsers())
    .map((user) => {
      const email = normalizeEmail(user.email);
      const name = normalizeName(user.name);
      const displayName = userDisplayName(user, email);
      return {
        avatarInitial: avatarInitial(displayName),
        avatarUrl: profileImageUrl(user),
        email,
        name
      };
    })
    .filter((user) => user.email !== "")
    .filter((user) => search === "" || user.email.includes(search))
    .sort((left, right) => left.email.localeCompare(right.email));
  const total = rows.length;
  const totalPages = Math.max(1, Math.ceil(total / perPage));
  const currentPage = Math.min(page, totalPages);
  const offset = (currentPage - 1) * perPage;

  return {
    ok: true,
    pagination: {
      page: currentPage,
      per_page: perPage,
      query: search,
      total,
      total_pages: totalPages
    },
    users: rows.slice(offset, offset + perPage)
  };
}

export async function buildSettingsVideoUploadAllowlistFromStorage(
  cookieHeader: string | undefined,
  query: { page?: string; q?: string }
) {
  await requireSettingsAdmin(cookieHeader);
  const search = String(query.q || "").trim().toLowerCase();
  const page = Math.max(1, Number(query.page || 1));
  const perPage = 5;
  const entries = (await readVideoUploadAllowlistEntries()).filter((entry) => {
    if (search === "") {
      return true;
    }
    return entry.email.includes(search) || entry.note.toLowerCase().includes(search);
  });
  const total = entries.length;
  const totalPages = Math.max(1, Math.ceil(total / perPage));
  const currentPage = Math.min(page, totalPages);
  const offset = (currentPage - 1) * perPage;
  return {
    entries: entries.slice(offset, offset + perPage),
    ok: true,
    pagination: {
      page: currentPage,
      per_page: perPage,
      total,
      total_pages: totalPages,
      query: search
    }
  };
}

async function updateSettingsGlobalVideoUploadsUnlocked(
  cookieHeader: string | undefined,
  body: MigrationSettingsGlobalVideoUploadsBody
) {
  await requireSettingsAdmin(cookieHeader, body.csrf_token);
  const flags = await readSiteFlags();
  const enabled = body.enabled === true || String(body.enabled) === "1";
  const nextFlags = {
    ...flags,
    global_video_upload_enabled: enabled
  };
  await writeSiteFlags(nextFlags);
  return {
    enabled,
    ok: true
  };
}

async function updateSettingsVideoUploadAllowlistUnlocked(
  cookieHeader: string | undefined,
  body: MigrationSettingsVideoUploadAllowlistActionBody
) {
  await requireSettingsAdmin(cookieHeader, body.csrf_token);
  const action = String(body.action || "");
  const email = normalizeEmail(body.email);
  const note = normalizeAdminNote(body.note);
  if (email === "") {
    throw new Error("ایمیل واردشده معتبر نیست.");
  }

  const entries = await readVideoUploadAllowlistEntries();
  const existingIndex = entries.findIndex((entry) => entry.email === email);
  if (action === "add") {
    if (existingIndex >= 0) {
      throw new Error("این ایمیل از قبل در فهرست مجاز وجود دارد.");
    }
    await writeVideoUploadAllowlistEntries([...entries, { email, note }]);
    return { ok: true };
  }

  if (action === "remove") {
    await writeVideoUploadAllowlistEntries(entries.filter((entry) => entry.email !== email));
    return { ok: true };
  }

  if (action === "update_note") {
    if (existingIndex < 0) {
      throw new Error("ایمیل انتخاب‌شده در فهرست مجاز وجود ندارد.");
    }
    const nextEntries = entries.map((entry) => entry.email === email ? { ...entry, note } : entry);
    await writeVideoUploadAllowlistEntries(nextEntries);
    return { ok: true };
  }

  throw new Error("REQUEST");
}

async function updateSettingsProfileUnlocked(
  cookieHeader: string | undefined,
  body: MigrationSettingsProfileBody
) {
  const myEmail = await requireSettingsUser(cookieHeader, body.csrf_token);
  const name = normalizeName(body.name);
  const updatedUser = await updateUser(myEmail, (user) => {
    if (name === "") {
      const { name: _removedName, ...nextUser } = user;
      return nextUser;
    }
    return {
      ...user,
      name
    };
  });
  const displayName = normalizeName(updatedUser.name) || myEmail;
  return {
    avatarInitial: avatarInitial(displayName),
    avatarUrl: profileImageUrl(updatedUser),
    displayName,
    name: normalizeName(updatedUser.name),
    ok: true
  };
}

async function updateSettingsProfileFromMultipartUnlocked(request: FastifyRequest) {
  const formData = await parseMultipartFormDataRequest(request);
  const myEmail = await requireSettingsUser(request.headers.cookie, formData.fields.csrf_token);
  const name = normalizeName(formData.fields.name);
  const newProfileImage = await storeProfileImage(formData.files.profile_picture);
  let previousProfileImage: StoredProfileImage | null | undefined = null;
  let updatedUser: StoredUser | null = null;

  try {
    updatedUser = await updateUser(myEmail, (user) => {
      previousProfileImage = user.profile_image;
      const nextUser = name === ""
        ? (({ name: _removedName, ...restUser }) => restUser)(user)
        : { ...user, name };
      return newProfileImage ? { ...nextUser, profile_image: newProfileImage } : nextUser;
    });
  } catch (error) {
    if (newProfileImage) {
      await deleteMediaFile("profiles", newProfileImage);
    }
    throw error;
  }

  if (newProfileImage) {
    await deleteMediaFile("profiles", previousProfileImage);
  }

  const displayName = normalizeName(updatedUser.name) || myEmail;
  return {
    avatarInitial: avatarInitial(displayName),
    avatarUrl: profileImageUrl(updatedUser),
    displayName,
    name: normalizeName(updatedUser.name),
    ok: true
  };
}

async function updateSettingsPasswordUnlocked(
  cookieHeader: string | undefined,
  body: MigrationSettingsPasswordBody
) {
  const myEmail = await requireSettingsUser(cookieHeader, body.csrf_token);
  const currentPassword = String(body.current_password || "");
  const currentAuthHash = normalizeAuthHash(body.current_auth_hash);
  const newPassword = String(body.new_password || "");
  const confirmPassword = String(body.confirm_password || "");
  const users = await readUsers();
  const user = users.find((entry) => normalizeEmail(entry.email) === myEmail);
  if (!user) {
    throw new Error("USER");
  }

  if (currentPassword === "" && currentAuthHash === "") {
    throw new Error("برای تغییر رمز عبور، رمز عبور فعلی را وارد کنید.");
  }
  if (!await verifyUserSecret(user, myEmail, currentPassword, currentAuthHash)) {
    throw new Error("رمز عبور فعلی اشتباه است.");
  }

  const validationError = passwordValidationError(newPassword);
  if (validationError !== "") {
    throw new Error(validationError);
  }
  if (newPassword !== confirmPassword) {
    throw new Error("تکرار رمز عبور جدید با آن مطابقت ندارد.");
  }

  let privateKeyBox: ReturnType<typeof validatePrivateKeyBox> = null;
  if (validatePrivateKeyBox(user.private_key_box)) {
    try {
      privateKeyBox = validatePrivateKeyBox(
        typeof body.private_key_box === "string" ? JSON.parse(body.private_key_box) : body.private_key_box
      );
    } catch {
      privateKeyBox = null;
    }
    if (!privateKeyBox) {
      throw new Error("برای تغییر رمز عبور، کلید خصوصی باید با رمز جدید بازبسته شود.");
    }
  }

  const nextAuthHash = deriveAccountAuthHash(newPassword, myEmail);
  const [passwordHash, authHashValue] = await Promise.all([
    hashCompatiblePassword(newPassword),
    nextAuthHash !== "" ? hashCompatiblePassword(nextAuthHash) : Promise.resolve("")
  ]);
  await updateUser(myEmail, (currentUser) => ({
    ...currentUser,
    auth_hash: authHashValue || currentUser.auth_hash,
    password: passwordHash,
    ...(privateKeyBox ? { private_key_box: privateKeyBox } : {})
  }));
  return { ok: true };
}

async function deleteSettingsAccountUnlocked(
  cookieHeader: string | undefined,
  body: MigrationSettingsDeleteAccountBody
): Promise<MigrationSettingsDeleteAccountResponse> {
  const myEmail = await requireSettingsUser(cookieHeader, body.csrf_token);
  if (String(body.confirm || "") !== "yes") {
    throw new Error("برای حذف حساب باید تأیید نهایی انجام شود.");
  }

  const password = String(body.password || "");
  const authHash = normalizeAuthHash(body.auth_hash);
  const users = await readUsers();
  const user = users.find((entry) => normalizeEmail(entry.email) === myEmail);
  if (!user) {
    throw new Error("USER");
  }
  if (password === "" && authHash === "") {
    throw new Error("برای حذف حساب، رمز عبور خود را وارد کنید.");
  }
  if (!await verifyUserSecret(user, myEmail, password, authHash)) {
    throw new Error("رمز عبور واردشده اشتباه است.");
  }

  const result = await processAccountDeleteBatch(myEmail, user, users);
  return {
    ...result,
    redirectUrl: "/"
  };
}

async function adminDeleteSettingsUserUnlocked(
  cookieHeader: string | undefined,
  body: MigrationSettingsAdminDeleteUserBody
): Promise<MigrationSettingsAdminDeleteUserResponse> {
  const myEmail = await requireSettingsAdmin(cookieHeader, body.csrf_token);
  const targetEmail = normalizeEmail(body.target_email);
  if (targetEmail === "") {
    throw new Error("کاربر انتخاب‌شده معتبر نیست.");
  }
  if (targetEmail === myEmail) {
    throw new Error("برای حذف حساب فعلی از بخش حذف حساب همین صفحه استفاده کنید.");
  }

  const users = await readUsers();
  const targetUser = users.find((entry) => normalizeEmail(entry.email) === targetEmail);
  if (!targetUser) {
    throw new Error("کاربر انتخاب‌شده پیدا نشد.");
  }

  return processAccountDeleteBatch(targetEmail, targetUser, users);
}

export async function cleanupExpiredChatMessages(force: boolean) {
  return withStorageMutationLock(() => cleanupExpiredChatMessagesUnlocked(force));
}

export async function updateSettingsStorageModeFromStorage(
  cookieHeader: string | undefined,
  body: MigrationSettingsStorageModeBody
): Promise<MigrationSettingsStorageModeResponse> {
  return withStorageMutationLock(() => updateSettingsStorageModeUnlocked(cookieHeader, body));
}

export async function updateSettingsFrontendModeFromStorage(
  cookieHeader: string | undefined,
  body: MigrationSettingsFrontendModeBody
): Promise<MigrationSettingsFrontendModeResponse> {
  return withStorageMutationLock(async () => {
    await requireSettingsAdmin(cookieHeader, body.csrf_token);
    const requestedMode = String(body.frontend_mode || "").trim().toLowerCase();
    if (requestedMode !== "react" && requestedMode !== "php") {
      throw new Error("REQUEST");
    }
    if (requestedMode === "react" && !(await buildProductionReadinessReport()).ok) {
      throw new Error("بک‌اند Node هنوز آماده نیست و نسخه React فعال نشد.");
    }
    const mode = await writeProductionFrontendMode(requestedMode);
    return {
      mode,
      ok: true,
      redirectUrl: "/settings"
    };
  });
}

export async function updateSettingsGlobalVideoUploadsFromStorage(
  cookieHeader: string | undefined,
  body: MigrationSettingsGlobalVideoUploadsBody
) {
  return withStorageMutationLock(() => updateSettingsGlobalVideoUploadsUnlocked(cookieHeader, body));
}

export async function updateSettingsVideoUploadAllowlistFromStorage(
  cookieHeader: string | undefined,
  body: MigrationSettingsVideoUploadAllowlistActionBody
) {
  return withStorageMutationLock(() => updateSettingsVideoUploadAllowlistUnlocked(cookieHeader, body));
}

export async function updateSettingsProfileFromStorage(
  cookieHeader: string | undefined,
  body: MigrationSettingsProfileBody
) {
  return withStorageMutationLock(() => updateSettingsProfileUnlocked(cookieHeader, body));
}

export async function updateSettingsProfileFromMultipartStorage(request: FastifyRequest) {
  return withStorageMutationLock(() => updateSettingsProfileFromMultipartUnlocked(request));
}

export async function updateSettingsPasswordFromStorage(
  cookieHeader: string | undefined,
  body: MigrationSettingsPasswordBody
) {
  return withStorageMutationLock(() => updateSettingsPasswordUnlocked(cookieHeader, body));
}

export async function deleteSettingsAccountFromStorage(
  cookieHeader: string | undefined,
  body: MigrationSettingsDeleteAccountBody
): Promise<MigrationSettingsDeleteAccountResponse> {
  return withStorageMutationLock(() => deleteSettingsAccountUnlocked(cookieHeader, body));
}

export async function adminDeleteSettingsUserFromStorage(
  cookieHeader: string | undefined,
  body: MigrationSettingsAdminDeleteUserBody
): Promise<MigrationSettingsAdminDeleteUserResponse> {
  return withStorageMutationLock(() => adminDeleteSettingsUserUnlocked(cookieHeader, body));
}
