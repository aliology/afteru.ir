import type {
  MigrationApiErrorResponse,
  MigrationCallActionResponse,
  MigrationCallMediaChunksResponse,
  MigrationChatBootstrapResponse,
  MigrationChatFetchResponse,
  MigrationChatMessageRow,
  MigrationChatMessageMutationResponse,
  MigrationHomeChatLinkResponse,
  MigrationHomeRedirectResponse,
  MigrationIncomingCallPollResponse,
  MigrationMessageNotificationsResponse,
  MigrationOkResponse,
  MigrationRecentHomeCreateGroupBody,
  MigrationRecentHomeLogoutBody,
  MigrationRecentHomeSearchBody,
  MigrationRecentBootstrapResponse,
  MigrationRecentReadStateResponse,
  MigrationRecentThreadsResponse,
  MigrationVoicePlayedResponse
} from "@afteru/shared";
import { migrationApiRoutes } from "@afteru/shared";
import type {
  MigrationBootstrapApi,
  MigrationChatApi,
  MigrationCallApi,
  MigrationRecentApi
} from "./migrationGateway";

interface UploadProgressResponse {
  ok: boolean;
  status: number;
  text: () => Promise<string>;
}

function urlSearchParamsToRecord(body: URLSearchParams) {
  return Object.fromEntries(body.entries());
}

function urlSearchParamsToTypedRecord<T extends object>(body: URLSearchParams): T {
  return urlSearchParamsToRecord(body) as unknown as T;
}

function formDataToRecord(body: FormData) {
  return Array.from(body.entries()).reduce<Record<string, string>>((nextEntries, [key, value]) => {
    if (typeof value !== "string") {
      throw new Error("This request requires multipart upload transport.");
    }
    nextEntries[key] = value;
    return nextEntries;
  }, {});
}

function buildApiRouteUrlLike(sourceUrl: string, routePath: string, searchParams: URLSearchParams) {
  const source = new URL(sourceUrl, window.location.origin);
  return `${source.origin}${routePath}${searchParams.toString() !== "" ? `?${searchParams.toString()}` : ""}`;
}

function rewriteApiAssetUrl(sourceUrl: string, assetUrl: string | undefined) {
  const normalizedAssetUrl = String(assetUrl || "").trim();
  if (normalizedAssetUrl === "") {
    return "";
  }

  const source = new URL(sourceUrl, window.location.origin);
  const asset = new URL(normalizedAssetUrl, source.origin);
  if (asset.pathname.startsWith("/api/migration/")) {
    return `${source.origin}${asset.pathname}${asset.search}`;
  }

  return normalizedAssetUrl;
}

function rewriteApiAccountUrl(sourceUrl: string, apiUrl: string | undefined) {
  const normalizedApiUrl = String(apiUrl || "").trim();
  if (normalizedApiUrl === "") {
    return "";
  }

  const source = new URL(sourceUrl, window.location.origin);
  const api = new URL(normalizedApiUrl, source.origin);
  return `${source.origin}${api.pathname}${api.search}`;
}

function rewriteApiRecentBootstrapUrls(sourceUrl: string, payload: MigrationRecentBootstrapResponse): MigrationRecentBootstrapResponse {
  return {
    ...payload,
    currentUserAvatarUrl: rewriteApiAssetUrl(sourceUrl, payload.currentUserAvatarUrl),
    logoutApiUrl: rewriteApiAccountUrl(sourceUrl, payload.logoutApiUrl),
    recentThreadsApiUrl: rewriteApiAccountUrl(sourceUrl, payload.recentThreadsApiUrl)
  };
}

function rewriteApiChatBootstrapUrls(sourceUrl: string, payload: MigrationChatBootstrapResponse): MigrationChatBootstrapResponse {
  const emailAvatarMap = Object.fromEntries(Object.entries(payload.emailAvatarMap || {}).map(([email, avatar]) => [
    email,
    {
      ...avatar,
      url: rewriteApiAssetUrl(sourceUrl, avatar.url)
    }
  ]));

  return {
    ...payload,
    apiUrl: rewriteApiAccountUrl(sourceUrl, payload.apiUrl),
    chatFetchApiUrl: rewriteApiAccountUrl(sourceUrl, payload.chatFetchApiUrl),
    emailAvatarMap,
    threadAvatarUrl: rewriteApiAssetUrl(sourceUrl, payload.threadAvatarUrl)
  };
}

function rewriteApiChatMediaUrl(sourceUrl: string, mediaUrl: string | undefined) {
  const normalizedMediaUrl = String(mediaUrl || "").trim();
  if (normalizedMediaUrl === "") {
    return "";
  }

  const parsedMediaUrl = new URL(normalizedMediaUrl, window.location.origin);
  const action = parsedMediaUrl.searchParams.get("action") || "";
  if (!["audio", "image", "pdf", "video", "voice"].includes(action)) {
    return normalizedMediaUrl;
  }

  return buildApiRouteUrlLike(sourceUrl, migrationApiRoutes.chatMedia, parsedMediaUrl.searchParams);
}

