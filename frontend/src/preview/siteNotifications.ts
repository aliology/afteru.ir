import {
  buildNotificationPushPublicKeyUrl,
  buildNotificationPushSubscribeUrl,
  buildNotificationPushUnsubscribeUrl,
  buildNotificationPushTestUrl
} from "../migrationConfig";
import type {
  MigrationNotificationPushPublicKeyResponse,
  MigrationNotificationPushSubscribeBody,
  MigrationNotificationPushUnsubscribeBody,
  MigrationNotificationPushTestBody
} from "@afteru/shared";
import { buildNotificationTransportContext } from "../lib/migrationTransportContext";
import { readMigrationBrowserRuntime } from "./migrationRuntimeContext";
import type { MigrationNotificationTransportContext, MigrationRuntimeConfig } from "../migrationTypes";

interface SiteNotificationOptions {
  body?: string;
  icon?: string;
  tag?: string;
  url?: string;
}

interface AfteruAndroidBridge {
  notificationPermission?: () => string;
  openNotificationSettings?: () => void;
  requestNotificationPermission?: () => void;
  showNotification?: (title: string, body: string, url: string, tag: string) => boolean;
}

let serviceWorkerRegistrationPromise: Promise<ServiceWorkerRegistration | null> | null = null;
let pushPublicKeyPromise: Promise<string> | null = null;
let hasInstalledSiteNotifications = false;
const NATIVE_PERMISSION_WAIT_MS = 3200;
const NATIVE_PERMISSION_POLL_MS = 160;
const NOTIFICATIONS_ENABLED_KEY = "site_notifications_enabled";

function notificationsEnabled() {
  try {
    return window.localStorage.getItem(NOTIFICATIONS_ENABLED_KEY) !== "0";
  } catch {
    return true;
  }
}

function setNotificationsEnabled(enabled: boolean) {
  try {
    window.localStorage.setItem(NOTIFICATIONS_ENABLED_KEY, enabled ? "1" : "0");
  } catch {
  }
}

function requireRuntimeCsrfToken(config?: { csrfToken?: string }) {
  const csrfToken = config?.csrfToken || readMigrationBrowserRuntime()?.csrfToken || "";
  if (csrfToken.trim() === "") {
    throw new Error("توکن امنیتی برنامه در runtime جدید در دسترس نیست.");
  }

  return csrfToken;
}

function nativeBridge(): AfteruAndroidBridge | null {
  const bridge = window.AfteruAndroid;
  if (!bridge || typeof bridge.showNotification !== "function") {
    return null;
  }

  return bridge;
}

function isSupported() {
  return !!nativeBridge() || typeof Notification !== "undefined";
}

