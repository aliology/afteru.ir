export function setPreviewCryptoStatus(message: string, isError = false) {
  if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
    window.ChatCrypto.setStatus(message, isError);
  }
}

export async function ensurePreviewChatCryptoReady() {
  if (!window.ChatCrypto || typeof window.ChatCrypto.ensureCurrentUserReady !== "function") {
    throw new Error("ماژول رمزنگاری گفتگو در این صفحه در دسترس نیست.");
  }

  if (!window.ChatCrypto.supportsRequiredCrypto()) {
    throw new Error(window.ChatCrypto.cryptoUnavailableMessage());
  }

  await window.ChatCrypto.ensureCurrentUserReady();
  setPreviewCryptoStatus("رمزنگاری گفتگو آماده است.", false);
}