function rewriteApiChatMessageMediaUrls(sourceUrl: string, message: MigrationChatMessageRow): MigrationChatMessageRow {
  return {
    ...message,
    audioDownloadUrl: rewriteApiChatMediaUrl(sourceUrl, message.audioDownloadUrl),
    audioUrl: rewriteApiChatMediaUrl(sourceUrl, message.audioUrl),
    imageDownloadUrl: rewriteApiChatMediaUrl(sourceUrl, message.imageDownloadUrl),
    imageUrl: rewriteApiChatMediaUrl(sourceUrl, message.imageUrl),
    pdfDownloadUrl: rewriteApiChatMediaUrl(sourceUrl, message.pdfDownloadUrl),
    pdfUrl: rewriteApiChatMediaUrl(sourceUrl, message.pdfUrl),
    videoDownloadUrl: rewriteApiChatMediaUrl(sourceUrl, message.videoDownloadUrl),
    videoUrl: rewriteApiChatMediaUrl(sourceUrl, message.videoUrl),
    voiceUrl: rewriteApiChatMediaUrl(sourceUrl, message.voiceUrl)
  };
}

function rewriteApiChatFetchMediaUrls(sourceUrl: string, payload: MigrationChatFetchResponse): MigrationChatFetchResponse {
  return {
    ...payload,
    messages: Array.isArray(payload.messages)
      ? payload.messages.map((message) => rewriteApiChatMessageMediaUrls(sourceUrl, message))
      : []
  };
}

function rewriteApiCallMediaStreamUrl(sourceUrl: string, streamUrl: string) {
  const normalizedStreamUrl = String(streamUrl || "").trim();
  if (normalizedStreamUrl === "") {
    return "";
  }

  const source = new URL(sourceUrl, window.location.origin);
  const stream = new URL(normalizedStreamUrl, source.origin);
  return `${source.origin}${stream.pathname}${stream.search}`;
}

function rewriteApiCallMediaChunks(sourceUrl: string, payload: MigrationCallMediaChunksResponse): MigrationCallMediaChunksResponse {
  return {
    chunks: Array.isArray(payload.chunks)
      ? payload.chunks.map((chunk) => ({
          ...chunk,
          streamUrl: rewriteApiCallMediaStreamUrl(sourceUrl, chunk.streamUrl)
        }))
      : []
  };
}

async function sendApiChatMessageWithUploadProgress(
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
  let payload: unknown = null;
  if (responseText.trim() !== "") {
    try {
      payload = JSON.parse(responseText) as unknown;
    } catch {
      throw new Error(responseText || `Request failed with status ${response.status}.`);
    }
  }

  if (!response.ok) {
    throw parseApiError(payload, responseText || `Request failed with status ${response.status}.`);
  }

  const message = (payload as MigrationChatMessageMutationResponse | null)?.message;
  if (!message || typeof message.id !== "string" || message.id.trim() === "") {
    throw new Error("The migration API send endpoint returned an invalid message response.");
  }

  return rewriteApiChatMessageMediaUrls(url, message);
}

function parseApiError(payload: unknown, fallbackMessage: string) {
  if (
    payload &&
    typeof payload === "object" &&
    "error" in payload &&
    typeof (payload as MigrationApiErrorResponse).error === "string" &&
    (payload as MigrationApiErrorResponse).error.trim() !== ""
  ) {
    return new Error((payload as MigrationApiErrorResponse).error);
  }

  return new Error(fallbackMessage);
}

async function fetchApiJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  const responseText = await response.text();

  let payload: unknown = null;
  if (responseText.trim() !== "") {
    try {
      payload = JSON.parse(responseText) as unknown;
    } catch {
      throw new Error(responseText || `Request failed with status ${response.status}.`);
    }
  }

  if (!response.ok) {
    throw parseApiError(payload, responseText || `Request failed with status ${response.status}.`);
  }

  return payload as T;
}

async function postApiJson<T>(url: string, body: object): Promise<T> {
  return fetchApiJson<T>(url, {
    method: "POST",
    body: JSON.stringify(body),
    cache: "no-store",
    credentials: "include",
    headers: {
      "content-type": "application/json"
    }
  });
}

export function createApiBootstrapApi(): MigrationBootstrapApi {
  return {
    async fetchChatPreviewBootstrap(url) {
      return rewriteApiChatBootstrapUrls(url, await fetchApiJson<MigrationChatBootstrapResponse>(
        url,
        {
          cache: "no-store",
          credentials: "include"
        }
      ));
    },
    async fetchRecentPreviewBootstrap(url) {
      return rewriteApiRecentBootstrapUrls(url, await fetchApiJson<MigrationRecentBootstrapResponse>(
        url,
        {
          cache: "no-store",
          credentials: "include"
        }
      ));
    }
  };
}