function wait(ms: number) {
  return new Promise<void>((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

function permission() {
  const bridge = nativeBridge();
  if (bridge && typeof bridge.notificationPermission === "function") {
    try {
      return String(bridge.notificationPermission() || "default");
    } catch {
    }
  }

  return isSupported() && typeof Notification !== "undefined" ? Notification.permission : "unsupported";
}

function canUseServiceWorkerNotifications() {
  return typeof navigator !== "undefined"
    && "serviceWorker" in navigator
    && !!window.isSecureContext;
}

function supportsRemotePush() {
  return !nativeBridge()
    && canUseServiceWorkerNotifications()
    && "PushManager" in window;
}

function urlBase64ToUint8Array(value: string) {
  const normalized = String(value || "").replace(/-/g, "+").replace(/_/g, "/");
  const padding = normalized.length % 4 ? "=".repeat(4 - (normalized.length % 4)) : "";
  const decoded = window.atob(normalized + padding);
  const bytes = new Uint8Array(decoded.length);

  for (let index = 0; index < decoded.length; index += 1) {
    bytes[index] = decoded.charCodeAt(index);
  }

  return bytes;
}

async function fetchPushPublicKey(config: MigrationNotificationTransportContext) {
  const pushPublicKeyUrl = buildNotificationPushPublicKeyUrl(config);
  if (!supportsRemotePush() || pushPublicKeyUrl.trim() === "") {
    return "";
  }

  if (!pushPublicKeyPromise) {
    const requestUrl = new URL(pushPublicKeyUrl, window.location.origin);
    requestUrl.searchParams.set("_", String(Date.now()));

    pushPublicKeyPromise = fetch(requestUrl.toString(), {
      cache: "no-store",
      credentials: "same-origin"
    })
      .then(async (response) => {
        if (!response.ok) {
          throw new Error("push-public-key");
        }

        const payload = await response.json() as MigrationNotificationPushPublicKeyResponse & {
          public_key?: string;
        };
        return payload.ok === true ? String(payload.publicKey || payload.public_key || "") : "";
      })
      .catch(() => {
        pushPublicKeyPromise = null;
        return "";
      });
  }

  return pushPublicKeyPromise;
}

async function ensureServiceWorkerRegistration() {
  if (!canUseServiceWorkerNotifications()) {
    return null;
  }

  if (!serviceWorkerRegistrationPromise) {
    serviceWorkerRegistrationPromise = navigator.serviceWorker.register("/sw.js", {
      updateViaCache: "none"
    })
      .then(async (registration) => {
        if (registration.waiting) {
          registration.waiting.postMessage({ type: "afteru-skip-waiting" });
        }

        registration.addEventListener("updatefound", () => {
          const installingWorker = registration.installing;
          if (!installingWorker) {
            return;
          }

          installingWorker.addEventListener("statechange", () => {
            if (installingWorker.state === "installed" && navigator.serviceWorker.controller) {
              installingWorker.postMessage({ type: "afteru-skip-waiting" });
            }
          });
        });

        registration.update().catch(() => undefined);
        return navigator.serviceWorker.ready;
      })
      .catch(() => null);
  }

  return serviceWorkerRegistrationPromise;
}

async function ensurePushSubscription(config: MigrationNotificationTransportContext) {
  const pushSubscribeUrl = buildNotificationPushSubscribeUrl(config);
  if (!notificationsEnabled() || !supportsRemotePush() || pushSubscribeUrl.trim() === "" || permission() !== "granted") {
    return false;
  }

  const registration = await ensureServiceWorkerRegistration();
  if (!registration?.pushManager) {
    return false;
  }

  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    const publicKey = await fetchPushPublicKey(config);
    if (publicKey === "") {
      return false;
    }

    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey)
    });
  }

  const body = new URLSearchParams();
  body.set("action", "push_subscribe");
  body.set("csrf_token", requireRuntimeCsrfToken(config));
  body.set("subscription", JSON.stringify(subscription));

  const response = await fetch(pushSubscribeUrl, config.backendKind === "api"
    ? {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "content-type": "application/json"
        },
        body: JSON.stringify({
          action: "push_subscribe",
          csrf_token: requireRuntimeCsrfToken(config),
          subscription: JSON.stringify(subscription)
        } satisfies MigrationNotificationPushSubscribeBody)
      }
    : {
        method: "POST",
        credentials: "same-origin",
        body
      });

  return response.ok;
}

async function disableNotifications(config: MigrationNotificationTransportContext) {
  setNotificationsEnabled(false);
  let subscriptionPayload = "";
  if (canUseServiceWorkerNotifications()) {
    const registration = await ensureServiceWorkerRegistration();
    const subscription = await registration?.pushManager?.getSubscription();
    if (subscription) {
      subscriptionPayload = JSON.stringify(subscription);
      await subscription.unsubscribe().catch(() => false);
    }
  }

  if (subscriptionPayload !== "") {
    const url = buildNotificationPushUnsubscribeUrl(config);
    const body = {
      action: "push_unsubscribe" as const,
      csrf_token: requireRuntimeCsrfToken(config),
      subscription: subscriptionPayload
    } satisfies MigrationNotificationPushUnsubscribeBody;
    await fetch(url, config.backendKind === "api"
      ? {
          method: "POST",
          credentials: "same-origin",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body)
        }
      : {
          method: "POST",
          credentials: "same-origin",
          body: new URLSearchParams(body)
        });
  }
  navigator.serviceWorker?.controller?.postMessage({ type: "notification-poll-stop" });
  return true;
}

async function enableNotifications(config: MigrationNotificationTransportContext) {
  setNotificationsEnabled(true);
  return permission() === "granted" ? ensurePushSubscription(config) : false;
}

async function sendTestPush(config: MigrationNotificationTransportContext) {
  const pushTestUrl = buildNotificationPushTestUrl(config);
  if (!supportsRemotePush() || pushTestUrl.trim() === "" || permission() !== "granted") {
    return false;
  }

  const subscribed = await ensurePushSubscription(config);
  if (!subscribed) {
    return false;
  }

  const body = new URLSearchParams();
  body.set("action", "push_test_notification");
  body.set("csrf_token", requireRuntimeCsrfToken(config));

  const response = await fetch(pushTestUrl, config.backendKind === "api"
    ? {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "content-type": "application/json"
        },
        body: JSON.stringify({
          action: "push_test_notification",
          csrf_token: requireRuntimeCsrfToken(config)
        } satisfies MigrationNotificationPushTestBody)
      }
    : {
        method: "POST",
        credentials: "same-origin",
        body
      });

  return response.ok;
}

