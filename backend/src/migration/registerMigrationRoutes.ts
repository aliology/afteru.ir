import { migrationApiRoutes } from "@afteru/shared";
import type { FastifyInstance } from "fastify";
import {
  migrationJsonGetRouteDefinitions,
  migrationJsonPostRouteDefinitions,
  migrationMultipartJsonPostRouteDefinitions,
  migrationPassthroughGetRouteDefinitions,
} from "./migrationRouteDefinitions";
import {
  proxyLegacyActionJsonGet,
  proxyLegacyActionJsonPost,
  proxyLegacyActionMultipartOrJsonPost,
  proxyLegacyActionPassthroughGet
} from "./migrationRouteTransport";
import { buildChatFetchResponse } from "./chatFetchFromStorage";
import { buildIncomingCallsResponse } from "./incomingCallsFromStorage";
import { buildReadStateResponse } from "./readStateFromStorage";
import { buildRecentThreadsResponse } from "./recentThreadsFromStorage";

export async function registerMigrationRoutes(app: FastifyInstance) {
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
