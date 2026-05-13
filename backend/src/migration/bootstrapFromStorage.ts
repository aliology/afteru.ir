import { readFile, stat } from "node:fs/promises";
import { migrationApiRoutes } from "@afteru/shared";
import type {
  ChatPublicKeyJwk,
  CurrentUserCryptoState,
  MigrationChatBootstrapResponse,
  MigrationPreviewAvatarEntry,
  MigrationRecentBootstrapResponse
} from "@afteru/shared";
import { resolveAuthenticatedUserEmail, resolvePhpSessionValues } from "./phpSession";
import { buildSiteNoticePayload } from "./siteNoticeFromStorage";
import { resolveStoragePath } from "./storagePaths";

const IMAGE_UPLOAD_MAX_BYTES = 20 * 1024 * 1024;
const VIDEO_UPLOAD_MAX_BYTES = 200 * 1024 * 1024;
const ELEVATED_MEDIA_UPLOAD_MULTIPLIER = 5;
const AUDIO_UPLOAD_MAX_BYTES = 20 * 1024 * 1024;
const PDF_UPLOAD_MAX_BYTES = 20 * 1024 * 1024;
const VOICE_UPLOAD_MAX_BYTES = 2 * 1024 * 1024;
const VOICE_MAX_DURATION_SECONDS = 90;
const VOICE_RECORDING_BITS_PER_SECOND = 24000;
const CALL_AUDIO_MAX_BYTES = 1572864;
const CALL_AUDIO_MAX_DURATION_SECONDS = 20;
const CALL_VIDEO_MAX_BYTES = 3145728;
const CALL_VIDEO_MAX_DURATION_SECONDS = 4;
const DEFAULT_MEDIA_RETENTION_HOURS = 24;
const EXTENDED_MEDIA_RETENTION_HOURS = 72;
const APP_DOWNLOAD_URL = "https://afteru.ir/app.apk";

interface StoredProfileImage {
  token?: string;
  ext?: string;
  uploaded_at?: number;
}

interface StoredUser {
  crypto_version?: string;
  email?: string;
  name?: string;
  private_key_box?: CurrentUserCryptoState["privateKeyBox"];
  profile_image?: StoredProfileImage | null;
  public_key?: unknown;
}

interface StoredGroup {
  avatar?: StoredProfileImage | null;
  admins?: string[];
  id?: string;
  members?: string[];
  name?: string;
}

interface VideoUploadAllowlistEntry {
  email?: string;
}

function normalizeEmail(value: unknown) {
  const normalized = String(value || "").trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(normalized) ? normalized : "";
}

function normalizeName(value: unknown) {
  return String(value || "").trim().replace(/\s+/gu, " ");
}

function normalizeGroupId(value: unknown) {
  const normalized = String(value || "").trim().toLowerCase();
  return /^[a-f0-9]{16}$/u.test(normalized) ? normalized : "";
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
  return pair.length === 2 ? Buffer.from(`${pair[0]}|${pair[1]}`, "utf8").toString("base64") : "";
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

async function readJsonFile<T>(path: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await readFile(path, "utf8")) as T;
  } catch {
    return fallback;
  }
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
  return users.filter((user) => normalizeEmail(user.email) !== "");
}

async function readGroups() {
  const groups = await readJsonFile<StoredGroup[]>(resolveStoragePath("groups.json"), []);
  return groups
    .map((group) => ({
      ...group,
      admins: normalizeEmailList(group.admins),
      id: normalizeGroupId(group.id),
      members: normalizeEmailList(group.members),
      name: normalizeName(group.name)
    }))
    .filter((group) => group.id !== "" && group.name !== "" && group.members.length >= 2);
}

function userMapByEmail(users: StoredUser[]) {
  return new Map(users.map((user) => [normalizeEmail(user.email), user] as const).filter(([email]) => email !== ""));
}

function displayNameForUser(user: StoredUser | undefined, email: string) {
  return normalizeName(user?.name) || emailLocalPart(email);
}

