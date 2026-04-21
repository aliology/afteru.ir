import { useEffect, useMemo, useRef, useState } from "react";
import type { ChatMessage, PhpCurrentCall } from "@afteru/shared";
import { migrationChatApi } from "../lib/migrationGateway";
import { buildReplyTargetMessage } from "../migrationUiHelpers";
import { buildChatFetchUrl } from "../migrationConfig";
import { decryptChatRows, mergeMessages } from "../migrationRuntime";
import {
  ensurePreviewChatCryptoReady,
  setPreviewCryptoStatus
} from "../preview/chatCrypto";
import type { MigrationRuntimeConfig, ReplyTargetMessage } from "../migrationTypes";
import type { ChatThreadFeedController } from "./chatPreviewControllerTypes";

interface UseChatThreadFeedParams {
  config: MigrationRuntimeConfig;
  setCurrentCall: (call: PhpCurrentCall | null) => void;
}

function applyPeerReadState(
  messages: ChatMessage[],
  config: MigrationRuntimeConfig,
  peerLastRead: number | null
) {
  if (config.threadType !== "direct" || peerLastRead === null) {
    return messages;
  }

  return messages.map((message) => (
    message.from.trim().toLowerCase() === config.myEmail.trim().toLowerCase()
      ? {
          ...message,
          seenByPeer: message.time > 0 && message.time <= peerLastRead
        }
      : message
  ));
}

export function useChatThreadFeed({
  config,
  setCurrentCall
}: UseChatThreadFeedParams): ChatThreadFeedController {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [errorMessage, setErrorMessage] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingOlderHistory, setIsLoadingOlderHistory] = useState(false);
  const [hasOlderHistory, setHasOlderHistory] = useState(false);

  const chatBoxRef = useRef<HTMLDivElement | null>(null);
  const lastCursorTimeRef = useRef(0);
  const olderHistoryScrollRestoreRef = useRef<{ previousScrollHeight: number; previousScrollTop: number } | null>(null);
  const shouldScrollToBottomRef = useRef(true);

  useEffect(() => {
    let isDisposed = false;
    let pollTimer = 0;

    async function loadMessages(isInitialLoad: boolean) {
      try {
        if (isInitialLoad) {
          await ensurePreviewChatCryptoReady();
        }

        const payload = await migrationChatApi.fetchChatMessages(buildChatFetchUrl(config, isInitialLoad ? 0 : lastCursorTimeRef.current), {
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
          return applyPeerReadState(mergedMessages, config, payload.peerLastRead);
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
        setPreviewCryptoStatus(nextMessage, true);
      } finally {
        if (!isDisposed) {
          pollTimer = window.setTimeout(() => {
            void loadMessages(false);
          }, config.pollIntervalMs);
        }
      }
    }

    void loadMessages(true);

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
      const payload = await migrationChatApi.fetchChatMessages(buildChatFetchUrl(config, 0, oldestLoadedCursorTime, 100), {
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
      setMessages((currentMessages) => (
        applyPeerReadState(mergeMessages(currentMessages, olderMessages), config, payload.peerLastRead)
      ));
      setHasOlderHistory(payload.hasOlder);
      if (config.threadType === "direct" && payload.currentCall !== undefined) {
        setCurrentCall(payload.currentCall);
      }
    } catch (error) {
      const nextMessage = error instanceof Error ? error.message : "بارگذاری پیام‌های قبلی انجام نشد.";
      setPreviewCryptoStatus(nextMessage, true);
    } finally {
      setIsLoadingOlderHistory(false);
    }
  }

  const messageLookup = useMemo(
    () => new Map<string, ReplyTargetMessage>(messages.map((message) => [message.id, buildReplyTargetMessage(message)])),
    [messages]
  );

  return {
    chatBoxRef,
    errorMessage,
    handleLoadOlderHistory,
    hasOlderHistory,
    isLoading,
    isLoadingOlderHistory,
    lastCursorTimeRef,
    messageLookup,
    messages,
    setHasOlderHistory,
    setMessages,
    shouldScrollToBottomRef
  };
}