export function createApiRecentApi(): MigrationRecentApi {
  return {
    async createHomeGroup(url, body) {
      const payload = await postApiJson<MigrationHomeChatLinkResponse>(
        url,
        urlSearchParamsToTypedRecord<MigrationRecentHomeCreateGroupBody>(body)
      );

      if (typeof payload.chatUrl !== "string" || payload.chatUrl.trim() === "") {
        throw new Error("Group creation returned no chat link.");
      }

      return payload.chatUrl;
    },
    async fetchIncomingCallPoll(url) {
      return fetchApiJson<MigrationIncomingCallPollResponse>(url, {
        cache: "no-store",
        credentials: "include"
      });
    },
    async fetchMessageNotifications(url) {
      return fetchApiJson<MigrationMessageNotificationsResponse>(url, {
        cache: "no-store",
        credentials: "include"
      });
    },
    async fetchReadState(url) {
      return fetchApiJson<MigrationRecentReadStateResponse>(url, {
        cache: "no-store",
        credentials: "include"
      });
    },
    async fetchRecentThreads(url) {
      const payload = await fetchApiJson<MigrationRecentThreadsResponse>(url, {
        cache: "no-store",
        credentials: "include"
      });

      return {
        hasMore: payload.hasMore,
        limit: payload.limit,
        offset: payload.offset,
        unchanged: payload.unchanged,
        version: payload.version,
        threads: Array.isArray(payload.threads)
          ? payload.threads.map((thread) => ({
              ...thread,
              avatarUrl: rewriteApiAssetUrl(url, thread.avatarUrl)
            }))
          : [],
        total: payload.total
      };
    },
    async logoutHome(url, body) {
      const payload = await postApiJson<MigrationHomeRedirectResponse>(
        url,
        urlSearchParamsToTypedRecord<MigrationRecentHomeLogoutBody>(body)
      );

      if (typeof payload.redirectUrl !== "string" || payload.redirectUrl.trim() === "") {
        throw new Error("Logout returned no redirect.");
      }

      return payload.redirectUrl;
    },
    async searchHomeUser(url, body) {
      const payload = await postApiJson<MigrationHomeChatLinkResponse>(
        url,
        urlSearchParamsToTypedRecord<MigrationRecentHomeSearchBody>(body)
      );

      if (typeof payload.chatUrl !== "string" || payload.chatUrl.trim() === "") {
        throw new Error("User search returned no chat link.");
      }

      return payload.chatUrl;
    }
  };
}

export function createApiChatApi(): MigrationChatApi {
  return {
    async clearChatForMe(url, body) {
      await postApiJson<MigrationOkResponse>(url, urlSearchParamsToRecord(body));
    },
    async deleteMessageForMe(url, body) {
      await postApiJson<MigrationOkResponse>(url, urlSearchParamsToRecord(body));
    },
    async editOwnMessage(url, body) {
      await postApiJson<MigrationOkResponse>(url, urlSearchParamsToRecord(body));
    },
    async fetchChatMessages(url) {
      return rewriteApiChatFetchMediaUrls(url, await fetchApiJson<MigrationChatFetchResponse>(url, {
        cache: "no-store",
        credentials: "include"
      }));
    },
    async markVoicePlayed(url, body) {
      const payload = await postApiJson<MigrationVoicePlayedResponse>(url, urlSearchParamsToRecord(body));

      const deleteAfter = Number(payload.deleteAfter || 0);
      return Number.isFinite(deleteAfter) ? Math.max(0, deleteAfter) : 0;
    },
    async sendMessage(url, init): Promise<MigrationChatMessageRow> {
      if (!(init?.body instanceof FormData)) {
        throw new Error("Chat send requires FormData.");
      }

      const hasBinaryValue = Array.from(init.body.values()).some((value) => typeof value !== "string");
      if (hasBinaryValue) {
        return sendApiChatMessageWithUploadProgress(url, init.body, 180000);
      }

      return rewriteApiChatMessageMediaUrls(url, (await postApiJson<MigrationChatMessageMutationResponse>(
        url,
        formDataToRecord(init.body)
      )).message);
    },
    async sendMessageWithUploadProgress(url, body, timeoutMs, onProgress) {
      return sendApiChatMessageWithUploadProgress(
        url,
        body,
        timeoutMs,
        onProgress
      );
    },
    async setMessageReaction(url, body): Promise<MigrationChatMessageRow> {
      return rewriteApiChatMessageMediaUrls(
        url,
        (await postApiJson<MigrationChatMessageMutationResponse>(url, urlSearchParamsToRecord(body))).message
      );
    }
  };
}

export function createApiCallApi(): MigrationCallApi {
  return {
    async fetchAudioChunks(url) {
      return rewriteApiCallMediaChunks(url, await fetchApiJson<MigrationCallMediaChunksResponse>(url, {
        cache: "no-store",
        credentials: "include"
      })).chunks;
    },
    async fetchVideoChunks(url) {
      return rewriteApiCallMediaChunks(url, await fetchApiJson<MigrationCallMediaChunksResponse>(url, {
        cache: "no-store",
        credentials: "include"
      })).chunks;
    },
    async submitAction(url, body, fallbackMessage) {
      const hasBinaryValue = Array.from(body.values()).some((value) => typeof value !== "string");

      if (hasBinaryValue) {
        return (await fetchApiJson<MigrationCallActionResponse>(url, {
          method: "POST",
          body,
          cache: "no-store",
          credentials: "include"
        })).call;
      }

      return (await postApiJson<MigrationCallActionResponse>(url, formDataToRecord(body))).call;
    }
  };
}
