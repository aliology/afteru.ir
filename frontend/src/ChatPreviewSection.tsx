import {
  ChatPreviewCallBanner,
  ChatPreviewTopBar,
  ChatPreviewVideoStage,
  ConfirmDialog,
  MessageActionSheet
} from "./migrationUiComponents";
import { ChatPreviewComposer } from "./chatPreview/ChatPreviewComposer";
import { ChatPreviewMessageFeed } from "./chatPreview/ChatPreviewMessageFeed";
import { useChatComposer } from "./chatPreview/useChatComposer";
import { useCallRelay } from "./chatPreview/useCallRelay";
import { useChatThread } from "./chatPreview/useChatThread";
import type { MigrationRuntimeConfig } from "./migrationTypes";

export function ChatPreviewSection({ config }: { config: MigrationRuntimeConfig }) {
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

  const {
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
    lastCursorTimeRef,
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
    toggleCallLauncher,
    toggleChatActions
  } = useChatThread({
    clearComposerError,
    clearSelectedAttachment,
    closeStickerPicker,
    config,
    focusComposer,
    setComposerText,
    setCurrentCall
  });
  const composer = useChatComposer({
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
  });
  const isCallActionBusy = isStartingVoiceCall || isStartingVideoCall || isAnsweringCall || isEndingCall;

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
      <ChatPreviewMessageFeed
        chatBoxRef={chatBoxRef}
        config={config}
        errorMessage={errorMessage}
        hasOlderHistory={hasOlderHistory}
        highlightedMessageId={highlightedMessageId}
        isLoading={isLoading}
        isLoadingOlderHistory={isLoadingOlderHistory}
        messageLookup={messageLookup}
        messages={messages}
        onLoadOlderHistory={() => {
          void handleLoadOlderHistory();
        }}
        onOpenActionSheet={openActionSheet}
        onReplyReferenceClick={scrollToMessage}
        onVoicePlay={handleVoicePlay}
      />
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
      <ChatPreviewComposer
        composer={composer}
        config={config}
        editingMessageId={editingMessageId}
        errorMessage={errorMessage}
        isLoading={isLoading}
        onCancelEdit={() => {
          clearEditingState();
          setComposerText("");
        }}
        onCancelReply={clearReplyState}
        replyingToMessage={replyingToMessage}
      />
    </main>
  );
}
