import { createHash, randomBytes } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { MigrationCallActionResponse, MigrationCurrentCall, MigrationRtcDescription } from "@afteru/shared";
import { queueCallNotificationFromStorage } from "./notificationPushFromStorage";
import { resolveAuthenticatedUserEmail, verifyPhpCsrfToken } from "./phpSession";
import { withStorageMutationLock } from "./storageMutationLock";
import { resolveStoragePath } from "./storagePaths";

interface StoredUser {
  email?: string;
}

interface StoredCallDescription {
  type?: string;
  sdp?: string;
}

interface StoredCallState {
  session_id?: string;
  participants?: string[];
  initiator?: string;
  recipient?: string;
  status?: string;
  media_mode?: string;
  offer?: StoredCallDescription | null;
  answer?: StoredCallDescription | null;
  created_at?: number;
  updated_at?: number;
  answered_at?: number;
  ended_at?: number;
  ended_by?: string;
  end_reason?: string;
}

function normalizeEmail(value: unknown) {
  const normalized = String(value || "").trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(normalized) ? normalized : "";
}

function normalizeEmailList(value: unknown) {
  const values = Array.isArray(value) ? value : [];
  return Array.from(new Set(values.map((entry) => normalizeEmail(entry)).filter(Boolean))).sort();
}

function normalizeCallSessionId(value: unknown) {
  const normalized = String(value || "").trim().toLowerCase();
  return /^[a-f0-9]{32}$/u.test(normalized) ? normalized : "";
}

function normalizeCallMediaMode(value: unknown) {
  const normalized = String(value || "").trim().toLowerCase();
  if (normalized === "") {
    return "voice_relay";
  }
  return ["voice_relay", "video_webrtc", "video_relay"].includes(normalized) ? normalized : "";
}

function normalizeCallStatus(value: unknown) {
  const normalized = String(value || "").trim().toLowerCase();
  return ["ringing", "active", "declined", "ended"].includes(normalized) ? normalized : "";
}

function normalizeCallEndReason(value: unknown) {
  const normalized = String(value || "").trim().toLowerCase();
  return ["", "declined", "hangup", "missed", "replaced", "busy", "failed"].includes(normalized) ? normalized : "";
}

function decodeCid(cid: string) {
  try {
    const decoded = Buffer.from(cid, "base64").toString("utf8");
    const [userOne, userTwo] = decoded.split("|");
    const pair = [normalizeEmail(userOne), normalizeEmail(userTwo)].filter(Boolean).sort();
    return pair.length === 2 && pair[0] !== pair[1] ? (pair as [string, string]) : null;
  } catch {
    return null;
  }
}

function buildCid(userOne: string, userTwo: string) {
  const pair = [normalizeEmail(userOne), normalizeEmail(userTwo)].filter(Boolean).sort();
  return Buffer.from(`${pair[0]}|${pair[1]}`, "utf8").toString("base64");
}

