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

export async function registerMigrationRoutes(app: FastifyInstance) {
  app.get(migrationApiRoutes.health, async () => {
    return {
      ok: true,
      service: "afteru-backend",
      phase: "migration-routes-scaffold"
    };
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
