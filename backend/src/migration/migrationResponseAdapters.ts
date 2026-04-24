import {
  mapNormalizedPhpChatFetchPayloadToMigrationChatFetchResponse,
  mapNormalizedPhpReadStateResponseToMigrationRecentReadStateResponse,
  mapPhpChatMessageRowToMigrationChatMessageRow,
  mapPhpCurrentCallToMigrationCurrentCall,
  mapPhpIncomingCallPollToMigrationIncomingCallPollResponse,
  mapPhpMessageNotificationsToMigrationMessageNotificationsResponse,
  mapPhpChatPreviewBootstrapToMigrationChatBootstrapResponse,
  mapPhpRecentPreviewBootstrapToMigrationRecentBootstrapResponse,
  mapPhpNotificationThreadToRecentThreadItem,
  normalizePhpCallMediaChunksResponse,
  normalizePhpChatFetchPayload,
  normalizePhpChatPreviewBootstrapResponse,
  normalizePhpIncomingCallPollResponse,
  normalizePhpMessageNotificationsResponse,
  normalizePhpRecentPreviewBootstrapResponse,
  normalizePhpReadStateResponse
} from "@afteru/shared";
import type {
  MigrationCallActionResponse,
  MigrationChatMessageMutationResponse,
  MigrationCallMediaChunksResponse,
  MigrationChatBootstrapResponse,
  MigrationChatFetchResponse,
  MigrationHomeChatLinkResponse,
  MigrationHomeRedirectResponse,
  MigrationIncomingCallPollResponse,
  MigrationMessageNotificationsResponse,
  MigrationOkResponse,
  MigrationRecentBootstrapResponse,
  MigrationRecentReadStateResponse,
  MigrationRecentThreadsResponse,
  MigrationVoicePlayedResponse
} from "@afteru/shared";
import type {
  PhpChatMessageRow,
} from "@afteru/shared";
import { normalizePhpChatMessageRow, normalizePhpCurrentCall } from "@afteru/shared";

function readStringField(payload: unknown, key: string) {
  if (!payload || typeof payload !== "object" || !(key in payload)) {
    return "";
  }

  const value = (payload as Record<string, unknown>)[key];
  return typeof value === "string" ? value.trim() : "";
}

function readNumberField(payload: unknown, key: string) {
  if (!payload || typeof payload !== "object" || !(key in payload)) {
    return 0;
  }

  const value = Number((payload as Record<string, unknown>)[key]);
  return Number.isFinite(value) ? Math.max(0, value) : 0;
}

export function adaptRecentBootstrapPayload(payload: unknown): MigrationRecentBootstrapResponse {
  return mapPhpRecentPreviewBootstrapToMigrationRecentBootstrapResponse(
    normalizePhpRecentPreviewBootstrapResponse(payload)
  );
}

export function adaptChatBootstrapPayload(payload: unknown): MigrationChatBootstrapResponse {
  return mapPhpChatPreviewBootstrapToMigrationChatBootstrapResponse(
    normalizePhpChatPreviewBootstrapResponse(payload)
  );
}

export function adaptRecentThreadsPayload(payload: unknown): MigrationRecentThreadsResponse {
  const normalizedPayload = normalizePhpMessageNotificationsResponse(payload);

  return {
    ok: normalizedPayload.ok,
    unchanged: normalizedPayload.unchanged,
    version: normalizedPayload.version,
    threads: normalizedPayload.threads
      .map(mapPhpNotificationThreadToRecentThreadItem)
      .filter((thread) => thread !== null)
  };
}

export function adaptRecentIncomingCallsPayload(payload: unknown): MigrationIncomingCallPollResponse {
  return mapPhpIncomingCallPollToMigrationIncomingCallPollResponse(
    normalizePhpIncomingCallPollResponse(payload)
  );
}

export function adaptRecentMessageNotificationsPayload(payload: unknown): MigrationMessageNotificationsResponse {
  return mapPhpMessageNotificationsToMigrationMessageNotificationsResponse(
    normalizePhpMessageNotificationsResponse(payload)
  );
}

export function adaptRecentReadStatePayload(payload: unknown): MigrationRecentReadStateResponse {
  return mapNormalizedPhpReadStateResponseToMigrationRecentReadStateResponse(
    normalizePhpReadStateResponse(payload)
  );
}

export function adaptChatFetchPayload(payload: unknown): MigrationChatFetchResponse {
  return mapNormalizedPhpChatFetchPayloadToMigrationChatFetchResponse(
    normalizePhpChatFetchPayload(payload)
  );
}

export function adaptCallAudioFetchPayload(payload: unknown): MigrationCallMediaChunksResponse {
  return normalizePhpCallMediaChunksResponse(payload, "audio/webm");
}

export function adaptCallVideoFetchPayload(payload: unknown): MigrationCallMediaChunksResponse {
  return normalizePhpCallMediaChunksResponse(payload, "video/webm");
}

export function adaptOkPayload(): MigrationOkResponse {
  return {
    ok: true
  };
}

export function adaptHomeChatLinkPayload(payload: unknown): MigrationHomeChatLinkResponse {
  return {
    ok: true,
    chatUrl: readStringField(payload, "chat_url")
  };
}

export function adaptHomeRedirectPayload(payload: unknown): MigrationHomeRedirectResponse {
  return {
    ok: true,
    redirectUrl: readStringField(payload, "redirect_url")
  };
}

export function adaptChatMessageMutationPayload(payload: unknown): MigrationChatMessageMutationResponse {
  const message = payload && typeof payload === "object" && "message" in payload
    ? normalizePhpChatMessageRow((payload as { message?: PhpChatMessageRow }).message)
    : null;

  if (!message || message.id === "") {
    throw new Error("Legacy PHP mutation returned no message payload.");
  }

  return {
    ok: true,
    message: mapPhpChatMessageRowToMigrationChatMessageRow(message)
  };
}

export function adaptVoicePlayedPayload(payload: unknown): MigrationVoicePlayedResponse {
  return {
    ok: true,
    deleteAfter: readNumberField(payload, "delete_after")
  };
}

export function adaptCallActionPayload(payload: unknown): MigrationCallActionResponse {
  const call = payload && typeof payload === "object" && "call" in payload
    ? mapPhpCurrentCallToMigrationCurrentCall(normalizePhpCurrentCall((payload as { call?: unknown }).call))
    : null;

  return {
    ok: true,
    call
  };
}
