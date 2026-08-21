import { migrationApiRoutes } from "@afteru/shared";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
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
  pushParsedCallMediaChunkFromStorage,
  pushCallMediaChunkFromStorage,
  streamCallMediaChunkFromStorage
} from "./callMediaFromStorage";
import { clearChatForMeFromStorage, deleteMessageForMeFromStorage } from "./chatVisibilityMutationsFromStorage";
import { editOwnMessageFromStorage } from "./editOwnMessageFromStorage";
import {
  submitGroupActionFromStorage,
  updateGroupAvatarFromStorage,
  updateParsedGroupAvatarFromStorage
} from "./groupActionsFromStorage";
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
  unsubscribeNotificationPushFromStorage,
  testNotificationPushFromStorage
} from "./notificationPushFromStorage";
import { reactToMessageFromStorage } from "./reactionFromStorage";
import {
  createRecentHomeGroupFromStorage,
  searchLegacyUserFromStorage,
  searchRecentHomeUserFromStorage
} from "./recentHomeActionsFromStorage";
import { buildReadStateResponse } from "./readStateFromStorage";
import { buildRecentThreadsResponse } from "./recentThreadsFromStorage";
import {
  sendMessageFromStorage,
  sendMultipartMessageFromStorage,
  sendParsedMultipartMessageFromStorage
} from "./sendMessageFromStorage";
import { parseMultipartFormDataRequest } from "./multipartFormData";
import { streamSiteNoticeAdminAvatar } from "./siteNoticeFromStorage";
import {
  buildSettingsBootstrapFromStorage,
  buildSettingsUserDirectoryFromStorage,
  buildSettingsVideoUploadAllowlistFromStorage,
  cleanupSettingsOldMessagesFromStorage,
  adminDeleteSettingsUserFromStorage,
  deleteSettingsAccountFromStorage,
  switchSettingsAccountFromStorage,
  updateSettingsGlobalVideoUploadsFromStorage,
  updateSettingsFrontendModeFromStorage,
  updateSettingsPasswordFromStorage,
  updateSettingsProfileFromMultipartStorage,
  updateSettingsProfileFromStorage,
  updateSettingsStorageModeFromStorage,
  updateSettingsVideoUploadAllowlistFromStorage
} from "./settingsFromStorage";
import { markVoicePlayedFromStorage } from "./voicePlayedFromStorage";
import { buildProductionReadinessReport, publicProductionReadinessReport } from "../productionReadiness";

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

function legacyCallPayload(call: unknown) {
  if (!call || typeof call !== "object") {
    return call ?? null;
  }

  const record = call as Record<string, unknown>;
  return {
    answer: record.answer ?? null,
    answered_at: record.answeredAt ?? 0,
    created_at: record.createdAt ?? 0,
    ended_at: record.endedAt ?? 0,
    ended_by: record.endedBy ?? "",
    end_reason: record.endReason ?? "",
    initiator: record.initiator ?? "",
    media_mode: record.mediaMode ?? "",
    offer: record.offer ?? null,
    recipient: record.recipient ?? "",
    session_id: record.sessionId ?? "",
    status: record.status ?? "",
    updated_at: record.updatedAt ?? 0
  };
}

