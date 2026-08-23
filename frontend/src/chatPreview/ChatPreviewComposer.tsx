import type {
  ChangeEvent,
  FormEvent,
  KeyboardEvent,
  MutableRefObject
} from "react";
import {
  buildReplyPreviewText,
  formatVoiceDuration,
  replyAuthorLabel,
  stickerPack
} from "../migrationUiHelpers";
import {
  attachmentLimitNoteText,
  looksLikeImageFile,
  looksLikeVideoFile,
  uploadAcceptValue
} from "../migrationRuntime";
import type { ChatComposerController } from "./chatComposerTypes";
import type {
  MigrationRuntimeConfig,
  ReplyTargetMessage
} from "../migrationTypes";

interface ChatPreviewComposerProps {
  composer: ChatComposerController;
  config: MigrationRuntimeConfig;
  editingMessageId: string;
  isLoading: boolean;
  onCancelEdit: () => void;
  onCancelReply: () => void;
  replyingToMessage: ReplyTargetMessage | null;
}

export function ChatPreviewComposer({
  composer,
  config,
  editingMessageId,
  isLoading,
  onCancelEdit,
  onCancelReply,
  replyingToMessage
}: ChatPreviewComposerProps) {
  return (
    <form
      className={`chat-form migrationChatForm${(editingMessageId !== "" || replyingToMessage !== null || composer.selectedAttachment !== null || composer.isRecordingVoice || composer.isAutoSendingVoice) ? " has-composer-overlay" : ""}`}
      onSubmit={composer.handleComposerSubmit}
    >
      <div
        className={`chat-voice-modal migrationVoiceModal${composer.isRecordingVoice || composer.isAutoSendingVoice ? " is-open" : ""}`}
        hidden={!composer.isRecordingVoice && !composer.isAutoSendingVoice}
      >
        <div className="chat-voice-modal-backdrop migrationVoiceModalBackdrop" />
        <div className="chat-voice-modal-dialog migrationVoiceModalDialog" role="dialog" aria-modal="true" aria-labelledby="migration-voice-modal-title">
          <div className="chat-voice-modal-eyebrow migrationVoiceModalEyebrow">ضبط پیام صوتی</div>
          <div className="chat-voice-modal-status migrationVoiceModalStatus" id="migration-voice-modal-title">
            {composer.isAutoSendingVoice ? "زمان ضبط به پایان رسید. پیام در حال ارسال است..." : "در حال ضبط پیام صوتی..."}
          </div>
          <div className="chat-voice-modal-timer migrationVoiceModalTimer">{formatVoiceDuration(composer.recordingDurationMs)}</div>
          <div className="chat-voice-modal-note migrationVoiceModalNote">
            {composer.isAutoSendingVoice
              ? "ضبط به سقف زمانی رسید و پیام صوتی به‌صورت خودکار در حال ارسال است."
              : "بعد از پایان ضبط، روی «ارسال» بزنید. اگر منصرف شدید، «لغو» را انتخاب کنید."}
          </div>
          <div className="chat-voice-modal-actions migrationVoiceModalActions" hidden={composer.isAutoSendingVoice}>
            <button
              type="button"
              className="chat-voice-modal-button migrationVoiceModalButton is-cancel"
              onClick={() => {
                void composer.finishVoiceRecording({ discard: true });
              }}
            >
              لغو
            </button>
            <button
              type="button"
              className="chat-voice-modal-button migrationVoiceModalButton is-send"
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
        className={`chat-sticker-backdrop migrationStickerBackdrop${composer.isStickerPickerOpen ? " is-open" : ""}`}
        hidden={!composer.isStickerPickerOpen}
        onClick={composer.closeStickerPicker}
      />
      <div className={`chat-sticker-picker migrationStickerPicker${composer.isStickerPickerOpen ? " is-open" : ""}`} hidden={!composer.isStickerPickerOpen}>
        <div className="chat-sticker-picker-handle migrationStickerPickerHandle" />
        <div className="chat-sticker-picker-header migrationStickerPickerHeader">
          <span className="chat-sticker-picker-title migrationStickerPickerTitle">ایموجی‌ها</span>
          <button type="button" className="chat-sticker-picker-close migrationStickerPickerClose" onClick={composer.closeStickerPicker} aria-label="بستن ایموجی‌ها">
            ×
          </button>
        </div>
        <div className="chat-sticker-grid migrationStickerGrid">
          {stickerPack.map((sticker) => (
            <button
              key={`${sticker.emoji}-${sticker.label}`}
              type="button"
              className="chat-sticker-item migrationStickerItem"
              aria-label={sticker.label}
              title={sticker.label}
              onClick={() => composer.insertStickerAtCursor(sticker.emoji)}
            >
              <span className="chat-sticker-item-glyph migrationStickerGlyph" aria-hidden="true">{sticker.emoji}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="chat-edit-bar migrationComposerOverlay" hidden={editingMessageId === ""}>
        <span className="chat-edit-label">ویرایش پیام</span>
        <button
          type="button"
          className="chat-edit-cancel"
          onClick={onCancelEdit}
          disabled={composer.isComposerBusy}
        >
          لغو
        </button>
      </div>
      <div className="chat-reply-bar migrationComposerOverlay" hidden={!replyingToMessage}>
        <div className="chat-reply-meta">
          <span className="chat-reply-label">در حال پاسخ به {replyAuthorLabel(config, replyingToMessage)}</span>
          <span className="chat-reply-text">{buildReplyPreviewText(replyingToMessage)}</span>
        </div>
        <button type="button" className="chat-reply-cancel" onClick={onCancelReply} disabled={composer.isComposerBusy}>لغو</button>
      </div>
      <div className="chat-attachment-preview migrationComposerOverlay" hidden={!composer.selectedAttachment}>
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
          onClick={composer.clearSelectedAttachment}
          aria-label="حذف فایل"
          disabled={composer.isComposerBusy}
        >
          ×
        </button>
      </div>
      <div id="chat-bar" className="migrationChatComposer">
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
          className={`chat-attach-button chat-sticker-button migrationComposerButton${composer.isStickerPickerOpen ? " is-active" : ""}`}
          aria-label="باز کردن انتخاب‌گر ایموجی"
          title="باز کردن انتخاب‌گر ایموجی"
          onClick={composer.toggleStickerPicker}
          disabled={composer.isComposerBusy || isLoading}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 22a10 10 0 1 1 0-20 10 10 0 0 1 0 20Zm-3.25-12a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5Zm6.5 0a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5ZM8.8 14.8a1 1 0 1 0-1.6 1.2A6.16 6.16 0 0 0 12 18.3c1.92 0 3.71-.87 4.8-2.3a1 1 0 1 0-1.6-1.2A4.14 4.14 0 0 1 12 16.3a4.14 4.14 0 0 1-3.2-1.5Z" />
          </svg>
        </button>
        <textarea
          id="msg"
          className="migrationComposerInput"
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
          disabled={composer.isComposerBusy || isLoading}
        />
        <button
          type="button"
          id="attach-image-button"
          className="chat-attach-button migrationComposerButton"
          aria-label="افزودن فایل"
          title={config.uploadLimits.enableVideoUploads ? "افزودن تصویر، ویدیو، فایل صوتی یا PDF" : "افزودن تصویر، فایل صوتی یا PDF"}
          onClick={composer.handleAttachmentButtonClick}
          disabled={editingMessageId !== "" || composer.isComposerBusy || isLoading}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M16.5 6.5v8.75a4.25 4.25 0 1 1-8.5 0v-9.5a2.75 2.75 0 1 1 5.5 0v8.5a1.25 1.25 0 1 1-2.5 0V7.5h1.5v6.75a.25.25 0 1 0 .5 0v-8.5a1.25 1.25 0 1 0-2.5 0v9.5a2.75 2.75 0 1 0 5.5 0V6.5h1.5z" />
          </svg>
        </button>
        <button
          type="button"
          id="send-btn"
          className={`migrationComposerSendButton${composer.shouldShowVoiceRecorderTrigger ? " is-mic-mode" : ""}`}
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
          ) || composer.isComposerBusy || isLoading}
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
  );
}
