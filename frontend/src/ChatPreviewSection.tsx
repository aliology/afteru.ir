import { useEffect, useRef, useState } from "react";
import type {
  ChatPublicKeyJwk,
  ChatMessage
} from "@afteru/shared";
import {
  clearPhpChatForMe,
  deletePhpMessageForMe,
  editPhpOwnMessage,
  fetchPhpChatMessages,
  markPhpVoicePlayed,
  sendPhpChatMessage,
  sendPhpChatMessageWithUploadProgress,
  setPhpMessageReaction
} from "./lib/phpApiClient";
import {
  ChatPreviewCallBanner,
  ChatPreviewMessage,
  ChatPreviewTopBar,
  ChatPreviewVideoStage,
  ConfirmDialog,
  MessageActionSheet
} from "./migrationUiComponents";
import {
  buildReplyPreviewText,
  buildReplyTargetMessage,
  formatVoiceDuration,
  replyAuthorLabel,
  stickerPack
} from "./migrationUiHelpers";
import {
  buildChatFetchUrl,
  buildChatSendUrl
} from "./migrationConfig";
import {
  attachmentLimitNoteText,
  attachmentKind,
  attachmentUploadTimeoutMs,
  createVoiceMediaRecorder,
  decryptChatRows,
  looksLikeImageFile,
  looksLikeVideoFile,
  mergeMessages,
  optimizeImageForUpload,
  selectSupportedVoiceMimeType,
  uploadAcceptValue,
  uploadActivityLabel,
  uploadLimitLabel,
  validateSelectedAttachment,
  voiceFileExtension,
  voiceUploadTimeoutMs
} from "./migrationRuntime";
import { useCallRelay } from "./chatPreview/useCallRelay";
import type {
  MigrationRuntimeConfig,
  ReplyTargetMessage
} from "./migrationTypes";

