import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import mysql from "mysql2/promise";
import type { Pool, PoolConnection, RowDataPacket } from "mysql2/promise";
import { resolveStoragePath } from "./storagePaths";

export type UserStorageMode = "json" | "db" | "hybrid";
export type CompatibleStoredUser = Record<string, unknown> & {
  email?: string;
  password?: string;
};

interface UserDatabaseRow extends RowDataPacket {
  email: string;
  password_hash: string;
  name: string | null;
  crypto_version: string | null;
  public_key_json: string | null;
  private_key_box_json: string | null;
  profile_image_json: string | null;
  extra_json: string | null;
}

const KNOWN_USER_FIELDS = new Set([
  "email",
  "password",
  "name",
  "crypto_version",
  "public_key",
  "private_key_box",
  "profile_image"
]);

let pool: Pool | null = null;
let poolSignature = "";
let writeQueue: Promise<void> = Promise.resolve();

function normalizeEmail(value: unknown) {
  const email = String(value || "").trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(email) ? email : "";
}

function normalizeMode(value: unknown): UserStorageMode | "" {
  const mode = String(value || "").trim().toLowerCase();
  return mode === "json" || mode === "db" || mode === "hybrid" ? mode : "";
}

export function configuredUserStorageMode() {
  const environmentMode = normalizeMode(process.env.AFTERU_USER_STORAGE_MODE);
  if (environmentMode !== "") {
    return environmentMode;
  }

  try {
    const state = JSON.parse(readFileSync(resolveStoragePath("user-storage-mode.json"), "utf8")) as { mode?: unknown };
    const stateMode = normalizeMode(state.mode);
    if (stateMode !== "") {
      return stateMode;
    }
  } catch {
    // PHP also falls back to the code-configured JSON mode when no state exists.
  }

  return "json";
}

export function userStorageModeIsEnvironmentLocked() {
  return normalizeMode(process.env.AFTERU_USER_STORAGE_MODE) !== "";
}

function databaseConfig() {
  const tableCandidate = String(process.env.AFTERU_DB_TABLE || "afteru_users").trim();
  const table = /^[A-Za-z0-9_]+$/u.test(tableCandidate) ? tableCandidate : "";
  return {
    host: String(process.env.AFTERU_DB_HOST || "").trim(),
    port: Math.max(1, Math.min(65535, Number(process.env.AFTERU_DB_PORT || 3306))),
    database: String(process.env.AFTERU_DB_NAME || "").trim(),
    user: String(process.env.AFTERU_DB_USER || "").trim(),
    password: String(process.env.AFTERU_DB_PASSWORD || ""),
    table
  };
}

function databaseIsConfigured() {
  const config = databaseConfig();
  return config.host !== "" && config.database !== "" && config.user !== "" && config.table !== "";
}

function databasePool() {
  const config = databaseConfig();
  if (!databaseIsConfigured()) {
    throw new Error("USER_DATABASE_NOT_CONFIGURED");
  }

  const signature = JSON.stringify(config);
  if (!pool || signature !== poolSignature) {
    if (pool) {
      void pool.end().catch(() => undefined);
    }
    pool = mysql.createPool({
      charset: "utf8mb4",
      connectionLimit: 8,
      database: config.database,
      enableKeepAlive: true,
      host: config.host,
      password: config.password,
      port: config.port,
      queueLimit: 50,
      user: config.user,
      waitForConnections: true
    });
    poolSignature = signature;
  }
  return pool;
}

function parseJsonObject(value: unknown) {
  if (typeof value !== "string" || value.trim() === "") {
    return null;
  }
  try {
    const parsed = JSON.parse(value) as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? parsed as Record<string, unknown>
      : null;
  } catch {
    return null;
  }
}

