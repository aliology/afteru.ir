import { resolveMigrationRecentApi } from "../lib/migrationBackendResolver";
import { buildRecentThreadsUrl } from "../migrationConfig";
import type { MigrationRuntimeConfig } from "../migrationTypes";

export async function fetchRecentThreadsPage(
  config: Pick<MigrationRuntimeConfig, "backendApiUrl" | "backendKind" | "recentThreadsApiUrl">,
  version: number
) {
  return resolveMigrationRecentApi(config).fetchRecentThreads(
    buildRecentThreadsUrl(config.recentThreadsApiUrl, version),
    {
      credentials: "same-origin",
      cache: "no-store"
    }
  );
}

export async function searchRecentHomeUser(
  config: Pick<MigrationRuntimeConfig, "apiUrl" | "backendApiUrl" | "backendKind">,
  body: URLSearchParams
) {
  return resolveMigrationRecentApi(config).searchHomeUser(config.apiUrl, body);
}

export async function createRecentHomeGroup(
  config: Pick<MigrationRuntimeConfig, "apiUrl" | "backendApiUrl" | "backendKind">,
  body: URLSearchParams
) {
  return resolveMigrationRecentApi(config).createHomeGroup(config.apiUrl, body);
}

export async function logoutRecentHome(
  config: Pick<MigrationRuntimeConfig, "apiUrl" | "backendApiUrl" | "backendKind" | "logoutApiUrl">,
  body: URLSearchParams
) {
  return resolveMigrationRecentApi(config).logoutHome(config.logoutApiUrl || config.apiUrl, body);
}