async function profileImageUrl(user: StoredUser | undefined) {
  const email = normalizeEmail(user?.email);
  const image = user?.profile_image || null;
  const token = String(image?.token || "").trim().toLowerCase();
  const ext = String(image?.ext || "").trim().toLowerCase();
  const uploadedAt = Math.max(0, Number(image?.uploaded_at || 0));
  if (email === "" || !/^[a-f0-9]{32}$/u.test(token) || !/^(jpe?g|png|webp|gif)$/u.test(ext) || uploadedAt <= 0) {
    return "";
  }

  return await fileExists(resolveStoragePath("profiles", `${token}.${ext}`))
    ? `${migrationApiRoutes.profileImage}?email=${encodeURIComponent(email)}&v=${uploadedAt}`
    : "";
}

async function groupAvatarUrl(group: StoredGroup | undefined) {
  const groupId = normalizeGroupId(group?.id);
  const avatar = group?.avatar || null;
  const token = String(avatar?.token || "").trim().toLowerCase();
  const ext = String(avatar?.ext || "").trim().toLowerCase();
  const uploadedAt = Math.max(0, Number(avatar?.uploaded_at || 0));
  if (groupId === "" || !/^[a-f0-9]{32}$/u.test(token) || !/^(jpe?g|png|webp|gif)$/u.test(ext) || uploadedAt <= 0) {
    return "";
  }

  return await fileExists(resolveStoragePath("group-profiles", `${token}.${ext}`))
    ? `${migrationApiRoutes.groupAvatar}?gid=${encodeURIComponent(groupId)}&v=${uploadedAt}`
    : "";
}

function isValidBase64Url(value: unknown, maxLength: number) {
  return typeof value === "string" && value.length > 0 && value.length <= maxLength && /^[A-Za-z0-9_-]+$/u.test(value);
}

function validatePublicKeyJwk(value: unknown): ChatPublicKeyJwk | null {
  const record = value && typeof value === "object" ? value as Record<string, unknown> : null;
  if (!record || record.kty !== "RSA" || !isValidBase64Url(record.n, 12000) || !isValidBase64Url(record.e, 128)) {
    return null;
  }

  const n = String(record.n);
  const e = String(record.e);
  return {
    alg: "RSA-OAEP-256",
    e,
    ext: true,
    key_ops: ["encrypt"],
    kty: "RSA",
    n
  };
}

function currentUserCryptoState(user: StoredUser | undefined, email: string): CurrentUserCryptoState | null {
  if (!user) {
    return null;
  }

  return {
    cryptoVersion: user.crypto_version || null,
    email,
    privateKeyBox: user.private_key_box || null,
    publicKey: validatePublicKeyJwk(user.public_key)
  };
}

async function readCsrfToken(cookieHeader: string | undefined) {
  const sessionValues = await resolvePhpSessionValues(cookieHeader);
  return typeof sessionValues.csrf_token === "string" ? sessionValues.csrf_token : "";
}

async function readVideoUploadAllowedEmails() {
  const payload = await readJsonFile<Array<string | VideoUploadAllowlistEntry>>(
    resolveStoragePath("video-upload-allowed-emails.json"),
    []
  );
  return normalizeEmailList(payload.map((entry) => typeof entry === "string" ? entry : entry.email));
}

async function globalVideoUploadsEnabled() {
  const flags = await readJsonFile<Record<string, unknown>>(resolveStoragePath("site-flags.json"), {});
  return flags.global_video_upload_enabled === true;
}

function uploadLimitLabel(bytes: number) {
  if (bytes <= 0) {
    return "نامشخص";
  }

  const units = ["بایت", "کیلوبایت", "مگابایت", "گیگابایت"];
  let value = bytes;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }

  const roundedValue = value >= 10 || unitIndex === 0 ? Math.round(value) : Math.round(value * 10) / 10;
  return `${roundedValue} ${units[unitIndex]}`;
}