function rowToUser(row: UserDatabaseRow): CompatibleStoredUser | null {
  const email = normalizeEmail(row.email);
  const password = String(row.password_hash || "");
  if (email === "" || password === "") {
    return null;
  }

  const user: CompatibleStoredUser = { email, password };
  if (String(row.name || "").trim() !== "") {
    user.name = String(row.name).trim();
  }
  if (String(row.crypto_version || "").trim() !== "") {
    user.crypto_version = String(row.crypto_version).trim();
  }

  const publicKey = parseJsonObject(row.public_key_json);
  const privateKeyBox = parseJsonObject(row.private_key_box_json);
  const profileImage = parseJsonObject(row.profile_image_json);
  if (publicKey) user.public_key = publicKey;
  if (privateKeyBox) user.private_key_box = privateKeyBox;
  if (profileImage) user.profile_image = profileImage;

  const extra = parseJsonObject(row.extra_json);
  if (extra) {
    for (const [key, value] of Object.entries(extra)) {
      if (!KNOWN_USER_FIELDS.has(key) && !(key in user)) {
        user[key] = value;
      }
    }
  }
  return user;
}

function userToDatabasePayload(user: CompatibleStoredUser) {
  const email = normalizeEmail(user.email);
  const passwordHash = String(user.password || "");
  if (email === "" || passwordHash === "") {
    throw new Error("INVALID_USER_RECORD");
  }

  const extra = Object.fromEntries(
    Object.entries(user).filter(([key]) => !KNOWN_USER_FIELDS.has(key))
  );
  const jsonValue = (value: unknown) => value && typeof value === "object" ? JSON.stringify(value) : null;
  const sourceJson = JSON.stringify(user);
  return {
    cryptoVersion: String(user.crypto_version || "").trim() || null,
    email,
    extraJson: Object.keys(extra).length > 0 ? JSON.stringify(extra) : null,
    name: String(user.name || "").trim().slice(0, 80) || null,
    passwordHash,
    privateKeyBoxJson: jsonValue(user.private_key_box),
    profileImageJson: jsonValue(user.profile_image),
    publicKeyJson: jsonValue(user.public_key),
    sourceJsonHash: createHash("sha256").update(sourceJson).digest("hex")
  };
}

async function readJsonUsers() {
  try {
    const parsed = JSON.parse(await readFile(resolveStoragePath("users.json"), "utf8")) as unknown;
    return Array.isArray(parsed) ? parsed.filter((user): user is CompatibleStoredUser => !!user && typeof user === "object") : [];
  } catch {
    return [];
  }
}

async function writeJsonUsers(users: CompatibleStoredUser[]) {
  const path = resolveStoragePath("users.json");
  await mkdir(dirname(path), { recursive: true });
  const tempPath = `${path}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(tempPath, JSON.stringify(users), { encoding: "utf8", mode: 0o600 });
  await rename(tempPath, path);
}

async function readDatabaseUsers(connection: Pool | PoolConnection = databasePool()) {
  const { table } = databaseConfig();
  const [rows] = await connection.query<UserDatabaseRow[]>(
    `SELECT email, password_hash, name, crypto_version, public_key_json, private_key_box_json, profile_image_json, extra_json FROM \`${table}\` ORDER BY email ASC`
  );
  return rows.map(rowToUser).filter((user): user is CompatibleStoredUser => user !== null);
}

function canonicalValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(canonicalValue);
  }
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .filter(([, entry]) => entry !== undefined)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, entry]) => [key, canonicalValue(entry)])
    );
  }
  return value;
}

function validUserMap(users: CompatibleStoredUser[]) {
  const map = new Map<string, CompatibleStoredUser>();
  for (const user of users) {
    const email = normalizeEmail(user.email);
    if (email !== "" && String(user.password || "") !== "") {
      map.set(email, { ...user, email });
    }
  }
  return map;
}

function compareUserSets(leftUsers: CompatibleStoredUser[], rightUsers: CompatibleStoredUser[]) {
  const left = validUserMap(leftUsers);
  const right = validUserMap(rightUsers);
  const mismatchedEmails: string[] = [];
  const emails = new Set([...left.keys(), ...right.keys()]);
  for (const email of emails) {
    if (JSON.stringify(canonicalValue(left.get(email))) !== JSON.stringify(canonicalValue(right.get(email)))) {
      mismatchedEmails.push(email);
    }
  }
  return {
    matched: mismatchedEmails.length === 0,
    mismatchedEmails: mismatchedEmails.slice(0, 20),
    leftCount: left.size,
    rightCount: right.size
  };
}