function legacyMessagePayload(message: unknown) {
  if (!message || typeof message !== "object") {
    return message;
  }

  const record = message as Record<string, unknown>;
  return {
    id: record.id ?? "",
    from: record.from ?? "",
    time: record.time ?? 0,
    cursor_time: record.cursorTime ?? record.time ?? 0,
    version: record.version,
    text: record.text,
    ciphertext: record.ciphertext,
    iv: record.iv,
    keys: record.keys,
    can_delete: record.canDelete ?? false,
    can_edit: record.canEdit ?? false,
    seen_by_peer: record.seenByPeer ?? false,
    reply_to_id: record.replyToId ?? "",
    reactions: record.reactions ?? [],
    own_reaction: record.ownReaction ?? "",
    image_url: record.imageUrl ?? "",
    image_download_url: record.imageDownloadUrl ?? "",
    image_download_name: record.imageDownloadName ?? "",
    image_expires_at: record.imageExpiresAt ?? 0,
    image_mime: record.imageMime ?? "",
    image_expired: record.imageExpired ?? false,
    video_url: record.videoUrl ?? "",
    video_download_url: record.videoDownloadUrl ?? "",
    video_download_name: record.videoDownloadName ?? "",
    video_expires_at: record.videoExpiresAt ?? 0,
    video_mime: record.videoMime ?? "",
    video_expired: record.videoExpired ?? false,
    voice_url: record.voiceUrl ?? "",
    voice_mime: record.voiceMime ?? "",
    voice_duration_ms: record.voiceDurationMs ?? 0,
    voice_delete_after: record.voiceDeleteAfter ?? 0,
    voice_needs_recipient_play_ack: record.voiceNeedsRecipientPlayAck ?? false,
    voice_expired: record.voiceExpired ?? false,
    pdf_url: record.pdfUrl ?? "",
    pdf_download_url: record.pdfDownloadUrl ?? "",
    pdf_download_name: record.pdfDownloadName ?? "",
    pdf_expires_at: record.pdfExpiresAt ?? 0,
    pdf_size: record.pdfSize ?? 0,
    pdf_expired: record.pdfExpired ?? false,
    audio_url: record.audioUrl ?? "",
    audio_download_url: record.audioDownloadUrl ?? "",
    audio_download_name: record.audioDownloadName ?? "",
    audio_expires_at: record.audioExpiresAt ?? 0,
    audio_size: record.audioSize ?? 0,
    audio_mime: record.audioMime ?? "",
    audio_expired: record.audioExpired ?? false
  };
}

function legacyChatFetchPayload(payload: unknown) {
  const record = payload && typeof payload === "object" ? payload as Record<string, unknown> : {};
  return {
    current_call: legacyCallPayload(record.currentCall),
    has_older: record.hasOlder ?? false,
    messages: Array.isArray(record.messages) ? record.messages.map(legacyMessagePayload) : [],
    peer_last_read: record.peerLastRead ?? null
  };
}

function legacyRecentThreadPayload(thread: unknown) {
  if (!thread || typeof thread !== "object") {
    return thread;
  }

  const record = thread as Record<string, unknown>;
  return {
    avatar_initial: record.avatarInitial ?? "",
    avatar_url: record.avatarUrl ?? "",
    has_unseen_reaction: record.hasUnseenReaction ?? false,
    label: record.label ?? "",
    latest_reaction_at: record.latestReactionAt ?? 0,
    latest_unread_at: record.latestUnreadAt ?? 0,
    notification_preview: record.notificationPreview ?? "",
    notification_sender_label: record.notificationSenderLabel ?? "",
    thread_id: record.threadId ?? "",
    type: record.type ?? "",
    unread: record.unread ?? 0,
    updated_at: record.updatedAt ?? 0,
    url: record.url ?? ""
  };
}

function legacyRecentThreadsPayload(payload: unknown) {
  const record = payload && typeof payload === "object" ? payload as Record<string, unknown> : {};
  return {
    has_more: record.hasMore ?? record.has_more ?? false,
    limit: record.limit ?? 10,
    offset: record.offset ?? 0,
    ok: record.ok ?? true,
    total: record.total ?? 0,
    unchanged: record.unchanged ?? false,
    version: record.version ?? 0,
    threads: Array.isArray(record.threads) ? record.threads.map(legacyRecentThreadPayload) : []
  };
}

function escapeLegacyHtml(value: unknown) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function legacyRecentThreadsHtml(threads: Array<Record<string, unknown>>) {
  return threads.map((thread) => {
    const type = String(thread.type || "") === "group" ? "group" : "direct";
    const unread = Math.max(0, Number(thread.unread || 0));
    const hasReaction = unread === 0 && thread.hasUnseenReaction === true;
    const avatarUrl = String(thread.avatarUrl || "");
    const avatar = avatarUrl !== ""
      ? `<span class="app-avatar recent-chat-thread-avatar" aria-hidden="true"><img src="${escapeLegacyHtml(avatarUrl)}" alt="" class="app-avatar-image"></span>`
      : `<span class="app-avatar app-avatar-placeholder recent-chat-thread-avatar" aria-hidden="true">${escapeLegacyHtml(thread.avatarInitial || "؟")}</span>`;
    const badge = unread > 0
      ? `<span class="unread-badge">${unread}</span>`
      : hasReaction ? '<span class="reaction-badge" aria-label="واکنش جدید">❤</span>' : "";
    return `<li style="position:relative;"><a href="${escapeLegacyHtml(thread.url)}" class="start-chat-btn recent-chat-thread${type === "group" ? " recent-chat-thread-group" : ""}${unread > 0 ? " recent-chat-thread-unread" : ""}${hasReaction ? " recent-chat-thread-reacted" : ""}"><span class="recent-chat-thread-content">${avatar}<span class="recent-chat-thread-label">${escapeLegacyHtml(thread.label)}</span></span>${type === "group" ? '<span class="recent-chat-thread-kind">گروه</span>' : ""}${badge}</a></li>`;
  }).join("");
}

