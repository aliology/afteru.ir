import type {
  MigrationCallTransportContext,
  MigrationChatTransportContext,
  MigrationNotificationTransportContext,
  MigrationRecentTransportContext,
  MigrationRuntimeConfig,
  MigrationTransportContext
} from "../migrationTypes";

function buildMigrationTransportContext(
  config: Pick<MigrationRuntimeConfig, "apiUrl" | "backendApiUrl" | "backendKind">
): MigrationTransportContext {
  return {
    apiUrl: config.apiUrl,
    backendApiUrl: config.backendApiUrl,
    backendKind: config.backendKind
  };
}

export function buildRecentTransportContext(
  config: Pick<MigrationRuntimeConfig, "apiUrl" | "backendApiUrl" | "backendKind" | "recentThreadsApiUrl">
    & Partial<Pick<MigrationRuntimeConfig, "logoutApiUrl">>
): MigrationRecentTransportContext {
  return {
    ...buildMigrationTransportContext(config),
    logoutApiUrl: config.logoutApiUrl || "",
    recentThreadsApiUrl: config.recentThreadsApiUrl
  };
}

export function buildChatTransportContext(
  config: Pick<
    MigrationRuntimeConfig,
    "apiUrl" | "backendApiUrl" | "backendKind" | "chatFetchApiUrl" | "cid" | "gid"
  >
): MigrationChatTransportContext {
  return {
    ...buildMigrationTransportContext(config),
    chatFetchApiUrl: config.chatFetchApiUrl,
    cid: config.cid,
    gid: config.gid
  };
}

export function buildCallTransportContext(
  config: Pick<MigrationRuntimeConfig, "apiUrl" | "backendApiUrl" | "backendKind" | "cid">
): MigrationCallTransportContext {
  return {
    ...buildMigrationTransportContext(config),
    cid: config.cid
  };
}

export function buildNotificationTransportContext(
  config: Pick<MigrationRuntimeConfig, "apiUrl" | "backendApiUrl" | "backendKind" | "csrfToken">
): MigrationNotificationTransportContext {
  return {
    ...buildMigrationTransportContext(config),
    csrfToken: config.csrfToken
  };
}
