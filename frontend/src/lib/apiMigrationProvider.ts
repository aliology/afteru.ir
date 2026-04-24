import type {
  MigrationApiErrorResponse,
  MigrationCallActionResponse,
  MigrationCallMediaChunksResponse,
  MigrationChatBootstrapResponse,
  MigrationChatFetchResponse,
  MigrationChatMessageMutationResponse,
  MigrationHomeChatLinkResponse,
  MigrationHomeRedirectResponse,
  MigrationOkResponse,
  MigrationRecentHomeCreateGroupBody,
  MigrationRecentHomeLogoutBody,
  MigrationRecentHomeSearchBody,
  MigrationRecentBootstrapResponse,
  MigrationRecentReadStateResponse,
  MigrationRecentThreadsResponse,
  MigrationVoicePlayedResponse,
  PhpCurrentCall,
  PhpIncomingCallPollResponse,
  PhpMessageNotificationsResponse,
  PhpChatMessageRow
} from "@afteru/shared";
import type {
  MigrationBootstrapApi,
  MigrationChatApi,
  MigrationCallApi,
  MigrationRecentApi
} from "./migrationGateway";
import { normalizePhpMessageNotificationsResponse } from "@afteru/shared";
import {
  normalizePhpChatMessageRow,
  normalizePhpCurrentCall,
  normalizePhpIncomingCallPollResponse
} from "@afteru/shared";
import { sendPhpChatMessageWithUploadProgress } from "./phpApiClient";

function urlSearchParamsToRecord(body: URLSearchParams) {
  return Object.fromEntries(body.entries());
}

function urlSearchParamsToTypedRecord<T extends object>(body: URLSearchParams): T {
  return urlSearchParamsToRecord(body) as unknown as T;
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
      return fetchApiJson<MigrationChatBootstrapResponse>(
        url,
        {
          cache: "no-store",
          credentials: "include"
        }
      );
    },
    async fetchRecentPreviewBootstrap(url) {
      return fetchApiJson<MigrationRecentBootstrapResponse>(
        url,
        {
          cache: "no-store",
          credentials: "include"
        }
      );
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
      return normalizePhpIncomingCallPollResponse(
        await fetchApiJson<PhpIncomingCallPollResponse>(url, {
          cache: "no-store",
          credentials: "include"
        })
      );
    },
    async fetchMessageNotifications(url) {
      return normalizePhpMessageNotificationsResponse(
        await fetchApiJson<PhpMessageNotificationsResponse>(url, {
          cache: "no-store",
          credentials: "include"
        })
      );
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
        unchanged: payload.unchanged,
        version: payload.version,
        threads: Array.isArray(payload.threads) ? payload.threads : []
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
      return fetchApiJson<MigrationChatFetchResponse>(url, {
        cache: "no-store",
        credentials: "include"
      });
    },
    async markVoicePlayed(url, body) {
      const payload = await postApiJson<MigrationVoicePlayedResponse>(url, urlSearchParamsToRecord(body));

      const deleteAfter = Number(payload.deleteAfter || 0);
      return Number.isFinite(deleteAfter) ? Math.max(0, deleteAfter) : 0;
    },
    async sendMessage(url, init) {
      if (!(init?.body instanceof FormData)) {
        throw new Error("Chat send requires FormData.");
      }

      const payload = await postApiJson<MigrationChatMessageMutationResponse>(
        url,
        formDataToRecord(init.body)
      );

      return normalizePhpChatMessageRow(payload.message);
    },
    async sendMessageWithUploadProgress(url, body, timeoutMs, onProgress) {
      return sendPhpChatMessageWithUploadProgress(
        url,
        body,
        timeoutMs,
        onProgress
      );
    },
    async setMessageReaction(url, body) {
      const payload = await postApiJson<MigrationChatMessageMutationResponse>(url, urlSearchParamsToRecord(body));

      return normalizePhpChatMessageRow(payload.message);
    }
  };
}

export function createApiCallApi(): MigrationCallApi {
  return {
    async fetchAudioChunks(url) {
      return (await fetchApiJson<MigrationCallMediaChunksResponse>(url, {
        cache: "no-store",
        credentials: "include"
      })).chunks;
    },
    async fetchVideoChunks(url) {
      return (await fetchApiJson<MigrationCallMediaChunksResponse>(url, {
        cache: "no-store",
        credentials: "include"
      })).chunks;
    },
    async submitAction(url, body, fallbackMessage) {
      const hasBinaryValue = Array.from(body.values()).some((value) => typeof value !== "string");

      if (hasBinaryValue) {
        const payload = await fetchApiJson<MigrationCallActionResponse>(url, {
          method: "POST",
          body,
          cache: "no-store",
          credentials: "include"
        });

        return normalizePhpCurrentCall(payload.call);
      }

      const payload = await postApiJson<MigrationCallActionResponse>(url, formDataToRecord(body));

      return normalizePhpCurrentCall(payload.call);
    }
  };
}
