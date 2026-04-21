import { useRef, useState } from "react";
import type { Dispatch, MutableRefObject, SetStateAction } from "react";
import type { ChatMessage } from "@afteru/shared";
import { migrationChatApi } from "../lib/migrationGateway";
import { buildReplyTargetMessage } from "../migrationUiHelpers";
import { buildChatSendUrl } from "../migrationConfig";
import { decryptChatRows, mergeMessages } from "../migrationRuntime";
import { setPreviewCryptoStatus } from "../preview/chatCrypto";
import type {
  MigrationRuntimeConfig,
  ReplyTargetMessage
} from "../migrationTypes";
import type { ChatThreadActionsController } from "./chatPreviewControllerTypes";

interface UseChatThreadActionsParams {
  clearComposerError: () => void;
  clearSelectedAttachment: () => void;
  closeActionSheet: () => void;
  closeStickerPicker: () => void;
  closeTopBarMenus: () => void;
  config: MigrationRuntimeConfig;
  deletingMessageId: string;
  focusComposer: () => void;
  reactingMessageId: string;
  setComposerText: (value: string) => void;
  setDeleteConfirmMessage: Dispatch<SetStateAction<ChatMessage | null>>;
  setDeletingMessageId: Dispatch<SetStateAction<string>>;
  setHasOlderHistory: Dispatch<SetStateAction<boolean>>;
  setIsClearingChat: Dispatch<SetStateAction<boolean>>;
  setMessages: Dispatch<SetStateAction<ChatMessage[]>>;
  setReactingMessageId: Dispatch<SetStateAction<string>>;
  shouldScrollToBottomRef: MutableRefObject<boolean>;
  isClearingChat: boolean;
}