async function upsertDatabaseUser(connection: PoolConnection, user: CompatibleStoredUser) {
  const { table } = databaseConfig();
  const payload = userToDatabasePayload(user);
  await connection.execute(
    `INSERT INTO \`${table}\` (email, password_hash, name, crypto_version, public_key_json, private_key_box_json, profile_image_json, extra_json, source_json_hash)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash), name = VALUES(name), crypto_version = VALUES(crypto_version), public_key_json = VALUES(public_key_json), private_key_box_json = VALUES(private_key_box_json), profile_image_json = VALUES(profile_image_json), extra_json = VALUES(extra_json), source_json_hash = VALUES(source_json_hash)`,
    [
      payload.email,
      payload.passwordHash,
      payload.name,
      payload.cryptoVersion,
      payload.publicKeyJson,
      payload.privateKeyBoxJson,
      payload.profileImageJson,
      payload.extraJson,
      payload.sourceJsonHash
    ]
  );
}

async function synchronizeDatabaseUsers(
  connection: PoolConnection,
  previousUsers: CompatibleStoredUser[],
  nextUsers: CompatibleStoredUser[]
) {
  const previousMap = validUserMap(previousUsers);
  const nextMap = validUserMap(nextUsers);
  for (const [email, nextUser] of nextMap) {
    const previousUser = previousMap.get(email);
    if (JSON.stringify(canonicalValue(previousUser)) !== JSON.stringify(canonicalValue(nextUser))) {
      await upsertDatabaseUser(connection, nextUser);
    }
  }

  const { table } = databaseConfig();
  for (const email of previousMap.keys()) {
    if (!nextMap.has(email)) {
      await connection.execute(`DELETE FROM \`${table}\` WHERE email = ?`, [email]);
    }
  }
}

async function performCompatibleWrite(nextUsers: CompatibleStoredUser[]) {
  const mode = configuredUserStorageMode();

  const previousUsers = await readJsonUsers();
  if (mode === "json") {
    await writeJsonUsers(nextUsers);
    return;
  }

  const connection = await databasePool().getConnection();
  let jsonWasWritten = false;
  try {
    await connection.beginTransaction();
    const databaseUsers = await readDatabaseUsers(connection);
    if (!compareUserSets(previousUsers, databaseUsers).matched) {
      throw new Error("USER_STORE_PARITY");
    }

    await synchronizeDatabaseUsers(connection, previousUsers, nextUsers);
    await writeJsonUsers(nextUsers);
    jsonWasWritten = true;
    await connection.commit();
  } catch (error) {
    await connection.rollback().catch(() => undefined);
    if (jsonWasWritten) {
      await writeJsonUsers(previousUsers).catch(() => undefined);
    }
    throw error;
  } finally {
    connection.release();
  }
}

export async function writeUsersCompat<T extends object>(users: T[]) {
  const compatibleUsers = users as unknown as CompatibleStoredUser[];
  const operation = writeQueue.then(() => performCompatibleWrite(compatibleUsers));
  writeQueue = operation.catch(() => undefined);
  await operation;
}

export async function auditCompatibleUserStore() {
  const mode = configuredUserStorageMode();
  const jsonUsers = await readJsonUsers();
  if (mode === "json") {
    return {
      ok: true,
      mode,
      detail: "JSON is the declared user source.",
      jsonCount: validUserMap(jsonUsers).size,
      databaseCount: 0
    };
  }
  if (!databaseIsConfigured()) {
    return {
      ok: false,
      mode,
      detail: "MariaDB environment variables are incomplete.",
      jsonCount: validUserMap(jsonUsers).size,
      databaseCount: 0
    };
  }

  try {
    const databaseUsers = await readDatabaseUsers();
    const comparison = compareUserSets(jsonUsers, databaseUsers);
    return {
      ok: comparison.matched,
      mode,
      detail: comparison.matched
        ? "MariaDB and users.json are in parity."
        : `MariaDB/users.json mismatch (${comparison.mismatchedEmails.join(", ") || "count mismatch"}).`,
      jsonCount: comparison.leftCount,
      databaseCount: comparison.rightCount
    };
  } catch (error) {
    return {
      ok: false,
      mode,
      detail: error instanceof Error ? error.message : "MariaDB user-store check failed.",
      jsonCount: validUserMap(jsonUsers).size,
      databaseCount: 0
    };
  }
}
