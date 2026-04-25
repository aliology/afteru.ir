import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import type { MigrationIncomingCallPollResponse, MigrationIncomingCallSummary } from "@afteru/shared";
import { resolveAuthenticatedUserEmail } from "./phpSession";
import { resolveStoragePath } from "./storagePaths";

interface StoredUser {
  email?: string;
  name?: string;
}

interface StoredCallState {
  session_id?: string;
  participants?: string[];
  initiator?: string;
  recipient?: string;
  status?: string;
  updated_at?: number;
}

interface StoredIncomingCallCache {
  version?: number;
  call?: Record<string, unknown> | null;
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

function normalizeCallSessionId(value: unknown) {
  const normalized = String(value || "").trim().toLowerCase();
  return /^[a-f0-9]{32}$/u.test(normalized) ? normalized : "";
}

function buildCid(userOne: string, userTwo: string) {
  const pair = [normalizeEmail(userOne), normalizeEmail(userTwo)].filter(Boolean).sort();
  return Buffer.from(`${pair[0]}|${pair[1]}`, "utf8").toString("base64");
}

function emailLocalPart(email: string) {
  return email.includes("@") ? email.slice(0, email.indexOf("@")) : email;
}

async function readJsonFile<T>(path: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await readFile(path, "utf8")) as T;
  } catch {
    return fallback;
  }
}

async function readUsers() {
  const users = await readJsonFile<StoredUser[]>(resolveStoragePath("users.json"), []);
  return new Map(
    users
      .map((user) => [normalizeEmail(user.email), String(user.name || "").trim()] as const)
      .filter(([email]) => email !== "")
  );
}

function incomingCallCachePath(userEmail: string) {
  return resolveStoragePath("cache", `incoming-call-${createHash("md5").update(userEmail).digest("hex")}.json`);
}

function normalizeIncomingCallSummary(value: unknown): MigrationIncomingCallSummary | null {
  const record = value && typeof value === "object" ? value as Record<string, unknown> : null;
  if (!record) {
    return null;
  }

  const sessionId = normalizeCallSessionId(record.session_id ?? record.sessionId);
  const cid = String(record.cid || "").trim();
  const chatUrl = String((record.chat_url ?? record.chatUrl) || "").trim();
  const peerEmail = normalizeEmail(record.peer_email ?? record.peerEmail);
  const peerName = String((record.peer_name ?? record.peerName) || "").trim();
  const updatedAt = Math.max(0, Number((record.updated_at ?? record.updatedAt) || 0));

  if (sessionId === "" || cid === "" || chatUrl === "" || peerEmail === "") {
    return null;
  }

  return {
    sessionId,
    cid,
    chatUrl,
    peerEmail,
    peerName: peerName !== "" ? peerName : emailLocalPart(peerEmail),
    updatedAt
  };
}

async function readIncomingCallCache(userEmail: string) {
  const payload = await readJsonFile<StoredIncomingCallCache>(incomingCallCachePath(userEmail), {});
  return {
    version: Math.max(0, Number(payload.version || 0)),
    call: normalizeIncomingCallSummary(payload.call)
  };
}

async function writeIncomingCallCache(userEmail: string, call: MigrationIncomingCallSummary | null) {
  const payload = {
    version: Date.now(),
    call
  };

  try {
    await writeFile(incomingCallCachePath(userEmail), JSON.stringify(payload), "utf8");
  } catch {
  }

  return payload;
}

function normalizeRingingCall(state: unknown, userEmail: string): StoredCallState | null {
  const record = state && typeof state === "object" ? state as StoredCallState : null;
  if (!record) {
    return null;
  }

  const participants = normalizeEmailList(record.participants);
  const recipient = normalizeEmail(record.recipient);
  const initiator = normalizeEmail(record.initiator);
  const sessionId = normalizeCallSessionId(record.session_id);
  const updatedAt = Math.max(0, Number(record.updated_at || 0));

  if (
    participants.length !== 2
    || !participants.includes(userEmail)
    || recipient !== userEmail
    || initiator === ""
    || sessionId === ""
    || String(record.status || "").trim().toLowerCase() !== "ringing"
  ) {
    return null;
  }

  return {
    participants,
    recipient,
    initiator,
    session_id: sessionId,
    status: "ringing",
    updated_at: updatedAt
  };
}

async function findIncomingCallForUser(userEmail: string) {
  const [users, callFiles] = await Promise.all([
    readUsers(),
    readJsonFile<string[]>(resolveStoragePath("calls-index.json"), [])
      .catch(() => [])
      .then(() => [])
  ]);
  let bestCall: MigrationIncomingCallSummary | null = null;

  try {
    const directoryEntries = await readJsonFile<string[]>(resolveStoragePath("calls-dir-list.json"), [])
      .catch(() => [])
      .then(() => []);
    void directoryEntries;
  } catch {
  }

  try {
    const { readdir } = await import("node:fs/promises");
    for (const entry of await readdir(resolveStoragePath("calls"))) {
      if (!entry.endsWith(".json")) {
        continue;
      }

      const state = normalizeRingingCall(
        await readJsonFile<StoredCallState | null>(resolveStoragePath("calls", entry), null),
        userEmail
      );
      if (!state) {
        continue;
      }

      const participants = normalizeEmailList(state.participants);
      const cid = buildCid(participants[0], participants[1]);
      const nextCall: MigrationIncomingCallSummary = {
        sessionId: state.session_id!,
        cid,
        chatUrl: `chat?cid=${encodeURIComponent(cid)}&auto_answer_call=${encodeURIComponent(state.session_id!)}`,
        peerEmail: state.initiator!,
        peerName: users.get(state.initiator!) || emailLocalPart(state.initiator!),
        updatedAt: Math.max(0, Number(state.updated_at || 0))
      };

      if (!bestCall || nextCall.updatedAt > bestCall.updatedAt) {
        bestCall = nextCall;
      }
    }
  } catch {
  }

  return bestCall;
}

export async function buildIncomingCallsResponse(cookieHeader: string | undefined, since: number) {
  const userEmail = await resolveAuthenticatedUserEmail(cookieHeader);
  if (userEmail === "") {
    throw new Error("UNAUTHENTICATED");
  }

  const cached = await readIncomingCallCache(userEmail);
  if (since > 0 && since === cached.version) {
    const response: MigrationIncomingCallPollResponse = {
      ok: true,
      unchanged: true,
      version: cached.version,
      call: null
    };
    return response;
  }

  const call = cached.call ?? await findIncomingCallForUser(userEmail);
  const stored = await writeIncomingCallCache(userEmail, call);
  const response: MigrationIncomingCallPollResponse = {
    ok: true,
    unchanged: false,
    version: stored.version,
    call
  };

  return response;
}
