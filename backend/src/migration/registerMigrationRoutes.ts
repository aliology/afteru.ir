import { migrationApiRoutes } from "@afteru/shared";
import type { FastifyInstance } from "fastify";
import {
  streamGroupAvatarFromStorage,
  streamProfileImageFromStorage,
  submitAccountActionFromStorage
} from "./accountFromStorage";
import {
  buildAuthSessionFromStorage,
  destroyAuthSessionFromStorage,
  submitAuthFromStorage
} from "./authFromStorage";
import { submitCallActionFromStorage } from "./callActionFromStorage";
import {
  buildCallMediaChunksResponse,
  pushCallMediaChunkFromStorage,
  streamCallMediaChunkFromStorage
} from "./callMediaFromStorage";
import { clearChatForMeFromStorage, deleteMessageForMeFromStorage } from "./chatVisibilityMutationsFromStorage";
import { editOwnMessageFromStorage } from "./editOwnMessageFromStorage";
import { submitGroupActionFromStorage } from "./groupActionsFromStorage";
import {
  buildChatBootstrapResponse,
  buildRecentBootstrapResponse
} from "./bootstrapFromStorage";
import { buildMigrationDiagnosticsResponse } from "./migrationDiagnostics";
import { buildChatFetchResponse } from "./chatFetchFromStorage";
import { buildIncomingCallsResponse } from "./incomingCallsFromStorage";
import { streamChatMediaFromStorage } from "./mediaFromStorage";
import {
  ackNotificationPushFromStorage,
  buildNotificationPushPollFromStorage,
  buildNotificationPushPublicKeyFromStorage,
  subscribeNotificationPushFromStorage,
  testNotificationPushFromStorage
} from "./notificationPushFromStorage";
import { reactToMessageFromStorage } from "./reactionFromStorage";
import {
  createRecentHomeGroupFromStorage,
  searchRecentHomeUserFromStorage
} from "./recentHomeActionsFromStorage";
import { buildReadStateResponse } from "./readStateFromStorage";
import { buildRecentThreadsResponse } from "./recentThreadsFromStorage";
import { sendMessageFromStorage, sendMultipartMessageFromStorage } from "./sendMessageFromStorage";
import { streamSiteNoticeAdminAvatar } from "./siteNoticeFromStorage";
import {
  buildSettingsBootstrapFromStorage,
  buildSettingsUserDirectoryFromStorage,
  buildSettingsVideoUploadAllowlistFromStorage,
  cleanupSettingsOldMessagesFromStorage,
  deleteSettingsAccountFromStorage,
  switchSettingsAccountFromStorage,
  updateSettingsGlobalVideoUploadsFromStorage,
  updateSettingsPasswordFromStorage,
  updateSettingsProfileFromMultipartStorage,
  updateSettingsProfileFromStorage,
  updateSettingsStorageModeFromStorage,
  updateSettingsVideoUploadAllowlistFromStorage
} from "./settingsFromStorage";
import { markVoicePlayedFromStorage } from "./voicePlayedFromStorage";

function mapStorageMutationErrorToResponse(error: unknown, reply: { code: (statusCode: number) => unknown }) {
  if (error instanceof Error && error.message === "UNAUTHENTICATED") {
    reply.code(403);
    return {
      ok: false,
      error: "UNAUTHENTICATED"
    };
  }

  if (error instanceof Error && error.message === "CSRF") {
    reply.code(403);
    return {
      ok: false,
      error: "CSRF"
    };
  }

  if (error instanceof Error && (error.message === "REQUEST" || error.message === "THREAD" || error.message === "PAYLOAD")) {
    reply.code(400);
    return {
      ok: false,
      error: error.message
    };
  }

  if (error instanceof Error && error.message === "KEYS") {
    reply.code(400);
    return {
      ok: false,
      error: "KEYS"
    };
  }

  if (error instanceof Error && error.message === "EXISTS") {
    reply.code(409);
    return {
      ok: false,
      error: "EXISTS"
    };
  }

  if (error instanceof Error && (error.message === "CHAT" || error.message === "MESSAGE" || error.message === "VOICE")) {
    reply.code(404);
    return {
      ok: false,
      error: error.message
    };
  }

  if (error instanceof Error && error.message === "VIDEO_DENIED") {
    reply.code(403);
    return {
      ok: false,
      error: "ارسال ویدیو برای این حساب فعال نیست."
    };
  }

  if (error instanceof Error && error.message === "DENIED") {
    reply.code(403);
    return {
      ok: false,
      error: "DENIED"
    };
  }

  if (error instanceof Error && /[\u0600-\u06FF]/u.test(error.message)) {
    reply.code(400);
    return {
      ok: false,
      error: error.message
    };
  }

  return null;
}

