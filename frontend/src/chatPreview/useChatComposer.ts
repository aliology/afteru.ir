import { useEffect, useRef, useState } from "react";
import type {
  ChangeEvent,
  Dispatch,
  FormEvent,
  KeyboardEvent,
  MutableRefObject,
  SetStateAction
} from "react";
import type {
  ChatMessage,
  ChatPublicKeyJwk,
  PhpChatMessageRow
} from "@afteru/shared";
import {
  editPhpOwnMessage,
  sendPhpChatMessage,
  sendPhpChatMessageWithUploadProgress
} from "../lib/phpApiClient";
import {
  buildChatSendUrl
} from "../migrationConfig";
import {
  attachmentKind,
  attachmentUploadTimeoutMs,
  createVoiceMediaRecorder,
  decryptChatRows,
  looksLikeImageFile,
  looksLikeVideoFile,
  mergeMessages,
  optimizeImageForUpload,
  selectSupportedVoiceMimeType,
  uploadActivityLabel,
  uploadLimitLabel,
  validateSelectedAttachment,
  voiceFileExtension,
  voiceUploadTimeoutMs
} from "../migrationRuntime";
import type {
  MigrationRuntimeConfig,
  ReplyTargetMessage
} from "../migrationTypes";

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

interface PayloadBody {
  set(name: string, value: string): void;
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
}: UseChatComposerParams) {
  const [composerText, setComposerText] = useState("");
  const [composerError, setComposerError] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [isOptimizingImage, setIsOptimizingImage] = useState(false);
  const [isVoiceCapturePending, setIsVoiceCapturePending] = useState(false);
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [isUploadingVoice, setIsUploadingVoice] = useState(false);
  const [recordingDurationMs, setRecordingDurationMs] = useState(0);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isStickerPickerOpen, setIsStickerPickerOpen] = useState(false);
  const [selectedAttachment, setSelectedAttachment] = useState<File | null>(null);

  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const attachmentInputRef = useRef<HTMLInputElement | null>(null);
  const selectedAttachmentPreviewUrlRef = useRef("");
  const voiceRecorderRef = useRef<MediaRecorder | null>(null);
  const voiceStreamRef = useRef<MediaStream | null>(null);
  const voiceChunksRef = useRef<Blob[]>([]);
  const voiceStartedAtRef = useRef(0);
  const voiceRecordingTickerRef = useRef(0);
  const voiceRecordingMimeTypeRef = useRef("");

  function setCryptoStatus(message: string, isError = false) {
    if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
      window.ChatCrypto.setStatus(message, isError);
    }
  }

  useEffect(() => {
    return () => {
      if (selectedAttachmentPreviewUrlRef.current) {
        URL.revokeObjectURL(selectedAttachmentPreviewUrlRef.current);
      }
      window.clearInterval(voiceRecordingTickerRef.current);
      if (voiceRecorderRef.current && voiceRecorderRef.current.state !== "inactive") {
        try {
          voiceRecorderRef.current.stop();
        } catch {
        }
      }
      if (voiceStreamRef.current) {
        voiceStreamRef.current.getTracks().forEach((track) => {
          track.stop();
        });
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

  function clearComposerError() {
    setComposerError("");
  }

  function clearSelectedAttachment() {
    if (selectedAttachmentPreviewUrlRef.current) {
      URL.revokeObjectURL(selectedAttachmentPreviewUrlRef.current);
      selectedAttachmentPreviewUrlRef.current = "";
    }
    if (attachmentInputRef.current) {
      attachmentInputRef.current.value = "";
    }
    setUploadProgress(0);
    setSelectedAttachment(null);
  }

  function stopVoiceRecordingTicker() {
    window.clearInterval(voiceRecordingTickerRef.current);
    voiceRecordingTickerRef.current = 0;
  }

  function stopVoiceRecordingStream() {
    if (!voiceStreamRef.current) {
      return;
    }

    voiceStreamRef.current.getTracks().forEach((track) => {
      track.stop();
    });
    voiceStreamRef.current = null;
  }

  function resetVoiceRecordingState() {
    voiceRecorderRef.current = null;
    voiceChunksRef.current = [];
    voiceStartedAtRef.current = 0;
    voiceRecordingMimeTypeRef.current = "";
    setRecordingDurationMs(0);
    setIsRecordingVoice(false);
    setIsVoiceCapturePending(false);
  }

  function collectPeerKeys() {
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

  async function applyEncryptedPayload(body: PayloadBody, messageText: string) {
    if (config.threadType === "group") {
      body.set("gid", config.gid);
      const peerKeys = collectPeerKeys();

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

  async function appendSentRow(row: PhpChatMessageRow) {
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

  async function beginVoiceRecording() {
    if (
      !config.uploadLimits.enableVoiceMessages ||
      isVoiceCapturePending ||
      isRecordingVoice ||
      isSending ||
      isLoading ||
      !!errorMessage ||
      editingMessageId !== "" ||
      !!selectedAttachment ||
      composerText.trim() !== ""
    ) {
      return;
    }

    closeStickerPicker();
    closeActionSheet();
    setComposerError("");

    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function" || typeof MediaRecorder === "undefined") {
      const nextMessage = "این مرورگر از ضبط پیام صوتی پشتیبانی نمی‌کند.";
      setComposerError(nextMessage);
      setCryptoStatus(nextMessage, true);
      return;
    }

    if (window.isSecureContext === false) {
      const nextMessage = "ضبط پیام صوتی فقط در صفحه امن HTTPS فعال است.";
      setComposerError(nextMessage);
      setCryptoStatus(nextMessage, true);
      return;
    }

    setIsVoiceCapturePending(true);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        }
      });
      const recorder = createVoiceMediaRecorder(stream, config.uploadLimits.voiceRecordingBitsPerSecond);

      voiceRecorderRef.current = recorder;
      voiceStreamRef.current = stream;
      voiceChunksRef.current = [];
      voiceStartedAtRef.current = Date.now();
      voiceRecordingMimeTypeRef.current = recorder.mimeType || selectSupportedVoiceMimeType() || "audio/webm";

      recorder.addEventListener("dataavailable", (event) => {
        if (event.data && event.data.size > 0) {
          voiceChunksRef.current.push(event.data);
        }
      });

      recorder.start(1000);
      setIsRecordingVoice(true);
      setRecordingDurationMs(0);

      voiceRecordingTickerRef.current = window.setInterval(() => {
        const elapsedMs = Date.now() - voiceStartedAtRef.current;
        const maxDurationMs = config.uploadLimits.voiceMaxDurationSeconds * 1000;
        const nextDurationMs = Math.min(elapsedMs, maxDurationMs);
        setRecordingDurationMs(nextDurationMs);
        if (elapsedMs >= maxDurationMs) {
          void finishVoiceRecording();
        }
      }, 250);

      setCryptoStatus("در حال ضبط پیام صوتی...", false);
    } catch (error) {
      stopVoiceRecordingStream();
      resetVoiceRecordingState();

      let nextMessage = "شروع ضبط پیام صوتی انجام نشد.";
      if (error instanceof DOMException && error.name === "NotAllowedError") {
        nextMessage = "مجوز میکروفون داده نشد.";
      } else if (error instanceof DOMException && error.name === "NotFoundError") {
        nextMessage = "میکروفونی پیدا نشد.";
      } else if (error instanceof DOMException && error.name === "NotReadableError") {
        nextMessage = "میکروفون در دسترس نیست یا توسط برنامه دیگری استفاده می‌شود.";
      }

      setComposerError(nextMessage);
      setCryptoStatus(nextMessage, true);
    } finally {
      setIsVoiceCapturePending(false);
    }
  }

  async function finishVoiceRecording(options?: { discard?: boolean }) {
    const recorder = voiceRecorderRef.current;
    if (!recorder || recorder.state === "inactive") {
      return;
    }

    const shouldDiscard = !!options?.discard;
    const durationMs = Math.max(1, Date.now() - voiceStartedAtRef.current);

    stopVoiceRecordingTicker();
    setIsRecordingVoice(false);
    setRecordingDurationMs(durationMs);
    if (!shouldDiscard) {
      setIsSending(true);
      setIsUploadingVoice(true);
      setUploadProgress(1);
    }

    voiceRecorderRef.current = null;

    recorder.addEventListener("stop", async () => {
      stopVoiceRecordingStream();

      const recordedChunks = voiceChunksRef.current.slice();
      const recordedMimeType = voiceRecordingMimeTypeRef.current || recorder.mimeType || "audio/webm";
      resetVoiceRecordingState();

      if (shouldDiscard) {
        setCryptoStatus("ضبط پیام صوتی لغو شد.", false);
        focusComposer();
        return;
      }

      const voiceBlob = new Blob(recordedChunks, { type: recordedMimeType });
      if (voiceBlob.size <= 0) {
        const nextMessage = "پیام صوتی ضبط نشد.";
        setComposerError(nextMessage);
        setCryptoStatus(nextMessage, true);
        setIsUploadingVoice(false);
        setUploadProgress(0);
        setIsSending(false);
        focusComposer();
        return;
      }

      if (config.uploadLimits.voiceMaxBytes > 0 && voiceBlob.size > config.uploadLimits.voiceMaxBytes) {
        const nextMessage = `حجم پیام صوتی بیشتر از حد مجاز است. حداکثر ${uploadLimitLabel("", config.uploadLimits.voiceMaxBytes)}.`;
        setComposerError(nextMessage);
        setCryptoStatus(nextMessage, true);
        setIsUploadingVoice(false);
        setUploadProgress(0);
        setIsSending(false);
        focusComposer();
        return;
      }

      const voiceFile = new File([voiceBlob], `voice-${Date.now()}.${voiceFileExtension(recordedMimeType)}`, {
        type: recordedMimeType,
        lastModified: Date.now()
      });

      try {
        const body = new FormData();
        body.set("action", "send");
        body.set("csrf_token", config.csrfToken);
        body.set("response_format", "json");
        body.set("voice", voiceFile);
        body.set("voice_duration_ms", String(durationMs));
        if (replyingToMessage?.id) {
          body.set("reply_to_id", replyingToMessage.id);
        }
        if (config.threadType === "group") {
          body.set("gid", config.gid);
        } else {
          body.set("cid", config.cid);
        }

        const sentRow = await sendPhpChatMessageWithUploadProgress(
          buildChatSendUrl(config),
          body,
          voiceUploadTimeoutMs(voiceFile),
          (progressValue) => {
            setUploadProgress(progressValue);
          }
        );

        await appendSentRow(sentRow);
        clearReplyState();
        closeActionSheet();
        closeStickerPicker();
        setCryptoStatus("پیام صوتی با مسیر فعلی PHP ارسال شد.", false);
      } catch (error) {
        const nextMessage = error instanceof Error ? error.message : "ارسال پیام صوتی انجام نشد.";
        setComposerError(nextMessage);
        setCryptoStatus(nextMessage, true);
      } finally {
        setIsUploadingVoice(false);
        setUploadProgress(0);
        setIsSending(false);
        focusComposer();
      }
    }, { once: true });

    try {
      if (typeof recorder.requestData === "function" && recorder.state === "recording") {
        try {
          recorder.requestData();
        } catch {
        }
      }
      recorder.stop();
    } catch {
      stopVoiceRecordingStream();
      resetVoiceRecordingState();
      setIsUploadingVoice(false);
      setUploadProgress(0);
      setIsSending(false);
      const nextMessage = "نهایی‌سازی پیام صوتی انجام نشد.";
      setComposerError(nextMessage);
      setCryptoStatus(nextMessage, true);
    }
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
    if (isComposerBusy || isLoading || !!errorMessage) {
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
    if (isSending || isLoading || !!errorMessage) {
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
      setCryptoStatus(attachmentError, true);
      return;
    }

    if (selectedAttachmentPreviewUrlRef.current) {
      URL.revokeObjectURL(selectedAttachmentPreviewUrlRef.current);
      selectedAttachmentPreviewUrlRef.current = "";
    }

    setComposerError("");
    setUploadProgress(0);
    setSelectedAttachment(file);
    setCryptoStatus("فایل برای ارسال آماده است.", false);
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

        sentSecurely = await applyEncryptedPayload(body, messageText);
        await editPhpOwnMessage(buildChatSendUrl(config), body);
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
        setCryptoStatus(
          sentSecurely ? "پیام با رمزنگاری سرتاسری ویرایش شد." : "پیام با مسیر فعلی PHP ویرایش شد.",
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
        setCryptoStatus("در حال بهینه‌سازی تصویر پیش از ارسال...", false);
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

      sentSecurely = await applyEncryptedPayload(body, messageText);

      const sentRow = attachmentToSend
        ? await sendPhpChatMessageWithUploadProgress(
            buildChatSendUrl(config),
            body,
            attachmentUploadTimeoutMs(attachmentToSend),
            (progressValue) => {
              setUploadProgress(progressValue);
            }
          )
        : await sendPhpChatMessage(buildChatSendUrl(config), {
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

      setCryptoStatus(
        sentSecurely
          ? (attachmentToSend ? "پیام و فایل با رمزنگاری سرتاسری ارسال شد." : "پیام با رمزنگاری سرتاسری ارسال شد.")
          : (attachmentToSend ? "فایل با مسیر فعلی PHP ارسال شد." : "پیام با مسیر فعلی PHP ارسال شد."),
        false
      );

      window.setTimeout(() => {
        composerRef.current?.focus();
      }, 0);
    } catch (error) {
      const nextMessage = error instanceof Error ? error.message : "ارسال پیام انجام نشد.";
      setComposerError(nextMessage);
      setCryptoStatus(nextMessage, true);
    } finally {
      setIsOptimizingImage(false);
      setUploadProgress(0);
      setIsSending(false);
    }
  }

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

  const isComposerBusy = isSending || isOptimizingImage || isVoiceCapturePending || isRecordingVoice;
  const shouldShowVoiceRecorderTrigger =
    config.uploadLimits.enableVoiceMessages &&
    editingMessageId === "" &&
    !selectedAttachment &&
    composerText.trim() === "" &&
    !isComposerBusy &&
    !isLoading &&
    !errorMessage;
  const uploadActivityText = isUploadingVoice && uploadProgress > 0
    ? `در حال ارسال پیام صوتی... ${Math.max(1, Math.min(100, Math.round(uploadProgress)))}٪`
    : uploadActivityLabel(selectedAttachment, isOptimizingImage, uploadProgress);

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
    uploadActivityText,
    uploadProgress
  };
}