export function useChatThreadActions({
  clearComposerError,
  clearSelectedAttachment,
  closeActionSheet,
  closeStickerPicker,
  closeTopBarMenus,
  config,
  deletingMessageId,
  focusComposer,
  reactingMessageId,
  setComposerText,
  setDeleteConfirmMessage,
  setDeletingMessageId,
  setHasOlderHistory,
  setIsClearingChat,
  setMessages,
  setReactingMessageId,
  shouldScrollToBottomRef,
  isClearingChat
}: UseChatThreadActionsParams): ChatThreadActionsController {
  const [editingMessageId, setEditingMessageId] = useState("");
  const [replyingToMessage, setReplyingToMessage] = useState<ReplyTargetMessage | null>(null);
  const markedVoicePlaybackIdsRef = useRef(new Set<string>());

  function clearReplyState() {
    setReplyingToMessage(null);
  }

  function clearEditingState() {
    setEditingMessageId("");
  }

  function handleReplyMessage(message: ChatMessage) {
    clearEditingState();
    closeActionSheet();
    closeTopBarMenus();
    closeStickerPicker();
    setReplyingToMessage(buildReplyTargetMessage(message));
    clearComposerError();
    setPreviewCryptoStatus("پاسخ آماده ارسال است.", false);
    focusComposer();
  }

  function handleEditMessage(message: ChatMessage) {
    clearReplyState();
    closeActionSheet();
    closeTopBarMenus();
    clearSelectedAttachment();
    closeStickerPicker();
    clearComposerError();
    setEditingMessageId(message.id);
    setComposerText(message.text);
    setPreviewCryptoStatus("پیام برای ویرایش آماده است.", false);
    focusComposer();
  }

  async function handleCopyMessage(message: ChatMessage) {
    const textToCopy = message.text.trim();
    if (textToCopy === "") {
      return;
    }

    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        await navigator.clipboard.writeText(textToCopy);
      } else {
        const textArea = document.createElement("textarea");
        textArea.value = textToCopy;
        textArea.setAttribute("readonly", "true");
        textArea.style.position = "fixed";
        textArea.style.opacity = "0";
        textArea.style.pointerEvents = "none";
        document.body.appendChild(textArea);
        textArea.select();
        document.execCommand("copy");
        document.body.removeChild(textArea);
      }

      closeActionSheet();
      setPreviewCryptoStatus("پیام کپی شد.", false);
    } catch {
      setPreviewCryptoStatus("کپی پیام انجام نشد.", true);
    }
  }

  async function handleDeleteMessage(message: ChatMessage) {
    if (!message.id || deletingMessageId === message.id) {
      return;
    }

    const body = new URLSearchParams({
      action: "delete_message_for_me",
      csrf_token: config.csrfToken,
      message_id: message.id
    });
    if (config.threadType === "group") {
      body.set("gid", config.gid);
    } else {
      body.set("cid", config.cid);
    }

    try {
      setDeletingMessageId(message.id);
      await migrationChatApi.deleteMessageForMe(buildChatSendUrl(config), body);
      shouldScrollToBottomRef.current = false;
      setMessages((currentMessages) => currentMessages.filter((currentMessage) => currentMessage.id !== message.id));
      closeActionSheet();
      setDeleteConfirmMessage(null);
      if (editingMessageId === message.id) {
        clearEditingState();
        setComposerText("");
      }
      if (replyingToMessage?.id === message.id) {
        clearReplyState();
      }
      closeStickerPicker();
    } catch (error) {
      const nextMessage = error instanceof Error ? error.message : "حذف پیام انجام نشد.";
      setPreviewCryptoStatus(nextMessage, true);
    } finally {
      setDeletingMessageId("");
    }
  }

  async function handleReactMessage(message: ChatMessage, emoji: string) {
    if (!message.id || reactingMessageId === message.id) {
      return;
    }

    const body = new URLSearchParams({
      action: "react_message",
      csrf_token: config.csrfToken,
      message_id: message.id,
      emoji
    });
    if (config.threadType === "group") {
      body.set("gid", config.gid);
    } else {
      body.set("cid", config.cid);
    }

    try {
      setReactingMessageId(message.id);
      const updatedRow = await migrationChatApi.setMessageReaction(buildChatSendUrl(config), body);
      const [updatedMessage] = await decryptChatRows([updatedRow], config.myEmail);
      if (updatedMessage) {
        shouldScrollToBottomRef.current = false;
        setMessages((currentMessages) => mergeMessages(currentMessages, [updatedMessage]));
      }
      closeActionSheet();
      closeStickerPicker();
    } catch (error) {
      const nextMessage = error instanceof Error ? error.message : "ذخیره واکنش انجام نشد.";
      setPreviewCryptoStatus(nextMessage, true);
    } finally {
      setReactingMessageId("");
    }
  }

  async function handleVoicePlay(message: ChatMessage) {
    if (
      config.threadType !== "direct" ||
      !message.id ||
      !message.voiceNeedsRecipientPlayAck ||
      markedVoicePlaybackIdsRef.current.has(message.id)
    ) {
      return;
    }

    const body = new URLSearchParams({
      action: "mark_voice_played",
      csrf_token: config.csrfToken,
      cid: config.cid,
      message_id: message.id
    });

    markedVoicePlaybackIdsRef.current.add(message.id);

    try {
      await migrationChatApi.markVoicePlayed(buildChatSendUrl(config), body);
      shouldScrollToBottomRef.current = false;
      setMessages((currentMessages) => currentMessages.map((currentMessage) => (
        currentMessage.id === message.id
          ? {
              ...currentMessage,
              voiceNeedsRecipientPlayAck: false
            }
          : currentMessage
      )));
    } catch (error) {
      markedVoicePlaybackIdsRef.current.delete(message.id);
      setPreviewCryptoStatus(
        error instanceof Error ? error.message : "ثبت پخش پیام صوتی انجام نشد.",
        true
      );
    }
  }

  async function handleClearChatForMe() {
    if (isClearingChat) {
      return;
    }

    const body = new URLSearchParams({
      action: "clear_chat_for_me",
      csrf_token: config.csrfToken
    });

    if (config.threadType === "group") {
      body.set("gid", config.gid);
    } else {
      body.set("cid", config.cid);
    }

    try {
      setIsClearingChat(true);
      await migrationChatApi.clearChatForMe(buildChatSendUrl(config), body);
      shouldScrollToBottomRef.current = false;
      setMessages([]);
      setHasOlderHistory(false);
      closeTopBarMenus();
      clearReplyState();
      clearEditingState();
      setComposerText("");
      closeActionSheet();
      closeStickerPicker();
      setPreviewCryptoStatus("گفت‌وگو برای این حساب پاک شد.", false);
    } catch (error) {
      const nextMessage = error instanceof Error ? error.message : "پاک‌سازی گفتگو انجام نشد.";
      setPreviewCryptoStatus(nextMessage, true);
    } finally {
      setIsClearingChat(false);
    }
  }

  return {
    clearEditingState,
    clearReplyState,
    editingMessageId,
    handleClearChatForMe,
    handleCopyMessage,
    handleDeleteMessage,
    handleEditMessage,
    handleReactMessage,
    handleReplyMessage,
    handleVoicePlay,
    replyingToMessage
  };
}
