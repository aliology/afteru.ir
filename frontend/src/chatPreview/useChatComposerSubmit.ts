import { useState } from "react";
import type {
  Dispatch,
  FormEvent,
  MutableRefObject,
  SetStateAction
} from "react";
import type {
  ChatMessage,
  MigrationChatMessageRow
} from "@afteru/shared";
import {
  attachmentKind,
  attachmentUploadTimeoutMs,
  decryptChatRows,
  mergeMessages,
  optimizeImageForUpload,
  validateSelectedAttachment
} from "../migrationRuntime";
import type {
  MigrationRuntimeConfig,
  ReplyTargetMessage
} from "../migrationTypes";
import {
  applyEncryptedMessagePayload,
  setPreviewCryptoStatus
} from "../preview/chatCrypto";
import type { ChatComposerSubmitController } from "./chatComposerTypes";
import {
  editOwnChatMessage,
  sendChatMessage,
  sendChatMessageWithUploadProgress
} from "./chatDataService";

interface UseChatComposerSubmitParams {
  clearEditingState: () => void;
  clearReplyState: () => void;
  clearSelectedAttachment: () => void;
  closeActionSheet: () => void;
  closeStickerPicker: () => void;
  composerText: string;
  config: MigrationRuntimeConfig;
  editingMessageId: string;
  errorMessage: string;
  focusComposer: () => void;
  isLoading: boolean;
  lastCursorTimeRef: MutableRefObject<number>;
  replyingToMessage: ReplyTargetMessage | null;
  selectedAttachment: File | null;
  setComposerError: Dispatch<SetStateAction<string>>;
  setComposerText: Dispatch<SetStateAction<string>>;
  setMessages: Dispatch<SetStateAction<ChatMessage[]>>;
  shouldScrollToBottomRef: MutableRefObject<boolean>;
}

export function useChatComposerSubmit({
  clearEditingState,
  clearReplyState,
  clearSelectedAttachment,
  closeActionSheet,
  closeStickerPicker,
  composerText,
  config,
  editingMessageId,
  errorMessage,
  focusComposer,
  isLoading,
  lastCursorTimeRef,
  replyingToMessage,
  selectedAttachment,
  setComposerError,
  setComposerText,
  setMessages,
  shouldScrollToBottomRef
}: UseChatComposerSubmitParams): ChatComposerSubmitController {
  const [isSending, setIsSending] = useState(false);
  const [isOptimizingImage, setIsOptimizingImage] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  async function appendSentRow(row: MigrationChatMessageRow) {
    const [nextMessage] = await decryptChatRows([row], config.myEmail);
    shouldScrollToBottomRef.current = true;
    setMessages((currentMessages) => {
      const mergedMessages = mergeMessages(currentMessages, nextMessage ? [nextMessage] : []);
      lastCursorTimeRef.current = mergedMessages.reduce((latestCursorTime, message) => {
        const nextCursorTime = message.cursorTime || message.time;
        return nextCursorTime > latestCursorTime ? nextCursorTime : latestCursorTime;
      }, lastCursorTimeRef.current);
      return mergedMessages;
    });
  }

  async function handleComposerSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const messageText = composerText.trim();
    if (
      ((editingMessageId === "" && !messageText && !selectedAttachment) || (editingMessageId !== "" && !messageText)) ||
      isSending ||
      isLoading ||
      !!errorMessage
    ) {
      return;
    }

    let sentSecurely = false;

    try {
      setIsSending(true);
      setComposerError("");
      setUploadProgress(0);

      if (editingMessageId !== "") {
        const body = new URLSearchParams({
          action: "edit_own_message",
          csrf_token: config.csrfToken,
          message_id: editingMessageId
        });

        sentSecurely = await applyEncryptedMessagePayload(body, config, messageText);
        await editOwnChatMessage(config, body);
        shouldScrollToBottomRef.current = false;
        setMessages((currentMessages) => currentMessages.map((currentMessage) => (
          currentMessage.id === editingMessageId
            ? {
                ...currentMessage,
                text: messageText
              }
            : currentMessage
        )));
        setComposerText("");
        clearEditingState();
        closeStickerPicker();
        setPreviewCryptoStatus(
          sentSecurely
            ? "پیام با رمزنگاری سرتاسری ویرایش شد."
            : `پیام با مسیر ${config.backendKind === "api" ? "Node" : "فعلی PHP"} ویرایش شد.`,
          false
        );
        focusComposer();
        return;
      }

      const body = new FormData();
      body.set("action", "send");
      body.set("csrf_token", config.csrfToken);
      body.set("response_format", "json");
      if (replyingToMessage?.id) {
        body.set("reply_to_id", replyingToMessage.id);
      }

      let attachmentToSend = selectedAttachment;
      if (attachmentToSend && attachmentKind(attachmentToSend) === "image") {
        setIsOptimizingImage(true);
        setPreviewCryptoStatus("در حال بهینه‌سازی تصویر پیش از ارسال...", false);
        attachmentToSend = await optimizeImageForUpload(attachmentToSend);
        setIsOptimizingImage(false);
      }

      const attachmentError = validateSelectedAttachment(attachmentToSend, config);
      if (attachmentError) {
        throw new Error(attachmentError);
      }

      if (attachmentToSend) {
        if (attachmentKind(attachmentToSend) === "pdf") {
          body.set("pdf", attachmentToSend);
        } else if (attachmentKind(attachmentToSend) === "audio") {
          body.set("audio", attachmentToSend);
        } else if (attachmentKind(attachmentToSend) === "video") {
          body.set("video", attachmentToSend);
        } else {
          body.set("image", attachmentToSend);
        }
      }

      sentSecurely = await applyEncryptedMessagePayload(body, config, messageText);

      const sentRow = attachmentToSend
        ? await sendChatMessageWithUploadProgress(
            config,
            body,
            attachmentUploadTimeoutMs(attachmentToSend),
            (progressValue) => {
              setUploadProgress(progressValue);
            }
          )
        : await sendChatMessage(config, {
            method: "POST",
            body,
            credentials: "same-origin",
            cache: "no-store"
          });

      await appendSentRow(sentRow);
      setComposerText("");
      setUploadProgress(0);
      clearReplyState();
      closeActionSheet();
      closeStickerPicker();
      clearSelectedAttachment();

      setPreviewCryptoStatus(
        sentSecurely
          ? (attachmentToSend ? "پیام و فایل با رمزنگاری سرتاسری ارسال شد." : "پیام با رمزنگاری سرتاسری ارسال شد.")
          : (attachmentToSend
              ? `فایل با مسیر ${config.backendKind === "api" ? "Node" : "فعلی PHP"} ارسال شد.`
              : `پیام با مسیر ${config.backendKind === "api" ? "Node" : "فعلی PHP"} ارسال شد.`),
        false
      );

      window.setTimeout(() => {
        focusComposer();
      }, 0);
    } catch (error) {
      const nextMessage = error instanceof Error ? error.message : "ارسال پیام انجام نشد.";
      setComposerError(nextMessage);
      setPreviewCryptoStatus(nextMessage, true);
    } finally {
      setIsOptimizingImage(false);
      setUploadProgress(0);
      setIsSending(false);
    }
  }

  return {
    appendSentRow,
    handleComposerSubmit,
    isOptimizingImage,
    isSending,
    setIsSending,
    setUploadProgress,
    uploadProgress
  };
}
