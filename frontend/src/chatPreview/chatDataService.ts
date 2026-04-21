import type {
  NormalizedPhpChatFetchPayload,
  PhpChatMessageRow
} from "@afteru/shared";
import { buildChatFetchUrl, buildChatSendUrl } from "../migrationConfig";
import { resolveMigrationChatApi } from "../lib/migrationBackendResolver";
import type { MigrationRuntimeConfig } from "../migrationTypes";

export function fetchChatMessagesPage(
  config: Pick<MigrationRuntimeConfig, "backendApiUrl" | "backendKind" | "chatFetchApiUrl" | "cid" | "gid">,
  lastCursorTime: number,
  beforeCursorTime = 0,
  limit = 0
): Promise<NormalizedPhpChatFetchPayload> {
  return resolveMigrationChatApi(config).fetchChatMessages(
    buildChatFetchUrl(config as MigrationRuntimeConfig, lastCursorTime, beforeCursorTime, limit),
    {
      credentials: "same-origin",
      cache: "no-store"
    }
  );
}

export function editOwnChatMessage(
  config: Pick<MigrationRuntimeConfig, "apiUrl" | "backendApiUrl" | "backendKind">,
  body: URLSearchParams
) {
  return resolveMigrationChatApi(config).editOwnMessage(buildChatSendUrl(config as MigrationRuntimeConfig), body);
}

export function sendChatMessage(
  config: Pick<MigrationRuntimeConfig, "apiUrl" | "backendApiUrl" | "backendKind">,
  init?: RequestInit
): Promise<PhpChatMessageRow> {
  return resolveMigrationChatApi(config).sendMessage(buildChatSendUrl(config as MigrationRuntimeConfig), init);
}

export function sendChatMessageWithUploadProgress(
  config: Pick<MigrationRuntimeConfig, "apiUrl" | "backendApiUrl" | "backendKind">,
  body: FormData,
  timeoutMs: number,
  onProgress?: (progressValue: number) => void
): Promise<PhpChatMessageRow> {
  return resolveMigrationChatApi(config).sendMessageWithUploadProgress(
    buildChatSendUrl(config as MigrationRuntimeConfig),
    body,
    timeoutMs,
    onProgress
  );
}

export function deleteChatMessageForMe(
  config: Pick<MigrationRuntimeConfig, "apiUrl" | "backendApiUrl" | "backendKind">,
  body: URLSearchParams
) {
  return resolveMigrationChatApi(config).deleteMessageForMe(buildChatSendUrl(config as MigrationRuntimeConfig), body);
}

export function clearChatForMe(
  config: Pick<MigrationRuntimeConfig, "apiUrl" | "backendApiUrl" | "backendKind">,
  body: URLSearchParams
) {
  return resolveMigrationChatApi(config).clearChatForMe(buildChatSendUrl(config as MigrationRuntimeConfig), body);
}

export function reactToChatMessage(
  config: Pick<MigrationRuntimeConfig, "apiUrl" | "backendApiUrl" | "backendKind">,
  body: URLSearchParams
) {
  return resolveMigrationChatApi(config).setMessageReaction(buildChatSendUrl(config as MigrationRuntimeConfig), body);
}

export function markChatVoicePlayed(
  config: Pick<MigrationRuntimeConfig, "apiUrl" | "backendApiUrl" | "backendKind">,
  body: URLSearchParams
) {
  return resolveMigrationChatApi(config).markVoicePlayed(buildChatSendUrl(config as MigrationRuntimeConfig), body);
}
