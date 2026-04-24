import type { MigrationCurrentCall } from "@afteru/shared";
import { useChatThreadActions } from "./useChatThreadActions";
import { useChatThreadChrome } from "./useChatThreadChrome";
import { useChatThreadFeed } from "./useChatThreadFeed";
import type { ChatThreadController } from "./chatPreviewControllerTypes";
import type { MigrationRuntimeConfig } from "../migrationTypes";

interface UseChatThreadParams {
  clearComposerError: () => void;
  clearSelectedAttachment: () => void;
  closeStickerPicker: () => void;
  config: MigrationRuntimeConfig;
  focusComposer: () => void;
  setComposerText: (value: string) => void;
  setCurrentCall: (call: MigrationCurrentCall | null) => void;
}

export function useChatThread({
  clearComposerError,
  clearSelectedAttachment,
  closeStickerPicker,
  config,
  focusComposer,
  setComposerText,
  setCurrentCall
}: UseChatThreadParams): ChatThreadController {
  const feed = useChatThreadFeed({
    config,
    setCurrentCall
  });

  const chrome = useChatThreadChrome({
    chatBoxRef: feed.chatBoxRef,
    closeStickerPicker
  });

  const actions = useChatThreadActions({
    clearComposerError,
    clearSelectedAttachment,
    closeActionSheet: chrome.closeActionSheet,
    closeStickerPicker,
    closeTopBarMenus: chrome.closeTopBarMenus,
    config,
    deletingMessageId: chrome.deletingMessageId,
    focusComposer,
    isClearingChat: chrome.isClearingChat,
    reactingMessageId: chrome.reactingMessageId,
    setComposerText,
    setDeleteConfirmMessage: chrome.setDeleteConfirmMessage,
    setDeletingMessageId: chrome.setDeletingMessageId,
    setHasOlderHistory: feed.setHasOlderHistory,
    setIsClearingChat: chrome.setIsClearingChat,
    setMessages: feed.setMessages,
    setReactingMessageId: chrome.setReactingMessageId,
    shouldScrollToBottomRef: feed.shouldScrollToBottomRef
  });

  return {
    actionSheetMessage: chrome.actionSheetMessage,
    chatBoxRef: feed.chatBoxRef,
    clearEditingState: actions.clearEditingState,
    clearReplyState: actions.clearReplyState,
    closeActionSheet: chrome.closeActionSheet,
    closeTopBarMenus: chrome.closeTopBarMenus,
    deleteConfirmMessage: chrome.deleteConfirmMessage,
    deletingMessageId: chrome.deletingMessageId,
    editingMessageId: actions.editingMessageId,
    errorMessage: feed.errorMessage,
    handleClearChatForMe: actions.handleClearChatForMe,
    handleCopyMessage: actions.handleCopyMessage,
    handleDeleteMessage: actions.handleDeleteMessage,
    handleEditMessage: actions.handleEditMessage,
    handleLoadOlderHistory: feed.handleLoadOlderHistory,
    handleReactMessage: actions.handleReactMessage,
    handleReplyMessage: actions.handleReplyMessage,
    handleVoicePlay: actions.handleVoicePlay,
    hasOlderHistory: feed.hasOlderHistory,
    highlightedMessageId: chrome.highlightedMessageId,
    isActionSheetExpanded: chrome.isActionSheetExpanded,
    isCallLauncherOpen: chrome.isCallLauncherOpen,
    isChatActionsOpen: chrome.isChatActionsOpen,
    isClearingChat: chrome.isClearingChat,
    isLoading: feed.isLoading,
    isLoadingOlderHistory: feed.isLoadingOlderHistory,
    lastCursorTimeRef: feed.lastCursorTimeRef,
    messageLookup: feed.messageLookup,
    messages: feed.messages,
    openActionSheet: chrome.openActionSheet,
    reactingMessageId: chrome.reactingMessageId,
    replyingToMessage: actions.replyingToMessage,
    scrollToMessage: chrome.scrollToMessage,
    setDeleteConfirmMessage: chrome.setDeleteConfirmMessage,
    setIsActionSheetExpanded: chrome.setIsActionSheetExpanded,
    setMessages: feed.setMessages,
    shouldScrollToBottomRef: feed.shouldScrollToBottomRef,
    toggleCallLauncher: chrome.toggleCallLauncher,
    toggleChatActions: chrome.toggleChatActions
  };
}
