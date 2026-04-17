import { useEffect, useMemo, useRef, useState } from "react";
import type { ChatMessage, PhpCurrentCall } from "@afteru/shared";
import {
  clearPhpChatForMe,
  deletePhpMessageForMe,
  fetchPhpChatMessages,
  markPhpVoicePlayed,
  setPhpMessageReaction
} from "../lib/phpApiClient";
import {
  buildReplyTargetMessage
} from "../migrationUiHelpers";
import {
  buildChatFetchUrl,
  buildChatSendUrl
} from "../migrationConfig";
import {
  decryptChatRows,
  mergeMessages
} from "../migrationRuntime";
import type {
  MigrationRuntimeConfig,
  ReplyTargetMessage
} from "../migrationTypes";

interface UseChatThreadParams {
  clearComposerError: () => void;
  clearSelectedAttachment: () => void;
  closeStickerPicker: () => void;
  config: MigrationRuntimeConfig;
  focusComposer: () => void;
  setComposerText: (value: string) => void;
  setCurrentCall: (call: PhpCurrentCall | null) => void;
}

export function useChatThread({
  clearComposerError,
  clearSelectedAttachment,
  closeStickerPicker,
  config,
  focusComposer,
  setComposerText,
  setCurrentCall
}: UseChatThreadParams) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [errorMessage, setErrorMessage] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingOlderHistory, setIsLoadingOlderHistory] = useState(false);
  const [hasOlderHistory, setHasOlderHistory] = useState(false);
  const [highlightedMessageId, setHighlightedMessageId] = useState("");
  const [editingMessageId, setEditingMessageId] = useState("");
  const [replyingToMessage, setReplyingToMessage] = useState<ReplyTargetMessage | null>(null);
  const [actionSheetMessage, setActionSheetMessage] = useState<ChatMessage | null>(null);
  const [isActionSheetExpanded, setIsActionSheetExpanded] = useState(false);
  const [deleteConfirmMessage, setDeleteConfirmMessage] = useState<ChatMessage | null>(null);
  const [reactingMessageId, setReactingMessageId] = useState("");
  const [deletingMessageId, setDeletingMessageId] = useState("");
  const [isChatActionsOpen, setIsChatActionsOpen] = useState(false);
  const [isCallLauncherOpen, setIsCallLauncherOpen] = useState(false);
  const [isClearingChat, setIsClearingChat] = useState(false);

  const chatBoxRef = useRef<HTMLDivElement | null>(null);
  const lastCursorTimeRef = useRef(0);
  const highlightedMessageTimerRef = useRef(0);
  const markedVoicePlaybackIdsRef = useRef(new Set<string>());
  const olderHistoryScrollRestoreRef = useRef<{ previousScrollHeight: number; previousScrollTop: number } | null>(null);
  const shouldScrollToBottomRef = useRef(true);

  function setCryptoStatus(message: string, isError = false) {
    if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
      window.ChatCrypto.setStatus(message, isError);
    }
  }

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
        setCryptoStatus(nextMessage, true);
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
  }, [config, setCurrentCall]);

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
      window.clearTimeout(highlightedMessageTimerRef.current);
    };
  }, []);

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

  function closeTopBarMenus() {
    setIsChatActionsOpen(false);
    setIsCallLauncherOpen(false);
  }

  function openActionSheet(message: ChatMessage) {
    closeTopBarMenus();
    closeStickerPicker();
    setActionSheetMessage(message);
    setIsActionSheetExpanded(false);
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
    clearComposerError();
    setCryptoStatus("پاسخ آماده ارسال است.", false);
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
    setCryptoStatus("پیام برای ویرایش آماده است.", false);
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
      setCryptoStatus("پیام کپی شد.", false);
    } catch {
      setCryptoStatus("کپی پیام انجام نشد.", true);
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
      setCryptoStatus(nextMessage, true);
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
      setCryptoStatus(nextMessage, true);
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
      setCryptoStatus(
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
      setCryptoStatus("گفت‌وگو برای این حساب پاک شد.", false);
    } catch (error) {
      const nextMessage = error instanceof Error ? error.message : "پاک‌سازی گفتگو انجام نشد.";
      setCryptoStatus(nextMessage, true);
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
      setCryptoStatus(nextMessage, true);
    } finally {
      setIsLoadingOlderHistory(false);
    }
  }

  const messageLookup = useMemo(
    () => new Map(messages.map((message) => [message.id, buildReplyTargetMessage(message)])),
    [messages]
  );

  return {
    actionSheetMessage,
    chatBoxRef,
    clearEditingState,
    clearReplyState,
    closeActionSheet,
    closeTopBarMenus,
    deleteConfirmMessage,
    deletingMessageId,
    editingMessageId,
    errorMessage,
    handleClearChatForMe,
    handleCopyMessage,
    handleDeleteMessage,
    handleEditMessage,
    handleLoadOlderHistory,
    handleReactMessage,
    handleReplyMessage,
    handleVoicePlay,
    hasOlderHistory,
    highlightedMessageId,
    isActionSheetExpanded,
    isCallLauncherOpen,
    isChatActionsOpen,
    isClearingChat,
    isLoading,
    isLoadingOlderHistory,
    messageLookup,
    messages,
    openActionSheet,
    reactingMessageId,
    replyingToMessage,
    scrollToMessage,
    setDeleteConfirmMessage,
    setIsActionSheetExpanded,
    setMessages,
    shouldScrollToBottomRef,
    lastCursorTimeRef,
    toggleCallLauncher,
    toggleChatActions
  };
}
