import type {
  MigrationApiErrorResponse,
  NormalizedPhpChatFetchPayload,
  PhpCurrentCall,
  PhpMessageNotificationsResponse,
  PhpChatMessageRow,
  PhpChatPreviewBootstrapResponse,
  PhpRecentPreviewBootstrapResponse
} from "@afteru/shared";
import { migrationApiRoutes } from "@afteru/shared";
import type {
  MigrationBootstrapApi,
  MigrationChatApi,
  MigrationCallApi,
  MigrationRecentApi
} from "./migrationGateway";
import type { MigrationPageConfig } from "../migrationTypes";
import { normalizePhpMessageNotificationsResponse } from "@afteru/shared";
import { mapPhpNotificationThreadToRecentThreadItem } from "@afteru/shared";
import {
  normalizePhpChatFetchPayload,
  normalizePhpChatMessageRow,
  normalizePhpCurrentCall
} from "@afteru/shared";
import { sendPhpChatMessageWithUploadProgress } from "./phpApiClient";
import {
  fetchPhpCallAudioChunks,
  fetchPhpCallVideoChunks
} from "./phpApiClient";

interface ApiHomeActionResponse {
  chat_url?: string;
  redirect_url?: string;
}

function urlSearchParamsToRecord(body: URLSearchParams) {
  return Object.fromEntries(body.entries());
}

function formDataToRecord(body: FormData) {
  return Array.from(body.entries()).reduce<Record<string, string>>((nextEntries, [key, value]) => {
    if (typeof value !== "string") {
      throw new Error("API chat upload transport is not wired yet.");
    }
    nextEntries[key] = value;
    return nextEntries;
  }, {});
}

