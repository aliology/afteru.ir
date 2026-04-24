import type { MigrationChatMessageRow, ChatPublicKeyJwk } from "@afteru/shared";
import type { MigrationRuntimeConfig, MigrationPreviewChatCryptoRuntime } from "../migrationTypes";

interface PayloadBody {
  set(name: string, value: string): void;
}

function readPreviewChatCryptoRuntime(): MigrationPreviewChatCryptoRuntime | null {
  return window.ChatCrypto || null;
}

function requirePreviewChatCryptoRuntime(): MigrationPreviewChatCryptoRuntime {
  const runtime = readPreviewChatCryptoRuntime();
  if (!runtime) {
    throw new Error("ماژول رمزنگاری گفتگو در این صفحه در دسترس نیست.");
  }

  return runtime;
}

function collectGroupPeerKeys(config: MigrationRuntimeConfig) {
  if (config.threadType !== "group") {
    return {};
  }

  return Object.entries(config.groupMemberKeys).reduce<Record<string, ChatPublicKeyJwk>>(
    (nextKeys, [email, publicKey]) => {
      if (email !== config.myEmail && publicKey) {
        nextKeys[email] = publicKey;
      }
      return nextKeys;
    },
    {}
  );
}

export function setPreviewCryptoStatus(message: string, isError = false) {
  readPreviewChatCryptoRuntime()?.setStatus(message, isError);
}

export async function ensurePreviewChatCryptoReady() {
  const runtime = requirePreviewChatCryptoRuntime();

  if (!runtime.supportsRequiredCrypto()) {
    throw new Error(runtime.cryptoUnavailableMessage());
  }

  await runtime.ensureCurrentUserReady();
  setPreviewCryptoStatus("رمزنگاری گفتگو آماده است.", false);
}

export async function decryptPreviewChatMessage(row: MigrationChatMessageRow) {
  return requirePreviewChatCryptoRuntime().decryptMessage(row);
}

export async function applyEncryptedMessagePayload(
  body: PayloadBody,
  config: MigrationRuntimeConfig,
  messageText: string
) {
  const runtime = readPreviewChatCryptoRuntime();

  if (config.threadType === "group") {
    body.set("gid", config.gid);
    const peerKeys = collectGroupPeerKeys(config);

    if (runtime && runtime.hasAllPeerPublicKeys(peerKeys)) {
      await runtime.ensureCurrentUserReady();
      body.set("payload", JSON.stringify(await runtime.encryptMessageForMany(peerKeys, messageText)));
      return true;
    }

    body.set("msg", messageText);
    return false;
  }

  body.set("cid", config.cid);
  if (config.otherEmail && config.otherPublicKey && runtime && runtime.hasPeerPublicKey(config.otherPublicKey)) {
    await runtime.ensureCurrentUserReady();
    body.set(
      "payload",
      JSON.stringify(await runtime.encryptMessageFor(config.otherEmail, config.otherPublicKey, messageText))
    );
    return true;
  }

  body.set("msg", messageText);
  return false;
}