async function buildUploadLimits(myEmail: string): Promise<MigrationChatBootstrapResponse["uploadLimits"]> {
  const allowedEmails = await readVideoUploadAllowedEmails();
  const hasElevatedLimits = allowedEmails.includes(myEmail);
  const limitMultiplier = hasElevatedLimits ? ELEVATED_MEDIA_UPLOAD_MULTIPLIER : 1;
  const imageMaxBytes = IMAGE_UPLOAD_MAX_BYTES * limitMultiplier;
  const videoMaxBytes = VIDEO_UPLOAD_MAX_BYTES * limitMultiplier;

  return {
    audioMaxBytes: AUDIO_UPLOAD_MAX_BYTES,
    audioMaxLabel: uploadLimitLabel(AUDIO_UPLOAD_MAX_BYTES),
    callAudioMaxBytes: CALL_AUDIO_MAX_BYTES,
    callAudioMaxDurationSeconds: CALL_AUDIO_MAX_DURATION_SECONDS,
    callVideoMaxBytes: CALL_VIDEO_MAX_BYTES,
    callVideoMaxDurationSeconds: CALL_VIDEO_MAX_DURATION_SECONDS,
    enableVideoUploads: (await globalVideoUploadsEnabled()) || allowedEmails.includes(myEmail),
    enableVoiceMessages: true,
    imageMaxBytes,
    imageMaxLabel: uploadLimitLabel(imageMaxBytes),
    mediaRetentionHours: allowedEmails.includes(myEmail) ? EXTENDED_MEDIA_RETENTION_HOURS : DEFAULT_MEDIA_RETENTION_HOURS,
    pdfMaxBytes: PDF_UPLOAD_MAX_BYTES,
    pdfMaxLabel: uploadLimitLabel(PDF_UPLOAD_MAX_BYTES),
    videoMaxBytes,
    videoMaxLabel: uploadLimitLabel(videoMaxBytes),
    voiceMaxBytes: VOICE_UPLOAD_MAX_BYTES,
    voiceMaxDurationSeconds: VOICE_MAX_DURATION_SECONDS,
    voiceRecordingBitsPerSecond: VOICE_RECORDING_BITS_PER_SECOND
  };
}

async function buildAvatarEntry(user: StoredUser | undefined, label: string): Promise<MigrationPreviewAvatarEntry> {
  return {
    initial: avatarInitial(label),
    url: await profileImageUrl(user)
  };
}

async function buildEmailMetadata(emails: string[], users: StoredUser[]) {
  const usersByEmail = userMapByEmail(users);
  const emailNameMap: Record<string, string> = {};
  const emailAvatarMap: Record<string, MigrationPreviewAvatarEntry> = {};

  for (const email of normalizeEmailList(emails)) {
    const user = usersByEmail.get(email);
    const label = displayNameForUser(user, email);
    emailNameMap[email] = label;
    emailAvatarMap[email] = await buildAvatarEntry(user, label);
  }

  return { emailAvatarMap, emailNameMap };
}

function isIosUserAgent(userAgent: string) {
  return /\b(iPhone|iPad|iPod)\b/iu.test(userAgent) || (userAgent.includes("Macintosh") && userAgent.includes("Mobile/"));
}

function isEmbeddedAppUserAgent(userAgent: string) {
  return userAgent.includes("AfteruAppWebView") || /(?:;\s*wv\)|\bwv\b)/iu.test(userAgent);
}

export async function buildRecentBootstrapResponse(
  cookieHeader: string | undefined,
  userAgent = ""
): Promise<MigrationRecentBootstrapResponse> {
  const myEmail = await resolveAuthenticatedUserEmail(cookieHeader);
  if (myEmail === "") {
    throw new Error("UNAUTHENTICATED");
  }

  const users = await readUsers();
  const currentUser = userMapByEmail(users).get(myEmail);
  const currentUserName = displayNameForUser(currentUser, myEmail);

  return {
    appDownloadUrl: APP_DOWNLOAD_URL,
    csrfToken: await readCsrfToken(cookieHeader),
    currentUserAvatarInitial: avatarInitial(currentUserName),
    currentUserAvatarUrl: await profileImageUrl(currentUser),
    currentUserEmail: myEmail,
    currentUserName,
    legacyHomeUrl: "home",
    logoutApiUrl: migrationApiRoutes.recentHomeLogout,
    noticeAdminChatUrl: `react-chat-preview?cid=${encodeURIComponent(buildCid(myEmail, "admin@afteru.ir"))}`,
    ok: true,
    pageTitle: "Afteru",
    pollIntervalMs: 12000,
    recentThreadsApiUrl: migrationApiRoutes.recentThreads,
    settingsUrl: "/settings",
    showAppDownload: !isEmbeddedAppUserAgent(userAgent) && !isIosUserAgent(userAgent),
    siteNotice: await buildSiteNoticePayload(myEmail, userAgent)
  };
}

