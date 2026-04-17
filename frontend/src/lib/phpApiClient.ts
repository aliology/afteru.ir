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

interface UploadProgressResponse {
  ok: boolean;
  status: number;
  text: () => Promise<string>;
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

export async function sendPhpChatMessageWithUploadProgress(
  url: string,
  body: FormData,
  timeoutMs: number,
  onProgress?: (progressValue: number) => void
): Promise<PhpChatMessageRow> {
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

  return normalizePhpChatMessageRow((payload as PhpChatSendResponse).message);
}

export async function setPhpMessageReaction(
  url: string,
  body: URLSearchParams
): Promise<PhpChatMessageRow> {
  const payload = await fetchJson(url, {
    method: "POST",
    body,
    credentials: "same-origin",
    cache: "no-store"
  });
  if (!payload || typeof payload !== "object" || !("ok" in payload) || !("message" in payload)) {
    throw new Error("The PHP reaction endpoint returned an invalid JSON response.");
  }

  return normalizePhpChatMessageRow((payload as PhpChatSendResponse).message);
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
