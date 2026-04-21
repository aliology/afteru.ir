import { useChatComposer } from "./useChatComposer";
import { useCallRelay } from "./useCallRelay";
import { useChatThread } from "./useChatThread";
import type { ChatPreviewScreenController } from "./chatPreviewControllerTypes";
import type { MigrationRuntimeConfig } from "../migrationTypes";

export function useChatPreviewScreen(config: MigrationRuntimeConfig): ChatPreviewScreenController {
  const call = useCallRelay(config);

  function clearComposerError() {
    composer.clearComposerError();
  }

  function clearSelectedAttachment() {
    composer.clearSelectedAttachment();
  }

  function closeStickerPicker() {
    composer.closeStickerPicker();
  }

  function focusComposer() {
    composer.focusComposer();
  }

  function setComposerText(nextValue: string) {
    composer.setComposerText(nextValue);
  }

  const thread = useChatThread({
    clearComposerError,
    clearSelectedAttachment,
    closeStickerPicker,
    config,
    focusComposer,
    setComposerText,
    setCurrentCall: call.setCurrentCall
  });

  const composer = useChatComposer({
    clearEditingState: thread.clearEditingState,
    clearReplyState: thread.clearReplyState,
    closeActionSheet: thread.closeActionSheet,
    config,
    editingMessageId: thread.editingMessageId,
    errorMessage: thread.errorMessage,
    isLoading: thread.isLoading,
    lastCursorTimeRef: thread.lastCursorTimeRef,
    replyingToMessage: thread.replyingToMessage,
    setMessages: thread.setMessages,
    shouldScrollToBottomRef: thread.shouldScrollToBottomRef
  });

  const isCallActionBusy =
    call.isStartingVoiceCall ||
    call.isStartingVideoCall ||
    call.isAnsweringCall ||
    call.isEndingCall;

  return {
    call,
    composer,
    isCallActionBusy,
    thread
  };
}
