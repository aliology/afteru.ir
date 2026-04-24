import type { FastifyRequest } from "fastify";
import { Readable } from "node:stream";

export interface LegacyPhpProxyResponse {
  contentType: string;
  payload: string;
  statusCode: number;
}

function normalizeBaseUrl(value: string | undefined) {
  return (value || "").trim().replace(/\/+$/u, "");
}

function getLegacyApiUrl(searchParams: URLSearchParams) {
  const baseUrl = normalizeBaseUrl(process.env.LEGACY_WEB_BASE_URL);
  if (baseUrl === "") {
    throw new Error("LEGACY_WEB_BASE_URL is required to proxy migration routes.");
  }

  return `${baseUrl}/api.php?${searchParams.toString()}`;
}

function buildCookieHeader(request: FastifyRequest) {
  const cookieHeader = request.headers.cookie;
  return typeof cookieHeader === "string" && cookieHeader.trim() !== "" ? cookieHeader : "";
}

export async function proxyLegacyPhpGet(
  request: FastifyRequest,
  searchParams: URLSearchParams
): Promise<LegacyPhpProxyResponse> {
  const response = await fetch(getLegacyApiUrl(searchParams), {
    method: "GET",
    headers: buildCookieHeader(request) === "" ? undefined : {
      cookie: buildCookieHeader(request)
    }
  });

  const responseText = await response.text();
  const contentType = response.headers.get("content-type") || "application/json; charset=utf-8";

  return {
    contentType,
    payload: responseText,
    statusCode: response.status
  };
}

export async function proxyLegacyPhpPost(
  request: FastifyRequest,
  formBody: URLSearchParams
): Promise<LegacyPhpProxyResponse> {
  const response = await fetch(getLegacyApiUrl(new URLSearchParams()), {
    method: "POST",
    body: formBody.toString(),
    headers: {
      ...(buildCookieHeader(request) === "" ? {} : { cookie: buildCookieHeader(request) }),
      "content-type": "application/x-www-form-urlencoded; charset=UTF-8"
    }
  });

  const responseText = await response.text();
  const contentType = response.headers.get("content-type") || "application/json; charset=utf-8";

  return {
    contentType,
    payload: responseText,
    statusCode: response.status
  };
}

export async function proxyLegacyPhpMultipart(request: FastifyRequest): Promise<LegacyPhpProxyResponse> {
  const headers: Record<string, string> = {};
  const cookieHeader = buildCookieHeader(request);
  const contentType = request.headers["content-type"];
  const contentLength = request.headers["content-length"];

  if (cookieHeader !== "") {
    headers.cookie = cookieHeader;
  }
  if (typeof contentType === "string" && contentType.trim() !== "") {
    headers["content-type"] = contentType;
  }
  if (typeof contentLength === "string" && contentLength.trim() !== "") {
    headers["content-length"] = contentLength;
  }

  const response = await fetch(getLegacyApiUrl(new URLSearchParams()), {
    method: "POST",
    body: Readable.toWeb(request.raw) as BodyInit,
    duplex: "half",
    headers
  } as RequestInit & { duplex: "half" });

  const responseText = await response.text();
  const responseContentType = response.headers.get("content-type") || "application/json; charset=utf-8";

  return {
    contentType: responseContentType,
    payload: responseText,
    statusCode: response.status
  };
}
