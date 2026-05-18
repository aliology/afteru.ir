import {
  mapNormalizedPhpChatFetchPayloadToMigrationChatFetchResponse,
  mapNormalizedPhpReadStateResponseToMigrationRecentReadStateResponse,
  mapPhpChatMessageRowToMigrationChatMessageRow,
  mapPhpCurrentCallToMigrationCurrentCall,
  mapPhpIncomingCallPollToMigrationIncomingCallPollResponse,
  mapPhpMessageNotificationsToMigrationMessageNotificationsResponse,
  mapPhpChatPreviewBootstrapToMigrationChatBootstrapResponse,
  mapPhpRecentPreviewBootstrapToMigrationRecentBootstrapResponse,
  normalizePhpCallMediaChunksResponse,
  normalizePhpChatMessageRow,
  normalizePhpChatPreviewBootstrapResponse,
  normalizePhpChatFetchPayload,
  normalizePhpCurrentCall,
  normalizePhpIncomingCallPollResponse,
  normalizePhpMessageNotificationsResponse,
  normalizePhpRecentPreviewBootstrapResponse,
  normalizePhpReadStateResponse
} from "@afteru/shared";
import type {
  MigrationCurrentCall,
  MigrationChatFetchResponse,
  MigrationChatMessageRow,
  MigrationCallMediaChunk,
  MigrationChatBootstrapResponse,
  MigrationIncomingCallPollResponse,
  MigrationMessageNotificationsResponse,
  MigrationRecentBootstrapResponse,
  MigrationRecentReadStateResponse,
  RecentThreadItem
} from "@afteru/shared";

interface UploadProgressResponse {
  ok: boolean;
  status: number;
  text: () => Promise<string>;
}

