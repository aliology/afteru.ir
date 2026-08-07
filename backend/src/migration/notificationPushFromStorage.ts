import { createHash, generateKeyPairSync, randomBytes } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type {
  MigrationNotificationPushEvent,
  MigrationNotificationPushPollResponse,
  MigrationNotificationPushPublicKeyResponse,
  MigrationOkResponse
} from "@afteru/shared";
import { resolveAuthenticatedUserEmail, verifyPhpCsrfToken } from "./phpSession";
import { resolveStoragePath } from "./storagePaths";

interface StoredPushSubscription {
  email?: string;
  endpoint?: string;
  endpoint_hash?: string;
  keys?: {
    p256dh?: string;
    auth?: string;
  };
  expirationTime?: number | null;
  user_agent?: string;
  updated_at?: number;
}

interface StoredPushQueue {
  events?: unknown[];
}

let notificationMutationQueue: Promise<void> = Promise.resolve();

async function withNotificationMutationLock<T>(operation: () => Promise<T>): Promise<T> {
  const previous = notificationMutationQueue;
  let release: () => void = () => undefined;
  notificationMutationQueue = new Promise<void>((resolve) => {
    release = resolve;
  });
  await previous.catch(() => undefined);
  try {
    return await operation();
  } finally {
    release();
  }
}

function base64UrlEncode(value: Buffer | string) {
  return Buffer.from(value)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/u, "");
}

function base64UrlDecode(value: string) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padding = normalized.length % 4 === 0 ? "" : "=".repeat(4 - (normalized.length % 4));
  return Buffer.from(normalized + padding, "base64");
}

function normalizeEmail(value: unknown) {
  const normalized = String(value || "").trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(normalized) ? normalized : "";
}

function normalizeEndpointHash(value: unknown) {
  const normalized = String(value || "").trim().toLowerCase();
  return /^[a-f0-9]{64}$/u.test(normalized) ? normalized : "";
}

function normalizeBase64Url(value: unknown, maxLength: number) {
  const normalized = String(value || "").trim();
  return normalized.length <= maxLength && /^[A-Za-z0-9_-]+$/u.test(normalized) ? normalized : "";
}

function normalizePushSubscription(value: unknown): StoredPushSubscription | null {
  if (!value || typeof value !== "object") {
    return null;
  }

  const payload = value as {
    endpoint?: unknown;
    keys?: {
      p256dh?: unknown;
      auth?: unknown;
    };
    expirationTime?: unknown;
  };
  const endpoint = String(payload.endpoint || "").trim();
  const p256dh = normalizeBase64Url(payload.keys?.p256dh, 512);
  const auth = normalizeBase64Url(payload.keys?.auth, 256);
  if (!/^https:\/\//iu.test(endpoint) || p256dh === "" || auth === "") {
    return null;
  }

  return {
    endpoint,
    endpoint_hash: createHash("sha256").update(endpoint).digest("hex"),
    keys: {
      p256dh,
      auth
    },
    expirationTime: Number.isFinite(Number(payload.expirationTime)) ? Number(payload.expirationTime) : null
  };
}

async function readJsonFile<T>(path: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await readFile(path, "utf8")) as T;
  } catch {
    return fallback;
  }
}

