import Fastify from "fastify";
import { registerMigrationRoutes } from "./migration/registerMigrationRoutes";

export function createApp() {
  const app = Fastify({
    logger: true
  });

  app.addContentTypeParser(/^multipart\/form-data(?:;.*)?$/iu, (_request, payload, done) => {
    done(null, payload);
  });

  app.get("/health", async () => {
    return {
      ok: true,
      service: "afteru-backend",
      phase: "parallel-scaffold"
    };
  });

  app.register(registerMigrationRoutes);

  return app;
}
