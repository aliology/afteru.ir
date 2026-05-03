import { migrationApiRoutes } from "@afteru/shared";
import type { FastifyInstance } from "fastify";
import { submitCallActionFromStorage } from "./callActionFromStorage";
import { clearChatForMeFromStorage, deleteMessageForMeFromStorage } from "./chatVisibilityMutationsFromStorage";
import { editOwnMessageFromStorage } from "./editOwnMessageFromStorage";
import {
  migrationJsonGetRouteDefinitions,
  migrationJsonPostRouteDefinitions,
  migrationMultipartJsonPostRouteDefinitions,
  migrationPassthroughGetRouteDefinitions,
} from "./migrationRouteDefinitions";
import { buildChatBootstrapResponse, buildRecentBootstrapResponse } from "./bootstrapFromStorage";
import { buildMigrationDiagnosticsResponse } from "./migrationDiagnostics";
import {
  proxyLegacyActionJsonGet,
  proxyLegacyActionJsonPost,
  proxyLegacyActionMultipartOrJsonPost,
  proxyLegacyActionPassthroughGet
} from "./migrationRouteTransport";
import { buildChatFetchResponse } from "./chatFetchFromStorage";
import { buildIncomingCallsResponse } from "./incomingCallsFromStorage";
import { streamChatMediaFromStorage } from "./mediaFromStorage";
import { adaptCallActionPayload } from "./migrationResponseAdapters";
import { reactToMessageFromStorage } from "./reactionFromStorage";
import { buildReadStateResponse } from "./readStateFromStorage";
import { buildRecentThreadsResponse } from "./recentThreadsFromStorage";
import { sendMessageFromStorage, sendMultipartMessageFromStorage } from "./sendMessageFromStorage";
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
      return await buildChatBootstrapResponse(request.headers.cookie, query);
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

  app.post<{ Body: Record<string, unknown> }>(migrationApiRoutes.callAction, async (request, reply) => {
    const contentType = String(request.headers["content-type"] || "").toLowerCase();
    if (contentType.includes("multipart/form-data")) {
      return proxyLegacyActionMultipartOrJsonPost(request, reply, adaptCallActionPayload);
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

  migrationJsonGetRouteDefinitions.forEach((definition) => {
    app.get(definition.route, async (request, reply) => {
      return proxyLegacyActionJsonGet(request, reply, definition.legacyAction, {
        payload: definition.buildPayload?.(request),
        map: definition.map
      });
    });
  });

  migrationPassthroughGetRouteDefinitions.forEach((definition) => {
    app.get(definition.route, async (request, reply) => {
      return proxyLegacyActionPassthroughGet(request, reply, definition.legacyAction, definition.buildPayload?.(request));
    });
  });

  migrationMultipartJsonPostRouteDefinitions.forEach((definition) => {
    app.post<{ Body: Record<string, unknown> }>(definition.route, async (request, reply) => {
      return proxyLegacyActionMultipartOrJsonPost(request, reply, definition.map);
    });
  });

  migrationJsonPostRouteDefinitions.forEach((definition) => {
    app.post<{ Body: Record<string, unknown> }>(definition.route, async (request, reply) => {
      return proxyLegacyActionJsonPost(request, reply, definition.map);
    });
  });
}