export async function registerMigrationRoutes(app: FastifyInstance) {
  app.get(migrationApiRoutes.bootstrapRecent, async (request, reply) => {
    try {
      return await buildRecentBootstrapResponse(request.headers.cookie, request.headers["user-agent"]);
    } catch (error) {
      if (error instanceof Error && error.message === "UNAUTHENTICATED") {
        reply.code(403);
        return {
          ok: false,
          error: "UNAUTHENTICATED"
        };
      }

      request.log.error({ error }, "Failed to build recent bootstrap from storage");
      reply.code(500);
      return {
        ok: false,
        error: "RECENT_BOOTSTRAP_FAILED"
      };
    }
  });

  app.get(migrationApiRoutes.bootstrapChat, async (request, reply) => {
    try {
      const query = request.query as { cid?: string; gid?: string };
      return await buildChatBootstrapResponse(request.headers.cookie, query, request.headers["user-agent"]);
    } catch (error) {
      if (error instanceof Error && error.message === "UNAUTHENTICATED") {
        reply.code(403);
        return {
          ok: false,
          error: "UNAUTHENTICATED"
        };
      }

      if (error instanceof Error && (error.message === "NOT_FOUND" || error.message === "MEMBER_NOT_FOUND")) {
        reply.code(404);
        return {
          ok: false,
          error: error.message
        };
      }

      request.log.error({ error }, "Failed to build chat bootstrap from storage");
      reply.code(500);
      return {
        ok: false,
        error: "CHAT_BOOTSTRAP_FAILED"
      };
    }
  });

  app.get(migrationApiRoutes.diagnostics, async (request, reply) => {
    try {
      const query = request.query as { cid?: string; gid?: string };
      return await buildMigrationDiagnosticsResponse(request.headers.cookie, query);
    } catch (error) {
      request.log.error({ error }, "Failed to build migration diagnostics");
      reply.code(500);
      return {
        ok: false,
        error: "MIGRATION_DIAGNOSTICS_FAILED"
      };
    }
  });

  app.get(migrationApiRoutes.health, async () => {
    return {
      ok: true,
      service: "afteru-backend",
      phase: "migration-routes-scaffold"
    };
  });

  app.get(migrationApiRoutes.siteNoticeAdminAvatar, async (_request, reply) => {
    try {
      return await streamSiteNoticeAdminAvatar(reply);
    } catch (error) {
      reply.code(404);
      return "IMAGE";
    }
  });

  app.get(migrationApiRoutes.authSession, async (request) => {
    return buildAuthSessionFromStorage(request.headers.cookie, request.headers as Record<string, unknown>);
  });

  app.post<{ Body: Record<string, unknown> }>(migrationApiRoutes.authSubmit, async (request, reply) => {
    try {
      const payload = await submitAuthFromStorage(
        request.body || {},
        request.headers as Record<string, unknown>,
        request.ip
      );
      reply.header("set-cookie", payload.cookie);
      return {
        csrfToken: payload.csrfToken,
        email: payload.email,
        ok: true,
        redirectUrl: payload.redirectUrl
      };
    } catch (error) {
      if (error instanceof Error && error.message === "RATE_LIMIT") {
        reply.code(429);
        return {
          ok: false,
          error: "تعداد تلاش‌های ورود بیش از حد مجاز است. چند دقیقه دیگر دوباره تلاش کنید."
        };
      }

      if (error instanceof Error && error.message === "LOGIN_FAILED") {
        reply.code(403);
        return {
          ok: false,
          error: "ورود ناموفق بود. ایمیل یا رمز عبور اشتباه است."
        };
      }

      if (error instanceof Error && error.message === "EMAIL_EXISTS") {
        reply.code(409);
        return {
          ok: false,
          error: "برای این ایمیل قبلاً حساب ساخته شده است. از بخش ورود استفاده کنید."
        };
      }

      if (error instanceof Error && /[\u0600-\u06FF]/u.test(error.message)) {
        reply.code(422);
        return {
          ok: false,
          error: error.message
        };
      }

      request.log.error({ error }, "Failed to submit auth from storage");
      reply.code(500);
      return {
        ok: false,
        error: "AUTH_FAILED"
      };
    }
  });

  app.post(migrationApiRoutes.recentHomeLogout, async (request, reply) => {
    const payload = await destroyAuthSessionFromStorage(request.headers.cookie, request.headers as Record<string, unknown>);
    reply.header("set-cookie", payload.cookie);
    return {
      ok: true,
      redirectUrl: payload.redirectUrl
    };
  });

  app.get(migrationApiRoutes.settingsBootstrap, async (request, reply) => {
    try {
      return await buildSettingsBootstrapFromStorage(request.headers.cookie, request.headers["user-agent"]);
    } catch (error) {
      const mappedError = mapStorageMutationErrorToResponse(error, reply);
      if (mappedError) {
        return mappedError;
      }
      request.log.error({ error }, "Failed to build settings bootstrap from storage");
      reply.code(500);
      return {
        ok: false,
        error: "SETTINGS_BOOTSTRAP_FAILED"
      };
    }
  });

  app.post<{ Body: Record<string, unknown> }>(migrationApiRoutes.settingsProfile, async (request, reply) => {
    try {
      const contentType = String(request.headers["content-type"] || "").toLowerCase();
      if (contentType.includes("multipart/form-data")) {
        return await updateSettingsProfileFromMultipartStorage(request);
      }
      return await updateSettingsProfileFromStorage(request.headers.cookie, request.body as never);
    } catch (error) {
      const mappedError = mapStorageMutationErrorToResponse(error, reply);
      if (mappedError) {
        return mappedError;
      }
      if (error instanceof Error && /[\u0600-\u06FF]/u.test(error.message)) {
        reply.code(400);
        return {
          ok: false,
          error: error.message
        };
      }
      request.log.error({ error }, "Failed to update settings profile from storage");
      reply.code(500);
      return {
        ok: false,
        error: "SETTINGS_PROFILE_FAILED"
      };
    }
  });

  app.post<{ Body: Record<string, unknown> }>(migrationApiRoutes.settingsPassword, async (request, reply) => {
    try {
      return await updateSettingsPasswordFromStorage(request.headers.cookie, request.body as never);
    } catch (error) {
      const mappedError = mapStorageMutationErrorToResponse(error, reply);
      if (mappedError) {
        return mappedError;
      }
      if (error instanceof Error && /[\u0600-\u06FF]/u.test(error.message)) {
        reply.code(400);
        return {
          ok: false,
          error: error.message
        };
      }
      request.log.error({ error }, "Failed to update settings password from storage");
      reply.code(500);
      return {
        ok: false,
        error: "SETTINGS_PASSWORD_FAILED"
      };
    }
  });

  app.post<{ Body: Record<string, unknown> }>(migrationApiRoutes.settingsDeleteAccount, async (request, reply) => {
    try {
      return await deleteSettingsAccountFromStorage(request.headers.cookie, request.body as never);
    } catch (error) {
      const mappedError = mapStorageMutationErrorToResponse(error, reply);
      if (mappedError) {
        return mappedError;
      }
      if (error instanceof Error && /[\u0600-\u06FF]/u.test(error.message)) {
        reply.code(400);
        return {
          ok: false,
          error: error.message
        };
      }
      request.log.error({ error }, "Failed to delete settings account from storage");
      reply.code(500);
      return {
        ok: false,
        error: "SETTINGS_DELETE_FAILED"
      };
    }
  });

  app.post<{ Body: Record<string, unknown> }>(migrationApiRoutes.settingsSwitchAccount, async (request, reply) => {
    try {
      return await switchSettingsAccountFromStorage(request.headers.cookie, (request.body || {}) as never);
    } catch (error) {
      const mappedError = mapStorageMutationErrorToResponse(error, reply);
      if (mappedError) {
        return mappedError;
      }
      request.log.error({ error }, "Failed to switch settings account from storage");
      reply.code(500);
      return {
        ok: false,
        error: "SETTINGS_SWITCH_ACCOUNT_FAILED"
      };
    }
  });

  app.get(migrationApiRoutes.settingsVideoUploadAllowlist, async (request, reply) => {
    try {
      return await buildSettingsVideoUploadAllowlistFromStorage(request.headers.cookie, request.query as { page?: string; q?: string });
    } catch (error) {
      const mappedError = mapStorageMutationErrorToResponse(error, reply);
      if (mappedError) {
        return mappedError;
      }
      request.log.error({ error }, "Failed to build settings video upload allowlist");
      reply.code(500);
      return {
        ok: false,
        error: "SETTINGS_VIDEO_ALLOWLIST_FAILED",
        entries: []
      };
    }
  });

  app.get(migrationApiRoutes.settingsUserDirectory, async (request, reply) => {
    try {
      return await buildSettingsUserDirectoryFromStorage(request.headers.cookie, request.query as { page?: string; q?: string });
    } catch (error) {
      const mappedError = mapStorageMutationErrorToResponse(error, reply);
      if (mappedError) {
        return mappedError;
      }
      request.log.error({ error }, "Failed to build settings user directory");
      reply.code(500);
      return {
        ok: false,
        error: "SETTINGS_USER_DIRECTORY_FAILED",
        users: []
      };
    }
  });

  app.post<{ Body: Record<string, unknown> }>(migrationApiRoutes.settingsStorageMode, async (request, reply) => {
    try {
      return await updateSettingsStorageModeFromStorage(request.headers.cookie, (request.body || {}) as never);
    } catch (error) {
      const mappedError = mapStorageMutationErrorToResponse(error, reply);
      if (mappedError) {
        return mappedError;
      }
      if (error instanceof Error && /[\u0600-\u06FF]/u.test(error.message)) {
        reply.code(400);
        return {
          ok: false,
          error: error.message
        };
      }
      request.log.error({ error }, "Failed to update settings storage mode");
      reply.code(500);
      return {
        ok: false,
        error: "SETTINGS_STORAGE_MODE_FAILED"
      };
    }
  });

  app.post<{ Body: Record<string, unknown> }>(migrationApiRoutes.settingsCleanupOldMessages, async (request, reply) => {
    try {
      return await cleanupSettingsOldMessagesFromStorage(request.headers.cookie, (request.body || {}) as never);
    } catch (error) {
      const mappedError = mapStorageMutationErrorToResponse(error, reply);
      if (mappedError) {
        return mappedError;
      }
      request.log.error({ error }, "Failed to cleanup old settings messages");
      reply.code(500);
      return {
        ok: false,
        error: "SETTINGS_CLEANUP_OLD_MESSAGES_FAILED"
      };
    }
  });

  app.post<{ Body: Record<string, unknown> }>(migrationApiRoutes.settingsGlobalVideoUploads, async (request, reply) => {
    try {
      return await updateSettingsGlobalVideoUploadsFromStorage(request.headers.cookie, request.body as never);
    } catch (error) {
      const mappedError = mapStorageMutationErrorToResponse(error, reply);
      if (mappedError) {
        return mappedError;
      }
      request.log.error({ error }, "Failed to update global video uploads from settings");
      reply.code(500);
      return {
        ok: false,
        error: "SETTINGS_GLOBAL_VIDEO_UPLOADS_FAILED"
      };
    }
  });

  app.post<{ Body: Record<string, unknown> }>(migrationApiRoutes.settingsVideoUploadAllowlistAction, async (request, reply) => {
    try {
      return await updateSettingsVideoUploadAllowlistFromStorage(request.headers.cookie, request.body as never);
    } catch (error) {
      const mappedError = mapStorageMutationErrorToResponse(error, reply);
      if (mappedError) {
        return mappedError;
      }
      if (error instanceof Error && /[\u0600-\u06FF]/u.test(error.message)) {
        reply.code(400);
        return {
          ok: false,
          error: error.message
        };
      }
      request.log.error({ error }, "Failed to update settings video upload allowlist");
      reply.code(500);
      return {
        ok: false,
        error: "SETTINGS_VIDEO_ALLOWLIST_ACTION_FAILED"
      };
    }
  });

  app.post<{ Body: Record<string, unknown> }>(migrationApiRoutes.chatGroupAction, async (request, reply) => {
    try {
      return await submitGroupActionFromStorage(request.headers.cookie, (request.body || {}) as never);
    } catch (error) {
      const mappedError = mapStorageMutationErrorToResponse(error, reply);
      if (mappedError) {
        return mappedError;
      }
      if (error instanceof Error && error.message === "GROUP") {
        reply.code(404);
        return {
          ok: false,
          error: "GROUP"
        };
      }
      request.log.error({ error }, "Failed to submit group action from storage");
      reply.code(500);
      return {
        ok: false,
        error: "GROUP_ACTION_FAILED"
      };
    }
  });

  app.get(migrationApiRoutes.profileImage, async (request, reply) => {
    try {
      return await streamProfileImageFromStorage(request.query as Record<string, unknown>, reply);
    } catch (error) {
      if (error instanceof Error && error.message === "EMAIL") {
        reply.code(400);
        return "EMAIL";
      }

      if (error instanceof Error && error.message === "IMAGE") {
        reply.code(404);
        return "IMAGE";
      }

      request.log.error({ error }, "Failed to stream profile image from storage");
      reply.code(500);
      return "PROFILE_IMAGE_FAILED";
    }
  });

  app.get(migrationApiRoutes.groupAvatar, async (request, reply) => {
    try {
      return await streamGroupAvatarFromStorage(request.query as Record<string, unknown>, reply);
    } catch (error) {
      if (error instanceof Error && error.message === "GROUP") {
        reply.code(400);
        return "GROUP";
      }

      if (error instanceof Error && error.message === "IMAGE") {
        reply.code(404);
        return "IMAGE";
      }

      request.log.error({ error }, "Failed to stream group avatar from storage");
      reply.code(500);
      return "GROUP_AVATAR_FAILED";
    }
  });

  app.post<{ Body: Record<string, unknown> }>(migrationApiRoutes.accountAction, async (request, reply) => {
    try {
      return await submitAccountActionFromStorage(request.headers.cookie, request.body || {});
    } catch (error) {
      const mappedError = mapStorageMutationErrorToResponse(error, reply);
      if (mappedError) {
        return mappedError;
      }

      if (error instanceof Error && error.message === "USER") {
        reply.code(404);
        return "USER";
      }

      request.log.error({ error }, "Failed to submit account action from storage");
      reply.code(500);
      return "ACCOUNT_ACTION_FAILED";
    }
  });

  app.get(migrationApiRoutes.notificationPushPublicKey, async (_request, reply) => {
    try {
      return await buildNotificationPushPublicKeyFromStorage();
    } catch (error) {
      reply.code(500);
      return {
        ok: false,
        error: "PUSH_PUBLIC_KEY_FAILED"
      };
    }
  });

  app.get(migrationApiRoutes.notificationPushPoll, async (request, reply) => {
    try {
      const query = request.query as { endpoint_hash?: string };
      return await buildNotificationPushPollFromStorage(query.endpoint_hash);
    } catch (error) {
      request.log.error({ error }, "Failed to poll push notifications from storage");
      reply.code(500);
      return {
        ok: false,
        events: []
      };
    }
  });

  app.post<{ Body: Record<string, unknown> }>(migrationApiRoutes.notificationPushAck, async (request, reply) => {
    try {
      return await ackNotificationPushFromStorage(request.body || {});
    } catch (error) {
      request.log.error({ error }, "Failed to ack push notifications from storage");
      reply.code(500);
      return {
        ok: false,
        error: "PUSH_ACK_FAILED"
      };
    }
  });

  app.post<{ Body: Record<string, unknown> }>(migrationApiRoutes.notificationPushSubscribe, async (request, reply) => {
    try {
      return await subscribeNotificationPushFromStorage(
        request.headers.cookie,
        request.body || {},
        request.headers["user-agent"]
      );
    } catch (error) {
      const mappedError = mapStorageMutationErrorToResponse(error, reply);
      if (mappedError) {
        return mappedError;
      }

      if (error instanceof Error && error.message === "SUBSCRIPTION") {
        reply.code(400);
        return {
          ok: false,
          error: "SUBSCRIPTION"
        };
      }

      request.log.error({ error }, "Failed to subscribe push notifications from storage");
      reply.code(500);
      return {
        ok: false,
        error: "PUSH_SUBSCRIBE_FAILED"
      };
    }
  });

  app.post<{ Body: Record<string, unknown> }>(migrationApiRoutes.notificationPushTest, async (request, reply) => {
    try {
      return await testNotificationPushFromStorage(request.headers.cookie, request.body || {});
    } catch (error) {
      const mappedError = mapStorageMutationErrorToResponse(error, reply);
      if (mappedError) {
        return mappedError;
      }

      if (error instanceof Error && error.message === "NO_SUBSCRIPTION") {
        reply.code(409);
        return {
          ok: false,
          error: "NO_SUBSCRIPTION"
        };
      }

      request.log.error({ error }, "Failed to send test push notification from storage");
      reply.code(500);
      return {
        ok: false,
        error: "PUSH_TEST_FAILED"
      };
    }
  });

  app.get(migrationApiRoutes.recentThreads, async (request, reply) => {
    try {
      const since = Math.max(0, Number((request.query as { since?: string }).since || 0));
      return await buildRecentThreadsResponse(request.headers.cookie, since);
    } catch (error) {
      if (error instanceof Error && error.message === "UNAUTHENTICATED") {
        reply.code(403);
        return {
          ok: false,
          error: "UNAUTHENTICATED"
        };
      }

      request.log.error({ error }, "Failed to build recent threads from storage");
      reply.code(500);
      return {
        ok: false,
        error: "RECENT_THREADS_FAILED"
      };
    }
  });

  app.get(migrationApiRoutes.recentMessageNotifications, async (request, reply) => {
    try {
      const since = Math.max(0, Number((request.query as { since?: string }).since || 0));
      return await buildRecentThreadsResponse(request.headers.cookie, since);
    } catch (error) {
      if (error instanceof Error && error.message === "UNAUTHENTICATED") {
        reply.code(403);
        return {
          ok: false,
          error: "UNAUTHENTICATED"
        };
      }

      request.log.error({ error }, "Failed to build recent message notifications from storage");
      reply.code(500);
      return {
        ok: false,
        error: "RECENT_MESSAGE_NOTIFICATIONS_FAILED"
      };
    }
  });

  app.get(migrationApiRoutes.recentReadState, async (request, reply) => {
    try {
      const cid = String((request.query as { cid?: string }).cid || "").trim();
      return await buildReadStateResponse(request.headers.cookie, cid);
    } catch (error) {
      if (error instanceof Error && error.message === "UNAUTHENTICATED") {
        reply.code(403);
        return {
          ok: false,
          error: "UNAUTHENTICATED"
        };
      }

      if (error instanceof Error && error.message === "FORBIDDEN") {
        reply.code(403);
        return {
          ok: false,
          error: "FORBIDDEN"
        };
      }

      if (error instanceof Error && error.message === "NOT_FOUND") {
        reply.code(404);
        return {
          ok: false,
          error: "NOT_FOUND"
        };
      }

      request.log.error({ error }, "Failed to build read state from storage");
      reply.code(500);
      return {
        ok: false,
        error: "READ_STATE_FAILED"
      };
    }
  });

  app.get(migrationApiRoutes.recentIncomingCalls, async (request, reply) => {
    try {
      const since = Math.max(0, Number((request.query as { since?: string }).since || 0));
      return await buildIncomingCallsResponse(request.headers.cookie, since);
    } catch (error) {
      if (error instanceof Error && error.message === "UNAUTHENTICATED") {
        reply.code(403);
        return {
          ok: false,
          error: "UNAUTHENTICATED"
        };
      }

      request.log.error({ error }, "Failed to build incoming calls from storage");
      reply.code(500);
      return {
        ok: false,
        error: "INCOMING_CALLS_FAILED"
      };
    }
  });

  app.get(migrationApiRoutes.chatFetch, async (request, reply) => {
    try {
      const query = request.query as {
        before?: string;
        cid?: string;
        gid?: string;
        last?: string;
        limit?: string;
      };

      return await buildChatFetchResponse(request.headers.cookie, query);
    } catch (error) {
      if (error instanceof Error && error.message === "UNAUTHENTICATED") {
        reply.code(403);
        return {
          ok: false,
          error: "UNAUTHENTICATED"
        };
      }

      if (error instanceof Error && error.message === "FORBIDDEN") {
        reply.code(403);
        return {
          ok: false,
          error: "FORBIDDEN"
        };
      }

      if (error instanceof Error && error.message === "NOT_FOUND") {
        reply.code(404);
        return {
          ok: false,
          error: "NOT_FOUND"
        };
      }

      request.log.error({ error }, "Failed to build chat fetch from storage");
      reply.code(500);
      return {
        ok: false,
        error: "CHAT_FETCH_FAILED"
      };
    }
  });

  app.get(migrationApiRoutes.chatMedia, async (request, reply) => {
    try {
      return await streamChatMediaFromStorage(
        request.headers.cookie,
        request.query as Record<string, unknown>,
        String(request.headers.range || ""),
        reply
      );
    } catch (error) {
      if (error instanceof Error && error.message === "UNAUTHENTICATED") {
        reply.code(403);
        return "UNAUTHENTICATED";
      }

      if (error instanceof Error && error.message === "DENIED") {
        reply.code(403);
        return "DENIED";
      }

      if (error instanceof Error && error.message === "REQUEST") {
        reply.code(400);
        return "REQUEST";
      }

      if (error instanceof Error && ["AUDIO", "IMAGE", "MEDIA", "PDF", "VIDEO", "VOICE"].includes(error.message)) {
        reply.code(404);
        return error.message;
      }

      request.log.error({ error }, "Failed to stream chat media from storage");
      reply.code(500);
      return "MEDIA_FAILED";
    }
  });

  app.get(migrationApiRoutes.callAudioFetch, async (request, reply) => {
    try {
      return await buildCallMediaChunksResponse(request.headers.cookie, request.query as Record<string, unknown>, "audio");
    } catch (error) {
      const mappedError = mapStorageMutationErrorToResponse(error, reply);
      if (mappedError) {
        return mappedError;
      }

      request.log.error({ error }, "Failed to fetch call audio chunks from storage");
      reply.code(500);
      return {
        chunks: []
      };
    }
  });

  app.get(migrationApiRoutes.callVideoFetch, async (request, reply) => {
    try {
      return await buildCallMediaChunksResponse(request.headers.cookie, request.query as Record<string, unknown>, "video");
    } catch (error) {
      const mappedError = mapStorageMutationErrorToResponse(error, reply);
      if (mappedError) {
        return mappedError;
      }

      request.log.error({ error }, "Failed to fetch call video chunks from storage");
      reply.code(500);
      return {
        chunks: []
      };
    }
  });

  app.get(migrationApiRoutes.callAudioStream, async (request, reply) => {
    try {
      return await streamCallMediaChunkFromStorage(request.headers.cookie, request.query as Record<string, unknown>, "audio", reply);
    } catch (error) {
      if (error instanceof Error && error.message === "UNAUTHENTICATED") {
        reply.code(403);
        return "UNAUTHENTICATED";
      }
      if (error instanceof Error && error.message === "REQUEST") {
        reply.code(400);
        return "REQUEST";
      }
      if (error instanceof Error && error.message === "DENIED") {
        reply.code(403);
        return "DENIED";
      }
      if (error instanceof Error && (error.message === "CHAT" || error.message === "VOICE")) {
        reply.code(404);
        return error.message;
      }
      request.log.error({ error }, "Failed to stream call audio chunk from storage");
      reply.code(500);
      return "CALL_AUDIO_STREAM_FAILED";
    }
  });

  app.get(migrationApiRoutes.callVideoStream, async (request, reply) => {
    try {
      return await streamCallMediaChunkFromStorage(request.headers.cookie, request.query as Record<string, unknown>, "video", reply);
    } catch (error) {
      if (error instanceof Error && error.message === "UNAUTHENTICATED") {
        reply.code(403);
        return "UNAUTHENTICATED";
      }
      if (error instanceof Error && error.message === "REQUEST") {
        reply.code(400);
        return "REQUEST";
      }
      if (error instanceof Error && error.message === "DENIED") {
        reply.code(403);
        return "DENIED";
      }
      if (error instanceof Error && (error.message === "CHAT" || error.message === "VIDEO")) {
        reply.code(404);
        return error.message;
      }
      request.log.error({ error }, "Failed to stream call video chunk from storage");
      reply.code(500);
      return "CALL_VIDEO_STREAM_FAILED";
    }
  });

  app.post<{ Body: Record<string, unknown> }>(migrationApiRoutes.callAction, async (request, reply) => {
    const contentType = String(request.headers["content-type"] || "").toLowerCase();
    if (contentType.includes("multipart/form-data")) {
      try {
        return await pushCallMediaChunkFromStorage(request);
      } catch (error) {
        const mappedError = mapStorageMutationErrorToResponse(error, reply);
        if (mappedError) {
          return mappedError;
        }
        if (error instanceof Error && error.message === "STATE") {
          reply.code(409);
          return {
            ok: false,
            error: "STATE"
          };
        }
        if (error instanceof Error && /[\u0600-\u06FF]/u.test(error.message)) {
          reply.code(400);
          return {
            ok: false,
            error: error.message
          };
        }

        request.log.error({ error }, "Failed to push call media chunk from storage");
        reply.code(500);
        return {
          ok: false,
          error: "CALL_MEDIA_PUSH_FAILED"
        };
      }
    }

    try {
      return await submitCallActionFromStorage(request.headers.cookie, request.body || {});
    } catch (error) {
      const mappedError = mapStorageMutationErrorToResponse(error, reply);
      if (mappedError) {
        return mappedError;
      }

      if (error instanceof Error && error.message === "BUSY") {
        reply.code(409);
        return {
          ok: false,
          error: "BUSY"
        };
      }

      if (error instanceof Error && (error.message === "CALL" || error.message === "CHAT")) {
        reply.code(404);
        return {
          ok: false,
          error: error.message
        };
      }

      if (error instanceof Error && (error.message === "DENIED" || error.message === "STATE")) {
        reply.code(error.message === "STATE" ? 409 : 403);
        return {
          ok: false,
          error: error.message
        };
      }

      if (error instanceof Error && error.message === "OFFER") {
        reply.code(400);
        return {
          ok: false,
          error: "OFFER"
        };
      }

      request.log.error({ error }, "Failed to handle call action from storage");
      reply.code(500);
      return {
        ok: false,
        error: "CALL_ACTION_FAILED"
      };
    }
  });

  app.post<{ Body: Record<string, unknown> }>(migrationApiRoutes.chatSend, async (request, reply) => {
    const contentType = String(request.headers["content-type"] || "").toLowerCase();
    try {
      if (contentType.includes("multipart/form-data")) {
        return await sendMultipartMessageFromStorage(request);
      }

      return await sendMessageFromStorage(request.headers.cookie, request.body || {});
    } catch (error) {
      const mappedError = mapStorageMutationErrorToResponse(error, reply);
      if (mappedError) {
        return mappedError;
      }

      if (error instanceof Error && error.message === "DENIED") {
        reply.code(403);
        return {
          ok: false,
          error: "DENIED"
        };
      }

      request.log.error({ error }, "Failed to send chat message from storage");
      reply.code(500);
      return {
        ok: false,
        error: "SEND_MESSAGE_FAILED"
      };
    }
  });

  app.post<{ Body: Record<string, unknown> }>(migrationApiRoutes.chatDeleteMessageForMe, async (request, reply) => {
    try {
      return await deleteMessageForMeFromStorage(request.headers.cookie, request.body || {});
    } catch (error) {
      const mappedError = mapStorageMutationErrorToResponse(error, reply);
      if (mappedError) {
        return mappedError;
      }

      request.log.error({ error }, "Failed to hide chat message from storage");
      reply.code(500);
      return {
        ok: false,
        error: "DELETE_MESSAGE_FOR_ME_FAILED"
      };
    }
  });

  app.post<{ Body: Record<string, unknown> }>(migrationApiRoutes.chatEditOwnMessage, async (request, reply) => {
    try {
      return await editOwnMessageFromStorage(request.headers.cookie, request.body || {});
    } catch (error) {
      const mappedError = mapStorageMutationErrorToResponse(error, reply);
      if (mappedError) {
        return mappedError;
      }

      request.log.error({ error }, "Failed to edit own chat message from storage");
      reply.code(500);
      return {
        ok: false,
        error: "EDIT_OWN_MESSAGE_FAILED"
      };
    }
  });

  app.post<{ Body: Record<string, unknown> }>(migrationApiRoutes.chatClearForMe, async (request, reply) => {
    try {
      return await clearChatForMeFromStorage(request.headers.cookie, request.body || {});
    } catch (error) {
      const mappedError = mapStorageMutationErrorToResponse(error, reply);
      if (mappedError) {
        return mappedError;
      }

      request.log.error({ error }, "Failed to clear chat visibility from storage");
      reply.code(500);
      return {
        ok: false,
        error: "CLEAR_CHAT_FOR_ME_FAILED"
      };
    }
  });

  app.post<{ Body: Record<string, unknown> }>(migrationApiRoutes.chatReactMessage, async (request, reply) => {
    try {
      return await reactToMessageFromStorage(request.headers.cookie, request.body || {});
    } catch (error) {
      const mappedError = mapStorageMutationErrorToResponse(error, reply);
      if (mappedError) {
        return mappedError;
      }

      request.log.error({ error }, "Failed to react to chat message from storage");
      reply.code(500);
      return {
        ok: false,
        error: "REACT_MESSAGE_FAILED"
      };
    }
  });

  app.post<{ Body: Record<string, unknown> }>(migrationApiRoutes.chatMarkVoicePlayed, async (request, reply) => {
    try {
      return await markVoicePlayedFromStorage(request.headers.cookie, request.body || {});
    } catch (error) {
      const mappedError = mapStorageMutationErrorToResponse(error, reply);
      if (mappedError) {
        return mappedError;
      }

      request.log.error({ error }, "Failed to mark voice message as played from storage");
      reply.code(500);
      return {
        ok: false,
        error: "MARK_VOICE_PLAYED_FAILED"
      };
    }
  });

  app.post<{ Body: Record<string, unknown> }>(migrationApiRoutes.recentHomeSearch, async (request, reply) => {
    try {
      return await searchRecentHomeUserFromStorage(request.headers.cookie, request.body || {});
    } catch (error) {
      const mappedError = mapStorageMutationErrorToResponse(error, reply);
      if (mappedError) {
        return mappedError;
      }

      request.log.error({ error }, "Failed to search home user from storage");
      reply.code(500);
      return {
        ok: false,
        error: "RECENT_HOME_SEARCH_FAILED"
      };
    }
  });

  app.post<{ Body: Record<string, unknown> }>(migrationApiRoutes.recentHomeCreateGroup, async (request, reply) => {
    try {
      return await createRecentHomeGroupFromStorage(request.headers.cookie, request.body || {});
    } catch (error) {
      const mappedError = mapStorageMutationErrorToResponse(error, reply);
      if (mappedError) {
        return mappedError;
      }

      request.log.error({ error }, "Failed to create home group from storage");
      reply.code(500);
      return {
        ok: false,
        error: "RECENT_HOME_CREATE_GROUP_FAILED"
      };
    }
  });
}
