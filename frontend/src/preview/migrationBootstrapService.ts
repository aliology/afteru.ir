import {
  buildPreviewBootstrapUrl,
  buildRuntimeConfigFromChatBootstrap,
  buildRuntimeConfigFromRecentBootstrap
} from "../migrationConfig";
import { resolveMigrationBootstrapApi } from "../lib/migrationBackendResolver";
import type {
  MigrationPageConfig,
  MigrationRuntimeConfig
} from "../migrationTypes";

export async function loadMigrationRuntimeConfig(pageConfig: MigrationPageConfig): Promise<MigrationRuntimeConfig> {
  const bootstrapApi = resolveMigrationBootstrapApi(pageConfig);
  const bootstrapUrl = buildPreviewBootstrapUrl(pageConfig);

  if (pageConfig.pageKind === "chatPreview") {
    const bootstrap = await bootstrapApi.fetchChatPreviewBootstrap(bootstrapUrl, {
      credentials: "same-origin",
      cache: "no-store"
    });
    if (!bootstrap.ok) {
      throw new Error("راه‌اندازی اولیه گفت‌وگو انجام نشد.");
    }

    return buildRuntimeConfigFromChatBootstrap(pageConfig, bootstrap);
  }

  const bootstrap = await bootstrapApi.fetchRecentPreviewBootstrap(bootstrapUrl, {
    credentials: "same-origin",
    cache: "no-store"
  });
  if (!bootstrap.ok) {
    throw new Error("راه‌اندازی اولیه صفحه گفتگوهای اخیر انجام نشد.");
  }

  return buildRuntimeConfigFromRecentBootstrap(pageConfig, bootstrap);
}
