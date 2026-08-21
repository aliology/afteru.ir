import { createApp } from "./app";
import { startProductionMaintenance } from "./maintenance";
import { buildProductionReadinessReport } from "./productionReadiness";
import { runtimeConfig } from "./runtimeConfig";

const config = runtimeConfig();
const app = createApp();
const requireReadyOnStart = String(process.env.AFTERU_REQUIRE_READY_ON_START || "").trim() === "1";

if (requireReadyOnStart) {
  const readiness = await buildProductionReadinessReport();
  if (!readiness.ok) {
    app.log.error({
      blockingFailures: readiness.blockingFailures,
      checks: readiness.checks.filter((check) => !check.ok)
    }, "Production readiness gate failed; refusing to start");
    process.exit(1);
  }
}

const listenAddress = await app
  .listen({
    host: config.host,
    port: config.port
  })
  .catch((error) => {
    app.log.error(error);
    process.exit(1);
  });

app.log.info({ address: listenAddress }, "Afteru production server is ready");
startProductionMaintenance(app.log);

let shutdownStarted = false;

async function shutdown(signal: string) {
  if (shutdownStarted) {
    return;
  }

  shutdownStarted = true;
  app.log.info({ signal }, "Afteru production server is shutting down");
  try {
    await app.close();
    process.exit(0);
  } catch (error) {
    app.log.error({ error }, "Afteru production server shutdown failed");
    process.exit(1);
  }
}

process.once("SIGINT", () => {
  void shutdown("SIGINT");
});

process.once("SIGTERM", () => {
  void shutdown("SIGTERM");
});