export function ChatPreviewSection({ config }: { config: MigrationRuntimeConfig }) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [errorMessage, setErrorMessage] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingOlderHistory, setIsLoadingOlderHistory] = useState(false);
  const [hasOlderHistory, setHasOlderHistory] = useState(false);
  const [composerText, setComposerText] = useState("");
  const [composerError, setComposerError] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [isOptimizingImage, setIsOptimizingImage] = useState(false);
  const [isVoiceCapturePending, setIsVoiceCapturePending] = useState(false);
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [isUploadingVoice, setIsUploadingVoice] = useState(false);
  const [recordingDurationMs, setRecordingDurationMs] = useState(0);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [highlightedMessageId, setHighlightedMessageId] = useState("");
  const [editingMessageId, setEditingMessageId] = useState("");
  const [isStickerPickerOpen, setIsStickerPickerOpen] = useState(false);
  const [replyingToMessage, setReplyingToMessage] = useState<ReplyTargetMessage | null>(null);
  const [actionSheetMessage, setActionSheetMessage] = useState<ChatMessage | null>(null);
  const [isActionSheetExpanded, setIsActionSheetExpanded] = useState(false);
  const [deleteConfirmMessage, setDeleteConfirmMessage] = useState<ChatMessage | null>(null);
  const [reactingMessageId, setReactingMessageId] = useState("");
  const [deletingMessageId, setDeletingMessageId] = useState("");
  const [isChatActionsOpen, setIsChatActionsOpen] = useState(false);
  const [isCallLauncherOpen, setIsCallLauncherOpen] = useState(false);
  const [isClearingChat, setIsClearingChat] = useState(false);
  const [selectedAttachment, setSelectedAttachment] = useState<File | null>(null);
  const chatBoxRef = useRef<HTMLDivElement | null>(null);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const attachmentInputRef = useRef<HTMLInputElement | null>(null);
  const lastCursorTimeRef = useRef(0);
  const selectedAttachmentPreviewUrlRef = useRef("");
  const highlightedMessageTimerRef = useRef(0);
  const markedVoicePlaybackIdsRef = useRef(new Set<string>());
  const voiceRecorderRef = useRef<MediaRecorder | null>(null);
  const voiceStreamRef = useRef<MediaStream | null>(null);
  const voiceChunksRef = useRef<Blob[]>([]);
  const voiceStartedAtRef = useRef(0);
  const voiceRecordingTickerRef = useRef(0);
  const voiceRecordingMimeTypeRef = useRef("");
  const olderHistoryScrollRestoreRef = useRef<{ previousScrollHeight: number; previousScrollTop: number } | null>(null);
  const shouldScrollToBottomRef = useRef(true);
  const {
    answerIncomingCall,
    answerIncomingVideoCall,
    callLiveStatus,
    callLocalVideoRef,
    callRemoteAudioRef,
    callRemoteVideoRef,
    currentCall,
    endCurrentCall,
    handleRemoteAudioEnded,
    handleRemoteAudioError,
    handleRemoteVideoEnded,
    handleRemoteVideoError,
    handleRemoteVideoPlaying,
    isAnsweringCall,
    isEndingCall,
    isRecordingCallAudio,
    isRecordingCallVideo,
    isSendingCallAudio,
    isSendingCallVideo,
    isStartingVideoCall,
    isStartingVoiceCall,
    setCurrentCall,
    startVideoCall,
    startVoiceCall,
    toggleCallTalkCapture
  } = useCallRelay(config);

  useEffect(() => {
    let isDisposed = false;
    let pollTimer = 0;

    async function loadMessages(isInitialLoad: boolean) {
      try {
        if (isInitialLoad) {
          if (!window.ChatCrypto || typeof window.ChatCrypto.ensureCurrentUserReady !== "function") {
            throw new Error("ماژول رمزنگاری گفتگو در این صفحه در دسترس نیست.");
          }

          if (!window.ChatCrypto.supportsRequiredCrypto()) {
            throw new Error(window.ChatCrypto.cryptoUnavailableMessage());
          }

          await window.ChatCrypto.ensureCurrentUserReady();
          window.ChatCrypto.setStatus("رمزنگاری گفتگو آماده است.", false);
        }

        const payload = await fetchPhpChatMessages(buildChatFetchUrl(config, isInitialLoad ? 0 : lastCursorTimeRef.current), {
          credentials: "same-origin",
          cache: "no-store"
        });

        const nextMessages = await decryptChatRows(payload.messages, config.myEmail);
        if (isDisposed) {
          return;
        }

        shouldScrollToBottomRef.current = isInitialLoad || nextMessages.length > 0;
        setMessages((currentMessages) => {
          const mergedMessages = isInitialLoad ? nextMessages : mergeMessages(currentMessages, nextMessages);
          lastCursorTimeRef.current = mergedMessages.reduce((latestCursorTime, message) => {
            const nextCursorTime = message.cursorTime || message.time;
            return nextCursorTime > latestCursorTime ? nextCursorTime : latestCursorTime;
          }, lastCursorTimeRef.current);
          if (config.threadType !== "direct" || payload.peerLastRead === null) {
            return mergedMessages;
          }

          const peerLastRead = payload.peerLastRead;
          return mergedMessages.map((message) => (
            message.from.trim().toLowerCase() === config.myEmail.trim().toLowerCase()
              ? {
                  ...message,
                  seenByPeer: message.time > 0 && message.time <= peerLastRead
                }
              : message
          ));
        });
        setHasOlderHistory(payload.hasOlder);
        if (config.threadType === "direct" && payload.currentCall !== undefined) {
          setCurrentCall(payload.currentCall);
        }

        setErrorMessage("");
        setIsLoading(false);
      } catch (error) {
        if (isDisposed) {
          return;
        }

        const nextMessage = error instanceof Error ? error.message : "بارگذاری گفتگو انجام نشد.";
        setErrorMessage(nextMessage);
        setIsLoading(false);
        if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
          window.ChatCrypto.setStatus(nextMessage, true);
        }
      } finally {
        if (!isDisposed) {
          pollTimer = window.setTimeout(() => {
            loadMessages(false);
          }, config.pollIntervalMs);
        }
      }
    }

    loadMessages(true);

    return () => {
      isDisposed = true;
      window.clearTimeout(pollTimer);
    };
  }, [config]);

  useEffect(() => {
    if (!chatBoxRef.current || messages.length === 0) {
      return;
    }

    if (olderHistoryScrollRestoreRef.current) {
      const { previousScrollHeight, previousScrollTop } = olderHistoryScrollRestoreRef.current;
      chatBoxRef.current.scrollTop = chatBoxRef.current.scrollHeight - previousScrollHeight + previousScrollTop;
      olderHistoryScrollRestoreRef.current = null;
      return;
    }

    if (!shouldScrollToBottomRef.current) {
      return;
    }

    chatBoxRef.current.scrollTop = chatBoxRef.current.scrollHeight;
    shouldScrollToBottomRef.current = false;
  }, [messages]);

  useEffect(() => {
    return () => {
      if (selectedAttachmentPreviewUrlRef.current) {
        URL.revokeObjectURL(selectedAttachmentPreviewUrlRef.current);
      }
      window.clearTimeout(highlightedMessageTimerRef.current);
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

  function clearReplyState() {
    setReplyingToMessage(null);
  }

  function clearEditingState() {
    setEditingMessageId("");
  }

  function closeActionSheet() {
    setActionSheetMessage(null);
    setIsActionSheetExpanded(false);
  }

  function openActionSheet(message: ChatMessage) {
    closeTopBarMenus();
    closeStickerPicker();
    setActionSheetMessage(message);
    setIsActionSheetExpanded(false);
  }

  function closeTopBarMenus() {
    setIsChatActionsOpen(false);
    setIsCallLauncherOpen(false);
  }

  function closeStickerPicker() {
    setIsStickerPickerOpen(false);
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

  function toggleChatActions() {
    closeActionSheet();
    closeStickerPicker();
    setIsCallLauncherOpen(false);
    setIsChatActionsOpen((currentValue) => !currentValue);
  }

  function toggleCallLauncher() {
    closeActionSheet();
    closeStickerPicker();
    setIsChatActionsOpen(false);
    setIsCallLauncherOpen((currentValue) => !currentValue);
  }

  function highlightMessage(messageId: string) {
    window.clearTimeout(highlightedMessageTimerRef.current);
    setHighlightedMessageId(messageId);
    highlightedMessageTimerRef.current = window.setTimeout(() => {
      setHighlightedMessageId("");
    }, 1600);
  }

  function scrollToMessage(messageId: string) {
    if (messageId === "") {
      return;
    }

    const messageNode = chatBoxRef.current?.querySelector<HTMLElement>(`[data-message-id="${messageId}"]`);
    if (!messageNode) {
      return;
    }

    messageNode.scrollIntoView({ block: "center", behavior: "smooth" });
    highlightMessage(messageId);
  }

  function handleReplyMessage(message: ChatMessage) {
    clearEditingState();
    closeActionSheet();
    closeTopBarMenus();
    closeStickerPicker();
    setReplyingToMessage(buildReplyTargetMessage(message));
    setComposerError("");
    if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
      window.ChatCrypto.setStatus("پاسخ آماده ارسال است.", false);
    }
    focusComposer();
  }

  function handleEditMessage(message: ChatMessage) {
    clearReplyState();
    closeActionSheet();
    closeTopBarMenus();
    clearSelectedAttachment();
    closeStickerPicker();
    setComposerError("");
    setEditingMessageId(message.id);
    setComposerText(message.text);
    if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
      window.ChatCrypto.setStatus("پیام برای ویرایش آماده است.", false);
    }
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
      if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
        window.ChatCrypto.setStatus("پیام کپی شد.", false);
      }
    } catch {
      if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
        window.ChatCrypto.setStatus("کپی پیام انجام نشد.", true);
      }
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
      await deletePhpMessageForMe(buildChatSendUrl(config), body);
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
      if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
        window.ChatCrypto.setStatus(nextMessage, true);
      }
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
      const updatedRow = await setPhpMessageReaction(buildChatSendUrl(config), body);
      const [updatedMessage] = await decryptChatRows([updatedRow], config.myEmail);
      if (updatedMessage) {
        shouldScrollToBottomRef.current = false;
        setMessages((currentMessages) => mergeMessages(currentMessages, [updatedMessage]));
      }
      closeActionSheet();
      closeStickerPicker();
    } catch (error) {
      const nextMessage = error instanceof Error ? error.message : "ذخیره واکنش انجام نشد.";
      if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
        window.ChatCrypto.setStatus(nextMessage, true);
      }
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
      await markPhpVoicePlayed(buildChatSendUrl(config), body);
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
      if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
        window.ChatCrypto.setStatus(
          error instanceof Error ? error.message : "ثبت پخش پیام صوتی انجام نشد.",
          true
        );
      }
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
      await clearPhpChatForMe(buildChatSendUrl(config), body);
      shouldScrollToBottomRef.current = false;
      setMessages([]);
      setHasOlderHistory(false);
      closeTopBarMenus();
      clearReplyState();
      clearEditingState();
      setComposerText("");
      closeActionSheet();
      closeStickerPicker();
      if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
        window.ChatCrypto.setStatus("گفت‌وگو برای این حساب پاک شد.", false);
      }
    } catch (error) {
      const nextMessage = error instanceof Error ? error.message : "پاک‌سازی گفتگو انجام نشد.";
      if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
        window.ChatCrypto.setStatus(nextMessage, true);
      }
    } finally {
      setIsClearingChat(false);
    }
  }

  async function handleLoadOlderHistory() {
    if (isLoadingOlderHistory || !hasOlderHistory || messages.length === 0) {
      return;
    }

    const oldestLoadedCursorTime = messages.reduce((oldestCursorTime, message) => {
      const currentCursorTime = message.cursorTime || message.time;
      if (currentCursorTime <= 0) {
        return oldestCursorTime;
      }

      return oldestCursorTime === 0 || currentCursorTime < oldestCursorTime ? currentCursorTime : oldestCursorTime;
    }, 0);

    if (oldestLoadedCursorTime <= 0) {
      return;
    }

    try {
      setIsLoadingOlderHistory(true);
      const previousScrollHeight = chatBoxRef.current?.scrollHeight || 0;
      const previousScrollTop = chatBoxRef.current?.scrollTop || 0;
      const payload = await fetchPhpChatMessages(buildChatFetchUrl(config, 0, oldestLoadedCursorTime, 100), {
        credentials: "same-origin",
        cache: "no-store"
      });
      const olderMessages = await decryptChatRows(payload.messages, config.myEmail);

      if (olderMessages.length === 0) {
        setHasOlderHistory(false);
        if (config.threadType === "direct" && payload.currentCall !== undefined) {
          setCurrentCall(payload.currentCall);
        }
        return;
      }

      olderHistoryScrollRestoreRef.current = {
        previousScrollHeight,
        previousScrollTop
      };

      shouldScrollToBottomRef.current = false;
      setMessages((currentMessages) => {
        const mergedMessages = mergeMessages(currentMessages, olderMessages);
        if (config.threadType !== "direct" || payload.peerLastRead === null) {
          return mergedMessages;
        }

        const peerLastRead = payload.peerLastRead;
        return mergedMessages.map((message) => (
          message.from.trim().toLowerCase() === config.myEmail.trim().toLowerCase()
            ? {
                ...message,
                seenByPeer: message.time > 0 && message.time <= peerLastRead
              }
            : message
        ));
      });
      setHasOlderHistory(payload.hasOlder);
      if (config.threadType === "direct" && payload.currentCall !== undefined) {
        setCurrentCall(payload.currentCall);
      }
    } catch (error) {
      const nextMessage = error instanceof Error ? error.message : "بارگذاری پیام‌های قبلی انجام نشد.";
      if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
        window.ChatCrypto.setStatus(nextMessage, true);
      }
    } finally {
      setIsLoadingOlderHistory(false);
    }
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
      if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
        window.ChatCrypto.setStatus(nextMessage, true);
      }
      return;
    }

    if (window.isSecureContext === false) {
      const nextMessage = "ضبط پیام صوتی فقط در صفحه امن HTTPS فعال است.";
      setComposerError(nextMessage);
      if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
        window.ChatCrypto.setStatus(nextMessage, true);
      }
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

      if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
        window.ChatCrypto.setStatus("در حال ضبط پیام صوتی...", false);
      }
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
      if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
        window.ChatCrypto.setStatus(nextMessage, true);
      }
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
        if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
          window.ChatCrypto.setStatus("ضبط پیام صوتی لغو شد.", false);
        }
        focusComposer();
        return;
      }

      const voiceBlob = new Blob(recordedChunks, { type: recordedMimeType });
      if (voiceBlob.size <= 0) {
        const nextMessage = "پیام صوتی ضبط نشد.";
        setComposerError(nextMessage);
        if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
          window.ChatCrypto.setStatus(nextMessage, true);
        }
        setIsUploadingVoice(false);
        setUploadProgress(0);
        setIsSending(false);
        focusComposer();
        return;
      }

      if (config.uploadLimits.voiceMaxBytes > 0 && voiceBlob.size > config.uploadLimits.voiceMaxBytes) {
        const nextMessage = `حجم پیام صوتی بیشتر از حد مجاز است. حداکثر ${uploadLimitLabel("", config.uploadLimits.voiceMaxBytes)}.`;
        setComposerError(nextMessage);
        if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
          window.ChatCrypto.setStatus(nextMessage, true);
        }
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
        const [nextMessage] = await decryptChatRows([sentRow], config.myEmail);

        shouldScrollToBottomRef.current = true;
        setMessages((currentMessages) => {
          const mergedMessages = mergeMessages(currentMessages, nextMessage ? [nextMessage] : []);
          lastCursorTimeRef.current = mergedMessages.reduce((latestCursorTime, currentMessage) => {
            const nextCursorTime = currentMessage.cursorTime || currentMessage.time;
            return nextCursorTime > latestCursorTime ? nextCursorTime : latestCursorTime;
          }, lastCursorTimeRef.current);
          return mergedMessages;
        });

        clearReplyState();
        closeActionSheet();
        closeStickerPicker();
        if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
          window.ChatCrypto.setStatus("پیام صوتی با مسیر فعلی PHP ارسال شد.", false);
        }
      } catch (error) {
        const nextMessage = error instanceof Error ? error.message : "ارسال پیام صوتی انجام نشد.";
        setComposerError(nextMessage);
        if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
          window.ChatCrypto.setStatus(nextMessage, true);
        }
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
      if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
        window.ChatCrypto.setStatus(nextMessage, true);
      }
    }
  }

  const messageLookup = new Map(messages.map((message) => [message.id, buildReplyTargetMessage(message)]));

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

  function handleAttachmentChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] || null;
    if (!file) {
      clearSelectedAttachment();
      return;
    }

    const attachmentError = validateSelectedAttachment(file, config);
    if (attachmentError) {
      clearSelectedAttachment();
      setComposerError(attachmentError);
      if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
        window.ChatCrypto.setStatus(attachmentError, true);
      }
      return;
    }

    if (selectedAttachmentPreviewUrlRef.current) {
      URL.revokeObjectURL(selectedAttachmentPreviewUrlRef.current);
      selectedAttachmentPreviewUrlRef.current = "";
    }

    setComposerError("");
    setUploadProgress(0);
    setSelectedAttachment(file);
    if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
      window.ChatCrypto.setStatus("فایل برای ارسال آماده است.", false);
    }
  }

  async function handleComposerSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const messageText = composerText.trim();
    if (((editingMessageId === "" && !messageText && !selectedAttachment) || (editingMessageId !== "" && !messageText)) || isSending || isLoading || !!errorMessage) {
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

        if (config.threadType === "group") {
          body.set("gid", config.gid);
          const peerKeys = Object.entries(config.groupMemberKeys).reduce<Record<string, ChatPublicKeyJwk>>(
            (nextKeys, [email, publicKey]) => {
              if (email !== config.myEmail && publicKey) {
                nextKeys[email] = publicKey;
              }
              return nextKeys;
            },
            {}
          );

          if (
            window.ChatCrypto &&
            typeof window.ChatCrypto.encryptMessageForMany === "function" &&
            typeof window.ChatCrypto.hasAllPeerPublicKeys === "function" &&
            window.ChatCrypto.hasAllPeerPublicKeys(peerKeys)
          ) {
            await window.ChatCrypto.ensureCurrentUserReady();
            body.set("payload", JSON.stringify(await window.ChatCrypto.encryptMessageForMany(peerKeys, messageText)));
            sentSecurely = true;
          } else {
            body.set("msg", messageText);
          }
        } else {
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
            sentSecurely = true;
          } else {
            body.set("msg", messageText);
          }
        }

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
        if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
          window.ChatCrypto.setStatus(
            sentSecurely ? "پیام با رمزنگاری سرتاسری ویرایش شد." : "پیام با مسیر فعلی PHP ویرایش شد.",
            false
          );
        }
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
        if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
          window.ChatCrypto.setStatus("در حال بهینه‌سازی تصویر پیش از ارسال...", false);
        }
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

      if (config.threadType === "group") {
        body.set("gid", config.gid);
        const peerKeys = Object.entries(config.groupMemberKeys).reduce<Record<string, ChatPublicKeyJwk>>(
          (nextKeys, [email, publicKey]) => {
            if (email !== config.myEmail && publicKey) {
              nextKeys[email] = publicKey;
            }
            return nextKeys;
          },
          {}
        );

        if (
          window.ChatCrypto &&
          typeof window.ChatCrypto.encryptMessageForMany === "function" &&
          typeof window.ChatCrypto.hasAllPeerPublicKeys === "function" &&
          window.ChatCrypto.hasAllPeerPublicKeys(peerKeys)
        ) {
          await window.ChatCrypto.ensureCurrentUserReady();
          body.set("payload", JSON.stringify(await window.ChatCrypto.encryptMessageForMany(peerKeys, messageText)));
          sentSecurely = true;
        } else {
          body.set("msg", messageText);
        }
      } else {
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
          sentSecurely = true;
        } else {
          body.set("msg", messageText);
        }
      }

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
      const [nextMessage] = await decryptChatRows([sentRow], config.myEmail);

      shouldScrollToBottomRef.current = true;
      setMessages((currentMessages) => {
        const mergedMessages = mergeMessages(currentMessages, nextMessage ? [nextMessage] : []);
        lastCursorTimeRef.current = mergedMessages.reduce((latestCursorTime, message) => {
          const nextCursorTime = message.cursorTime || message.time;
          return nextCursorTime > latestCursorTime ? nextCursorTime : latestCursorTime;
        }, lastCursorTimeRef.current);
        return mergedMessages;
      });
      setComposerText("");
      setUploadProgress(0);
      clearReplyState();
      closeActionSheet();
      closeStickerPicker();
      clearSelectedAttachment();

      if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
        window.ChatCrypto.setStatus(
          sentSecurely
            ? (attachmentToSend ? "پیام و فایل با رمزنگاری سرتاسری ارسال شد." : "پیام با رمزنگاری سرتاسری ارسال شد.")
            : (attachmentToSend ? "فایل با مسیر فعلی PHP ارسال شد." : "پیام با مسیر فعلی PHP ارسال شد."),
          false
        );
      }

      window.setTimeout(() => {
        composerRef.current?.focus();
      }, 0);
    } catch (error) {
      const nextMessage = error instanceof Error ? error.message : "ارسال پیام انجام نشد.";
      setComposerError(nextMessage);
      if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
        window.ChatCrypto.setStatus(nextMessage, true);
      }
    } finally {
      setIsOptimizingImage(false);
      setUploadProgress(0);
      setIsSending(false);
    }
  }

  function handleComposerKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.shiftKey) {
      return;
    }

    event.preventDefault();
    if ((((editingMessageId === "" && !composerText.trim() && !selectedAttachment) || (editingMessageId !== "" && !composerText.trim()))) || isComposerBusy || isLoading || !!errorMessage) {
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
  const isCallActionBusy = isStartingVoiceCall || isStartingVideoCall || isAnsweringCall || isEndingCall;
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

  return (
    <main className="chat-container migrationChatPreviewRoot">
      <ChatPreviewTopBar
        config={config}
        currentCall={currentCall}
        isCallActionBusy={isCallActionBusy}
        isChatActionsOpen={isChatActionsOpen}
        isCallLauncherOpen={isCallLauncherOpen}
        isClearingChat={isClearingChat}
        onStartVoiceCall={() => {
          closeTopBarMenus();
          void startVoiceCall();
        }}
        onStartVideoCall={() => {
          closeTopBarMenus();
          void startVideoCall();
        }}
        onToggleChatActions={toggleChatActions}
        onToggleCallLauncher={toggleCallLauncher}
        onClearChat={() => {
          void handleClearChatForMe();
        }}
        onOpenLegacyChat={() => {
          closeTopBarMenus();
          if (config.legacyChatUrl) {
            window.location.assign(config.legacyChatUrl);
          }
        }}
      />
      <div className="chat-page-toast">
        این نسخه آزمایشی ری‌اکت فعلاً برای پیام‌ها، فایل‌ها، پاسخ، واکنش، ویرایش، حذف، وضعیت خوانده‌شدن و کنترل تماس‌ها از همان مسیر زنده PHP استفاده می‌کند.
      </div>
      {config.threadType === "direct" ? (
        <ChatPreviewCallBanner
          call={currentCall}
          threadTitle={config.threadTitle}
          myEmail={config.myEmail}
          isCallActionBusy={isCallActionBusy}
          isRecordingCallAudio={isRecordingCallAudio}
          isSendingCallAudio={isSendingCallAudio}
          callLiveStatus={callLiveStatus}
          onAnswerCall={answerIncomingCall}
          onDeclineCall={() => {
            void endCurrentCall("call_decline");
          }}
          onEndCall={() => {
            void endCurrentCall("call_end");
          }}
          onToggleTalkCapture={toggleCallTalkCapture}
        />
      ) : null}
      <ChatPreviewVideoStage
        call={currentCall}
        threadTitle={config.threadTitle}
        myEmail={config.myEmail}
        callLiveStatus={callLiveStatus}
        isRecordingCallVideo={isRecordingCallVideo}
        isSendingCallVideo={isSendingCallVideo}
        isCallActionBusy={isCallActionBusy}
        localVideoRef={callLocalVideoRef}
        remoteVideoRef={callRemoteVideoRef}
        onAnswerVideoCall={answerIncomingVideoCall}
        onDeclineCall={() => {
          void endCurrentCall("call_decline");
        }}
        onEndCall={() => {
          void endCurrentCall("call_end");
        }}
        onRemoteEnded={handleRemoteVideoEnded}
        onRemoteError={handleRemoteVideoError}
        onRemotePlaying={handleRemoteVideoPlaying}
      />
      <audio
        ref={callRemoteAudioRef}
        hidden
        preload="none"
        onEnded={handleRemoteAudioEnded}
        onError={handleRemoteAudioError}
      />
      <div className="chat-box migrationChatBox" ref={chatBoxRef}>
        {!isLoading && !errorMessage && hasOlderHistory ? (
          <div className="migrationOlderHistoryBar">
            <button
              type="button"
              className="migrationOlderHistoryButton"
              onClick={() => {
                void handleLoadOlderHistory();
              }}
              disabled={isLoadingOlderHistory}
            >
              {isLoadingOlderHistory ? "در حال بارگذاری پیام‌های قبلی..." : "بارگذاری پیام‌های قبلی"}
            </button>
          </div>
        ) : null}
        {isLoading ? (
          <div className="chat-message-loader" aria-live="polite">
            <div className="app-page-loader-spinner" aria-hidden="true"></div>
            <div className="app-page-loader-text">در حال بارگذاری پیام‌ها...</div>
          </div>
        ) : null}
        {!isLoading && errorMessage ? (
          <div className="migrationChatErrorCard">
            <h2 className="migrationStateTitle">بارگذاری گفتگو انجام نشد</h2>
            <p className="migrationStateCopy">{errorMessage}</p>
          </div>
        ) : null}
        {!isLoading && !errorMessage && messages.length === 0 ? (
          <div className="migrationChatEmptyCard">
            <h2 className="migrationStateTitle">هنوز پیامی وجود ندارد</h2>
            <p className="migrationStateCopy">به محض اینکه مسیر زنده گفتگو پیام برگرداند، پیام‌ها اینجا نمایش داده می‌شوند.</p>
          </div>
        ) : null}
        {!errorMessage ? messages.map((message) => (
          <ChatPreviewMessage
            key={message.id}
            config={config}
            message={message}
            highlightedMessageId={highlightedMessageId}
            onReplyReferenceClick={scrollToMessage}
            replyMessage={message.replyToId ? (messageLookup.get(message.replyToId) || null) : null}
            onOpenActionSheet={openActionSheet}
            onVoicePlay={handleVoicePlay}
          />
        )) : null}
      </div>
      <MessageActionSheet
        message={actionSheetMessage}
        isExpanded={isActionSheetExpanded}
        isOpen={actionSheetMessage !== null}
        isReacting={actionSheetMessage?.id === reactingMessageId}
        isDeleting={actionSheetMessage?.id === deletingMessageId}
        onClose={closeActionSheet}
        onCopy={(message) => {
          void handleCopyMessage(message);
        }}
        onDelete={(message) => {
          closeActionSheet();
          setDeleteConfirmMessage(message);
        }}
        onEdit={handleEditMessage}
        onReact={(message, emoji) => {
          void handleReactMessage(message, emoji);
        }}
        onReply={handleReplyMessage}
        onToggleExpanded={() => {
          setIsActionSheetExpanded((currentValue) => !currentValue);
        }}
      />
      <ConfirmDialog
        approveLabel="حذف"
        cancelLabel="انصراف"
        isOpen={deleteConfirmMessage !== null}
        message="این پیام فقط از گفتگوی شما حذف می‌شود. ادامه می‌دهید؟"
        onApprove={() => {
          if (!deleteConfirmMessage) {
            return;
          }
          void handleDeleteMessage(deleteConfirmMessage);
        }}
        onCancel={() => {
          setDeleteConfirmMessage(null);
        }}
      />
      <form
        className={`chat-form migrationChatForm${(editingMessageId !== "" || replyingToMessage !== null || selectedAttachment !== null || isRecordingVoice) ? " has-composer-overlay" : ""}`}
        onSubmit={handleComposerSubmit}
      >
        <div className="chat-voice-modal" hidden={!isRecordingVoice}>
          <div className="chat-voice-modal-backdrop" />
          <div className="chat-voice-modal-dialog" role="dialog" aria-modal="true" aria-labelledby="migration-voice-modal-title">
            <div className="chat-voice-modal-eyebrow">ضبط پیام صوتی</div>
            <div className="chat-voice-modal-status" id="migration-voice-modal-title">در حال ضبط پیام صوتی...</div>
            <div className="chat-voice-modal-timer">{formatVoiceDuration(recordingDurationMs)}</div>
            <div className="chat-voice-modal-note">
              بعد از پایان ضبط، روی «ارسال» بزنید. اگر منصرف شدید، «لغو» را انتخاب کنید.
            </div>
            <div className="chat-voice-modal-actions">
              <button
                type="button"
                className="chat-voice-modal-button is-cancel"
                onClick={() => {
                  void finishVoiceRecording({ discard: true });
                }}
              >
                لغو
              </button>
              <button
                type="button"
                className="chat-voice-modal-button is-send"
                onClick={() => {
                  void finishVoiceRecording();
                }}
              >
                ارسال
              </button>
            </div>
          </div>
        </div>
        <div
          className={`chat-sticker-backdrop${isStickerPickerOpen ? " is-open" : ""}`}
          hidden={!isStickerPickerOpen}
          onClick={closeStickerPicker}
        />
        <div className={`chat-sticker-picker${isStickerPickerOpen ? " is-open" : ""}`} hidden={!isStickerPickerOpen}>
          <div className="chat-sticker-picker-handle" />
          <div className="chat-sticker-picker-header">
            <span className="chat-sticker-picker-title">ایموجی‌ها</span>
            <button type="button" className="chat-sticker-picker-close" onClick={closeStickerPicker} aria-label="بستن ایموجی‌ها">
              ×
            </button>
          </div>
          <div className="chat-sticker-grid">
            {stickerPack.map((sticker) => (
              <button
                key={`${sticker.emoji}-${sticker.label}`}
                type="button"
                className="chat-sticker-item"
                aria-label={sticker.label}
                title={sticker.label}
                onClick={() => insertStickerAtCursor(sticker.emoji)}
              >
                <span className="chat-sticker-item-glyph" aria-hidden="true">{sticker.emoji}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="chat-edit-bar" hidden={editingMessageId === ""}>
          <span className="chat-edit-label">ویرایش پیام</span>
          <button
            type="button"
            className="chat-edit-cancel"
            onClick={() => {
              clearEditingState();
              setComposerText("");
            }}
            disabled={isComposerBusy}
          >
            لغو
          </button>
        </div>
        <div className="chat-reply-bar" hidden={!replyingToMessage}>
          <div className="chat-reply-meta">
            <span className="chat-reply-label">در حال پاسخ به {replyAuthorLabel(config, replyingToMessage)}</span>
            <span className="chat-reply-text">{buildReplyPreviewText(replyingToMessage)}</span>
          </div>
          <button type="button" className="chat-reply-cancel" onClick={clearReplyState} disabled={isComposerBusy}>لغو</button>
        </div>
        <div className="chat-attachment-preview" hidden={!selectedAttachment}>
          {selectedAttachment && looksLikeImageFile(selectedAttachment) ? (
            <img
              className="chat-attachment-thumb"
              src={selectedAttachmentPreviewUrl()}
              alt=""
            />
          ) : null}
          {selectedAttachment && looksLikeVideoFile(selectedAttachment) ? (
            <video
              className="chat-attachment-thumb chat-attachment-video"
              src={selectedAttachmentPreviewUrl()}
              muted
              playsInline
            />
          ) : null}
          <div className="chat-attachment-meta">
            <span className="chat-attachment-name">
              {selectedAttachment?.name || "فایل انتخاب‌شده"}
            </span>
            <span className="chat-attachment-note">{attachmentLimitNoteText(config)}</span>
          </div>
          <button
            type="button"
            className="chat-attachment-remove"
            onClick={clearSelectedAttachment}
            aria-label="حذف فایل"
            disabled={isComposerBusy}
          >
            ×
          </button>
        </div>
        <div id="chat-bar">
          <input
            ref={attachmentInputRef}
            type="file"
            hidden
            accept={uploadAcceptValue(config)}
            onChange={handleAttachmentChange}
          />
          <button
            type="button"
            id="chat-sticker-button"
            className={`chat-attach-button chat-sticker-button${isStickerPickerOpen ? " is-active" : ""}`}
            aria-label="باز کردن انتخاب‌گر ایموجی"
            title="باز کردن انتخاب‌گر ایموجی"
            onClick={toggleStickerPicker}
            disabled={isComposerBusy || isLoading || !!errorMessage}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 22a10 10 0 1 1 0-20 10 10 0 0 1 0 20Zm-3.25-12a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5Zm6.5 0a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5ZM8.8 14.8a1 1 0 1 0-1.6 1.2A6.16 6.16 0 0 0 12 18.3c1.92 0 3.71-.87 4.8-2.3a1 1 0 1 0-1.6-1.2A4.14 4.14 0 0 1 12 16.3a4.14 4.14 0 0 1-3.2-1.5Z" />
            </svg>
          </button>
          <textarea
            id="msg"
            ref={composerRef}
            placeholder={
              isOptimizingImage
                ? "در حال بهینه‌سازی تصویر..."
                : isVoiceCapturePending
                  ? "در حال آماده‌سازی ضبط صدا..."
                  : isSending
                    ? "در حال ارسال پیام..."
                    : replyingToMessage
                      ? "پاسخ خود را بنویسید..."
                      : editingMessageId !== ""
                        ? "پیام خود را ویرایش کنید..."
                        : "پیام خود را بنویسید..."
            }
            rows={1}
            value={composerText}
            onChange={(event) => setComposerText(event.target.value)}
            onKeyDown={handleComposerKeyDown}
            disabled={isComposerBusy || isLoading || !!errorMessage}
          />
          <button
            type="button"
            id="attach-image-button"
            className="chat-attach-button"
            aria-label="افزودن فایل"
            title={config.uploadLimits.enableVideoUploads ? "افزودن تصویر، ویدیو، فایل صوتی یا PDF" : "افزودن تصویر، فایل صوتی یا PDF"}
            onClick={handleAttachmentButtonClick}
            disabled={editingMessageId !== "" || isComposerBusy || isLoading || !!errorMessage}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M16.5 6.5v8.75a4.25 4.25 0 1 1-8.5 0v-9.5a2.75 2.75 0 1 1 5.5 0v8.5a1.25 1.25 0 1 1-2.5 0V7.5h1.5v6.75a.25.25 0 1 0 .5 0v-8.5a1.25 1.25 0 1 0-2.5 0v9.5a2.75 2.75 0 1 0 5.5 0V6.5h1.5z" />
            </svg>
          </button>
          <button
            type="button"
            id="send-btn"
            className={shouldShowVoiceRecorderTrigger ? "is-mic-mode" : ""}
            aria-label={
              shouldShowVoiceRecorderTrigger
                ? "ضبط پیام صوتی"
                : editingMessageId !== ""
                  ? "ذخیره ویرایش"
                  : "ارسال پیام"
            }
            title={
              shouldShowVoiceRecorderTrigger
                ? "ضبط پیام صوتی"
                : editingMessageId !== ""
                  ? "ذخیره ویرایش"
                  : "ارسال پیام"
            }
            onClick={handlePrimaryComposerAction}
            disabled={(
              !shouldShowVoiceRecorderTrigger &&
              (
                (editingMessageId === "" && !composerText.trim() && !selectedAttachment) ||
                (editingMessageId !== "" && !composerText.trim())
              )
            ) || isComposerBusy || isLoading || !!errorMessage}
          >
            <span className="chat-send-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" />
              </svg>
            </span>
            <span className="chat-mic-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <path d="M12 15.5a3.5 3.5 0 0 0 3.5-3.5V6.5a3.5 3.5 0 1 0-7 0V12a3.5 3.5 0 0 0 3.5 3.5zm6-3.5a1 1 0 1 1 2 0 8 8 0 0 1-7 7.94V22h2a1 1 0 1 1 0 2H9a1 1 0 1 1 0-2h2v-2.06A8 8 0 0 1 4 12a1 1 0 0 1 2 0 6 6 0 1 0 12 0z" />
              </svg>
            </span>
          </button>
        </div>
        {uploadActivityText ? (
          <div className="migrationComposerProgress" aria-live="polite">
            <div className="migrationComposerProgressLabel">{uploadActivityText}</div>
            <div className="migrationComposerProgressTrack" aria-hidden="true">
              <div
                className={`migrationComposerProgressBar${isOptimizingImage ? " is-indeterminate" : ""}`}
                style={isOptimizingImage ? undefined : { width: `${Math.max(4, Math.min(100, uploadProgress || 4))}%` }}
              />
            </div>
          </div>
        ) : null}
        {composerError ? <div className="migrationComposerError">{composerError}</div> : null}
      </form>
    </main>
  );
}
