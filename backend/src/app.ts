import Fastify from "fastify";

export function createApp() {
  const app = Fastify({
    logger: true
  });

  app.get("/health", async () => {
    return {
      ok: true,
      service: "afteru-backend",
      phase: "parallel-scaffold"
    };
  });

  return app;
}
