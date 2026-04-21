import type {
  MigrationPageConfig
} from "../migrationTypes";
import {
  createApiBootstrapApi,
  createApiChatApi,
  createApiCallApi,
  createApiRecentApi
} from "./apiMigrationProvider";
import {
  migrationBootstrapApi,
  migrationChatApi,
  migrationCallApi,
  migrationRecentApi
} from "./migrationGateway";
import type {
  MigrationBootstrapApi,
  MigrationChatApi,
  MigrationCallApi,
  MigrationRecentApi
} from "./migrationGateway";

export function resolveMigrationBootstrapApi(
  config: Pick<MigrationPageConfig, "backendApiUrl" | "backendKind" | "cid" | "gid">
): MigrationBootstrapApi {
  return config.backendKind === "api" ? createApiBootstrapApi(config) : migrationBootstrapApi;
}

export function resolveMigrationRecentApi(
  config: Pick<MigrationPageConfig, "backendApiUrl" | "backendKind">
): MigrationRecentApi {
  return config.backendKind === "api" ? createApiRecentApi(config) : migrationRecentApi;
}

export function resolveMigrationChatApi(
  config: Pick<MigrationPageConfig, "backendApiUrl" | "backendKind">
): MigrationChatApi {
  return config.backendKind === "api" ? createApiChatApi(config) : migrationChatApi;
}

export function resolveMigrationCallApi(
  config: Pick<MigrationPageConfig, "backendApiUrl" | "backendKind">
): MigrationCallApi {
  return config.backendKind === "api" ? createApiCallApi(config) : migrationCallApi;
}