interface PhpHomeActionResponse {
  ok: boolean;
  error?: string;
  chat_url?: string;
  redirect_url?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function parseCallApiError(responseText: string, fallbackMessage: string): Error {
  const normalizedText = responseText.trim();

  if (normalizedText !== "") {
    try {
      const payload = JSON.parse(normalizedText) as unknown;
      if (isRecord(payload) && typeof payload.error === "string" && payload.error.trim() !== "") {
        return new Error(payload.error);
      }
    } catch {
    }
  }

  return new Error(normalizedText || fallbackMessage);
}

async function expectOkTextResponse(url: string, init: RequestInit, fallbackMessage: string): Promise<void> {
  const response = await fetch(url, init);
  if (response.ok) {
    return;
  }

  const responseText = (await response.text()).trim();
  if (responseText !== "" && /[^\w-]/u.test(responseText)) {
    throw new Error(responseText);
  }

  throw new Error(fallbackMessage);
}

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

async function fetchHomeAction(url: string, body: URLSearchParams, fallbackMessage: string): Promise<PhpHomeActionResponse> {
  const response = await fetch(url, {
    method: "POST",
    body,
    credentials: "same-origin",
    cache: "no-store"
  });
  const responseText = await response.text();

  let payload: unknown = null;
  try {
    payload = responseText ? JSON.parse(responseText) : null;
  } catch {
    throw new Error(responseText || fallbackMessage);
  }

  if (!isRecord(payload)) {
    throw new Error(responseText || fallbackMessage);
  }

  if (!response.ok || payload.ok !== true) {
    throw new Error(typeof payload.error === "string" && payload.error.trim() !== "" ? payload.error : fallbackMessage);
  }

  return payload as unknown as PhpHomeActionResponse;
}

export async function fetchPhpChatMessages(url: string, init?: RequestInit): Promise<MigrationChatFetchResponse> {
  return mapNormalizedPhpChatFetchPayloadToMigrationChatFetchResponse(
    normalizePhpChatFetchPayload(await fetchJson(url, init))
  );
}

export async function fetchPhpReadState(url: string, init?: RequestInit): Promise<MigrationRecentReadStateResponse> {
  return mapNormalizedPhpReadStateResponseToMigrationRecentReadStateResponse(
    normalizePhpReadStateResponse(await fetchJson(url, init))
  );
}

export async function fetchPhpIncomingCallPoll(url: string, init?: RequestInit): Promise<MigrationIncomingCallPollResponse> {
  return mapPhpIncomingCallPollToMigrationIncomingCallPollResponse(
    normalizePhpIncomingCallPollResponse(await fetchJson(url, init))
  );
}

export async function fetchPhpMessageNotifications(url: string, init?: RequestInit): Promise<MigrationMessageNotificationsResponse> {
  return mapPhpMessageNotificationsToMigrationMessageNotificationsResponse(
    normalizePhpMessageNotificationsResponse(await fetchJson(url, init))
  );
}

export async function fetchPhpRecentThreads(url: string, init?: RequestInit): Promise<{
  hasMore: boolean;
  limit: number;
  offset: number;
  unchanged: boolean;
  version: number;
  threads: RecentThreadItem[];
  total: number;
}> {
  const rawPayload = await fetchJson(url, init);
  const payload = mapPhpMessageNotificationsToMigrationMessageNotificationsResponse(
    normalizePhpMessageNotificationsResponse(rawPayload)
  );
  const rawRecord = rawPayload && typeof rawPayload === "object" && !Array.isArray(rawPayload)
    ? rawPayload as Record<string, unknown>
    : {};
  const returned = payload.threads.length;
  const limit = Math.max(1, Number(rawRecord.limit || returned || 10));
  const offset = Math.max(0, Number(rawRecord.offset || 0));
  const total = Math.max(returned, Number(rawRecord.total || returned));

  return {
    hasMore: Boolean(rawRecord.has_more ?? rawRecord.hasMore ?? false),
    limit,
    offset,
    unchanged: payload.unchanged,
    version: payload.version,
    threads: payload.threads,
    total
  };
}

export async function fetchPhpRecentPreviewBootstrap(
  url: string,
  init?: RequestInit
): Promise<MigrationRecentBootstrapResponse> {
  return mapPhpRecentPreviewBootstrapToMigrationRecentBootstrapResponse(
    normalizePhpRecentPreviewBootstrapResponse(await fetchJson(url, init))
  );
}

export async function fetchPhpChatPreviewBootstrap(
  url: string,
  init?: RequestInit
): Promise<MigrationChatBootstrapResponse> {
  return mapPhpChatPreviewBootstrapToMigrationChatBootstrapResponse(
    normalizePhpChatPreviewBootstrapResponse(await fetchJson(url, init))
  );
}

export async function searchPhpHomeUser(url: string, body: URLSearchParams): Promise<string> {
  const payload = await fetchHomeAction(url, body, "User search failed.");
  if (typeof payload.chat_url !== "string" || payload.chat_url.trim() === "") {
    throw new Error("User search returned no chat link.");
  }

  return payload.chat_url;
}

export async function createPhpHomeGroup(url: string, body: URLSearchParams): Promise<string> {
  const payload = await fetchHomeAction(url, body, "Group creation failed.");
  if (typeof payload.chat_url !== "string" || payload.chat_url.trim() === "") {
    throw new Error("Group creation returned no chat link.");
  }

  return payload.chat_url;
}

export async function logoutPhpHome(url: string, body: URLSearchParams): Promise<string> {
  const payload = await fetchHomeAction(url, body, "Logout failed.");
  if (typeof payload.redirect_url !== "string" || payload.redirect_url.trim() === "") {
    throw new Error("Logout returned no redirect.");
  }

  return payload.redirect_url;
}

export async function sendPhpChatMessage(url: string, init?: RequestInit): Promise<MigrationChatMessageRow> {
  const payload = await fetchJson(url, init);
  if (!payload || typeof payload !== "object" || !("ok" in payload) || !("message" in payload)) {
    throw new Error("The PHP send endpoint returned an invalid JSON response.");
  }

  return mapPhpChatMessageRowToMigrationChatMessageRow(
    normalizePhpChatMessageRow((payload as { message?: unknown }).message)
  );
}

export async function sendPhpChatMessageWithUploadProgress(
  url: string,
  body: FormData,
  timeoutMs: number,
  onProgress?: (progressValue: number) => void
): Promise<MigrationChatMessageRow> {
  const response = await new Promise<UploadProgressResponse>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", url, true);
    request.withCredentials = true;
    request.timeout = Math.max(180000, timeoutMs);

    request.upload.addEventListener("progress", (event) => {
      if (!event.lengthComputable || typeof onProgress !== "function") {
        return;
      }

      onProgress((event.loaded / event.total) * 100);
    });

    request.addEventListener("load", () => {
      resolve({
        ok: request.status >= 200 && request.status < 300,
        status: request.status,
        text: () => Promise.resolve(request.responseText || "")
      });
    });

    request.addEventListener("error", () => {
      reject(new Error("File upload failed."));
    });

    request.addEventListener("abort", () => {
      reject(new Error("File upload was canceled."));
    });

    request.addEventListener("timeout", () => {
      reject(new Error("The server did not respond in time."));
    });

    request.send(body);
  });

  const responseText = await response.text();
  if (!response.ok) {
    throw new Error(responseText || `Request failed with status ${response.status}.`);
  }

  let payload: unknown = null;
  try {
    payload = responseText ? JSON.parse(responseText) : null;
  } catch {
    throw new Error("The PHP send endpoint returned an invalid JSON response.");
  }

  if (!payload || typeof payload !== "object" || !("ok" in payload) || !("message" in payload)) {
    throw new Error("The PHP send endpoint returned an invalid JSON response.");
  }

  return mapPhpChatMessageRowToMigrationChatMessageRow(
    normalizePhpChatMessageRow((payload as { message?: unknown }).message)
  );
}

