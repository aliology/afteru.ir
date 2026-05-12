import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { dirname, extname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import Fastify from "fastify";
import { registerMigrationRoutes } from "./migration/registerMigrationRoutes";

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
  return "application/octet-stream";
}

async function sendStaticFile(reply: { header: (name: string, value: string) => unknown; send: (payload: unknown) => unknown }, path: string) {
  const fileStat = await stat(path);
  if (!fileStat.isFile()) {
    throw new Error("STATIC");
  }
  reply.header("content-type", staticMimeType(path));
  reply.header("content-length", String(fileStat.size));
  reply.header("cache-control", path.endsWith("index.html") ? "no-store" : "public, max-age=31536000, immutable");
  return reply.send(createReadStream(path));
}

export function createApp() {
  const app = Fastify({
    logger: true
  });

  app.addContentTypeParser(/^multipart\/form-data(?:;.*)?$/iu, (_request, payload, done) => {
    done(null, payload);
  });

  app.addContentTypeParser("application/x-www-form-urlencoded", { parseAs: "string" }, (_request, payload, done) => {
    done(null, Object.fromEntries(new URLSearchParams(String(payload || "")).entries()));
  });

  app.get("/health", async () => {
    return {
      ok: true,
      service: "afteru-backend",
      phase: "parallel-scaffold"
    };
  });

  app.register(registerMigrationRoutes);

  app.get("/", async (_request, reply) => {
    return sendStaticFile(reply, resolve(frontendDistRoot, "index.html"));
  });

  app.get("/react-recent-preview", async (_request, reply) => {
    return sendStaticFile(reply, resolve(frontendDistRoot, "index.html"));
  });

  app.get("/react-chat-preview", async (_request, reply) => {
    return sendStaticFile(reply, resolve(frontendDistRoot, "index.html"));
  });

  app.get("/settings", async (_request, reply) => {
    return sendStaticFile(reply, resolve(frontendDistRoot, "index.html"));
  });

  app.get("/icon.png", async (_request, reply) => {
    return sendStaticFile(reply, resolve(repoRoot, "icon.png"));
  });

  app.get("/legacy-assets/crypto.js", async (_request, reply) => {
    return sendStaticFile(reply, resolve(repoRoot, "assets/crypto.js"));
  });

  app.get("/assets/*", async (request, reply) => {
    const assetPath = String((request.params as { "*": string })["*"] || "");
    const resolvedPath = resolve(frontendDistRoot, "assets", assetPath);
    if (!resolvedPath.startsWith(resolve(frontendDistRoot, "assets"))) {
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