function legacyIncomingCallPayload(call: unknown) {
  if (!call || typeof call !== "object") {
    return call ?? null;
  }

  const record = call as Record<string, unknown>;
  return {
    chat_url: record.chatUrl ?? "",
    cid: record.cid ?? "",
    peer_email: record.peerEmail ?? "",
    peer_name: record.peerName ?? "",
    session_id: record.sessionId ?? "",
    updated_at: record.updatedAt ?? 0
  };
}

function legacyIncomingCallsPayload(payload: unknown) {
  const record = payload && typeof payload === "object" ? payload as Record<string, unknown> : {};
  return {
    call: legacyIncomingCallPayload(record.call),
    ok: record.ok ?? true,
    unchanged: record.unchanged ?? false,
    version: record.version ?? 0
  };
}

function legacyMessageMutationPayload(payload: unknown) {
  const record = payload && typeof payload === "object" ? payload as Record<string, unknown> : {};
  return {
    ...record,
    message: legacyMessagePayload(record.message)
  };
}

function legacyCallActionPayload(payload: unknown) {
  const record = payload && typeof payload === "object" ? payload as Record<string, unknown> : {};
  return {
    ...record,
    call: legacyCallPayload(record.call)
  };
}

function legacyCallChunksPayload(payload: unknown) {
  const record = payload && typeof payload === "object" ? payload as Record<string, unknown> : {};
  const chunks = Array.isArray(record.chunks) ? record.chunks : [];
  return {
    chunks: chunks.map((chunk) => {
      if (!chunk || typeof chunk !== "object") {
        return chunk;
      }
      const item = chunk as Record<string, unknown>;
      return {
        id: item.id ?? "",
        seq: item.seq ?? 0,
        from: item.from ?? "",
        mime: item.mime ?? "",
        duration_ms: item.durationMs ?? 0,
        stream_url: item.streamUrl ?? ""
      };
    })
  };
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
      const mappedError = mapStorageMutationErrorToResponse(error, reply);
      if (mappedError) return mappedError;
      request.log.error({ error }, "Failed to build migration diagnostics");
      reply.code(500);
      return {
        ok: false,
        error: "MIGRATION_DIAGNOSTICS_FAILED"
      };
    }
  });

  app.get(migrationApiRoutes.health, async () => {
    const readiness = await buildProductionReadinessReport();
    return {
      ok: readiness.ok,
      service: "afteru-backend",
      phase: "production-routes",
      readiness: publicProductionReadinessReport(readiness)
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

  app.get(migrationApiRoutes.authSession, async (request, reply) => {
    const payload = await buildAuthSessionFromStorage(request.headers.cookie, request.headers as Record<string, unknown>);
    if (payload.cookies) {
      reply.header("set-cookie", payload.cookies);
    }
    return {
      authenticated: payload.authenticated,
      csrfToken: payload.csrfToken,
      email: payload.email,
      ok: true,
      redirectUrl: payload.redirectUrl
    };
  });

  app.post<{ Body: Record<string, unknown> }>(migrationApiRoutes.authSubmit, async (request, reply) => {
    try {
      const payload = await submitAuthFromStorage(
        request.headers.cookie,
        request.body || {},
        request.headers as Record<string, unknown>,
        request.ip
      );
      reply.header("set-cookie", payload.cookies);
      return {
        csrfToken: payload.csrfToken,
        email: payload.email,
        ok: true,
        redirectUrl: payload.redirectUrl
      };
    } catch (error) {
      if (error instanceof Error && error.message === "CSRF") {
        reply.code(403);
        return {
          ok: false,
          error: "CSRF"
        };
      }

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

  app.post<{ Body: Record<string, unknown> }>(migrationApiRoutes.recentHomeLogout, async (request, reply) => {
    try {
      const payload = await destroyAuthSessionFromStorage(
        request.headers.cookie,
        request.headers as Record<string, unknown>,
        request.body?.csrf_token
      );
      reply.header("set-cookie", payload.cookies);
      return {
        ok: true,
        redirectUrl: payload.redirectUrl
      };
    } catch (error) {
      const mappedError = mapStorageMutationErrorToResponse(error, reply);
      if (mappedError) {
        return mappedError;
      }
      throw error;
    }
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

  app.post<{ Body: Record<string, unknown> }>(migrationApiRoutes.settingsAdminDeleteUser, async (request, reply) => {
    try {
      return await adminDeleteSettingsUserFromStorage(request.headers.cookie, request.body as never);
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
      request.log.error({ error }, "Failed to admin-delete settings user from storage");
      reply.code(500);
      return {
        ok: false,
        error: "SETTINGS_ADMIN_DELETE_USER_FAILED"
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

  app.post<{ Body: Record<string, unknown> }>(migrationApiRoutes.settingsFrontendMode, async (request, reply) => {
    try {
      return await updateSettingsFrontendModeFromStorage(request.headers.cookie, (request.body || {}) as never);
    } catch (error) {
      const mappedError = mapStorageMutationErrorToResponse(error, reply);
      if (mappedError) {
        return mappedError;
      }
      request.log.error({ error }, "Failed to update production frontend mode");
      reply.code(500);
      return {
        ok: false,
        error: "SETTINGS_FRONTEND_MODE_FAILED"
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
      const contentType = String(request.headers["content-type"] || "").toLowerCase();
      if (contentType.includes("multipart/form-data")) {
        return await updateGroupAvatarFromStorage(request);
      }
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

  app.post<{ Body: Record<string, unknown> }>(migrationApiRoutes.notificationPushUnsubscribe, async (request, reply) => {
    try {
      return await unsubscribeNotificationPushFromStorage(request.headers.cookie, request.body || {});
    } catch (error) {
      const mappedError = mapStorageMutationErrorToResponse(error, reply);
      if (mappedError) return mappedError;
      request.log.error({ error }, "Failed to unsubscribe push notifications from storage");
      reply.code(500);
      return { ok: false, error: "PUSH_UNSUBSCRIBE_FAILED" };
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
      const query = request.query as { limit?: string; offset?: string; since?: string };
      const since = Math.max(0, Number(query.since || 0));
      const limit = Math.max(1, Math.min(50, Number(query.limit || 10)));
      const offset = Math.max(0, Number(query.offset || 0));
      return await buildRecentThreadsResponse(request.headers.cookie, since, limit, offset);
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

  for (const legacyRecentPath of ["/recent-chats", "/recent_chats.php"]) {
    app.get(legacyRecentPath, async (request, reply) => {
      try {
        const query = request.query as { format?: string; limit?: string; offset?: string; since?: string };
        const since = Math.max(0, Number(query.since || 0));
        const limit = Math.max(1, Math.min(50, Number(query.limit || 10)));
        const offset = Math.max(0, Number(query.offset || 0));
        const payload = await buildRecentThreadsResponse(request.headers.cookie, since, limit, offset);
        reply.header("x-recent-threads-version", String(payload.version));
        if (payload.unchanged && offset === 0) {
          return reply.code(204).send();
        }

        const html = legacyRecentThreadsHtml(payload.threads as unknown as Array<Record<string, unknown>>);
        if (String(query.format || "") === "json") {
          return {
            has_more: payload.hasMore,
            html,
            limit: payload.limit,
            offset: payload.offset,
            ok: true,
            returned: payload.threads.length,
            total: payload.total,
            version: payload.version
          };
        }

        reply.header("content-type", "text/html; charset=utf-8");
        if (payload.total <= 0) {
          return "";
        }
        return `<div style="margin:18px 0 0;text-align:center;"><b class="recent-chats">گفتگوهای اخیر شما:</b><ul class="user-list">${html}</ul>${payload.hasMore ? '<button type="button" class="recent-chats-load-more" data-recent-chats-load-more>نمایش گفتگوهای بیشتر</button>' : ""}</div>`;
      } catch (error) {
        const mappedError = mapStorageMutationErrorToResponse(error, reply);
        if (mappedError) {
          return mappedError;
        }
        request.log.error({ error }, "Failed to build legacy recent chats from storage");
        reply.code(500);
        return { ok: false, error: "RECENT_CHATS_FAILED" };
      }
    });
  }

  app.get(migrationApiRoutes.recentMessageNotifications, async (request, reply) => {
    try {
      const since = Math.max(0, Number((request.query as { since?: string }).since || 0));
      return await buildRecentThreadsResponse(request.headers.cookie, since, 1000, 0);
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

  async function handleLegacyApiAction(request: FastifyRequest, reply: FastifyReply) {
    const contentType = String(request.headers["content-type"] || "").toLowerCase();
    const query = (request.query || {}) as Record<string, unknown>;
    let action = "";

    try {
      const parsedMultipart = contentType.includes("multipart/form-data")
        ? await parseMultipartFormDataRequest(request)
        : null;
      const body = (parsedMultipart?.fields || request.body || {}) as Record<string, unknown>;
      action = String((request.method === "GET" ? query.action : body.action) || query.action || body.action || "").trim();
      if (action === "push_public_key") {
        const payload = await buildNotificationPushPublicKeyFromStorage();
        return {
          ok: payload.ok,
          public_key: payload.publicKey,
          publicKey: payload.publicKey
        };
      }

      if (action === "push_poll") {
        return await buildNotificationPushPollFromStorage(query.endpoint_hash);
      }

      if (action === "push_ack") {
        return await ackNotificationPushFromStorage(body);
      }

      if (action === "push_subscribe") {
        return await subscribeNotificationPushFromStorage(request.headers.cookie, body, request.headers["user-agent"]);
      }

      if (action === "push_unsubscribe") {
        return await unsubscribeNotificationPushFromStorage(request.headers.cookie, body);
      }

      if (action === "push_test_notification") {
        return await testNotificationPushFromStorage(request.headers.cookie, body);
      }

      if (action === "site_notice_admin_avatar") {
        return await streamSiteNoticeAdminAvatar(reply);
      }

      if (action === "profile_image") {
        return await streamProfileImageFromStorage(query, reply);
      }

      if (action === "group_avatar") {
        return await streamGroupAvatarFromStorage(query, reply);
      }

      if (["image", "video", "pdf", "audio", "voice"].includes(action)) {
        return await streamChatMediaFromStorage(request.headers.cookie, query, String(request.headers.range || ""), reply);
      }

      if (action === "fetch") {
        return legacyChatFetchPayload(await buildChatFetchResponse(request.headers.cookie, query as never));
      }

      if (action === "read_state") {
        const cid = String(query.cid || "").trim();
        const payload = await buildReadStateResponse(request.headers.cookie, cid);
        return {
          ...payload,
          current_call: legacyCallPayload((payload as { currentCall?: unknown }).currentCall),
          peer_last_read: (payload as { peerLastRead?: unknown }).peerLastRead ?? 0
        };
      }

      if (action === "incoming_calls") {
        const since = Math.max(0, Number(query.since || 0));
        return legacyIncomingCallsPayload(await buildIncomingCallsResponse(request.headers.cookie, since));
      }

      if (action === "message_notifications") {
        const since = Math.max(0, Number(query.since || 0));
        return legacyRecentThreadsPayload(await buildRecentThreadsResponse(request.headers.cookie, since, 1000, 0));
      }

      if (action === "recent_threads") {
        const since = Math.max(0, Number(query.since || 0));
        const limit = Math.max(1, Math.min(50, Number(query.limit || 10)));
        const offset = Math.max(0, Number(query.offset || 0));
        return legacyRecentThreadsPayload(await buildRecentThreadsResponse(request.headers.cookie, since, limit, offset));
      }

      if (action === "react_recent_preview_bootstrap") {
        return await buildRecentBootstrapResponse(request.headers.cookie, request.headers["user-agent"]);
      }

      if (action === "react_chat_preview_bootstrap") {
        return await buildChatBootstrapResponse(request.headers.cookie, query as { cid?: string; gid?: string }, request.headers["user-agent"]);
      }

      if (action === "react_home_search_user") {
        return await searchRecentHomeUserFromStorage(request.headers.cookie, body);
      }

      if (action === "search") {
        return await searchLegacyUserFromStorage(request.headers.cookie, query.q);
      }

      if (action === "react_home_create_group") {
        return await createRecentHomeGroupFromStorage(request.headers.cookie, body);
      }

      if (action === "react_logout") {
        const payload = await destroyAuthSessionFromStorage(
          request.headers.cookie,
          request.headers as Record<string, unknown>,
          body.csrf_token
        );
        reply.header("set-cookie", payload.cookies);
        return {
          ok: true,
          redirect_url: payload.redirectUrl,
          redirectUrl: payload.redirectUrl
        };
      }

      if (action === "store_keys" || action === "replace_keys" || action === "verify_password") {
        return await submitAccountActionFromStorage(request.headers.cookie, body);
      }

      if (action === "send") {
        const payload = parsedMultipart
          ? await sendParsedMultipartMessageFromStorage(request.headers.cookie, parsedMultipart)
          : await sendMessageFromStorage(request.headers.cookie, body);
        return legacyMessageMutationPayload(payload);
      }

      if (action === "update_group_avatar" && parsedMultipart) {
        return await updateParsedGroupAvatarFromStorage(request.headers.cookie, parsedMultipart);
      }

      if (action === "delete_own_message" || action === "delete_message_for_me") {
        return await deleteMessageForMeFromStorage(request.headers.cookie, body);
      }

      if (action === "edit_own_message") {
        return await editOwnMessageFromStorage(request.headers.cookie, body);
      }

      if (action === "react_message") {
        return legacyMessageMutationPayload(await reactToMessageFromStorage(request.headers.cookie, body));
      }

      if (action === "clear_chat_for_me") {
        return await clearChatForMeFromStorage(request.headers.cookie, body);
      }

      if (action === "mark_voice_played") {
        return await markVoicePlayedFromStorage(request.headers.cookie, body);
      }

      if (action === "call_start" || action === "call_answer" || action === "call_decline" || action === "call_end") {
        return legacyCallActionPayload(await submitCallActionFromStorage(request.headers.cookie, body));
      }

      if (action === "call_audio_push" || action === "call_video_push") {
        if (!parsedMultipart) {
          throw new Error("REQUEST");
        }
        return await pushParsedCallMediaChunkFromStorage(request.headers.cookie, parsedMultipart);
      }

      if (action === "call_audio_fetch") {
        return legacyCallChunksPayload(await buildCallMediaChunksResponse(request.headers.cookie, query, "audio"));
      }

      if (action === "call_video_fetch") {
        return legacyCallChunksPayload(await buildCallMediaChunksResponse(request.headers.cookie, query, "video"));
      }

      if (action === "call_audio_stream") {
        return await streamCallMediaChunkFromStorage(request.headers.cookie, query, "audio", reply);
      }

      if (action === "call_video_stream") {
        return await streamCallMediaChunkFromStorage(request.headers.cookie, query, "video", reply);
      }

      if (action === "admin_user_directory") {
        return await buildSettingsUserDirectoryFromStorage(request.headers.cookie, query as { page?: string; q?: string });
      }

      if (action === "admin_video_upload_allowlist") {
        return await buildSettingsVideoUploadAllowlistFromStorage(request.headers.cookie, query as { page?: string; q?: string });
      }

      reply.code(400);
      return {
        ok: false,
        error: "ACTION"
      };
    } catch (error) {
      const mappedError = mapStorageMutationErrorToResponse(error, reply);
      if (mappedError) {
        return mappedError;
      }

      if (error instanceof Error && ["EMAIL", "GROUP", "IMAGE", "AUDIO", "MEDIA", "PDF", "VIDEO", "VOICE"].includes(error.message)) {
        reply.code(error.message === "EMAIL" || error.message === "GROUP" ? 400 : 404);
        return error.message;
      }

      request.log.error({ action, error }, "Failed to handle legacy API action from storage");
      reply.code(500);
      return {
        ok: false,
        error: "LEGACY_API_ACTION_FAILED"
      };
    }
  }

  app.route({
    method: ["GET", "POST"],
    url: "/api",
    handler: handleLegacyApiAction
  });

  app.route({
    method: ["GET", "POST"],
    url: "/api.php",
    handler: handleLegacyApiAction
  });
}
