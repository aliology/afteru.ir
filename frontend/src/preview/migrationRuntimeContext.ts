import {
  buildNotificationTransportContext,
  buildRecentTransportContext
} from "../lib/migrationTransportContext";
import {
  buildNotificationPushAckUrl,
  buildNotificationPushPollUrl,
  buildNotificationPushPublicKeyUrl,
  buildNotificationPushSubscribeUrl,
  buildNotificationPushTestUrl,
  buildRecentMessageNotificationsUrl
} from "../migrationConfig";
import type {
  MigrationBrowserRuntime,
  MigrationServiceWorkerPollConfig
} from "../migrationTypes";

type MigrationBrowserRuntimeConfig = {
  apiUrl: string;
  backendApiUrl: string;
  backendKind: "php" | "api";
  csrfToken?: string;
  currentUserCrypto?: MigrationBrowserRuntime["currentUserCrypto"];
  myEmail: string;
};

export function buildMigrationBrowserRuntime(config: MigrationBrowserRuntimeConfig): MigrationBrowserRuntime {
  const notificationTransport = buildNotificationTransportContext({
    ...config,
    csrfToken: config.csrfToken || ""
  });

  return {
    absoluteApiUrl: new URL(config.apiUrl, window.location.origin).toString(),
    csrfToken: notificationTransport.csrfToken,
    currentUserCrypto: config.currentUserCrypto || null,
    myEmail: config.myEmail,
    notificationTransport: {
      pushAckUrl: buildNotificationPushAckUrl(notificationTransport),
      pushPollUrl: buildNotificationPushPollUrl(notificationTransport),
      pushPublicKeyUrl: buildNotificationPushPublicKeyUrl(notificationTransport),
      pushSubscribeUrl: buildNotificationPushSubscribeUrl(notificationTransport),
      pushTestUrl: buildNotificationPushTestUrl(notificationTransport)
    }
  };
}

export function buildMigrationServiceWorkerPollConfig(
  config: {
    apiUrl: string;
    backendApiUrl: string;
    backendKind: "php" | "api";
    recentThreadsApiUrl: string;
  },
  version: number
): MigrationServiceWorkerPollConfig {
  const recentTransport = buildRecentTransportContext({
    ...config
  });
  const notificationTransport = buildNotificationTransportContext({
    ...config,
    csrfToken: ""
  });

  return {
    messageNotificationsUrl: buildRecentMessageNotificationsUrl(recentTransport, version),
    pushAckUrl: buildNotificationPushAckUrl(notificationTransport),
    pushPollUrl: buildNotificationPushPollUrl(notificationTransport)
  };
}

export function readMigrationBrowserRuntime() {
  return window.AfteruMigrationRuntime || null;
}
