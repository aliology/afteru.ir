import { randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolveStoragePath } from "./storagePaths";

function normalizeEmail(value: unknown) {
  const normalized = String(value || "").trim().toLowerCase();
  if (normalized === "" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(normalized)) {
    return "";
  }

  return normalized;
}

function parseCookieValue(cookieHeader: string, name: string) {
  return cookieHeader
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`))
    ?.slice(name.length + 1)
    .trim() || "";
}

function phpSerializedString(key: string, value: string) {
  return `${key}|s:${Buffer.byteLength(value, "utf8")}:"${value}";`;
}

function readPhpSerializedValue(payload: string, start: number) {
  const type = payload[start];
  if (!type || payload[start + 1] !== ":") {
    return null;
  }

  if (type === "N") {
    return payload[start + 2] === ";" ? { nextIndex: start + 3, value: null } : null;
  }

  if (type === "b" || type === "i") {
    const endIndex = payload.indexOf(";", start);
    if (endIndex === -1) {
      return null;
    }

    const rawValue = payload.slice(start + 2, endIndex);
    return {
      nextIndex: endIndex + 1,
      value: type === "b" ? rawValue === "1" : Number(rawValue)
    };
  }

  if (type !== "s") {
    return null;
  }

  const lengthSeparatorIndex = payload.indexOf(":", start + 2);
  if (lengthSeparatorIndex === -1) {
    return null;
  }

  const byteLength = Number(payload.slice(start + 2, lengthSeparatorIndex));
  const stringStartIndex = lengthSeparatorIndex + 2;
  if (!Number.isFinite(byteLength) || payload[lengthSeparatorIndex + 1] !== "\"" || stringStartIndex < 0) {
    return null;
  }

  let nextIndex = stringStartIndex;
  let byteCount = 0;
  while (nextIndex < payload.length && byteCount < byteLength) {
    const codePoint = payload.codePointAt(nextIndex);
    if (codePoint === undefined) {
      return null;
    }

    const char = String.fromCodePoint(codePoint);
    byteCount += Buffer.byteLength(char, "utf8");
    nextIndex += char.length;
  }

  if (byteCount !== byteLength || payload[nextIndex] !== "\"" || payload[nextIndex + 1] !== ";") {
    return null;
  }

  return {
    nextIndex: nextIndex + 2,
    value: payload.slice(stringStartIndex, nextIndex)
  };
}

function parsePhpSessionPayload(payload: string) {
  const values: Record<string, unknown> = {};
  let index = 0;

  while (index < payload.length) {
    const separatorIndex = payload.indexOf("|", index);
    if (separatorIndex === -1) {
      break;
    }

    const key = payload.slice(index, separatorIndex).trim();
    if (key === "") {
      break;
    }

    const parsedValue = readPhpSerializedValue(payload, separatorIndex + 1);
    if (!parsedValue) {
      break;
    }

    values[key] = parsedValue.value;
    index = parsedValue.nextIndex;
  }

  return values;
}

export async function resolvePhpSessionValues(cookieHeader: string | undefined) {
  const sessionId = parseCookieValue(String(cookieHeader || ""), "PHPSESSID");
  if (!/^[A-Za-z0-9,-]{8,128}$/u.test(sessionId)) {
    return {};
  }

  try {
    const sessionPayload = await readFile(resolveStoragePath("sessions", `sess_${sessionId}`), "utf8");
    return parsePhpSessionPayload(sessionPayload);
  } catch {
    return {};
  }
}

export async function rewritePhpSessionUser(cookieHeader: string | undefined, email: string) {
  const sessionId = parseCookieValue(String(cookieHeader || ""), "PHPSESSID");
  const normalizedEmail = normalizeEmail(email);
  if (!/^[A-Za-z0-9,-]{8,128}$/u.test(sessionId) || normalizedEmail === "") {
    throw new Error("UNAUTHENTICATED");
  }

  const csrfToken = randomBytes(32).toString("hex");
  await mkdir(resolveStoragePath("sessions"), { recursive: true });
  await writeFile(
    resolveStoragePath("sessions", `sess_${sessionId}`),
    `${phpSerializedString("user", normalizedEmail)}${phpSerializedString("csrf_token", csrfToken)}`,
    "utf8"
  );

  return {
    csrfToken,
    email: normalizedEmail
  };
}

export async function resolveAuthenticatedUserEmail(cookieHeader: string | undefined) {
  const sessionValues = await resolvePhpSessionValues(cookieHeader);
  return normalizeEmail(sessionValues.user);
}

export async function verifyPhpCsrfToken(cookieHeader: string | undefined, csrfToken: unknown) {
  const sessionValues = await resolvePhpSessionValues(cookieHeader);
  return typeof sessionValues.csrf_token === "string"
    && sessionValues.csrf_token !== ""
    && sessionValues.csrf_token === String(csrfToken || "");
}
