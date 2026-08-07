import { readdir, readFile, stat } from "node:fs/promises";
import {
  buildMigrationQueryParams,
  mapNormalizedPhpChatFetchPayloadToMigrationChatFetchResponse,
  mapPhpMessageNotificationsToMigrationMessageNotificationsResponse,
  normalizePhpChatFetchPayload,
  normalizePhpMessageNotificationsResponse
} from "@afteru/shared";
import { buildChatFetchResponse } from "./chatFetchFromStorage";
import { resolveAuthenticatedUserEmail } from "./phpSession";
import { buildRecentThreadsResponse } from "./recentThreadsFromStorage";
import { resolveStoragePath, resolveStorageRoot } from "./storagePaths";
import { canAccessSettingsAdminPanel } from "./settingsFromStorage";

interface MigrationDiagnosticCheck {
  detail?: string;
  name: string;
  ok: boolean;
}

interface MigrationParityDiagnostic {
  detail?: string;
  kind: string;
  matched: boolean;
  nodeCount: number;
  phpCount: number;
}

function normalizeBaseUrl(value: string | undefined) {
  return String(value || "").trim().replace(/\/+$/u, "");
}

function normalizeString(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function normalizeGroupId(value: unknown) {
  const normalized = normalizeString(value).toLowerCase();
  return /^[a-f0-9]{16}$/u.test(normalized) ? normalized : "";
}

function normalizeCid(value: unknown) {
  return normalizeString(value);
}

function buildLegacyApiUrl(legacyWebBaseUrl: string, payload: Record<string, string | undefined>) {
  return `${legacyWebBaseUrl}/api.php?${buildMigrationQueryParams(payload).toString()}`;
}

function buildCookieHeaders(cookieHeader: string | undefined) {
  const normalizedCookieHeader = normalizeString(cookieHeader);
  return normalizedCookieHeader === "" ? undefined : { cookie: normalizedCookieHeader };
}

async function fetchLegacyJsonPayload(
  legacyWebBaseUrl: string,
  cookieHeader: string | undefined,
  payload: Record<string, string | undefined>
) {
  const response = await fetch(buildLegacyApiUrl(legacyWebBaseUrl, payload), {
    headers: buildCookieHeaders(cookieHeader)
  });
  const responseText = await response.text();
  if (!response.ok) {
    throw new Error(responseText || `Legacy PHP request failed with status ${response.status}.`);
  }

  return responseText.trim() === "" ? null : JSON.parse(responseText) as unknown;
}

async function pathIsDirectory(path: string) {
  try {
    return (await stat(path)).isDirectory();
  } catch {
    return false;
  }
}

async function pathIsReadableFile(path: string) {
  try {
    const info = await stat(path);
    if (!info.isFile()) {
      return false;
    }

    await readFile(path, { encoding: "utf8", flag: "r" });
    return true;
  } catch {
    return false;
  }
}

async function countDirectoryEntries(path: string) {
  try {
    return (await readdir(path)).length;
  } catch {
    return -1;
  }
}

function buildCheck(name: string, ok: boolean, detail?: string): MigrationDiagnosticCheck {
  return {
    name,
    ok,
    ...(detail ? { detail } : {})
  };
}

function compareStringArrays(leftValues: string[], rightValues: string[]) {
  const left = [...leftValues].sort();
  const right = [...rightValues].sort();
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

async function buildRecentThreadsParityDiagnostic(
  legacyWebBaseUrl: string,
  cookieHeader: string | undefined
): Promise<MigrationParityDiagnostic> {
  const [nodePayload, phpPayload] = await Promise.all([
    buildRecentThreadsResponse(cookieHeader, 0),
    fetchLegacyJsonPayload(legacyWebBaseUrl, cookieHeader, {
      action: "message_notifications",
      since: "0"
    }).then((payload) => mapPhpMessageNotificationsToMigrationMessageNotificationsResponse(
      normalizePhpMessageNotificationsResponse(payload)
    ))
  ]);

  const nodeThreadIds = nodePayload.threads.map((thread) => thread.threadId);
  const phpThreadIds = phpPayload.threads.map((thread) => thread.threadId);
  const matched = compareStringArrays(nodeThreadIds, phpThreadIds);

  return {
    kind: "recentThreads",
    matched,
    nodeCount: nodeThreadIds.length,
    phpCount: phpThreadIds.length,
    ...(matched ? {} : { detail: "Thread ID sets differ between Node storage reader and PHP endpoint." })
  };
}

async function buildChatFetchParityDiagnostic(
  legacyWebBaseUrl: string,
  cookieHeader: string | undefined,
  query: { cid?: string; gid?: string }
): Promise<MigrationParityDiagnostic | null> {
  const groupId = normalizeGroupId(query.gid);
  const cid = groupId === "" ? normalizeCid(query.cid) : "";
  if (groupId === "" && cid === "") {
    return null;
  }

  const legacyPayload = {
    action: "fetch",
    cid: cid || undefined,
    gid: groupId || undefined,
    include_meta: "1",
    last: "0",
    limit: "50",
    peek: "1"
  };

  const [nodePayload, phpPayload] = await Promise.all([
    buildChatFetchResponse(cookieHeader, {
      cid,
      gid: groupId,
      last: "0",
      limit: "50"
    }),
    fetchLegacyJsonPayload(legacyWebBaseUrl, cookieHeader, legacyPayload).then((payload) => (
      mapNormalizedPhpChatFetchPayloadToMigrationChatFetchResponse(normalizePhpChatFetchPayload(payload))
    ))
  ]);

  const nodeMessageIds = nodePayload.messages.map((message) => message.id);
  const phpMessageIds = phpPayload.messages.map((message) => message.id);
  const matched = compareStringArrays(nodeMessageIds, phpMessageIds);

  return {
    kind: "chatFetch",
    matched,
    nodeCount: nodeMessageIds.length,
    phpCount: phpMessageIds.length,
    ...(matched ? {} : { detail: "Fetched message ID sets differ between Node storage reader and PHP endpoint." })
  };
}

async function buildParityDiagnostics(
  legacyWebBaseUrl: string,
  cookieHeader: string | undefined,
  query: { cid?: string; gid?: string }
) {
  const parity: MigrationParityDiagnostic[] = [];
  try {
    parity.push(await buildRecentThreadsParityDiagnostic(legacyWebBaseUrl, cookieHeader));
  } catch (error) {
    parity.push({
      detail: error instanceof Error ? error.message : "Recent thread parity check failed.",
      kind: "recentThreads",
      matched: false,
      nodeCount: 0,
      phpCount: 0
    });
  }

  try {
    const chatParity = await buildChatFetchParityDiagnostic(legacyWebBaseUrl, cookieHeader, query);
    if (chatParity) {
      parity.push(chatParity);
    }
  } catch (error) {
    parity.push({
      detail: error instanceof Error ? error.message : "Chat fetch parity check failed.",
      kind: "chatFetch",
      matched: false,
      nodeCount: 0,
      phpCount: 0
    });
  }

  return parity;
}

export async function buildMigrationDiagnosticsResponse(
  cookieHeader: string | undefined,
  query: { cid?: string; gid?: string } = {}
) {
  const storageRoot = resolveStorageRoot();
  const legacyWebBaseUrl = normalizeBaseUrl(process.env.LEGACY_WEB_BASE_URL);
  const authenticatedUserEmail = await resolveAuthenticatedUserEmail(cookieHeader);
  if (authenticatedUserEmail === "") {
    throw new Error("UNAUTHENTICATED");
  }
  if (!canAccessSettingsAdminPanel(authenticatedUserEmail)) {
    throw new Error("DENIED");
  }

  const storageRootExists = await pathIsDirectory(storageRoot);
  const sessionsDirectory = resolveStoragePath("sessions");
  const messagesDirectory = resolveStoragePath("messages");
  const recentDirectory = resolveStoragePath("recent");
  const usersPath = resolveStoragePath("users.json");
  const groupsPath = resolveStoragePath("groups.json");
  const serverFallbackKeyPath = resolveStoragePath("server_fallback.key");

  const checks: MigrationDiagnosticCheck[] = [
    buildCheck("legacyWebBaseUrlConfigured", legacyWebBaseUrl !== ""),
    buildCheck("storageRootReadable", storageRootExists, storageRoot),
    buildCheck("sessionsDirectoryReadable", await pathIsDirectory(sessionsDirectory), sessionsDirectory),
    buildCheck("messagesDirectoryReadable", await pathIsDirectory(messagesDirectory), messagesDirectory),
    buildCheck("recentDirectoryReadable", await pathIsDirectory(recentDirectory), recentDirectory),
    buildCheck("usersFileReadable", await pathIsReadableFile(usersPath), usersPath),
    buildCheck("groupsFileReadable", await pathIsReadableFile(groupsPath), groupsPath),
    buildCheck("serverFallbackKeyReadable", await pathIsReadableFile(serverFallbackKeyPath), serverFallbackKeyPath),
    buildCheck("phpSessionResolved", authenticatedUserEmail !== "")
  ];

  const parity = legacyWebBaseUrl !== "" && authenticatedUserEmail !== ""
    ? await buildParityDiagnostics(legacyWebBaseUrl, cookieHeader, query)
    : [];
  const ready = checks.every((check) => check.ok) && parity.every((entry) => entry.matched);

  return {
    ok: true,
    ready,
    authenticated: authenticatedUserEmail !== "",
    authenticatedUserEmail,
    config: {
      legacyWebBaseUrlConfigured: legacyWebBaseUrl !== "",
      storageRoot,
      storageRootSource: String(process.env.CHAT_STORAGE_DIR || "").trim() !== "" ? "CHAT_STORAGE_DIR" : "default"
    },
    counts: {
      messages: await countDirectoryEntries(messagesDirectory),
      recent: await countDirectoryEntries(recentDirectory),
      sessions: await countDirectoryEntries(sessionsDirectory)
    },
    checks,
    parity
  };
}
