import type { FastifyReply, FastifyRequest } from "fastify";
import { buildMigrationQueryParams } from "@afteru/shared";
import type { MigrationQueryParamsRecord } from "@afteru/shared";
import type { LegacyPhpProxyResponse } from "./legacyPhpProxy";
import {
  proxyLegacyPhpGet,
  proxyLegacyPhpMultipart,
  proxyLegacyPhpPost
} from "./legacyPhpProxy";

type QueryInput = MigrationQueryParamsRecord | undefined;

export function buildLegacyActionSearchParams(action: string, payload?: QueryInput) {
  const searchParams = buildMigrationQueryParams({
    action,
    ...(payload || {})
  });
  return searchParams;
}

export function buildLegacyFormBody(payload: Record<string, unknown>) {
  const formBody = new URLSearchParams();

  Object.entries(payload).forEach(([key, value]) => {
    if (typeof value === "string") {
      formBody.set(key, value);
    }
  });

  return formBody;
}

export function parseLegacyJsonPayload(payload: string) {
  try {
    return JSON.parse(payload) as unknown;
  } catch {
    return null;
  }
}

export function sendLegacyProxyResponse(reply: FastifyReply, response: LegacyPhpProxyResponse) {
  return reply
    .code(response.statusCode)
    .header("content-type", response.contentType)
    .send(response.payload);
}

export async function proxyLegacyActionGet(
  request: FastifyRequest,
  action: string,
  payload?: QueryInput
) {
  return proxyLegacyPhpGet(request, buildLegacyActionSearchParams(action, payload));
}

export async function proxyLegacyActionJsonGet<T>(
  request: FastifyRequest,
  reply: FastifyReply,
  action: string,
  options: {
    payload?: QueryInput;
    map: (payload: unknown) => T;
  }
) {
  const response = await proxyLegacyActionGet(request, action, options.payload);

  return reply
    .code(response.statusCode)
    .header("content-type", "application/json; charset=utf-8")
    .send(options.map(parseLegacyJsonPayload(response.payload)));
}

export async function proxyLegacyActionPassthroughGet(
  request: FastifyRequest,
  reply: FastifyReply,
  action: string,
  payload?: QueryInput
) {
  return sendLegacyProxyResponse(reply, await proxyLegacyActionGet(request, action, payload));
}

export async function proxyLegacyActionPost(
  request: FastifyRequest,
  reply: FastifyReply
) {
  return sendLegacyProxyResponse(
    reply,
    await proxyLegacyPhpPost(request, buildLegacyFormBody((request.body as Record<string, unknown>) || {}))
  );
}

export async function proxyLegacyActionJsonPost<T>(
  request: FastifyRequest,
  reply: FastifyReply,
  map: (payload: unknown) => T
) {
  const response = await proxyLegacyPhpPost(
    request,
    buildLegacyFormBody((request.body as Record<string, unknown>) || {})
  );

  return reply
    .code(response.statusCode)
    .header("content-type", "application/json; charset=utf-8")
    .send(map(parseLegacyJsonPayload(response.payload)));
}

export async function proxyLegacyActionMultipartOrPost(
  request: FastifyRequest,
  reply: FastifyReply
) {
  const contentType = request.headers["content-type"];

  if (typeof contentType === "string" && /^multipart\/form-data(?:;|$)/iu.test(contentType)) {
    return sendLegacyProxyResponse(reply, await proxyLegacyPhpMultipart(request));
  }

  return proxyLegacyActionPost(request, reply);
}

export async function proxyLegacyActionMultipartOrJsonPost<T>(
  request: FastifyRequest,
  reply: FastifyReply,
  map: (payload: unknown) => T
) {
  const contentType = request.headers["content-type"];
  const response = typeof contentType === "string" && /^multipart\/form-data(?:;|$)/iu.test(contentType)
    ? await proxyLegacyPhpMultipart(request)
    : await proxyLegacyPhpPost(request, buildLegacyFormBody((request.body as Record<string, unknown>) || {}));

  return reply
    .code(response.statusCode)
    .header("content-type", "application/json; charset=utf-8")
    .send(map(parseLegacyJsonPayload(response.payload)));
}
