import type { ChatPublicKeyJwk } from "@afteru/shared";
import type { MigrationRuntimeConfig } from "../migrationTypes";

interface PayloadBody {
  set(name: string, value: string): void;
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

export async function applyEncryptedMessagePayload(
  body: PayloadBody,
  config: MigrationRuntimeConfig,
  messageText: string
) {
  if (config.threadType === "group") {
    body.set("gid", config.gid);
    const peerKeys = collectGroupPeerKeys(config);

    if (
      window.ChatCrypto &&
      typeof window.ChatCrypto.encryptMessageForMany === "function" &&
      typeof window.ChatCrypto.hasAllPeerPublicKeys === "function" &&
      window.ChatCrypto.hasAllPeerPublicKeys(peerKeys)
    ) {
      await window.ChatCrypto.ensureCurrentUserReady();
      body.set("payload", JSON.stringify(await window.ChatCrypto.encryptMessageForMany(peerKeys, messageText)));
      return true;
    }

    body.set("msg", messageText);
    return false;
  }

  body.set("cid", config.cid);
  if (
    config.otherEmail &&
    config.otherPublicKey &&
    window.ChatCrypto &&
    typeof window.ChatCrypto.encryptMessageFor === "function" &&
    typeof window.ChatCrypto.hasPeerPublicKey === "function" &&
    window.ChatCrypto.hasPeerPublicKey(config.otherPublicKey)
  ) {
    await window.ChatCrypto.ensureCurrentUserReady();
    body.set(
      "payload",
      JSON.stringify(await window.ChatCrypto.encryptMessageFor(config.otherEmail, config.otherPublicKey, messageText))
    );
    return true;
  }

  body.set("msg", messageText);
  return false;
}
