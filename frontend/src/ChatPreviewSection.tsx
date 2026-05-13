import { useState } from "react";
import { ChatPreviewComposer } from "./chatPreview/ChatPreviewComposer";
import { ChatPreviewCallBanner } from "./chatPreview/ChatPreviewCallBanner";
import { ChatPreviewMessageFeed } from "./chatPreview/ChatPreviewMessageFeed";
import { ChatPreviewTopBar } from "./chatPreview/ChatPreviewTopBar";
import { ChatPreviewVideoStage } from "./chatPreview/ChatPreviewVideoStage";
import { GroupInfoPanel } from "./chatPreview/GroupInfoPanel";
import { MessageActionSheet } from "./chatPreview/MessageActionSheet";
import { ConfirmDialog } from "./preview/ConfirmDialog";
import { SiteNotice } from "./preview/SiteNotice";
import { useChatPreviewScreen } from "./chatPreview/useChatPreviewScreen";
import type { MigrationRuntimeConfig } from "./migrationTypes";

export function ChatPreviewSection({ config }: { config: MigrationRuntimeConfig }) {
  const [isGroupInfoOpen, setIsGroupInfoOpen] = useState(false);
  const {
    call,
    composer,
    isCallActionBusy,
    thread
  } = useChatPreviewScreen(config);
  const backendNotice = config.backendKind === "api"
    ? "این نسخه آزمایشی ری‌اکت اکنون پیام‌ها، فایل‌ها، پاسخ، واکنش، ویرایش، حذف، وضعیت خوانده‌شدن، خواندن رسانه و تماس‌های رله صوتی/تصویری را از مسیر Node بررسی می‌کند."
    : "این نسخه آزمایشی ری‌اکت فعلاً برای پیام‌ها، فایل‌ها، پاسخ، واکنش، ویرایش، حذف، وضعیت خوانده‌شدن و کنترل تماس‌ها از همان مسیر زنده PHP استفاده می‌کند.";

  return (
    <main className="chat-container migrationChatPreviewRoot">
      <ChatPreviewTopBar
        config={config}
        currentCall={call.currentCall}
        isCallActionBusy={isCallActionBusy}
        isChatActionsOpen={thread.isChatActionsOpen}
        isCallLauncherOpen={thread.isCallLauncherOpen}
        isClearingChat={thread.isClearingChat}
        onStartVoiceCall={() => {
          thread.closeTopBarMenus();
          void call.startVoiceCall();
        }}
        onStartVideoCall={() => {
          thread.closeTopBarMenus();
          void call.startVideoCall();
        }}
        onToggleChatActions={thread.toggleChatActions}
        onToggleCallLauncher={thread.toggleCallLauncher}
        onClearChat={() => {
          void thread.handleClearChatForMe();
        }}
        onOpenLegacyChat={() => {
          thread.closeTopBarMenus();
          if (config.legacyChatUrl) {
            window.location.assign(config.legacyChatUrl);
          }
        }}
        onOpenGroupInfo={() => setIsGroupInfoOpen(true)}
      />
      <GroupInfoPanel
        config={config}
        isOpen={isGroupInfoOpen}
        onClose={() => setIsGroupInfoOpen(false)}
      />
      <div className="chat-page-toast">{backendNotice}</div>
      <SiteNotice notice={config.siteNotice} />
      {config.threadType === "direct" ? (
        <ChatPreviewCallBanner
          call={call.currentCall}
          backendKind={config.backendKind}
          threadTitle={config.threadTitle}
          myEmail={config.myEmail}
          isCallActionBusy={isCallActionBusy}
          isRecordingCallAudio={call.isRecordingCallAudio}
          isSendingCallAudio={call.isSendingCallAudio}
          callLiveStatus={call.callLiveStatus}
          onAnswerCall={call.answerIncomingCall}
          onDeclineCall={() => {
            void call.endCurrentCall("call_decline");
          }}
          onEndCall={() => {
            void call.endCurrentCall("call_end");
          }}
          onToggleTalkCapture={call.toggleCallTalkCapture}
        />
      ) : null}
      <ChatPreviewVideoStage
        call={call.currentCall}
        backendKind={config.backendKind}
        threadTitle={config.threadTitle}
        myEmail={config.myEmail}
        callLiveStatus={call.callLiveStatus}
        isRecordingCallVideo={call.isRecordingCallVideo}
        isSendingCallVideo={call.isSendingCallVideo}
        isCallActionBusy={isCallActionBusy}
        localVideoRef={call.callLocalVideoRef}
        remoteVideoRef={call.callRemoteVideoRef}
        onAnswerVideoCall={call.answerIncomingVideoCall}
        onDeclineCall={() => {
          void call.endCurrentCall("call_decline");
        }}
        onEndCall={() => {
          void call.endCurrentCall("call_end");
        }}
        onRemoteEnded={call.handleRemoteVideoEnded}
        onRemoteError={call.handleRemoteVideoError}
        onRemotePlaying={call.handleRemoteVideoPlaying}
      />
      <audio
        ref={call.callRemoteAudioRef}
        hidden
        preload="none"
        onEnded={call.handleRemoteAudioEnded}
        onError={call.handleRemoteAudioError}
      />
      <ChatPreviewMessageFeed
        chatBoxRef={thread.chatBoxRef}
        config={config}
        errorMessage={thread.errorMessage}
        hasOlderHistory={thread.hasOlderHistory}
        highlightedMessageId={thread.highlightedMessageId}
        isLoading={thread.isLoading}
        isLoadingOlderHistory={thread.isLoadingOlderHistory}
        messageLookup={thread.messageLookup}
        messages={thread.messages}
        onLoadOlderHistory={() => {
          void thread.handleLoadOlderHistory();
        }}
        onOpenActionSheet={thread.openActionSheet}
        onReplyReferenceClick={thread.scrollToMessage}
        onVoicePlay={thread.handleVoicePlay}
      />
      <MessageActionSheet
        message={thread.actionSheetMessage}
        isExpanded={thread.isActionSheetExpanded}
        isOpen={thread.actionSheetMessage !== null}
        isReacting={thread.actionSheetMessage?.id === thread.reactingMessageId}
        isDeleting={thread.actionSheetMessage?.id === thread.deletingMessageId}
        onClose={thread.closeActionSheet}
        onCopy={(message) => {
          void thread.handleCopyMessage(message);
        }}
        onDelete={(message) => {
          thread.closeActionSheet();
          thread.setDeleteConfirmMessage(message);
        }}
        onEdit={thread.handleEditMessage}
        onReact={(message, emoji) => {
          void thread.handleReactMessage(message, emoji);
        }}
        onReply={thread.handleReplyMessage}
        onToggleExpanded={() => {
          thread.setIsActionSheetExpanded((currentValue) => !currentValue);
        }}
      />
      <ConfirmDialog
        approveLabel="حذف"
        cancelLabel="انصراف"
        isOpen={thread.deleteConfirmMessage !== null}
        message="این پیام فقط از گفتگوی شما حذف می‌شود. ادامه می‌دهید؟"
        onApprove={() => {
          if (!thread.deleteConfirmMessage) {
            return;
          }
          void thread.handleDeleteMessage(thread.deleteConfirmMessage);
        }}
        onCancel={() => {
          thread.setDeleteConfirmMessage(null);
        }}
      />
      <ChatPreviewComposer
        composer={composer}
        config={config}
        editingMessageId={thread.editingMessageId}
        errorMessage={thread.errorMessage}
        isLoading={thread.isLoading}
        onCancelEdit={() => {
          thread.clearEditingState();
          composer.setComposerText("");
        }}
        onCancelReply={thread.clearReplyState}
        replyingToMessage={thread.replyingToMessage}
      />
    </main>
  );
}
