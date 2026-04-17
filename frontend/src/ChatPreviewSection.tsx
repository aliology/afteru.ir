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
  formatVoiceDuration,
  replyAuthorLabel,
  stickerPack
} from "./migrationUiHelpers";
import {
  attachmentLimitNoteText,
  looksLikeImageFile,
  looksLikeVideoFile,
  uploadAcceptValue
} from "./migrationRuntime";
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
        className={`chat-form migrationChatForm${(editingMessageId !== "" || replyingToMessage !== null || composer.selectedAttachment !== null || composer.isRecordingVoice) ? " has-composer-overlay" : ""}`}
        onSubmit={composer.handleComposerSubmit}
      >
        <div className="chat-voice-modal" hidden={!composer.isRecordingVoice}>
          <div className="chat-voice-modal-backdrop" />
          <div className="chat-voice-modal-dialog" role="dialog" aria-modal="true" aria-labelledby="migration-voice-modal-title">
            <div className="chat-voice-modal-eyebrow">ضبط پیام صوتی</div>
            <div className="chat-voice-modal-status" id="migration-voice-modal-title">در حال ضبط پیام صوتی...</div>
            <div className="chat-voice-modal-timer">{formatVoiceDuration(composer.recordingDurationMs)}</div>
            <div className="chat-voice-modal-note">
              بعد از پایان ضبط، روی «ارسال» بزنید. اگر منصرف شدید، «لغو» را انتخاب کنید.
            </div>
            <div className="chat-voice-modal-actions">
              <button
                type="button"
                className="chat-voice-modal-button is-cancel"
                onClick={() => {
                  void composer.finishVoiceRecording({ discard: true });
                }}
              >
                لغو
              </button>
              <button
                type="button"
                className="chat-voice-modal-button is-send"
                onClick={() => {
                  void composer.finishVoiceRecording();
                }}
              >
                ارسال
              </button>
            </div>
          </div>
        </div>
        <div
          className={`chat-sticker-backdrop${composer.isStickerPickerOpen ? " is-open" : ""}`}
          hidden={!composer.isStickerPickerOpen}
          onClick={closeStickerPicker}
        />
        <div className={`chat-sticker-picker${composer.isStickerPickerOpen ? " is-open" : ""}`} hidden={!composer.isStickerPickerOpen}>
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
                onClick={() => composer.insertStickerAtCursor(sticker.emoji)}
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
            disabled={composer.isComposerBusy}
          >
            لغو
          </button>
        </div>
        <div className="chat-reply-bar" hidden={!replyingToMessage}>
          <div className="chat-reply-meta">
            <span className="chat-reply-label">در حال پاسخ به {replyAuthorLabel(config, replyingToMessage)}</span>
            <span className="chat-reply-text">{buildReplyPreviewText(replyingToMessage)}</span>
          </div>
          <button type="button" className="chat-reply-cancel" onClick={clearReplyState} disabled={composer.isComposerBusy}>لغو</button>
        </div>
        <div className="chat-attachment-preview" hidden={!composer.selectedAttachment}>
          {composer.selectedAttachment && looksLikeImageFile(composer.selectedAttachment) ? (
            <img
              className="chat-attachment-thumb"
              src={composer.selectedAttachmentPreviewUrl()}
              alt=""
            />
          ) : null}
          {composer.selectedAttachment && looksLikeVideoFile(composer.selectedAttachment) ? (
            <video
              className="chat-attachment-thumb chat-attachment-video"
              src={composer.selectedAttachmentPreviewUrl()}
              muted
              playsInline
            />
          ) : null}
          <div className="chat-attachment-meta">
            <span className="chat-attachment-name">
              {composer.selectedAttachment?.name || "فایل انتخاب‌شده"}
            </span>
            <span className="chat-attachment-note">{attachmentLimitNoteText(config)}</span>
          </div>
          <button
            type="button"
            className="chat-attachment-remove"
            onClick={clearSelectedAttachment}
            aria-label="حذف فایل"
            disabled={composer.isComposerBusy}
          >
            ×
          </button>
        </div>
        <div id="chat-bar">
          <input
            ref={composer.attachmentInputRef}
            type="file"
            hidden
            accept={uploadAcceptValue(config)}
            onChange={composer.handleAttachmentChange}
          />
          <button
            type="button"
            id="chat-sticker-button"
            className={`chat-attach-button chat-sticker-button${composer.isStickerPickerOpen ? " is-active" : ""}`}
            aria-label="باز کردن انتخاب‌گر ایموجی"
            title="باز کردن انتخاب‌گر ایموجی"
            onClick={composer.toggleStickerPicker}
            disabled={composer.isComposerBusy || isLoading || !!errorMessage}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 22a10 10 0 1 1 0-20 10 10 0 0 1 0 20Zm-3.25-12a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5Zm6.5 0a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5ZM8.8 14.8a1 1 0 1 0-1.6 1.2A6.16 6.16 0 0 0 12 18.3c1.92 0 3.71-.87 4.8-2.3a1 1 0 1 0-1.6-1.2A4.14 4.14 0 0 1 12 16.3a4.14 4.14 0 0 1-3.2-1.5Z" />
            </svg>
          </button>
          <textarea
            id="msg"
            ref={composer.composerRef}
            placeholder={
              composer.isOptimizingImage
                ? "در حال بهینه‌سازی تصویر..."
                : composer.isVoiceCapturePending
                  ? "در حال آماده‌سازی ضبط صدا..."
                  : composer.isSending
                    ? "در حال ارسال پیام..."
                    : replyingToMessage
                      ? "پاسخ خود را بنویسید..."
                      : editingMessageId !== ""
                        ? "پیام خود را ویرایش کنید..."
                        : "پیام خود را بنویسید..."
            }
            rows={1}
            value={composer.composerText}
            onChange={(event) => composer.setComposerText(event.target.value)}
            onKeyDown={composer.handleComposerKeyDown}
            disabled={composer.isComposerBusy || isLoading || !!errorMessage}
          />
          <button
            type="button"
            id="attach-image-button"
            className="chat-attach-button"
            aria-label="افزودن فایل"
            title={config.uploadLimits.enableVideoUploads ? "افزودن تصویر، ویدیو، فایل صوتی یا PDF" : "افزودن تصویر، فایل صوتی یا PDF"}
            onClick={composer.handleAttachmentButtonClick}
            disabled={editingMessageId !== "" || composer.isComposerBusy || isLoading || !!errorMessage}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M16.5 6.5v8.75a4.25 4.25 0 1 1-8.5 0v-9.5a2.75 2.75 0 1 1 5.5 0v8.5a1.25 1.25 0 1 1-2.5 0V7.5h1.5v6.75a.25.25 0 1 0 .5 0v-8.5a1.25 1.25 0 1 0-2.5 0v9.5a2.75 2.75 0 1 0 5.5 0V6.5h1.5z" />
            </svg>
          </button>
          <button
            type="button"
            id="send-btn"
            className={composer.shouldShowVoiceRecorderTrigger ? "is-mic-mode" : ""}
            aria-label={
              composer.shouldShowVoiceRecorderTrigger
                ? "ضبط پیام صوتی"
                : editingMessageId !== ""
                  ? "ذخیره ویرایش"
                  : "ارسال پیام"
            }
            title={
              composer.shouldShowVoiceRecorderTrigger
                ? "ضبط پیام صوتی"
                : editingMessageId !== ""
                  ? "ذخیره ویرایش"
                  : "ارسال پیام"
            }
            onClick={composer.handlePrimaryComposerAction}
            disabled={(
              !composer.shouldShowVoiceRecorderTrigger &&
              (
                (editingMessageId === "" && !composer.composerText.trim() && !composer.selectedAttachment) ||
                (editingMessageId !== "" && !composer.composerText.trim())
              )
            ) || composer.isComposerBusy || isLoading || !!errorMessage}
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
        {composer.uploadActivityText ? (
          <div className="migrationComposerProgress" aria-live="polite">
            <div className="migrationComposerProgressLabel">{composer.uploadActivityText}</div>
            <div className="migrationComposerProgressTrack" aria-hidden="true">
              <div
                className={`migrationComposerProgressBar${composer.isOptimizingImage ? " is-indeterminate" : ""}`}
                style={composer.isOptimizingImage ? undefined : { width: `${Math.max(4, Math.min(100, composer.uploadProgress || 4))}%` }}
              />
            </div>
          </div>
        ) : null}
        {composer.composerError ? <div className="migrationComposerError">{composer.composerError}</div> : null}
      </form>
    </main>
  );
}
