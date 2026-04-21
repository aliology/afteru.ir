import { useEffect, useRef, useState } from "react";
import type { MutableRefObject } from "react";
import type { ChatMessage } from "@afteru/shared";
import type { ChatThreadChromeController } from "./chatPreviewControllerTypes";

interface UseChatThreadChromeParams {
  chatBoxRef: MutableRefObject<HTMLDivElement | null>;
  closeStickerPicker: () => void;
}

export function useChatThreadChrome({
  chatBoxRef,
  closeStickerPicker
}: UseChatThreadChromeParams): ChatThreadChromeController {
  const [highlightedMessageId, setHighlightedMessageId] = useState("");
  const [actionSheetMessage, setActionSheetMessage] = useState<ChatMessage | null>(null);
  const [isActionSheetExpanded, setIsActionSheetExpanded] = useState(false);
  const [deleteConfirmMessage, setDeleteConfirmMessage] = useState<ChatMessage | null>(null);
  const [reactingMessageId, setReactingMessageId] = useState("");
  const [deletingMessageId, setDeletingMessageId] = useState("");
  const [isChatActionsOpen, setIsChatActionsOpen] = useState(false);
  const [isCallLauncherOpen, setIsCallLauncherOpen] = useState(false);
  const [isClearingChat, setIsClearingChat] = useState(false);

  const highlightedMessageTimerRef = useRef(0);

  useEffect(() => {
    return () => {
      window.clearTimeout(highlightedMessageTimerRef.current);
    };
  }, []);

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

  return {
    actionSheetMessage,
    closeActionSheet,
    closeTopBarMenus,
    deleteConfirmMessage,
    deletingMessageId,
    highlightedMessageId,
    isActionSheetExpanded,
    isCallLauncherOpen,
    isChatActionsOpen,
    isClearingChat,
    openActionSheet,
    reactingMessageId,
    scrollToMessage,
    setDeleteConfirmMessage,
    setDeletingMessageId,
    setIsActionSheetExpanded,
    setIsClearingChat,
    setReactingMessageId,
    toggleCallLauncher,
    toggleChatActions
  };
}
