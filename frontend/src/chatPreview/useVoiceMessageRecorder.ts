import { useEffect, useRef, useState } from "react";
import type { Dispatch, MutableRefObject, SetStateAction } from "react";
import {
  createVoiceMediaRecorder,
  recorderMimeNeedsSingleBlob,
  selectSupportedVoiceMimeType,
  uploadLimitLabel,
  voiceFileExtension,
  voiceUploadTimeoutMs
} from "../migrationRuntime";
import type {
  MigrationRuntimeConfig,
  ReplyTargetMessage
} from "../migrationTypes";
import { setPreviewCryptoStatus } from "../preview/chatCrypto";
import type {
  ChatComposerAppendSentRow,
  VoiceMessageRecorderController
} from "./chatComposerTypes";
import { sendChatMessageWithUploadProgress } from "./chatDataService";

interface UseVoiceMessageRecorderParams {
  appendSentRow: ChatComposerAppendSentRow;
  clearReplyState: () => void;
  closeActionSheet: () => void;
  closeStickerPicker: () => void;
  composerText: string;
  config: MigrationRuntimeConfig;
  editingMessageId: string;
  errorMessage: string;
  focusComposer: () => void;
  isLoading: boolean;
  isSending: boolean;
  replyingToMessage: ReplyTargetMessage | null;
  selectedAttachment: File | null;
  setComposerError: Dispatch<SetStateAction<string>>;
  setIsSending: Dispatch<SetStateAction<boolean>>;
  setUploadProgress: Dispatch<SetStateAction<number>>;
}

export function useVoiceMessageRecorder({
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
}: UseVoiceMessageRecorderParams): VoiceMessageRecorderController {
  const [isAutoSendingVoice, setIsAutoSendingVoice] = useState(false);
  const [isVoiceCapturePending, setIsVoiceCapturePending] = useState(false);
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [isUploadingVoice, setIsUploadingVoice] = useState(false);
  const [recordingDurationMs, setRecordingDurationMs] = useState(0);

  const voiceRecorderRef = useRef<MediaRecorder | null>(null);
  const voiceStreamRef = useRef<MediaStream | null>(null);
  const voiceChunksRef = useRef<Blob[]>([]);
  const voiceStartedAtRef = useRef(0);
  const voiceRecordingTickerRef = useRef(0);
  const voiceRecordingMimeTypeRef = useRef("");

  useEffect(() => {
    return () => {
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
    document.querySelectorAll<HTMLAudioElement>(".chat-voice-audio-element, .chat-audio-element").forEach((audioNode) => {
      audioNode.pause();
    });

    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function" || typeof MediaRecorder === "undefined") {
      const nextMessage = "این مرورگر از ضبط پیام صوتی پشتیبانی نمی‌کند.";
      setComposerError(nextMessage);
      setPreviewCryptoStatus(nextMessage, true);
      return;
    }

    if (window.isSecureContext === false) {
      const nextMessage = "ضبط پیام صوتی فقط در صفحه امن HTTPS فعال است.";
      setComposerError(nextMessage);
      setPreviewCryptoStatus(nextMessage, true);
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

      if (recorderMimeNeedsSingleBlob(voiceRecordingMimeTypeRef.current)) {
        recorder.start();
      } else {
        recorder.start(1000);
      }
      setIsRecordingVoice(true);
      setRecordingDurationMs(0);

      voiceRecordingTickerRef.current = window.setInterval(() => {
        const elapsedMs = Date.now() - voiceStartedAtRef.current;
        const maxDurationMs = config.uploadLimits.voiceMaxDurationSeconds * 1000;
        const nextDurationMs = Math.min(elapsedMs, maxDurationMs);
        setRecordingDurationMs(nextDurationMs);
        if (elapsedMs >= maxDurationMs) {
          setPreviewCryptoStatus("زمان ضبط به پایان رسید. پیام در حال ارسال است...", false);
          void finishVoiceRecording({ autoSend: true });
        }
      }, 250);

      setPreviewCryptoStatus("در حال ضبط پیام صوتی...", false);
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
      setPreviewCryptoStatus(nextMessage, true);
    } finally {
      setIsVoiceCapturePending(false);
    }
  }

  async function finishVoiceRecording(options?: { discard?: boolean; autoSend?: boolean }) {
    const recorder = voiceRecorderRef.current;
    if (!recorder || recorder.state === "inactive") {
      return;
    }

    const shouldDiscard = !!options?.discard;
    const shouldAutoSend = !!options?.autoSend && !shouldDiscard;
    const durationMs = Math.max(1, Date.now() - voiceStartedAtRef.current);

    stopVoiceRecordingTicker();
    setIsRecordingVoice(false);
    setRecordingDurationMs(durationMs);
    if (!shouldDiscard) {
      setIsAutoSendingVoice(shouldAutoSend);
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
        setIsAutoSendingVoice(false);
        setPreviewCryptoStatus("ضبط پیام صوتی لغو شد.", false);
        focusComposer();
        return;
      }

      const voiceBlob = new Blob(recordedChunks, { type: recordedMimeType });
      if (voiceBlob.size <= 0) {
        const nextMessage = "پیام صوتی ضبط نشد.";
        setComposerError(nextMessage);
        setPreviewCryptoStatus(nextMessage, true);
        setIsAutoSendingVoice(false);
        setIsUploadingVoice(false);
        setUploadProgress(0);
        setIsSending(false);
        focusComposer();
        return;
      }

      if (config.uploadLimits.voiceMaxBytes > 0 && voiceBlob.size > config.uploadLimits.voiceMaxBytes) {
        const nextMessage = `حجم پیام صوتی بیشتر از حد مجاز است. حداکثر ${uploadLimitLabel("", config.uploadLimits.voiceMaxBytes)}.`;
        setComposerError(nextMessage);
        setPreviewCryptoStatus(nextMessage, true);
        setIsAutoSendingVoice(false);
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

        const sentRow = await sendChatMessageWithUploadProgress(
          config,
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
        setPreviewCryptoStatus("پیام صوتی ارسال شد.", false);
      } catch (error) {
        const nextMessage = error instanceof Error ? error.message : "ارسال پیام صوتی انجام نشد.";
        setComposerError(nextMessage);
        setPreviewCryptoStatus(nextMessage, true);
      } finally {
        setIsAutoSendingVoice(false);
        setIsUploadingVoice(false);
        setUploadProgress(0);
        setIsSending(false);
        focusComposer();
      }
    }, { once: true });

    try {
      const recordedMimeType = voiceRecordingMimeTypeRef.current || recorder.mimeType || "";
      if (!recorderMimeNeedsSingleBlob(recordedMimeType) && typeof recorder.requestData === "function" && recorder.state === "recording") {
        try {
          recorder.requestData();
        } catch {
        }
      }
      recorder.stop();
    } catch {
      stopVoiceRecordingStream();
      resetVoiceRecordingState();
      setIsAutoSendingVoice(false);
      setIsUploadingVoice(false);
      setUploadProgress(0);
      setIsSending(false);
      const nextMessage = "نهایی‌سازی پیام صوتی انجام نشد.";
      setComposerError(nextMessage);
      setPreviewCryptoStatus(nextMessage, true);
    }
  }

  return {
    beginVoiceRecording,
    finishVoiceRecording,
    isAutoSendingVoice,
    isRecordingVoice,
    isUploadingVoice,
    isVoiceCapturePending,
    recordingDurationMs
  };
}
