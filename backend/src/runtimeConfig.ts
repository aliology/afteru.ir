export type SecureCookieMode = "auto" | "always" | "never";

export interface RuntimeConfig {
  bodyLimitBytes: number;
  host: string;
  port: number;
  publicOrigin: string;
  secureCookieMode: SecureCookieMode;
  trustProxy: boolean;
}

const DEFAULT_BODY_LIMIT_BYTES = 256 * 1024 * 1024;

function normalizeBoolean(value: unknown) {
  const normalized = String(value || "").trim().toLowerCase();
  return normalized === "1" || normalized === "true" || normalized === "yes" || normalized === "on";
}

function normalizePort(value: unknown) {
  const port = Number(value || 3000);
  return Number.isInteger(port) && port > 0 && port <= 65535 ? port : 3000;
}

function normalizePositiveInteger(value: unknown, fallback: number) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function normalizeSecureCookieMode(value: unknown): SecureCookieMode {
  const normalized = String(value || "").trim().toLowerCase();
  if (normalized === "always" || normalized === "1" || normalized === "true") {
    return "always";
  }
  if (normalized === "never" || normalized === "0" || normalized === "false") {
    return "never";
  }
  return "auto";
}

export function runtimeConfig(): RuntimeConfig {
  const production = process.env.NODE_ENV === "production";
  const configuredPublicOrigin = String(process.env.AFTERU_PUBLIC_ORIGIN || "").trim().replace(/\/+$/u, "");
  const configuredTrustProxy = process.env.AFTERU_TRUST_PROXY;
  return {
    bodyLimitBytes: normalizePositiveInteger(process.env.AFTERU_BODY_LIMIT_BYTES, DEFAULT_BODY_LIMIT_BYTES),
    host: String(process.env.HOST || "127.0.0.1").trim() || "127.0.0.1",
    port: normalizePort(process.env.PORT),
    publicOrigin: configuredPublicOrigin || (production ? "https://afteru.ir" : ""),
    secureCookieMode: normalizeSecureCookieMode(process.env.AFTERU_SECURE_COOKIES),
    trustProxy: configuredTrustProxy === undefined ? production : normalizeBoolean(configuredTrustProxy)
  };
}

export function startupReadinessRequired() {
  const configured = process.env.AFTERU_REQUIRE_READY_ON_START;
  return configured === undefined
    ? process.env.NODE_ENV === "production"
    : normalizeBoolean(configured);
}

export function requestIsHttps(headers: Record<string, unknown>) {
  const forwardedProto = String(headers["x-forwarded-proto"] || "").split(",")[0]?.trim().toLowerCase();
  if (forwardedProto === "https") {
    return true;
  }

  const forwardedHeader = String(headers.forwarded || "");
  return /(?:^|[;,]\s*)proto=https(?:[;,]|$)/iu.test(forwardedHeader);
}

export function shouldUseSecureCookies(headers: Record<string, unknown>) {
  const mode = runtimeConfig().secureCookieMode;
  if (mode === "always") {
    return true;
  }
  if (mode === "never") {
    return false;
  }
  return requestIsHttps(headers);
}