function conversationStorageKey(userOne: string, userTwo: string) {
  return [normalizeEmail(userOne), normalizeEmail(userTwo)]
    .filter(Boolean)
    .sort()
    .join("")
    .replace(/[^a-z0-9]/gu, "");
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

async function readUsers() {
  return normalizeEmailList((await readJsonFile<StoredUser[]>(resolveStoragePath("users.json"), [])).map((user) => user.email));
}

async function directChatIsAccessible(chatPair: [string, string]) {
  const users = await readUsers();
  return users.includes(chatPair[0]) && users.includes(chatPair[1]);
}

function validateCallDescription(value: unknown, expectedType: "answer" | "offer") {
  let payload = value;
  try {
    payload = typeof value === "string" && value.trim() !== ""
      ? JSON.parse(value) as unknown
      : value;
  } catch {
    return null;
  }
  const record = payload && typeof payload === "object" ? payload as StoredCallDescription : null;
  const type = String(record?.type || "").trim().toLowerCase();
  const rawSdp = String(record?.sdp || "");
  if (type !== expectedType || rawSdp.trim() === "" || rawSdp.length > 120000) {
    return null;
  }

  const sdp = rawSdp.replace(/\r\n|\r|\n/gu, "\r\n");
  return {
    type,
    sdp: sdp.endsWith("\r\n") ? sdp : `${sdp}\r\n`
  } as MigrationRtcDescription;
}

function normalizeCallState(state: unknown, chatPair: [string, string]): StoredCallState | null {
  const record = state && typeof state === "object" ? state as StoredCallState : null;
  if (!record) {
    return null;
  }

  const participants = normalizeEmailList(record.participants);
  if (participants.length !== 2 || participants[0] !== chatPair[0] || participants[1] !== chatPair[1]) {
    return null;
  }

  const sessionId = normalizeCallSessionId(record.session_id);
  const initiator = normalizeEmail(record.initiator);
  const recipient = normalizeEmail(record.recipient);
  let status = normalizeCallStatus(record.status);
  const mediaMode = normalizeCallMediaMode(record.media_mode);
  const offer = validateCallDescription(record.offer, "offer");
  const answer = validateCallDescription(record.answer, "answer");
  const createdAt = Math.max(0, Number(record.created_at || 0));
  let updatedAt = Math.max(createdAt, Number(record.updated_at || 0));
  const answeredAt = Math.max(0, Number(record.answered_at || 0));
  let endedAt = Math.max(0, Number(record.ended_at || 0));
  const endedBy = normalizeEmail(record.ended_by);
  let endReason = normalizeCallEndReason(record.end_reason);

  if (
    sessionId === ""
    || initiator === ""
    || recipient === ""
    || initiator === recipient
    || !participants.includes(initiator)
    || !participants.includes(recipient)
    || status === ""
    || mediaMode === ""
    || !offer
    || createdAt <= 0
    || (status === "active" && !answer)
  ) {
    return null;
  }

  const now = Math.floor(Date.now() / 1000);
  if (status === "ringing" && updatedAt > 0 && now - updatedAt > 90) {
    status = "ended";
    endReason = "missed";
    endedAt = updatedAt;
    updatedAt = Math.max(updatedAt, endedAt);
  }
  if ((status === "declined" || status === "ended") && endedAt === 0) {
    endedAt = Math.max(updatedAt, createdAt);
  }
  if ((status === "declined" || status === "ended") && endedAt > 0 && now - endedAt > 120) {
    return null;
  }

  return {
    answer: answer || null,
    answered_at: answeredAt,
    created_at: createdAt,
    ended_at: endedAt,
    ended_by: endedBy,
    end_reason: endReason,
    initiator,
    media_mode: mediaMode,
    offer,
    participants,
    recipient,
    session_id: sessionId,
    status,
    updated_at: updatedAt
  };
}

function callStateToResponse(call: StoredCallState | null): MigrationCurrentCall | null {
  if (!call) {
    return null;
  }

  return {
    answer: call.answer ? { type: "answer", sdp: String(call.answer.sdp || "") } : null,
    answeredAt: Math.max(0, Number(call.answered_at || 0)),
    createdAt: Math.max(0, Number(call.created_at || 0)),
    endedAt: Math.max(0, Number(call.ended_at || 0)),
    endedBy: normalizeEmail(call.ended_by),
    endReason: String(call.end_reason || ""),
    initiator: normalizeEmail(call.initiator),
    mediaMode: normalizeCallMediaMode(call.media_mode),
    offer: call.offer ? { type: "offer", sdp: String(call.offer.sdp || "") } : null,
    recipient: normalizeEmail(call.recipient),
    sessionId: normalizeCallSessionId(call.session_id),
    status: normalizeCallStatus(call.status),
    updatedAt: Math.max(0, Number(call.updated_at || 0))
  };
}

function callStoragePath(chatPair: [string, string]) {
  return resolveStoragePath("calls", `${conversationStorageKey(chatPair[0], chatPair[1])}.json`);
}

async function resolveCallRequest(myEmail: string, body: Record<string, unknown>) {
  const chatPair = decodeCid(String(body.cid || ""));
  if (!chatPair || !chatPair.includes(myEmail)) {
    throw new Error("REQUEST");
  }
  if (!await directChatIsAccessible(chatPair)) {
    throw new Error("CHAT");
  }
  return chatPair;
}

async function writeIncomingCallCache(userEmail: string, call: StoredCallState | null) {
  const normalizedUserEmail = normalizeEmail(userEmail);
  if (normalizedUserEmail === "") {
    return;
  }

  const path = resolveStoragePath("cache", `incoming-call-${createHash("md5").update(normalizedUserEmail).digest("hex")}.json`);
  const payload = {
    version: Date.now(),
    call: call ? {
      session_id: call.session_id,
      cid: buildCid(String(call.participants?.[0] || ""), String(call.participants?.[1] || "")),
      chat_url: `chat?cid=${encodeURIComponent(buildCid(String(call.participants?.[0] || ""), String(call.participants?.[1] || "")))}&auto_answer_call=${encodeURIComponent(String(call.session_id || ""))}`,
      peer_email: call.initiator,
      peer_name: call.initiator,
      updated_at: call.updated_at
    } : null
  };
  await writeJsonFile(path, payload).catch(() => undefined);
}

async function clearIncomingCallCache(userEmail: string) {
  await writeIncomingCallCache(userEmail, null);
}

async function cleanupCallMedia(sessionId: string) {
  await Promise.all([
    rm(resolveStoragePath("call-audio", sessionId), { force: true, recursive: true }),
    rm(resolveStoragePath("call-video", sessionId), { force: true, recursive: true })
  ]).catch(() => undefined);
}

async function startCall(myEmail: string, body: Record<string, unknown>, chatPair: [string, string]) {
  const offer = validateCallDescription(body.offer, "offer");
  const mediaMode = normalizeCallMediaMode(body.media_mode);
  if (!offer || mediaMode === "") {
    throw new Error("OFFER");
  }

  const path = callStoragePath(chatPair);
  const currentState = normalizeCallState(await readJsonFile<StoredCallState | null>(path, null), chatPair);
  if (currentState && (currentState.status === "ringing" || currentState.status === "active")) {
    throw new Error("BUSY");
  }

  const now = Math.floor(Date.now() / 1000);
  const otherEmail = myEmail === chatPair[0] ? chatPair[1] : chatPair[0];
  const createdCall: StoredCallState = {
    answer: null,
    answered_at: 0,
    created_at: now,
    ended_at: 0,
    ended_by: "",
    end_reason: "",
    initiator: myEmail,
    media_mode: mediaMode,
    offer,
    participants: chatPair,
    recipient: otherEmail,
    session_id: randomBytes(16).toString("hex"),
    status: "ringing",
    updated_at: now
  };
  await writeJsonFile(path, createdCall);
  await writeIncomingCallCache(otherEmail, createdCall);
  return createdCall;
}

async function answerCall(myEmail: string, body: Record<string, unknown>, chatPair: [string, string]) {
  const sessionId = normalizeCallSessionId(body.session_id);
  const answer = validateCallDescription(body.answer, "answer");
  if (sessionId === "" || !answer) {
    throw new Error("REQUEST");
  }

  const path = callStoragePath(chatPair);
  const currentState = normalizeCallState(await readJsonFile<StoredCallState | null>(path, null), chatPair);
  if (!currentState || currentState.session_id !== sessionId) {
    throw new Error("CALL");
  }
  if (currentState.recipient !== myEmail || currentState.status !== "ringing") {
    throw new Error("STATE");
  }

  const now = Math.floor(Date.now() / 1000);
  const nextState: StoredCallState = {
    ...currentState,
    answer,
    answered_at: now,
    status: "active",
    updated_at: now
  };
  await writeJsonFile(path, nextState);
  await clearIncomingCallCache(currentState.recipient || "");
  return nextState;
}

async function finishCall(myEmail: string, body: Record<string, unknown>, chatPair: [string, string], action: string) {
  const sessionId = normalizeCallSessionId(body.session_id);
  if (sessionId === "") {
    throw new Error("REQUEST");
  }

  const path = callStoragePath(chatPair);
  const currentState = normalizeCallState(await readJsonFile<StoredCallState | null>(path, null), chatPair);
  if (!currentState || currentState.session_id !== sessionId) {
    throw new Error("CALL");
  }
  if (!normalizeEmailList(currentState.participants).includes(myEmail)) {
    throw new Error("DENIED");
  }

  if (currentState.status === "declined" || currentState.status === "ended") {
    return currentState;
  }

  const now = Math.floor(Date.now() / 1000);
  const nextState: StoredCallState = {
    ...currentState,
    ended_at: now,
    ended_by: myEmail,
    end_reason: action === "call_decline" ? "declined" : "hangup",
    status: action === "call_decline" ? "declined" : "ended",
    updated_at: now
  };
  await writeJsonFile(path, nextState);
  await cleanupCallMedia(sessionId);
  await clearIncomingCallCache(currentState.recipient || "");
  return nextState;
}

async function submitCallActionUnlocked(
  cookieHeader: string | undefined,
  body: Record<string, unknown>
): Promise<MigrationCallActionResponse> {
  const myEmail = await resolveAuthenticatedUserEmail(cookieHeader);
  if (myEmail === "") {
    throw new Error("UNAUTHENTICATED");
  }
  if (!await verifyPhpCsrfToken(cookieHeader, body.csrf_token)) {
    throw new Error("CSRF");
  }

  const action = String(body.action || "").trim();
  const chatPair = await resolveCallRequest(myEmail, body);
  let call: StoredCallState | null = null;
  if (action === "call_start") {
    call = await startCall(myEmail, body, chatPair);
    await queueCallNotificationFromStorage(
      myEmail,
      call.recipient || "",
      buildCid(chatPair[0], chatPair[1]),
      call.session_id || "",
      call.media_mode || ""
    ).catch(() => undefined);
  } else if (action === "call_answer") {
    call = await answerCall(myEmail, body, chatPair);
  } else if (action === "call_decline" || action === "call_end") {
    call = await finishCall(myEmail, body, chatPair, action);
  } else {
    throw new Error("REQUEST");
  }

  return {
    call: callStateToResponse(call),
    ok: true
  };
}

export async function submitCallActionFromStorage(
  cookieHeader: string | undefined,
  body: Record<string, unknown>
): Promise<MigrationCallActionResponse> {
  return withStorageMutationLock(() => submitCallActionUnlocked(cookieHeader, body));
}
