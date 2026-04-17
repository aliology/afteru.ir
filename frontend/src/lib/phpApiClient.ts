import {
  normalizePhpChatMessageRow,
  mapPhpNotificationThreadToRecentThreadItem,
  normalizePhpChatPreviewBootstrapResponse,
  normalizePhpChatFetchPayload,
  normalizePhpIncomingCallPollResponse,
  normalizePhpMessageNotificationsResponse,
  normalizePhpRecentPreviewBootstrapResponse,
  normalizePhpReadStateResponse
} from "@afteru/shared";
import type {
  PhpChatSendResponse,
  PhpChatPreviewBootstrapResponse,
  NormalizedPhpChatFetchPayload,
  NormalizedPhpReadStateResponse,
  PhpChatMessageRow,
  PhpIncomingCallPollResponse,
  PhpMessageNotificationsResponse,
  PhpRecentPreviewBootstrapResponse,
  RecentThreadItem
} from "@afteru/shared";

async function fetchJson(url: string, init?: RequestInit): Promise<unknown> {
  const response = await fetch(url, init);
  const responseText = await response.text();

  if (!response.ok) {
    throw new Error(responseText || `Request failed with status ${response.status}.`);
  }

  if (!responseText) {
    return null;
  }

  try {
    return JSON.parse(responseText) as unknown;
  } catch {
    throw new Error("The PHP API returned invalid JSON.");
  }
}

export async function fetchPhpChatMessages(url: string, init?: RequestInit): Promise<NormalizedPhpChatFetchPayload> {
  return normalizePhpChatFetchPayload(await fetchJson(url, init));
}

export async function fetchPhpReadState(url: string, init?: RequestInit): Promise<NormalizedPhpReadStateResponse> {
  return normalizePhpReadStateResponse(await fetchJson(url, init));
}

export async function fetchPhpIncomingCallPoll(url: string, init?: RequestInit): Promise<PhpIncomingCallPollResponse> {
  return normalizePhpIncomingCallPollResponse(await fetchJson(url, init));
}

export async function fetchPhpMessageNotifications(url: string, init?: RequestInit): Promise<PhpMessageNotificationsResponse> {
  return normalizePhpMessageNotificationsResponse(await fetchJson(url, init));
}

export async function fetchPhpRecentThreads(url: string, init?: RequestInit): Promise<{
  unchanged: boolean;
  version: number;
  threads: RecentThreadItem[];
}> {
  const payload = await fetchPhpMessageNotifications(url, init);

  return {
    unchanged: payload.unchanged,
    version: payload.version,
    threads: payload.threads
      .map(mapPhpNotificationThreadToRecentThreadItem)
      .filter((thread): thread is RecentThreadItem => thread !== null)
  };
}

export async function fetchPhpRecentPreviewBootstrap(
  url: string,
  init?: RequestInit
): Promise<PhpRecentPreviewBootstrapResponse> {
  return normalizePhpRecentPreviewBootstrapResponse(await fetchJson(url, init));
}

export async function fetchPhpChatPreviewBootstrap(
  url: string,
  init?: RequestInit
): Promise<PhpChatPreviewBootstrapResponse> {
  return normalizePhpChatPreviewBootstrapResponse(await fetchJson(url, init));
}

export async function sendPhpChatMessage(url: string, init?: RequestInit): Promise<PhpChatMessageRow> {
  const payload = await fetchJson(url, init);
  if (!payload || typeof payload !== "object" || !("ok" in payload) || !("message" in payload)) {
    throw new Error("The PHP send endpoint returned an invalid JSON response.");
  }

  return normalizePhpChatMessageRow((payload as PhpChatSendResponse).message);
}