export async function setPhpMessageReaction(
  url: string,
  body: URLSearchParams
): Promise<MigrationChatMessageRow> {
  const payload = await fetchJson(url, {
    method: "POST",
    body,
    credentials: "same-origin",
    cache: "no-store"
  });
  if (!payload || typeof payload !== "object" || !("ok" in payload) || !("message" in payload)) {
    throw new Error("The PHP reaction endpoint returned an invalid JSON response.");
  }

  return mapPhpChatMessageRowToMigrationChatMessageRow(
    normalizePhpChatMessageRow((payload as { message?: unknown }).message)
  );
}

export async function editPhpOwnMessage(url: string, body: URLSearchParams): Promise<void> {
  await expectOkTextResponse(url, {
    method: "POST",
    body,
    credentials: "same-origin",
    cache: "no-store"
  }, "Message edit failed.");
}

export async function deletePhpMessageForMe(url: string, body: URLSearchParams): Promise<void> {
  await expectOkTextResponse(url, {
    method: "POST",
    body,
    credentials: "same-origin",
    cache: "no-store"
  }, "Message delete failed.");
}

export async function clearPhpChatForMe(url: string, body: URLSearchParams): Promise<void> {
  await expectOkTextResponse(url, {
    method: "POST",
    body,
    credentials: "same-origin",
    cache: "no-store"
  }, "Chat clear failed.");
}

export async function markPhpVoicePlayed(url: string, body: URLSearchParams): Promise<number> {
  const payload = await fetchJson(url, {
    method: "POST",
    body,
    credentials: "same-origin",
    cache: "no-store"
  });

  if (!payload || typeof payload !== "object" || !("ok" in payload)) {
    throw new Error("Voice playback acknowledgement failed.");
  }

  const deleteAfter = "delete_after" in payload ? Number((payload as { delete_after?: unknown }).delete_after) : 0;
  return Number.isFinite(deleteAfter) ? Math.max(0, deleteAfter) : 0;
}

export async function submitPhpCallAction(url: string, body: FormData, fallbackMessage: string): Promise<MigrationCurrentCall | null> {
  const response = await fetch(url, {
    method: "POST",
    body,
    credentials: "same-origin",
    cache: "no-store"
  });
  const responseText = await response.text();

  let payload: unknown = null;
  if (responseText.trim() !== "") {
    try {
      payload = JSON.parse(responseText) as unknown;
    } catch {
      throw new Error(fallbackMessage);
    }
  }

  if (!response.ok || !isRecord(payload) || payload.ok === false) {
    throw parseCallApiError(responseText, fallbackMessage);
  }

  return mapPhpCurrentCallToMigrationCurrentCall(normalizePhpCurrentCall(payload.call));
}

export async function fetchPhpCallAudioChunks(url: string, init?: RequestInit): Promise<MigrationCallMediaChunk[]> {
  return normalizePhpCallMediaChunksResponse(await fetchJson(url, init), "audio/webm").chunks;
}

export async function fetchPhpCallVideoChunks(url: string, init?: RequestInit): Promise<MigrationCallMediaChunk[]> {
  return normalizePhpCallMediaChunksResponse(await fetchJson(url, init), "video/webm").chunks;
}
