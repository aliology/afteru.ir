import { createReadStream } from "node:fs";
import { mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { FastifyReply } from "fastify";
import { verifyCompatiblePasswordHash } from "./passwordHash";
import { resolveAuthenticatedUserEmail, verifyPhpCsrfToken } from "./phpSession";
import { withStorageMutationLock } from "./storageMutationLock";
import { resolveStoragePath } from "./storagePaths";
import { writeUsersCompat } from "./userStore";

interface StoredProfileImage {
  token?: string;
  mime?: string;
  ext?: string;
  size?: number;
  uploaded_at?: number;
}

interface StoredUser {
  email?: string;
  crypto_version?: string;
  auth_hash?: string;
  password?: string;
  public_key?: unknown;
  private_key_box?: unknown;
  profile_image?: StoredProfileImage | null;
}

interface StoredGroup {
  id?: string;
  avatar?: StoredProfileImage | null;
}

function normalizeEmail(value: unknown) {
  const normalized = String(value || "").trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(normalized) ? normalized : "";
}

function normalizeAuthHash(value: unknown) {
  const normalized = String(value || "").trim();
  if (normalized === "" || normalized.length > 128 || !/^[A-Za-z0-9+/]+={0,2}$/u.test(normalized)) {
    return "";
  }

  try {
    return Buffer.from(normalized, "base64").length === 32 ? normalized : "";
  } catch {
    return "";
  }
}

function normalizeGroupId(value: unknown) {
  const normalized = String(value || "").trim().toLowerCase();
  return /^[a-f0-9]{16}$/u.test(normalized) ? normalized : "";
}

function normalizeUploadToken(value: unknown) {
  const normalized = String(value || "").trim().toLowerCase();
  return /^[a-f0-9]{32}$/u.test(normalized) ? normalized : "";
}

function normalizeImageExtension(value: unknown) {
  const normalized = String(value || "").trim().toLowerCase();
  return /^(jpe?g|png|webp|gif)$/u.test(normalized) ? normalized : "";
}

function mimeForImageExtension(extension: string) {
  if (extension === "jpg" || extension === "jpeg") {
    return "image/jpeg";
  }
  if (extension === "png") {
    return "image/png";
  }
  if (extension === "webp") {
    return "image/webp";
  }
  if (extension === "gif") {
    return "image/gif";
  }
  return "";
}

function isValidBase64(value: unknown, maxLength: number) {
  const normalized = String(value || "").trim();
  if (normalized === "" || normalized.length > maxLength || !/^[A-Za-z0-9+/]+={0,2}$/u.test(normalized)) {
    return false;
  }
  try {
    return Buffer.from(normalized, "base64").length > 0;
  } catch {
    return false;
  }
}

function isValidBase64Url(value: unknown, maxLength: number) {
  const normalized = String(value || "").trim();
  return normalized !== "" && normalized.length <= maxLength && /^[A-Za-z0-9_-]+$/u.test(normalized);
}

function validatePublicKeyJwk(value: unknown) {
  if (!value || typeof value !== "object") {
    return null;
  }

  const jwk = value as { kty?: unknown; n?: unknown; e?: unknown };
  const modulus = String(jwk.n || "");
  const exponent = String(jwk.e || "");
  if (jwk.kty !== "RSA" || !isValidBase64Url(modulus, 12000) || !isValidBase64Url(exponent, 128)) {
    return null;
  }

  return {
    alg: "RSA-OAEP-256",
    e: exponent,
    ext: true,
    key_ops: ["encrypt"],
    kty: "RSA",
    n: modulus
  };
}

function validatePrivateKeyBox(value: unknown) {
  if (!value || typeof value !== "object") {
    return null;
  }

  const box = value as {
    version?: unknown;
    salt?: unknown;
    iv?: unknown;
    ciphertext?: unknown;
    iterations?: unknown;
  };
  const version = String(box.version || "");
  const salt = String(box.salt || "");
  const iv = String(box.iv || "");
  const ciphertext = String(box.ciphertext || "");
  const iterations = Number(box.iterations || 0);
  const rawSalt = isValidBase64(salt, 256) ? Buffer.from(salt, "base64") : Buffer.alloc(0);
  const rawIv = isValidBase64(iv, 256) ? Buffer.from(iv, "base64") : Buffer.alloc(0);
  if (
    version !== "pbkdf2-aes-gcm-v1"
    || rawSalt.length < 16
    || rawIv.length !== 12
    || !isValidBase64(ciphertext, 40000)
    || !Number.isFinite(iterations)
    || iterations < 100000
    || iterations > 1000000
  ) {
    return null;
  }

  return {
    ciphertext,
    iterations,
    iv,
    salt,
    version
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

async function readUsers() {
  const users = await readJsonFile<StoredUser[]>(resolveStoragePath("users.json"), []);
  return Array.isArray(users) ? users : [];
}

async function updateUser(email: string, mutator: (user: StoredUser) => StoredUser) {
  const normalizedEmail = normalizeEmail(email);
  const users = await readUsers();
  let updatedUser: StoredUser | null = null;
  const nextUsers = users.map((user) => {
    if (normalizeEmail(user.email) !== normalizedEmail) {
      return user;
    }
    updatedUser = mutator({ ...user, email: normalizedEmail });
    return updatedUser;
  });

  if (!updatedUser) {
    return null;
  }

  await writeUsersCompat(nextUsers);
  return updatedUser;
}

async function requireValidAccountPost(cookieHeader: string | undefined, csrfToken: unknown) {
  const myEmail = await resolveAuthenticatedUserEmail(cookieHeader);
  if (myEmail === "") {
    throw new Error("UNAUTHENTICATED");
  }
  if (!await verifyPhpCsrfToken(cookieHeader, csrfToken)) {
    throw new Error("CSRF");
  }
  return myEmail;
}

async function submitAccountActionUnlocked(
  cookieHeader: string | undefined,
  body: Record<string, unknown>
) {
  const action = String(body.action || "").trim();
  if (action !== "store_keys" && action !== "replace_keys" && action !== "verify_password") {
    throw new Error("REQUEST");
  }

  const myEmail = await requireValidAccountPost(cookieHeader, body.csrf_token);
  if (action === "verify_password") {
    const user = (await readUsers()).find((entry) => normalizeEmail(entry.email) === myEmail);
    if (!user) {
      throw new Error("USER");
    }

    const password = String(body.password || "");
    const authHash = normalizeAuthHash(body.auth_hash);
    let verified = false;
    if (authHash !== "" && user.auth_hash) {
      verified = await verifyCompatiblePasswordHash(authHash, user.auth_hash);
    }
    if (!verified && password !== "" && user.password) {
      verified = await verifyCompatiblePasswordHash(password, user.password);
    }
    if (!verified) {
      throw new Error("DENIED");
    }
    return "OK";
  }

  let parsedPublicKey: unknown = body.public_key;
  let parsedPrivateKeyBox: unknown = body.private_key_box;
  try {
    parsedPublicKey = typeof parsedPublicKey === "string" ? JSON.parse(parsedPublicKey) : parsedPublicKey;
    parsedPrivateKeyBox = typeof parsedPrivateKeyBox === "string" ? JSON.parse(parsedPrivateKeyBox) : parsedPrivateKeyBox;
  } catch {
    throw new Error("KEYS");
  }

  const publicKey = validatePublicKeyJwk(parsedPublicKey);
  const privateKeyBox = validatePrivateKeyBox(parsedPrivateKeyBox);
  if (!publicKey || !privateKeyBox) {
    throw new Error("KEYS");
  }

  let status = "missing";
  const updatedUser = await updateUser(myEmail, (user) => {
    status = "found";
    const existingPublicKey = validatePublicKeyJwk(user.public_key);
    const existingPrivateKeyBox = validatePrivateKeyBox(user.private_key_box);
    if (action === "store_keys" && (existingPublicKey || existingPrivateKeyBox)) {
      if (JSON.stringify(existingPublicKey) === JSON.stringify(publicKey) && JSON.stringify(existingPrivateKeyBox) === JSON.stringify(privateKeyBox)) {
        status = "ok";
        return user;
      }
      status = "exists";
      return user;
    }

    status = "ok";
    return {
      ...user,
      crypto_version: "e2ee-rsa-oaep-aes-gcm-v1",
      private_key_box: privateKeyBox,
      public_key: publicKey
    };
  });

  if (!updatedUser || status === "missing") {
    throw new Error("USER");
  }
  if (status === "exists") {
    throw new Error("EXISTS");
  }

  return "OK";
}

export async function submitAccountActionFromStorage(
  cookieHeader: string | undefined,
  body: Record<string, unknown>
) {
  return withStorageMutationLock(() => submitAccountActionUnlocked(cookieHeader, body));
}

async function streamImage(reply: FastifyReply, path: string, mime: string) {
  const fileStat = await stat(path);
  reply.header("content-type", mime);
  reply.header("content-length", String(fileStat.size));
  reply.header("cache-control", "private, max-age=86400, immutable");
  reply.header("cross-origin-resource-policy", "same-origin");
  reply.header("content-disposition", "inline");
  return reply.send(createReadStream(path));
}

export async function streamProfileImageFromStorage(query: Record<string, unknown>, reply: FastifyReply) {
  const targetEmail = normalizeEmail(query.email);
  if (targetEmail === "") {
    throw new Error("EMAIL");
  }

  const user = (await readUsers()).find((entry) => normalizeEmail(entry.email) === targetEmail);
  const image = user?.profile_image || null;
  const token = normalizeUploadToken(image?.token);
  const extension = normalizeImageExtension(image?.ext);
  const mime = String(image?.mime || "") || mimeForImageExtension(extension);
  if (token === "" || extension === "" || mimeForImageExtension(extension) === "") {
    throw new Error("IMAGE");
  }

  return streamImage(reply, resolveStoragePath("profiles", `${token}.${extension}`), mime || mimeForImageExtension(extension));
}

export async function streamGroupAvatarFromStorage(query: Record<string, unknown>, reply: FastifyReply) {
  const groupId = normalizeGroupId(query.gid);
  if (groupId === "") {
    throw new Error("GROUP");
  }

  const groups = await readJsonFile<StoredGroup[]>(resolveStoragePath("groups.json"), []);
  const group = Array.isArray(groups) ? groups.find((entry) => normalizeGroupId(entry.id) === groupId) : null;
  const avatar = group?.avatar || null;
  const token = normalizeUploadToken(avatar?.token);
  const extension = normalizeImageExtension(avatar?.ext);
  const mime = String(avatar?.mime || "") || mimeForImageExtension(extension);
  if (token === "" || extension === "" || mimeForImageExtension(extension) === "") {
    throw new Error("IMAGE");
  }

  return streamImage(reply, resolveStoragePath("group-profiles", `${token}.${extension}`), mime || mimeForImageExtension(extension));
}
