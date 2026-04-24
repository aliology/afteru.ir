import type {
  MigrationBrowserRuntime,
  MigrationLegacyPreviewGlobals,
  MigrationLegacyPreviewRuntime
} from "../migrationTypes";

export function buildLegacyPreviewGlobals(runtime: MigrationBrowserRuntime): MigrationLegacyPreviewGlobals {
  return {
    apiUrl: runtime.absoluteApiUrl,
    csrfToken: runtime.csrfToken,
    currentUserCrypto: runtime.currentUserCrypto,
    myEmail: runtime.myEmail
  };
}

export function buildLegacyPreviewRuntime(runtime: MigrationBrowserRuntime): MigrationLegacyPreviewRuntime {
  return buildLegacyPreviewGlobals(runtime);
}

export function publishLegacyPreviewGlobals(runtime: MigrationBrowserRuntime) {
  const legacyGlobals = buildLegacyPreviewGlobals(runtime);
  const legacyRuntime = buildLegacyPreviewRuntime(runtime);

  window.AfteruLegacyPreviewRuntime = legacyRuntime;

  window.API_URL = legacyGlobals.apiUrl;
  window.CSRF_TOKEN = legacyGlobals.csrfToken;
  window.MY_EMAIL = legacyGlobals.myEmail;
  window.CURRENT_USER_CRYPTO = legacyGlobals.currentUserCrypto;
}
