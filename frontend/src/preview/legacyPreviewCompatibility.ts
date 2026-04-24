import type {
  MigrationBrowserRuntime,
  MigrationLegacyPreviewGlobals,
  MigrationLegacyPreviewTransport,
  MigrationRuntimeConfig,
  MigrationLegacyPreviewRuntime
} from "../migrationTypes";
import {
  buildCallActionUrl,
  buildRecentIncomingCallPollUrl,
  buildRecentMessageNotificationsUrl
} from "../migrationConfig";

export function buildLegacyPreviewGlobals(runtime: MigrationBrowserRuntime): MigrationLegacyPreviewGlobals {
  return {
    apiUrl: runtime.absoluteApiUrl,
    csrfToken: runtime.csrfToken,
    currentUserCrypto: runtime.currentUserCrypto,
    myEmail: runtime.myEmail
  };
}

function buildLegacyPreviewTransport(
  config: MigrationRuntimeConfig,
  runtime: MigrationBrowserRuntime
): MigrationLegacyPreviewTransport {
  return {
    accountApiUrl: runtime.absoluteApiUrl,
    callActionUrl: buildCallActionUrl(config),
    pushAckUrl: runtime.notificationTransport.pushAckUrl,
    pushPollUrl: runtime.notificationTransport.pushPollUrl,
    pushPublicKeyUrl: runtime.notificationTransport.pushPublicKeyUrl,
    pushSubscribeUrl: runtime.notificationTransport.pushSubscribeUrl,
    pushTestUrl: runtime.notificationTransport.pushTestUrl,
    recentIncomingCallsUrl: buildRecentIncomingCallPollUrl(config, 0),
    recentMessageNotificationsUrl: buildRecentMessageNotificationsUrl(config, 0)
  };
}

export function buildLegacyPreviewRuntime(
  config: MigrationRuntimeConfig,
  runtime: MigrationBrowserRuntime
): MigrationLegacyPreviewRuntime {
  return {
    ...buildLegacyPreviewGlobals(runtime),
    transport: buildLegacyPreviewTransport(config, runtime)
  };
}

export function publishLegacyPreviewGlobals(
  config: MigrationRuntimeConfig,
  runtime: MigrationBrowserRuntime
) {
  const legacyGlobals = buildLegacyPreviewGlobals(runtime);
  const legacyRuntime = buildLegacyPreviewRuntime(config, runtime);

  window.AfteruLegacyPreviewRuntime = legacyRuntime;

  window.API_URL = legacyGlobals.apiUrl;
  window.CSRF_TOKEN = legacyGlobals.csrfToken;
  window.MY_EMAIL = legacyGlobals.myEmail;
  window.CURRENT_USER_CRYPTO = legacyGlobals.currentUserCrypto;
}