export async function buildChatBootstrapResponse(
  cookieHeader: string | undefined,
  query: { cid?: string; gid?: string },
  userAgent: unknown = ""
): Promise<MigrationChatBootstrapResponse> {
  const myEmail = await resolveAuthenticatedUserEmail(cookieHeader);
  if (myEmail === "") {
    throw new Error("UNAUTHENTICATED");
  }

  const [users, groups] = await Promise.all([readUsers(), readGroups()]);
  const usersByEmail = userMapByEmail(users);
  const currentUser = usersByEmail.get(myEmail);
  const groupId = normalizeGroupId(query.gid);
  const csrfToken = await readCsrfToken(cookieHeader);

  if (groupId !== "") {
    const group = groups.find((entry) => entry.id === groupId);
    if (!group || !group.members.includes(myEmail)) {
      throw new Error("NOT_FOUND");
    }

    const missingMember = group.members.find((email) => !usersByEmail.has(email));
    if (missingMember) {
      throw new Error("MEMBER_NOT_FOUND");
    }

    const { emailAvatarMap, emailNameMap } = await buildEmailMetadata(group.members, users);
    const groupMemberKeys = Object.fromEntries(group.members.map((email) => [
      email,
      validatePublicKeyJwk(usersByEmail.get(email)?.public_key)
    ]));
    const groupMembers = await Promise.all(group.members.map(async (email) => {
      const user = usersByEmail.get(email);
      const label = displayNameForUser(user, email);
      return {
        avatarInitial: avatarInitial(label),
        avatarUrl: await profileImageUrl(user),
        chatUrl: email === myEmail ? "" : `react-chat-preview?cid=${encodeURIComponent(buildCid(myEmail, email))}&backend=api`,
        email,
        isAdmin: group.admins.includes(email),
        isSelf: email === myEmail,
        label
      };
    }));

    return {
      apiUrl: migrationApiRoutes.accountAction,
      canManageGroup: group.admins.includes(myEmail),
      chatFetchApiUrl: migrationApiRoutes.chatFetch,
      cid: "",
      csrfToken,
      currentUserCrypto: currentUserCryptoState(currentUser, myEmail),
      emailAvatarMap,
      emailNameMap,
      gid: groupId,
      groupMemberKeys,
      groupMemberCount: group.members.length,
      groupMembers,
      myEmail,
      ok: true,
      otherEmail: "",
      otherPublicKey: null,
      pageTitle: group.name,
      pollIntervalMs: 8000,
      threadAvatarInitial: avatarInitial(group.name, "گ"),
      threadAvatarUrl: await groupAvatarUrl(group),
      threadSubtitle: "گفت‌وگوی گروهی",
      threadTitle: group.name,
      threadType: "group",
      uploadLimits: await buildUploadLimits(myEmail),
      siteNotice: await buildSiteNoticePayload(myEmail, userAgent)
    };
  }

  const chatPair = decodeCid(String(query.cid || ""));
  if (!chatPair || !chatPair.includes(myEmail)) {
    throw new Error("NOT_FOUND");
  }

  const otherEmail = myEmail === chatPair[0] ? chatPair[1] : chatPair[0];
  if (!usersByEmail.has(chatPair[0]) || !usersByEmail.has(chatPair[1])) {
    throw new Error("NOT_FOUND");
  }

  const { emailAvatarMap, emailNameMap } = await buildEmailMetadata(chatPair, users);
  const otherUser = usersByEmail.get(otherEmail);
  const threadTitle = emailNameMap[otherEmail] || emailLocalPart(otherEmail);

  return {
    apiUrl: migrationApiRoutes.accountAction,
    chatFetchApiUrl: migrationApiRoutes.chatFetch,
    cid: buildCid(chatPair[0], chatPair[1]),
    csrfToken,
    currentUserCrypto: currentUserCryptoState(currentUser, myEmail),
    emailAvatarMap,
    emailNameMap,
    gid: "",
    groupMemberKeys: {},
    groupMemberCount: 0,
    groupMembers: [],
    canManageGroup: false,
    myEmail,
    ok: true,
    otherEmail,
    otherPublicKey: validatePublicKeyJwk(otherUser?.public_key),
    pageTitle: threadTitle,
    pollIntervalMs: 8000,
    threadAvatarInitial: avatarInitial(threadTitle),
    threadAvatarUrl: await profileImageUrl(otherUser),
    threadSubtitle: "گفت‌وگوی خصوصی",
    threadTitle,
    threadType: "direct",
    uploadLimits: await buildUploadLimits(myEmail),
    siteNotice: await buildSiteNoticePayload(myEmail, userAgent)
  };
}
