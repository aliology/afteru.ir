import { useState } from "react";
import type { Dispatch, KeyboardEvent, MutableRefObject, SetStateAction } from "react";
import type { ChatMessage } from "@afteru/shared";
import { uploadActivityLabel } from "../migrationRuntime";
import type {
  MigrationRuntimeConfig,
  ReplyTargetMessage
} from "../migrationTypes";
import type { ChatComposerController } from "./chatComposerTypes";
import { useChatComposerSubmit } from "./useChatComposerSubmit";
import { useChatComposerUi } from "./useChatComposerUi";
import { useVoiceMessageRecorder } from "./useVoiceMessageRecorder";

interface UseChatComposerParams {
  clearEditingState: () => void;
  clearReplyState: () => void;
  closeActionSheet: () => void;
  config: MigrationRuntimeConfig;
  editingMessageId: string;
  errorMessage: string;
  isLoading: boolean;
  lastCursorTimeRef: MutableRefObject<number>;
  replyingToMessage: ReplyTargetMessage | null;
  setMessages: Dispatch<SetStateAction<ChatMessage[]>>;
  shouldScrollToBottomRef: MutableRefObject<boolean>;
}

export function useChatComposer({
  clearEditingState,
  clearReplyState,
  closeActionSheet,
  config,
  editingMessageId,
  errorMessage,
  isLoading,
  lastCursorTimeRef,
  replyingToMessage,
  setMessages,
  shouldScrollToBottomRef
}: UseChatComposerParams): ChatComposerController {
  const [composerText, setComposerText] = useState("");
  const [composerError, setComposerError] = useState("");

  function clearComposerError() {
    setComposerError("");
  }

  const {
    attachmentInputRef,
    clearSelectedAttachment: clearSelectedAttachmentBase,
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
  } = useChatComposerUi({
    closeActionSheet,
    composerText,
    config,
    errorMessage,
    isLoading,
    setComposerError,
    setComposerText
  });

  const {
    appendSentRow,
    handleComposerSubmit,
    isOptimizingImage,
    isSending,
    setIsSending,
    setUploadProgress,
    uploadProgress
  } = useChatComposerSubmit({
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
  });

  function clearSelectedAttachment() {
    clearSelectedAttachmentBase();
    setUploadProgress(0);
  }

  const voiceRecorder = useVoiceMessageRecorder({
    appendSentRow,
    clearReplyState,
    closeActionSheet,
    closeStickerPicker,
    composerText,
    config,
    editingMessageId,
    errorMessage,
    focusComposer,
    isLoading,
    isSending,
    replyingToMessage,
    selectedAttachment,
    setComposerError,
    setIsSending,
    setUploadProgress
  });

  const {
    beginVoiceRecording,
    finishVoiceRecording,
    isAutoSendingVoice,
    isRecordingVoice,
    isUploadingVoice,
    isVoiceCapturePending,
    recordingDurationMs
  } = voiceRecorder;

  const isComposerBusy = isSending || isOptimizingImage || isVoiceCapturePending || isRecordingVoice || isAutoSendingVoice;
  const shouldShowVoiceRecorderTrigger =
    config.uploadLimits.enableVoiceMessages &&
    editingMessageId === "" &&
    !selectedAttachment &&
    composerText.trim() === "" &&
    !isComposerBusy &&
    !isLoading &&
    !errorMessage;

  function handleComposerKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.shiftKey) {
      return;
    }

    event.preventDefault();
    if (
      ((editingMessageId === "" && !composerText.trim() && !selectedAttachment) || (editingMessageId !== "" && !composerText.trim())) ||
      isComposerBusy ||
      isLoading ||
      !!errorMessage
    ) {
      return;
    }

    event.currentTarget.form?.requestSubmit();
  }

  function handlePrimaryComposerAction() {
    if (shouldShowVoiceRecorderTrigger) {
      void beginVoiceRecording();
      return;
    }

    composerRef.current?.form?.requestSubmit();
  }

  return {
    attachmentInputRef,
    clearComposerError,
    clearSelectedAttachment,
    closeStickerPicker,
    composerError,
    composerRef,
    composerText,
    finishVoiceRecording,
    focusComposer,
    handleAttachmentButtonClick,
    handleAttachmentChange,
    handleComposerKeyDown,
    handleComposerSubmit,
    handlePrimaryComposerAction,
    insertStickerAtCursor,
    isAutoSendingVoice,
    isComposerBusy,
    isOptimizingImage,
    isRecordingVoice,
    isSending,
    isStickerPickerOpen,
    isUploadingVoice,
    isVoiceCapturePending,
    recordingDurationMs,
    selectedAttachment,
    selectedAttachmentPreviewUrl,
    setComposerText,
    shouldShowVoiceRecorderTrigger,
    toggleStickerPicker,
    uploadActivityText: isUploadingVoice && uploadProgress > 0
      ? `در حال ارسال پیام صوتی... ${Math.max(1, Math.min(100, Math.round(uploadProgress)))}٪`
      : uploadActivityLabel(selectedAttachment, isOptimizingImage, uploadProgress),
    uploadProgress
  };
}
