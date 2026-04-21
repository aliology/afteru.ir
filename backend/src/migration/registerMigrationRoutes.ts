import { migrationApiRoutes } from "@afteru/shared";
import type { FastifyInstance } from "fastify";
import {
  proxyLegacyPhpGet,
  proxyLegacyPhpMultipart,
  proxyLegacyPhpPost
} from "./legacyPhpProxy";

function sendNotImplemented(reply: { code: (statusCode: number) => { send: (payload: unknown) => unknown } }, message: string) {
  return reply.code(501).send({
    ok: false,
    error: message
  });
}

function buildLegacyFormBody(payload: Record<string, unknown>) {
  const formBody = new URLSearchParams();

  Object.entries(payload).forEach(([key, value]) => {
    if (typeof value === "string") {
      formBody.set(key, value);
    }
  });

  return formBody;
}

export async function registerMigrationRoutes(app: FastifyInstance) {
  app.get(migrationApiRoutes.health, async () => {
    return {
      ok: true,
      service: "afteru-backend",
      phase: "migration-routes-scaffold"
    };
  });

  app.get(migrationApiRoutes.bootstrapRecent, async (request, reply) => {
    const response = await proxyLegacyPhpGet(request, new URLSearchParams({
      action: "react_recent_preview_bootstrap"
    }));

    return reply
      .code(response.statusCode)
      .header("content-type", response.contentType)
      .send(response.payload);
  });

  app.get<{ Querystring: { cid?: string; gid?: string } }>(migrationApiRoutes.bootstrapChat, async (request, reply) => {
    const searchParams = new URLSearchParams({
      action: "react_chat_preview_bootstrap"
    });

    if (typeof request.query.gid === "string" && request.query.gid.trim() !== "") {
      searchParams.set("gid", request.query.gid.trim());
    } else if (typeof request.query.cid === "string" && request.query.cid.trim() !== "") {
      searchParams.set("cid", request.query.cid.trim());
    }

    const response = await proxyLegacyPhpGet(request, searchParams);

    return reply
      .code(response.statusCode)
      .header("content-type", response.contentType)
      .send(response.payload);
  });

  app.get<{ Querystring: { since?: string } }>(migrationApiRoutes.recentThreads, async (request, reply) => {
    const searchParams = new URLSearchParams({
      action: "message_notifications"
    });

    if (typeof request.query.since === "string" && request.query.since.trim() !== "") {
      searchParams.set("since", request.query.since.trim());
    }

    const response = await proxyLegacyPhpGet(request, searchParams);

    return reply
      .code(response.statusCode)
      .header("content-type", response.contentType)
      .send(response.payload);
  });

  app.get(migrationApiRoutes.chatFetch, async (request, reply) => {
    const searchParams = new URLSearchParams({
      action: "fetch"
    });

    Object.entries(request.query as Record<string, unknown>).forEach(([key, value]) => {
      if (typeof value === "string" && value.trim() !== "") {
        searchParams.set(key, value);
      }
    });

    const response = await proxyLegacyPhpGet(request, searchParams);

    return reply
      .code(response.statusCode)
      .header("content-type", response.contentType)
      .send(response.payload);
  });

  app.get(migrationApiRoutes.callAudioFetch, async (request, reply) => {
    const searchParams = new URLSearchParams({
      action: "call_audio_fetch"
    });

    Object.entries(request.query as Record<string, unknown>).forEach(([key, value]) => {
      if (typeof value === "string" && value.trim() !== "") {
        searchParams.set(key, value);
      }
    });

    const response = await proxyLegacyPhpGet(request, searchParams);

    return reply
      .code(response.statusCode)
      .header("content-type", response.contentType)
      .send(response.payload);
  });

  app.get(migrationApiRoutes.callVideoFetch, async (request, reply) => {
    const searchParams = new URLSearchParams({
      action: "call_video_fetch"
    });

    Object.entries(request.query as Record<string, unknown>).forEach(([key, value]) => {
      if (typeof value === "string" && value.trim() !== "") {
        searchParams.set(key, value);
      }
    });

    const response = await proxyLegacyPhpGet(request, searchParams);

    return reply
      .code(response.statusCode)
      .header("content-type", response.contentType)
      .send(response.payload);
  });

  app.post<{ Body: Record<string, unknown> }>(migrationApiRoutes.chatSend, async (request, reply) => {
    const contentType = request.headers["content-type"];
    if (typeof contentType === "string" && /^multipart\/form-data(?:;|$)/iu.test(contentType)) {
      const multipartResponse = await proxyLegacyPhpMultipart(request);

      return reply
        .code(multipartResponse.statusCode)
        .header("content-type", multipartResponse.contentType)
        .send(multipartResponse.payload);
    }

    const response = await proxyLegacyPhpPost(request, buildLegacyFormBody(request.body || {}));

    return reply
      .code(response.statusCode)
      .header("content-type", response.contentType)
      .send(response.payload);
  });

  app.post<{ Body: Record<string, unknown> }>(migrationApiRoutes.callAction, async (request, reply) => {
    const contentType = request.headers["content-type"];
    if (typeof contentType === "string" && /^multipart\/form-data(?:;|$)/iu.test(contentType)) {
      const multipartResponse = await proxyLegacyPhpMultipart(request);

      return reply
        .code(multipartResponse.statusCode)
        .header("content-type", multipartResponse.contentType)
        .send(multipartResponse.payload);
    }

    const response = await proxyLegacyPhpPost(request, buildLegacyFormBody(request.body || {}));

    return reply
      .code(response.statusCode)
      .header("content-type", response.contentType)
      .send(response.payload);
  });

  app.post<{ Body: Record<string, unknown> }>(migrationApiRoutes.chatEditOwnMessage, async (request, reply) => {
    const response = await proxyLegacyPhpPost(request, buildLegacyFormBody(request.body || {}));

    return reply
      .code(response.statusCode)
      .header("content-type", response.contentType)
      .send(response.payload);
  });

  app.post<{ Body: Record<string, unknown> }>(migrationApiRoutes.chatDeleteMessageForMe, async (request, reply) => {
    const response = await proxyLegacyPhpPost(request, buildLegacyFormBody(request.body || {}));

    return reply
      .code(response.statusCode)
      .header("content-type", response.contentType)
      .send(response.payload);
  });

  app.post<{ Body: Record<string, unknown> }>(migrationApiRoutes.chatClearForMe, async (request, reply) => {
    const response = await proxyLegacyPhpPost(request, buildLegacyFormBody(request.body || {}));

    return reply
      .code(response.statusCode)
      .header("content-type", response.contentType)
      .send(response.payload);
  });

  app.post<{ Body: Record<string, unknown> }>(migrationApiRoutes.chatReactMessage, async (request, reply) => {
    const response = await proxyLegacyPhpPost(request, buildLegacyFormBody(request.body || {}));

    return reply
      .code(response.statusCode)
      .header("content-type", response.contentType)
      .send(response.payload);
  });

  app.post<{ Body: Record<string, unknown> }>(migrationApiRoutes.chatMarkVoicePlayed, async (request, reply) => {
    const response = await proxyLegacyPhpPost(request, buildLegacyFormBody(request.body || {}));

    return reply
      .code(response.statusCode)
      .header("content-type", response.contentType)
      .send(response.payload);
  });

  app.post<{ Body: Record<string, unknown> }>(migrationApiRoutes.recentHomeSearch, async (request, reply) => {
    const response = await proxyLegacyPhpPost(request, buildLegacyFormBody(request.body || {}));

    return reply
      .code(response.statusCode)
      .header("content-type", response.contentType)
      .send(response.payload);
  });

  app.post<{ Body: Record<string, unknown> }>(migrationApiRoutes.recentHomeCreateGroup, async (request, reply) => {
    const response = await proxyLegacyPhpPost(request, buildLegacyFormBody(request.body || {}));

    return reply
      .code(response.statusCode)
      .header("content-type", response.contentType)
      .send(response.payload);
  });

  app.post<{ Body: Record<string, unknown> }>(migrationApiRoutes.recentHomeLogout, async (request, reply) => {
    const response = await proxyLegacyPhpPost(request, buildLegacyFormBody(request.body || {}));

    return reply
      .code(response.statusCode)
      .header("content-type", response.contentType)
      .send(response.payload);
  });
}
