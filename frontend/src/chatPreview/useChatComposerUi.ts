import { useEffect, useRef, useState } from "react";
import type { ChangeEvent, Dispatch, SetStateAction } from "react";
import {
  looksLikeImageFile,
  looksLikeVideoFile,
  validateSelectedAttachment
} from "../migrationRuntime";
import type { MigrationRuntimeConfig } from "../migrationTypes";
import { setPreviewCryptoStatus } from "../preview/chatCrypto";
import type { ChatComposerUiController } from "./chatComposerTypes";

interface UseChatComposerUiParams {
  closeActionSheet: () => void;
  composerText: string;
  config: MigrationRuntimeConfig;
  errorMessage: string;
  isLoading: boolean;
  setComposerError: Dispatch<SetStateAction<string>>;
  setComposerText: Dispatch<SetStateAction<string>>;
}

export function useChatComposerUi({
  closeActionSheet,
  composerText,
  config,
  errorMessage,
  isLoading,
  setComposerError,
  setComposerText
}: UseChatComposerUiParams): ChatComposerUiController {
  const [isStickerPickerOpen, setIsStickerPickerOpen] = useState(false);
  const [selectedAttachment, setSelectedAttachment] = useState<File | null>(null);

  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const attachmentInputRef = useRef<HTMLInputElement | null>(null);
  const selectedAttachmentPreviewUrlRef = useRef("");

  useEffect(() => {
    return () => {
      if (selectedAttachmentPreviewUrlRef.current) {
        URL.revokeObjectURL(selectedAttachmentPreviewUrlRef.current);
      }
    };
  }, []);

  function focusComposer() {
    window.setTimeout(() => {
      composerRef.current?.focus();
    }, 0);
  }

  function closeStickerPicker() {
    setIsStickerPickerOpen(false);
  }

  function clearSelectedAttachment() {
    if (selectedAttachmentPreviewUrlRef.current) {
      URL.revokeObjectURL(selectedAttachmentPreviewUrlRef.current);
      selectedAttachmentPreviewUrlRef.current = "";
    }
    if (attachmentInputRef.current) {
      attachmentInputRef.current.value = "";
    }
    setSelectedAttachment(null);
  }

  function insertStickerAtCursor(emoji: string) {
    if (!emoji || !composerRef.current) {
      return;
    }

    const input = composerRef.current;
    const start = typeof input.selectionStart === "number" ? input.selectionStart : composerText.length;
    const end = typeof input.selectionEnd === "number" ? input.selectionEnd : composerText.length;
    const nextText = composerText.slice(0, start) + emoji + composerText.slice(end);
    const nextCaretPosition = start + emoji.length;

    setComposerText(nextText);
    closeStickerPicker();
    window.requestAnimationFrame(() => {
      input.focus();
      if (typeof input.setSelectionRange === "function") {
        input.setSelectionRange(nextCaretPosition, nextCaretPosition);
      }
    });
  }

  function toggleStickerPicker() {
    if (isLoading || !!errorMessage) {
      return;
    }

    closeActionSheet();
    setIsStickerPickerOpen((currentValue) => !currentValue);
    window.requestAnimationFrame(() => {
      composerRef.current?.focus();
    });
  }

  function selectedAttachmentPreviewUrl() {
    if (!selectedAttachment || (!looksLikeImageFile(selectedAttachment) && !looksLikeVideoFile(selectedAttachment))) {
      return "";
    }

    if (!selectedAttachmentPreviewUrlRef.current) {
      selectedAttachmentPreviewUrlRef.current = URL.createObjectURL(selectedAttachment);
    }

    return selectedAttachmentPreviewUrlRef.current;
  }

  function handleAttachmentButtonClick() {
    if (isLoading || !!errorMessage) {
      return;
    }

    attachmentInputRef.current?.click();
  }

  function handleAttachmentChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] || null;
    if (!file) {
      clearSelectedAttachment();
      return;
    }

    const attachmentError = validateSelectedAttachment(file, config);
    if (attachmentError) {
      clearSelectedAttachment();
      setComposerError(attachmentError);
      setPreviewCryptoStatus(attachmentError, true);
      return;
    }

    if (selectedAttachmentPreviewUrlRef.current) {
      URL.revokeObjectURL(selectedAttachmentPreviewUrlRef.current);
      selectedAttachmentPreviewUrlRef.current = "";
    }

    setComposerError("");
    setSelectedAttachment(file);
    setPreviewCryptoStatus("فایل برای ارسال آماده است.", false);
  }

  return {
    attachmentInputRef,
    clearSelectedAttachment,
    closeStickerPicker,
    composerRef,
    focusComposer,
    handleAttachmentButtonClick,
    handleAttachmentChange,
    insertStickerAtCursor,
    isStickerPickerOpen,
    selectedAttachment,
    selectedAttachmentPreviewUrl,
    toggleStickerPicker
  };
}
