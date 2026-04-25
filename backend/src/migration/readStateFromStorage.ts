import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import type { MigrationCurrentCall, MigrationRecentReadStateResponse, MigrationRtcDescription } from "@afteru/shared";
import { resolveAuthenticatedUserEmail } from "./phpSession";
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
  if (normalized === "" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(normalized)) {
    return "";
  }

  return normalized;
}

function normalizeEmailList(value: unknown) {
  const values = Array.isArray(value) ? value : [];
  return Array.from(new Set(values.map((entry) => normalizeEmail(entry)).filter(Boolean))).sort();
}

function conversationStorageKey(userOne: string, userTwo: string) {
  return [normalizeEmail(userOne), normalizeEmail(userTwo)]
    .filter(Boolean)
    .sort()
    .join("")
    .replace(/[^a-z0-9]/gu, "");
}

function directThreadReadKey(userOne: string, userTwo: string) {
  return [normalizeEmail(userOne), normalizeEmail(userTwo)].filter(Boolean).sort().join("|");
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

function normalizeRtcDescription(value: unknown, expectedType: "offer" | "answer"): MigrationRtcDescription | null {
  const record = value && typeof value === "object" ? value as Record<string, unknown> : null;
  const type = String(record?.type || "").trim().toLowerCase();
  let sdp = String(record?.sdp || "");

  if (type !== expectedType || sdp.trim() === "" || sdp.length > 120000) {
    return null;
  }

  sdp = sdp.replace(/\r\n|\r|\n/gu, "\r\n");
  if (!sdp.endsWith("\r\n")) {
    sdp += "\r\n";
  }

  return {
    type: expectedType,
    sdp
  };
}

async function readJsonFile<T>(path: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await readFile(path, "utf8")) as T;
  } catch {
    return fallback;
  }
}

function decodeCid(cid: string) {
  try {
    const decoded = Buffer.from(cid, "base64").toString("utf8");
    const [userOne, userTwo] = decoded.split("|");
    const pair = [normalizeEmail(userOne), normalizeEmail(userTwo)].filter(Boolean).sort();
    return pair.length === 2 && pair[0] !== pair[1] ? pair as [string, string] : null;
  } catch {
    return null;
  }
}

async function readUsers() {
  const users = await readJsonFile<StoredUser[]>(resolveStoragePath("users.json"), []);
  return users
    .map((user) => normalizeEmail(user.email))
    .filter(Boolean);
}

function normalizeCallState(state: unknown, chatPair: [string, string]): MigrationCurrentCall | null {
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
  let status = String(record.status || "").trim().toLowerCase();
  const mediaMode = normalizeCallMediaMode(record.media_mode);
  const offer = normalizeRtcDescription(record.offer, "offer");
  const answer = normalizeRtcDescription(record.answer, "answer");
  const createdAt = Math.max(0, Number(record.created_at || 0));
  const updatedAt = Math.max(createdAt, Number(record.updated_at || 0));
  const answeredAt = Math.max(0, Number(record.answered_at || 0));
  let endedAt = Math.max(0, Number(record.ended_at || 0));
  let endedBy = normalizeEmail(record.ended_by);
  let endReason = String(record.end_reason || "").trim().toLowerCase();

  if (
    sessionId === ""
    || initiator === ""
    || recipient === ""
    || initiator === recipient
    || !participants.includes(initiator)
    || !participants.includes(recipient)
    || !["ringing", "active", "declined", "ended"].includes(status)
    || mediaMode === ""
    || offer === null
    || createdAt <= 0
    || !["", "declined", "hangup", "missed", "replaced", "busy", "failed"].includes(endReason)
  ) {
    return null;
  }

  if (status === "active" && answer === null) {
    return null;
  }

  const now = Math.floor(Date.now() / 1000);
  if (status === "ringing" && updatedAt > 0 && (now - updatedAt) > 90) {
    status = "ended";
    endReason = "missed";
    endedAt = updatedAt;
    endedBy = "";
  }

  if ((status === "declined" || status === "ended") && endedAt === 0) {
    endedAt = Math.max(updatedAt, createdAt);
  }

  if ((status === "declined" || status === "ended") && endedAt > 0 && (now - endedAt) > 120) {
    return null;
  }

  return {
    sessionId,
    initiator,
    recipient,
    status,
    mediaMode,
    offer,
    answer,
    createdAt,
    updatedAt,
    answeredAt,
    endedAt,
    endedBy,
    endReason
  };
}

export async function buildReadStateResponse(cookieHeader: string | undefined, cid: string) {
  const myEmail = await resolveAuthenticatedUserEmail(cookieHeader);
  if (myEmail === "") {
    throw new Error("UNAUTHENTICATED");
  }

  const chatPair = decodeCid(cid);
  if (!chatPair || !chatPair.includes(myEmail)) {
    throw new Error("FORBIDDEN");
  }

  const users = await readUsers();
  const directThreadPath = resolveStoragePath("messages", `${conversationStorageKey(chatPair[0], chatPair[1])}.json`);
  const chatAccessible = users.includes(chatPair[0]) && users.includes(chatPair[1]);

  if (!chatAccessible) {
    try {
      await readFile(directThreadPath, "utf8");
    } catch {
      throw new Error("NOT_FOUND");
    }
  }

  const otherEmail = myEmail === chatPair[0] ? chatPair[1] : chatPair[0];
  const threadKey = directThreadReadKey(chatPair[0], chatPair[1]);

  const [peerReadMap, rawCallState] = await Promise.all([
    readJsonFile<Record<string, number>>(resolveStoragePath("read", `${createHash("md5").update(otherEmail).digest("hex")}.json`), {}),
    readJsonFile<StoredCallState | null>(resolveStoragePath("calls", `${conversationStorageKey(chatPair[0], chatPair[1])}.json`), null)
  ]);

  const response: MigrationRecentReadStateResponse = {
    peerLastRead: Math.max(0, Number(peerReadMap[threadKey] || 0)),
    currentCall: normalizeCallState(rawCallState, chatPair)
  };

  return response;
}
