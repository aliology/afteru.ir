import type {
  MigrationChatFetchResponse,
  MigrationChatMessageRow
} from "@afteru/shared";
import { buildChatTransportContext } from "../lib/migrationTransportContext";
import {
  buildChatClearForMeUrl,
  buildChatDeleteMessageForMeUrl,
  buildChatEditOwnMessageUrl,
  buildChatFetchUrl,
  buildChatMarkVoicePlayedUrl,
  buildChatReactMessageUrl,
  buildChatSendUrl
} from "../migrationConfig";
import { resolveMigrationChatApi } from "../lib/migrationBackendResolver";
import type { MigrationChatTransportContext, MigrationTransportContext } from "../migrationTypes";

export function fetchChatMessagesPage(
  config: MigrationChatTransportContext,
  lastCursorTime: number,
  beforeCursorTime = 0,
  limit = 0
): Promise<MigrationChatFetchResponse> {
  const transport = buildChatTransportContext(config);

  return resolveMigrationChatApi(transport).fetchChatMessages(
    buildChatFetchUrl(transport, lastCursorTime, beforeCursorTime, limit),
    {
      credentials: "same-origin",
      cache: "no-store"
    }
  );
}

export function editOwnChatMessage(
  config: MigrationTransportContext,
  body: URLSearchParams
) {
  return resolveMigrationChatApi(config).editOwnMessage(buildChatEditOwnMessageUrl(config), body);
}

export function sendChatMessage(
  config: MigrationTransportContext,
  init?: RequestInit
): Promise<MigrationChatMessageRow> {
  return resolveMigrationChatApi(config).sendMessage(buildChatSendUrl(config), init);
}

export function sendChatMessageWithUploadProgress(
  config: MigrationTransportContext,
  body: FormData,
  timeoutMs: number,
  onProgress?: (progressValue: number) => void
): Promise<MigrationChatMessageRow> {
  return resolveMigrationChatApi(config).sendMessageWithUploadProgress(
    buildChatSendUrl(config),
    body,
    timeoutMs,
    onProgress
  );
}

export function deleteChatMessageForMe(
  config: MigrationTransportContext,
  body: URLSearchParams
) {
  return resolveMigrationChatApi(config).deleteMessageForMe(buildChatDeleteMessageForMeUrl(config), body);
}

export function clearChatForMe(
  config: MigrationTransportContext,
  body: URLSearchParams
) {
  return resolveMigrationChatApi(config).clearChatForMe(buildChatClearForMeUrl(config), body);
}

export function reactToChatMessage(
  config: MigrationTransportContext,
  body: URLSearchParams
) {
  return resolveMigrationChatApi(config).setMessageReaction(buildChatReactMessageUrl(config), body);
}

export function markChatVoicePlayed(
  config: MigrationTransportContext,
  body: URLSearchParams
) {
  return resolveMigrationChatApi(config).markVoicePlayed(buildChatMarkVoicePlayedUrl(config), body);
}
