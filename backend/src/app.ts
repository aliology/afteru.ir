import { createReadStream } from "node:fs";
import { createHash } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import { dirname, extname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import Fastify from "fastify";
import type { FastifyReply, FastifyRequest } from "fastify";
import { registerMigrationRoutes } from "./migration/registerMigrationRoutes";
import { buildProductionReadinessReport, publicProductionReadinessReport } from "./productionReadiness";
import { runtimeConfig } from "./runtimeConfig";

const moduleDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(moduleDir, "../..");
const frontendDistRoot = resolve(repoRoot, "frontend/dist");

function staticMimeType(path: string) {
  const extension = extname(path).toLowerCase();
  if (extension === ".html") {
    return "text/html; charset=utf-8";
  }
  if (extension === ".js") {
    return "text/javascript; charset=utf-8";
  }
  if (extension === ".css") {
    return "text/css; charset=utf-8";
  }
  if (extension === ".json") {
    return "application/json; charset=utf-8";
  }
  if (extension === ".webmanifest") {
    return "application/manifest+json; charset=utf-8";
  }
  if (extension === ".png") {
    return "image/png";
  }
  if (extension === ".jpg" || extension === ".jpeg") {
    return "image/jpeg";
  }
  if (extension === ".svg") {
    return "image/svg+xml";
  }
  if (extension === ".ico") {
    return "image/x-icon";
  }
  if (extension === ".apk") {
    return "application/vnd.android.package-archive";
  }
  if (extension === ".woff2") {
    return "font/woff2";
  }
  if (extension === ".woff") {
    return "font/woff";
  }
  if (extension === ".ttf") {
    return "font/ttf";
  }
  return "application/octet-stream";
}

async function sendStaticFile(
  reply: { header: (name: string, value: string) => unknown; send: (payload: unknown) => unknown },
  path: string,
  options: { cacheControl?: string } = {}
) {
  const fileStat = await stat(path);
  if (!fileStat.isFile()) {
    throw new Error("STATIC");
  }
  reply.header("content-type", staticMimeType(path));
  reply.header("content-length", String(fileStat.size));
  reply.header("cache-control", options.cacheControl || (path.endsWith("index.html") ? "no-store" : "public, max-age=31536000, immutable"));
  return reply.send(createReadStream(path));
}

interface ViteManifestEntry {
  assets?: string[];
  css?: string[];
  file?: string;
}

async function sendServiceWorker(
  reply: { header: (name: string, value: string) => unknown; send: (payload: unknown) => unknown }
) {
  const [serviceWorkerSource, manifestSource] = await Promise.all([
    readFile(resolve(repoRoot, "sw.js"), "utf8"),
    readFile(resolve(frontendDistRoot, "manifest.json"), "utf8")
  ]);
  const manifest = JSON.parse(manifestSource) as Record<string, ViteManifestEntry>;
  const buildVersion = `v7-${createHash("sha256").update(manifestSource).digest("hex").slice(0, 12)}`;
  const buildAssetUrls = Array.from(new Set(Object.values(manifest).flatMap((entry) => [
    entry.file,
    ...(entry.css || []),
    ...(entry.assets || [])
  ]).filter((path): path is string => typeof path === "string" && path.trim() !== "")))
    .map((path) => `/${path.replace(/^\/+/, "")}`)
    .sort();
  const renderedSource = serviceWorkerSource
    .replace("const BUILD_VERSION = 'v7';", `const BUILD_VERSION = ${JSON.stringify(buildVersion)};`)
    .replace("const BUILD_ASSET_URLS = [];", `const BUILD_ASSET_URLS = ${JSON.stringify(buildAssetUrls)};`);
  if (renderedSource === serviceWorkerSource || buildAssetUrls.length === 0) {
    throw new Error("SERVICE_WORKER_ASSETS");
  }

  const payload = Buffer.from(renderedSource, "utf8");
  reply.header("content-type", "text/javascript; charset=utf-8");
  reply.header("content-length", String(payload.length));
  reply.header("cache-control", "no-store");
  return reply.send(payload);
}

function redirectPreservingQuery(request: FastifyRequest, reply: FastifyReply, targetPath: string) {
  const rawUrl = request.raw.url || "";
  const queryIndex = rawUrl.indexOf("?");
  const query = queryIndex >= 0 ? rawUrl.slice(queryIndex) : "";
  return reply.redirect(`${targetPath}${query}`, 302);
}

export function createApp() {
  const config = runtimeConfig();
  const app = Fastify({
    bodyLimit: config.bodyLimitBytes,
    logger: true,
    trustProxy: config.trustProxy
  });

  app.addHook("onRequest", async (_request, reply) => {
    reply.header("x-content-type-options", "nosniff");
    reply.header("referrer-policy", "no-referrer");
    reply.header("x-frame-options", "DENY");
    reply.header("cross-origin-opener-policy", "same-origin");
    reply.header("cross-origin-resource-policy", "same-origin");
    reply.header("x-permitted-cross-domain-policies", "none");
    reply.header("permissions-policy", "camera=(self), microphone=(self), geolocation=()");
    reply.header("content-security-policy", "default-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; object-src 'none'; manifest-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob:; media-src 'self' data: blob:; worker-src 'self' blob:; connect-src 'self'");
  });

  app.addContentTypeParser(/^multipart\/form-data(?:;.*)?$/iu, (_request, payload, done) => {
    done(null, payload);
  });

  app.addContentTypeParser("application/x-www-form-urlencoded", { parseAs: "string" }, (_request, payload, done) => {
    done(null, Object.fromEntries(new URLSearchParams(String(payload || "")).entries()));
  });

  app.get("/health", async () => {
    const readiness = await buildProductionReadinessReport();
    return {
      ok: readiness.ok,
      service: "afteru-backend",
      phase: "production-react-cutover",
      readiness: publicProductionReadinessReport(readiness),
      runtime: {
        bodyLimitBytes: config.bodyLimitBytes,
        publicOriginConfigured: config.publicOrigin !== "",
        secureCookieMode: config.secureCookieMode,
        trustProxy: config.trustProxy
      }
    };
  });

  app.get("/ready", async (_request, reply) => {
    const readiness = await buildProductionReadinessReport();
    if (!readiness.ok) {
      reply.code(503);
    }

    return publicProductionReadinessReport(readiness);
  });

  app.register(registerMigrationRoutes);

  app.get("/", async (_request, reply) => {
    return sendStaticFile(reply, resolve(frontendDistRoot, "index.html"));
  });

  app.get("/index.php", async (request, reply) => {
    return redirectPreservingQuery(request, reply, "/");
  });

  app.get("/react-recent-preview", async (_request, reply) => {
    return sendStaticFile(reply, resolve(frontendDistRoot, "index.html"));
  });

  app.get("/react_recent_preview.php", async (request, reply) => {
    return redirectPreservingQuery(request, reply, "/react-recent-preview");
  });

  app.get("/home", async (_request, reply) => {
    return sendStaticFile(reply, resolve(frontendDistRoot, "index.html"));
  });

  app.get("/home.php", async (request, reply) => {
    return redirectPreservingQuery(request, reply, "/home");
  });

  app.get("/react-chat-preview", async (_request, reply) => {
    return sendStaticFile(reply, resolve(frontendDistRoot, "index.html"));
  });

  app.get("/react_chat_preview.php", async (request, reply) => {
    return redirectPreservingQuery(request, reply, "/react-chat-preview");
  });

  app.get("/chat", async (_request, reply) => {
    return sendStaticFile(reply, resolve(frontendDistRoot, "index.html"));
  });

  app.get("/chat.php", async (request, reply) => {
    return redirectPreservingQuery(request, reply, "/chat");
  });

  app.get("/settings", async (_request, reply) => {
    return sendStaticFile(reply, resolve(frontendDistRoot, "index.html"));
  });

  app.get("/settings.php", async (request, reply) => {
    return redirectPreservingQuery(request, reply, "/settings");
  });

  app.get("/icon.png", async (_request, reply) => {
    return sendStaticFile(reply, resolve(repoRoot, "icon.png"));
  });

  app.get("/icon-192.png", async (_request, reply) => {
    return sendStaticFile(reply, resolve(repoRoot, "icon-192.png"));
  });

  app.get("/icon-512.png", async (_request, reply) => {
    return sendStaticFile(reply, resolve(repoRoot, "icon-512.png"));
  });

  app.get("/apple-touch-icon.png", async (_request, reply) => {
    return sendStaticFile(reply, resolve(repoRoot, "apple-touch-icon.png"));
  });

  app.get("/manifest.webmanifest", async (_request, reply) => {
    return sendStaticFile(reply, resolve(repoRoot, "manifest.webmanifest"), {
      cacheControl: "no-cache"
    });
  });

  app.get("/sw.js", async (_request, reply) => {
    return sendServiceWorker(reply);
  });

  app.get("/app.apk", async (_request, reply) => {
    reply.header("content-disposition", "attachment; filename=\"afteru.apk\"");
    return sendStaticFile(reply, resolve(repoRoot, "app.apk"), {
      cacheControl: "no-cache"
    });
  });

  app.get("/font_file.php", async (request, reply) => {
    const fontName = String((request.query as { name?: string }).name || "");
    const allowedFonts = new Set(["Parastoo.woff2", "Parastoo.woff", "Parastoo.ttf"]);
    if (!allowedFonts.has(fontName)) {
      reply.code(404);
      return "NOT_FOUND";
    }

    return sendStaticFile(reply, resolve(repoRoot, "assets/font", fontName));
  });

  app.get("/legacy-assets/crypto.js", async (_request, reply) => {
    return sendStaticFile(reply, resolve(repoRoot, "assets/crypto.js"));
  });

  app.get("/assets/*", async (request, reply) => {
    const assetPath = String((request.params as { "*": string })["*"] || "");
    const assetRoot = resolve(frontendDistRoot, "assets");
    const resolvedPath = resolve(assetRoot, assetPath);
    if (!resolvedPath.startsWith(`${assetRoot}/`)) {
      reply.code(404);
      return "NOT_FOUND";
    }
    return sendStaticFile(reply, resolvedPath).catch(() => {
      reply.code(404);
      return "NOT_FOUND";
    });
  });

  return app;
}