function buildApiUrl(baseUrl: string, path: string, searchParams?: URLSearchParams) {
  const normalizedBaseUrl = baseUrl.trim().replace(/\/+$/u, "");
  if (normalizedBaseUrl === "") {
    throw new Error("backendApiUrl is required when backendKind is set to api.");
  }

  return `${normalizedBaseUrl}${path}${searchParams ? `?${searchParams.toString()}` : ""}`;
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

async function postApiJson<T>(url: string, body: Record<string, string>): Promise<T> {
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

export function createApiBootstrapApi(pageConfig: Pick<MigrationPageConfig, "backendApiUrl" | "cid" | "gid">): MigrationBootstrapApi {
  return {
    async fetchChatPreviewBootstrap() {
      const searchParams = new URLSearchParams();
      if (pageConfig.gid) {
        searchParams.set("gid", pageConfig.gid);
      } else if (pageConfig.cid) {
        searchParams.set("cid", pageConfig.cid);
      }

      return fetchApiJson<PhpChatPreviewBootstrapResponse>(
        buildApiUrl(pageConfig.backendApiUrl, migrationApiRoutes.bootstrapChat, searchParams),
        {
          cache: "no-store",
          credentials: "include"
        }
      );
    },
    async fetchRecentPreviewBootstrap() {
      return fetchApiJson<PhpRecentPreviewBootstrapResponse>(
        buildApiUrl(pageConfig.backendApiUrl, migrationApiRoutes.bootstrapRecent),
        {
          cache: "no-store",
          credentials: "include"
        }
      );
    }
  };
}

export function createApiRecentApi(pageConfig: Pick<MigrationPageConfig, "backendApiUrl">): MigrationRecentApi {
  return {
    async createHomeGroup(_url, body) {
      const payload = await postApiJson<ApiHomeActionResponse>(
        buildApiUrl(pageConfig.backendApiUrl, migrationApiRoutes.recentHomeCreateGroup),
        urlSearchParamsToRecord(body)
      );

      if (typeof payload.chat_url !== "string" || payload.chat_url.trim() === "") {
        throw new Error("Group creation returned no chat link.");
      }

      return payload.chat_url;
    },
    async fetchIncomingCallPoll() {
      throw new Error("API incoming call polling is not wired yet.");
    },
    async fetchMessageNotifications() {
      throw new Error("API message notifications are not wired yet.");
    },
    async fetchReadState() {
      throw new Error("API read state is not wired yet.");
    },
    async fetchRecentThreads(_url) {
      const legacyUrl = new URL(_url, window.location.origin);
      const since = legacyUrl.searchParams.get("since") || "";
      const searchParams = new URLSearchParams();
      if (since !== "") {
        searchParams.set("since", since);
      }

      const payload = normalizePhpMessageNotificationsResponse(
        await fetchApiJson<PhpMessageNotificationsResponse>(
          buildApiUrl(pageConfig.backendApiUrl, migrationApiRoutes.recentThreads, searchParams),
          {
            cache: "no-store",
            credentials: "include"
          }
        )
      );

      return {
        unchanged: payload.unchanged,
        version: payload.version,
        threads: payload.threads
          .map(mapPhpNotificationThreadToRecentThreadItem)
          .filter((thread) => thread !== null)
      };
    },
    async logoutHome(_url, body) {
      const payload = await postApiJson<ApiHomeActionResponse>(
        buildApiUrl(pageConfig.backendApiUrl, migrationApiRoutes.recentHomeLogout),
        urlSearchParamsToRecord(body)
      );

      if (typeof payload.redirect_url !== "string" || payload.redirect_url.trim() === "") {
        throw new Error("Logout returned no redirect.");
      }

      return payload.redirect_url;
    },
    async searchHomeUser(_url, body) {
      const payload = await postApiJson<ApiHomeActionResponse>(
        buildApiUrl(pageConfig.backendApiUrl, migrationApiRoutes.recentHomeSearch),
        urlSearchParamsToRecord(body)
      );

      if (typeof payload.chat_url !== "string" || payload.chat_url.trim() === "") {
        throw new Error("User search returned no chat link.");
      }

      return payload.chat_url;
    }
  };
}

export function createApiChatApi(pageConfig: Pick<MigrationPageConfig, "backendApiUrl">): MigrationChatApi {
  return {
    async clearChatForMe(_url, body) {
      await postApiJson(buildApiUrl(pageConfig.backendApiUrl, migrationApiRoutes.chatClearForMe), urlSearchParamsToRecord(body));
    },
    async deleteMessageForMe(_url, body) {
      await postApiJson(buildApiUrl(pageConfig.backendApiUrl, migrationApiRoutes.chatDeleteMessageForMe), urlSearchParamsToRecord(body));
    },
    async editOwnMessage(_url, body) {
      await postApiJson(buildApiUrl(pageConfig.backendApiUrl, migrationApiRoutes.chatEditOwnMessage), urlSearchParamsToRecord(body));
    },
    async fetchChatMessages(url) {
      const legacyUrl = new URL(url, window.location.origin);
      return normalizePhpChatFetchPayload(
        await fetchApiJson<NormalizedPhpChatFetchPayload>(
          buildApiUrl(pageConfig.backendApiUrl, migrationApiRoutes.chatFetch, legacyUrl.searchParams),
          {
            cache: "no-store",
            credentials: "include"
          }
        )
      );
    },
    async markVoicePlayed(_url, body) {
      const payload = await postApiJson<{ delete_after?: number }>(
        buildApiUrl(pageConfig.backendApiUrl, migrationApiRoutes.chatMarkVoicePlayed),
        urlSearchParamsToRecord(body)
      );

      const deleteAfter = Number(payload.delete_after || 0);
      return Number.isFinite(deleteAfter) ? Math.max(0, deleteAfter) : 0;
    },
    async sendMessage(_url, init) {
      if (!(init?.body instanceof FormData)) {
        throw new Error("Chat send requires FormData.");
      }

      const payload = await postApiJson<{ ok: true; message: PhpChatMessageRow }>(
        buildApiUrl(pageConfig.backendApiUrl, migrationApiRoutes.chatSend),
        formDataToRecord(init.body)
      );

      return normalizePhpChatMessageRow(payload.message);
    },
    async sendMessageWithUploadProgress(url, body, timeoutMs, onProgress) {
      return sendPhpChatMessageWithUploadProgress(
        buildApiUrl(pageConfig.backendApiUrl, migrationApiRoutes.chatSend),
        body,
        timeoutMs,
        onProgress
      );
    },
    async setMessageReaction(_url, body) {
      const payload = await postApiJson<{ ok: true; message: PhpChatMessageRow }>(
        buildApiUrl(pageConfig.backendApiUrl, migrationApiRoutes.chatReactMessage),
        urlSearchParamsToRecord(body)
      );

      return normalizePhpChatMessageRow(payload.message);
    }
  };
}

export function createApiCallApi(pageConfig: Pick<MigrationPageConfig, "backendApiUrl">): MigrationCallApi {
  return {
    async fetchAudioChunks(url) {
      const legacyUrl = new URL(url, window.location.origin);
      return fetchPhpCallAudioChunks(
        buildApiUrl(pageConfig.backendApiUrl, migrationApiRoutes.callAudioFetch, legacyUrl.searchParams),
        {
          cache: "no-store",
          credentials: "include"
        }
      );
    },
    async fetchVideoChunks(url) {
      const legacyUrl = new URL(url, window.location.origin);
      return fetchPhpCallVideoChunks(
        buildApiUrl(pageConfig.backendApiUrl, migrationApiRoutes.callVideoFetch, legacyUrl.searchParams),
        {
          cache: "no-store",
          credentials: "include"
        }
      );
    },
    async submitAction(_url, body, fallbackMessage) {
      const hasBinaryValue = Array.from(body.values()).some((value) => typeof value !== "string");

      if (hasBinaryValue) {
        const payload = await fetchApiJson<{ ok?: boolean; call?: PhpCurrentCall | null }>(
          buildApiUrl(pageConfig.backendApiUrl, migrationApiRoutes.callAction),
          {
            method: "POST",
            body,
            cache: "no-store",
            credentials: "include"
          }
        );

        return normalizePhpCurrentCall(payload?.call);
      }

      const payload = await postApiJson<{ ok?: boolean; call?: PhpCurrentCall | null }>(
        buildApiUrl(pageConfig.backendApiUrl, migrationApiRoutes.callAction),
        formDataToRecord(body)
      );

      const nextCall = normalizePhpCurrentCall(payload?.call);
      if (payload && typeof payload === "object" && "ok" in payload && payload.ok === false) {
        throw new Error(fallbackMessage);
      }

      return nextCall;
    }
  };
}