async function requestPermission() {
  if (!isSupported()) {
    return "unsupported";
  }

  const bridge = nativeBridge();
  if (bridge && typeof bridge.requestNotificationPermission === "function") {
    const initialPermission = permission();
    if (initialPermission === "granted" || initialPermission === "denied") {
      return initialPermission;
    }

    try {
      bridge.requestNotificationPermission();
    } catch {
    }

    const deadline = Date.now() + NATIVE_PERMISSION_WAIT_MS;
    let latestPermission = initialPermission;
    while (Date.now() < deadline) {
      latestPermission = permission();
      if (latestPermission === "granted") {
        return latestPermission;
      }

      await wait(NATIVE_PERMISSION_POLL_MS);
    }

    return permission();
  }

  if (typeof Notification === "undefined" || typeof Notification.requestPermission !== "function") {
    return permission();
  }

  try {
    if (Notification.requestPermission.length > 0) {
      return await new Promise<string>((resolve) => {
        try {
          Notification.requestPermission((result) => {
            resolve(String(result || Notification.permission || "default"));
          });
        } catch {
          resolve(String(Notification.permission || "default"));
        }
      });
    }

    return await Notification.requestPermission();
  } catch {
    return Notification.permission || "default";
  }
}

function openPermissionSettings() {
  const bridge = nativeBridge();
  if (bridge && typeof bridge.openNotificationSettings === "function") {
    try {
      bridge.openNotificationSettings();
      return true;
    } catch {
      return false;
    }
  }

  return false;
}

async function showNotification(title: string, options?: SiteNotificationOptions) {
  if (!isSupported() || permission() !== "granted") {
    return false;
  }

  const normalizedOptions = {
    body: "",
    icon: "icon.png",
    ...options
  };
  const notificationUrl = String(normalizedOptions.url || "").trim();

  const bridge = nativeBridge();
  if (bridge && typeof bridge.showNotification === "function") {
    try {
      return !!bridge.showNotification(
        String(title || "اعلان جدید"),
        String(normalizedOptions.body || ""),
        notificationUrl,
        String(normalizedOptions.tag || notificationUrl || title || "default")
      );
    } catch {
      return false;
    }
  }

  const registration = await ensureServiceWorkerRegistration();
  if (registration && typeof registration.showNotification === "function") {
    try {
      await registration.showNotification(String(title || "اعلان جدید"), {
        body: normalizedOptions.body,
        icon: normalizedOptions.icon,
        data: notificationUrl !== "" ? { url: notificationUrl } : {},
        tag: normalizedOptions.tag
      });
      return true;
    } catch {
    }
  }

  try {
    const notification = new Notification(String(title || "اعلان جدید"), {
      body: normalizedOptions.body,
      icon: normalizedOptions.icon,
      data: notificationUrl !== "" ? { url: notificationUrl } : {},
      tag: normalizedOptions.tag
    });
    if (notificationUrl !== "") {
      notification.onclick = () => {
        try {
          window.focus();
        } catch {
        }

        window.location.href = notificationUrl;
        notification.close();
      };
    }
    return true;
  } catch {
    return false;
  }
}

export function installSiteNotificationsRuntime() {
  if (hasInstalledSiteNotifications) {
    return;
  }

  window.SiteNotifications = {
    disableNotifications,
    enableNotifications,
    ensurePushSubscription,
    ensureServiceWorkerRegistration,
    isSupported,
    notificationsEnabled,
    openPermissionSettings,
    permission,
    requestPermission,
    sendTestPush,
    showNotification,
    supportsRemotePush
  };

  if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
    navigator.serviceWorker.addEventListener("message", (event) => {
      const data = event?.data as { type?: string; url?: string } | null;
      if (!data || data.type !== "site-notification-navigate" || typeof data.url !== "string" || data.url.trim() === "") {
        return;
      }

      window.location.href = data.url;
    });
  }

  hasInstalledSiteNotifications = true;
}

export function bootstrapSiteNotifications(
  config: Pick<MigrationRuntimeConfig, "apiUrl" | "backendApiUrl" | "backendKind" | "csrfToken"> | null
) {
  if (!config || !window.SiteNotifications || typeof window.SiteNotifications.ensureServiceWorkerRegistration !== "function") {
    return;
  }

  const transport = buildNotificationTransportContext(config);

  void window.SiteNotifications.ensureServiceWorkerRegistration().then(() => {
    if (
      buildNotificationPushSubscribeUrl(transport).trim() === ""
      || !window.SiteNotifications
      || typeof window.SiteNotifications.ensurePushSubscription !== "function"
      || window.SiteNotifications.permission() !== "granted"
    ) {
      return;
    }

    void window.SiteNotifications.ensurePushSubscription(transport);
  });
}