async function writeJsonFile(path: string, payload: unknown) {
  await mkdir(dirname(path), { recursive: true });
  const tempPath = `${path}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(tempPath, JSON.stringify(payload), "utf8");
  await rename(tempPath, path);
}

async function requireValidAuthenticatedPost(cookieHeader: string | undefined, csrfToken: unknown) {
  const myEmail = await resolveAuthenticatedUserEmail(cookieHeader);
  if (myEmail === "") {
    throw new Error("UNAUTHENTICATED");
  }
  if (!await verifyPhpCsrfToken(cookieHeader, csrfToken)) {
    throw new Error("CSRF");
  }

  return myEmail;
}

async function readPushSubscriptions() {
  const subscriptions = await readJsonFile<Record<string, StoredPushSubscription>>(resolveStoragePath("push-subscriptions.json"), {});
  return subscriptions && typeof subscriptions === "object" && !Array.isArray(subscriptions) ? subscriptions : {};
}

async function writePushSubscriptions(subscriptions: Record<string, StoredPushSubscription>) {
  await writeJsonFile(resolveStoragePath("push-subscriptions.json"), subscriptions);
}

function pushQueuePath(endpointHash: string) {
  const normalizedEndpointHash = normalizeEndpointHash(endpointHash);
  return normalizedEndpointHash === "" ? "" : resolveStoragePath("push-queue", `${normalizedEndpointHash}.json`);
}

function normalizePushEvent(value: unknown): MigrationNotificationPushEvent | null {
  if (!value || typeof value !== "object") {
    return null;
  }

  const payload = value as Record<string, unknown>;
  const id = String(payload.id || "").trim();
  if (!/^[a-f0-9]{24}$/iu.test(id)) {
    return null;
  }

  const eventType = String(payload.type || "message").trim() || "message";
  return {
    body: String(payload.body || "").trim(),
    id,
    tag: String(payload.tag || "").trim(),
    title: String(payload.title || "").trim(),
    type: eventType as MigrationNotificationPushEvent["type"],
    url: String(payload.url || "").trim()
  };
}

async function enqueuePushEvent(endpointHash: string, event: MigrationNotificationPushEvent) {
  const path = pushQueuePath(endpointHash);
  if (path === "") {
    return false;
  }

  const queue = await readJsonFile<StoredPushQueue>(path, { events: [] });
  const currentEvents = Array.isArray(queue.events) ? queue.events.filter((item) => !!item && typeof item === "object") : [];
  await writeJsonFile(path, {
    events: [...currentEvents, event].slice(-50)
  });
  return true;
}

async function enqueuePushEventForUser(email: string, event: MigrationNotificationPushEvent) {
  const normalizedEmail = normalizeEmail(email);
  if (normalizedEmail === "") {
    return 0;
  }

  const subscriptions = await readPushSubscriptions();
  let queuedCount = 0;
  for (const [endpointHash, subscription] of Object.entries(subscriptions)) {
    if (normalizeEmail(subscription.email) !== normalizedEmail || normalizeEndpointHash(endpointHash) === "") {
      continue;
    }

    if (await enqueuePushEvent(endpointHash, event)) {
      queuedCount += 1;
    }
  }

  return queuedCount;
}

function emailLocalPart(email: string) {
  return String(email || "").split("@")[0] || email;
}

function notificationEvent(title: string, body: string, url: string, tag: string, type: MigrationNotificationPushEvent["type"]) {
  return {
    body,
    id: randomBytes(12).toString("hex"),
    tag,
    title,
    type,
    url
  } satisfies MigrationNotificationPushEvent;
}

async function queueDirectMessageNotificationUnlocked(
  senderEmail: string,
  recipientEmail: string,
  cid: string,
  previewText: string
) {
  const sender = normalizeEmail(senderEmail);
  const recipient = normalizeEmail(recipientEmail);
  if (sender === "" || recipient === "") {
    return 0;
  }

  return enqueuePushEventForUser(recipient, notificationEvent(
    `پیام جدید از ${emailLocalPart(sender)}`,
    previewText.trim() || "پیام جدید",
    `chat?cid=${encodeURIComponent(cid)}`,
    `direct:${sender}`,
    "message" as MigrationNotificationPushEvent["type"]
  ));
}

async function queueGroupMessageNotificationsUnlocked(
  senderEmail: string,
  recipientEmails: string[],
  groupId: string,
  groupName: string,
  previewText: string
) {
  const sender = normalizeEmail(senderEmail);
  const recipients = Array.from(new Set(recipientEmails.map((email) => normalizeEmail(email)).filter((email) => email !== "" && email !== sender)));
  if (sender === "" || groupId.trim() === "" || recipients.length === 0) {
    return 0;
  }

  const title = `پیام جدید در ${groupName.trim() || "گروه"}`;
  const body = `${emailLocalPart(sender)}: ${previewText.trim() || "پیام جدید"}`;
  const url = `chat?gid=${encodeURIComponent(groupId)}`;
  const tag = `group:${groupId}`;
  const results = await Promise.all(recipients.map((recipient) => enqueuePushEventForUser(
    recipient,
    notificationEvent(title, body, url, tag, "message" as MigrationNotificationPushEvent["type"])
  )));
  return results.reduce((total, count) => total + count, 0);
}

async function queueCallNotificationUnlocked(
  callerEmail: string,
  recipientEmail: string,
  cid: string,
  sessionId: string,
  mediaMode: string
) {
  const caller = normalizeEmail(callerEmail);
  const recipient = normalizeEmail(recipientEmail);
  const normalizedSessionId = String(sessionId || "").trim().toLowerCase();
  if (caller === "" || recipient === "" || cid.trim() === "" || normalizedSessionId === "") {
    return 0;
  }

  const isVideo = mediaMode === "video_relay";
  return enqueuePushEventForUser(recipient, notificationEvent(
    isVideo ? "تماس تصویری ورودی" : "تماس صوتی ورودی",
    `${emailLocalPart(caller)} در حال تماس با شماست.`,
    `chat?cid=${encodeURIComponent(cid)}&answer_call=${encodeURIComponent(normalizedSessionId)}`,
    `call:${normalizedSessionId}`,
    "call" as MigrationNotificationPushEvent["type"]
  ));
}

async function buildNotificationPushPublicKeyUnlocked(): Promise<MigrationNotificationPushPublicKeyResponse> {
  const vapidPath = resolveStoragePath("push-vapid.json");
  const stored = await readJsonFile<{ public_key?: string; private_pem?: string }>(vapidPath, {});
  if (String(stored.public_key || "").trim() !== "" && String(stored.private_pem || "").trim() !== "") {
    return {
      ok: true,
      publicKey: String(stored.public_key || "").trim()
    };
  }

  const keyPair = generateKeyPairSync("ec", {
    namedCurve: "prime256v1"
  });
  const publicJwk = keyPair.publicKey.export({ format: "jwk" }) as JsonWebKey;
  const x = base64UrlDecode(String(publicJwk.x || ""));
  const y = base64UrlDecode(String(publicJwk.y || ""));
  if (x.length !== 32 || y.length !== 32) {
    throw new Error("VAPID");
  }

  const publicKey = base64UrlEncode(Buffer.concat([Buffer.from([4]), x, y]));
  await writeJsonFile(vapidPath, {
    public_key: publicKey,
    private_pem: keyPair.privateKey.export({ format: "pem", type: "pkcs8" }).toString()
  });

  return {
    ok: true,
    publicKey
  };
}

async function subscribeNotificationPushUnlocked(
  cookieHeader: string | undefined,
  body: Record<string, unknown>,
  userAgent: string | undefined
): Promise<MigrationOkResponse> {
  const myEmail = await requireValidAuthenticatedPost(cookieHeader, body.csrf_token);
  let subscriptionPayload: unknown = body.subscription;
  if (typeof subscriptionPayload === "string") {
    try {
      subscriptionPayload = JSON.parse(subscriptionPayload) as unknown;
    } catch {
      subscriptionPayload = null;
    }
  }

  const subscription = normalizePushSubscription(subscriptionPayload);
  if (!subscription?.endpoint_hash) {
    throw new Error("SUBSCRIPTION");
  }

  const subscriptions = await readPushSubscriptions();
  subscriptions[subscription.endpoint_hash] = {
    email: myEmail,
    endpoint: subscription.endpoint,
    keys: subscription.keys,
    expirationTime: subscription.expirationTime ?? null,
    user_agent: String(userAgent || "").trim(),
    updated_at: Math.floor(Date.now() / 1000)
  };
  await writePushSubscriptions(subscriptions);
  return {
    ok: true
  };
}

async function unsubscribeNotificationPushUnlocked(
  cookieHeader: string | undefined,
  body: Record<string, unknown>
): Promise<MigrationOkResponse> {
  const myEmail = await requireValidAuthenticatedPost(cookieHeader, body.csrf_token);
  let subscriptionPayload: unknown = body.subscription;
  if (typeof subscriptionPayload === "string") {
    try {
      subscriptionPayload = JSON.parse(subscriptionPayload) as unknown;
    } catch {
      subscriptionPayload = null;
    }
  }
  const endpoint = subscriptionPayload && typeof subscriptionPayload === "object"
    ? String((subscriptionPayload as { endpoint?: unknown }).endpoint || "").trim()
    : "";
  if (endpoint === "") {
    return { ok: true };
  }

  const endpointHash = createHash("sha256").update(endpoint).digest("hex");
  const subscriptions = await readPushSubscriptions();
  if (normalizeEmail(subscriptions[endpointHash]?.email) === myEmail) {
    delete subscriptions[endpointHash];
    await writePushSubscriptions(subscriptions);
    await rm(pushQueuePath(endpointHash), { force: true }).catch(() => undefined);
  }
  return { ok: true };
}

async function buildNotificationPushPollUnlocked(endpointHash: unknown): Promise<MigrationNotificationPushPollResponse> {
  const normalizedEndpointHash = normalizeEndpointHash(endpointHash);
  if (normalizedEndpointHash === "") {
    return {
      ok: true,
      events: []
    };
  }

  const subscriptions = await readPushSubscriptions();
  if (!subscriptions[normalizedEndpointHash]) {
    return {
      ok: true,
      events: []
    };
  }

  const path = pushQueuePath(normalizedEndpointHash);
  const queue = path === "" ? { events: [] } : await readJsonFile<StoredPushQueue>(path, { events: [] });
  const events = Array.isArray(queue.events)
    ? queue.events.map((event) => normalizePushEvent(event)).filter((event): event is MigrationNotificationPushEvent => event !== null)
    : [];

  if (path !== "") {
    await writeJsonFile(path, { events: [] });
  }

  return {
    ok: true,
    events
  };
}

async function ackNotificationPushUnlocked(body: Record<string, unknown>) {
  const endpointHash = normalizeEndpointHash(body.endpoint_hash);
  let eventIdsPayload = body.event_ids;
  if (typeof body.event_ids === "string") {
    try {
      eventIdsPayload = JSON.parse(body.event_ids || "[]") as unknown;
    } catch {
      eventIdsPayload = [];
    }
  }
  const eventIds = Array.isArray(eventIdsPayload)
    ? eventIdsPayload.map((eventId) => String(eventId || "").trim()).filter((eventId) => /^[a-f0-9]{24}$/iu.test(eventId))
    : [];
  if (endpointHash === "" || eventIds.length === 0) {
    return {
      ok: true,
      removed: 0
    };
  }

  const path = pushQueuePath(endpointHash);
  const queue = path === "" ? { events: [] } : await readJsonFile<StoredPushQueue>(path, { events: [] });
  let removed = 0;
  const nextEvents = Array.isArray(queue.events)
    ? queue.events.filter((event) => {
        const eventId = String((event as { id?: unknown })?.id || "").trim();
        if (eventId !== "" && eventIds.includes(eventId)) {
          removed += 1;
          return false;
        }
        return true;
      })
    : [];

  if (path !== "") {
    await writeJsonFile(path, { events: nextEvents });
  }

  return {
    ok: true,
    removed
  };
}

async function testNotificationPushUnlocked(
  cookieHeader: string | undefined,
  body: Record<string, unknown>
): Promise<MigrationOkResponse> {
  const myEmail = await requireValidAuthenticatedPost(cookieHeader, body.csrf_token);
  const event = notificationEvent(
    "اعلان آزمایشی",
    "این اعلان از مسیر واقعی اعلان‌های Afteru ارسال شد.",
    "settings",
    `test:${myEmail}`,
    "test" as MigrationNotificationPushEvent["type"]
  );
  const queuedCount = await enqueuePushEventForUser(myEmail, event);
  if (queuedCount <= 0) {
    throw new Error("NO_SUBSCRIPTION");
  }

  return {
    ok: true
  };
}

export async function queueDirectMessageNotificationFromStorage(
  senderEmail: string,
  recipientEmail: string,
  cid: string,
  previewText: string
) {
  return withNotificationMutationLock(() => queueDirectMessageNotificationUnlocked(senderEmail, recipientEmail, cid, previewText));
}

export async function queueGroupMessageNotificationsFromStorage(
  senderEmail: string,
  recipientEmails: string[],
  groupId: string,
  groupName: string,
  previewText: string
) {
  return withNotificationMutationLock(() => queueGroupMessageNotificationsUnlocked(senderEmail, recipientEmails, groupId, groupName, previewText));
}

export async function queueCallNotificationFromStorage(
  callerEmail: string,
  recipientEmail: string,
  cid: string,
  sessionId: string,
  mediaMode: string
) {
  return withNotificationMutationLock(() => queueCallNotificationUnlocked(callerEmail, recipientEmail, cid, sessionId, mediaMode));
}

export async function buildNotificationPushPublicKeyFromStorage(): Promise<MigrationNotificationPushPublicKeyResponse> {
  return withNotificationMutationLock(() => buildNotificationPushPublicKeyUnlocked());
}

export async function subscribeNotificationPushFromStorage(
  cookieHeader: string | undefined,
  body: Record<string, unknown>,
  userAgent: string | undefined
): Promise<MigrationOkResponse> {
  return withNotificationMutationLock(() => subscribeNotificationPushUnlocked(cookieHeader, body, userAgent));
}

export async function unsubscribeNotificationPushFromStorage(
  cookieHeader: string | undefined,
  body: Record<string, unknown>
): Promise<MigrationOkResponse> {
  return withNotificationMutationLock(() => unsubscribeNotificationPushUnlocked(cookieHeader, body));
}

export async function buildNotificationPushPollFromStorage(endpointHash: unknown): Promise<MigrationNotificationPushPollResponse> {
  return withNotificationMutationLock(() => buildNotificationPushPollUnlocked(endpointHash));
}

export async function ackNotificationPushFromStorage(body: Record<string, unknown>) {
  return withNotificationMutationLock(() => ackNotificationPushUnlocked(body));
}

export async function testNotificationPushFromStorage(
  cookieHeader: string | undefined,
  body: Record<string, unknown>
): Promise<MigrationOkResponse> {
  return withNotificationMutationLock(() => testNotificationPushUnlocked(cookieHeader, body));
}
