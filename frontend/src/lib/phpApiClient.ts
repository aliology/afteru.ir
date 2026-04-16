import {
  normalizePhpChatFetchPayload,
  normalizePhpIncomingCallPollResponse,
  normalizePhpMessageNotificationsResponse,
  normalizePhpReadStateResponse
} from "@afteru/shared";
import type {
  NormalizedPhpChatFetchPayload,
  NormalizedPhpReadStateResponse,
  PhpIncomingCallPollResponse,
  PhpMessageNotificationsResponse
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
