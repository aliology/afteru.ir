import type { MigrationCurrentCall } from "@afteru/shared";
import type { MigrationRuntimeConfig } from "../migrationTypes";
import { SiteNotice } from "../preview/SiteNotice";

export function ChatPreviewTopBar({
  config,
  currentCall,
  isCallActionBusy,
  isChatActionsOpen,
  isCallLauncherOpen,
  isClearingChat,
  onStartVoiceCall,
  onStartVideoCall,
  onToggleChatActions,
  onToggleCallLauncher,
  onClearChat,
  onOpenLegacyChat,
  onOpenGroupInfo
}: {
  config: MigrationRuntimeConfig;
  currentCall: MigrationCurrentCall | null;
  isCallActionBusy: boolean;
  isChatActionsOpen: boolean;
  isCallLauncherOpen: boolean;
  isClearingChat: boolean;
  onStartVoiceCall: () => void;
  onStartVideoCall: () => void;
  onToggleChatActions: () => void;
  onToggleCallLauncher: () => void;
  onClearChat: () => void;
  onOpenLegacyChat: () => void;
  onOpenGroupInfo: () => void;
}) {
  const hasLiveCall = !!currentCall && (currentCall.status === "ringing" || currentCall.status === "active");
  const topBarTitle = config.threadTitle || "گفت‌وگو";
  const topBarStatus = config.threadSubtitle || "گفت‌وگوی زنده";

  return (
    <div className="top-bar chat-top-bar">
      <a href={config.reactRecentPreviewUrl || "/home"} className="chat-top-link">
        &#8592; بازگشت به لیست گفتگوها
      </a>
      {config.threadType === "direct" ? (
        <div className="chat-call-launcher">
          <button
            type="button"
            className="chat-call-button"
            aria-label="گزینه‌های تماس"
            title="گزینه‌های تماس"
            onClick={onToggleCallLauncher}
            disabled={isCallActionBusy}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6.6 10.8a15.5 15.5 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.24c1.08.36 2.24.54 3.4.54a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1C10.73 21 3 13.27 3 3.8a1 1 0 0 1 1-1H7.5a1 1 0 0 1 1 1c0 1.16.18 2.32.54 3.4a1 1 0 0 1-.24 1z" />
            </svg>
          </button>
          <div className={`chat-call-panel${isCallLauncherOpen ? " is-open" : ""}`} hidden={!isCallLauncherOpen}>
            <button
              type="button"
              className="chat-call-panel-item"
              onClick={onStartVoiceCall}
              disabled={isCallActionBusy || hasLiveCall}
            >
              <span className="chat-call-panel-item-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24">
                  <path d="M6.6 10.8a15.5 15.5 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.24c1.08.36 2.24.54 3.4.54a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1C10.73 21 3 13.27 3 3.8a1 1 0 0 1 1-1H7.5a1 1 0 0 1 1 1c0 1.16.18 2.32.54 3.4a1 1 0 0 1-.24 1z" />
                </svg>
              </span>
              <span>تماس صوتی</span>
            </button>
            <button
              type="button"
              className="chat-call-panel-item"
              onClick={onStartVideoCall}
              disabled={isCallActionBusy || hasLiveCall}
            >
              <span className="chat-call-panel-item-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24">
                  <path d="M15 10.5V7.75A2.75 2.75 0 0 0 12.25 5h-6.5A2.75 2.75 0 0 0 3 7.75v8.5A2.75 2.75 0 0 0 5.75 19h6.5A2.75 2.75 0 0 0 15 16.25V13.5l4.2 3a1.1 1.1 0 0 0 1.73-.9V8.4a1.1 1.1 0 0 0-1.73-.9z" />
                </svg>
              </span>
              <span>تماس تصویری</span>
            </button>
          </div>
        </div>
      ) : null}
      {config.threadType === "direct" ? (
        <div className="chat-header-menu">
          <button
            type="button"
            className="chat-header-menu-toggle"
            aria-label="منوی گفتگو"
            onClick={onToggleChatActions}
          >
            ⋮
          </button>
          <div className={`chat-header-menu-panel${isChatActionsOpen ? " is-open" : ""}`} hidden={!isChatActionsOpen}>
            <button type="button" className="chat-header-menu-item" onClick={onClearChat} disabled={isClearingChat}>
              {isClearingChat ? "در حال پاک‌سازی..." : "پاک کردن گفتگو برای من"}
            </button>
            {config.legacyChatUrl ? (
              <button type="button" className="chat-header-menu-item" onClick={onOpenLegacyChat}>
                باز کردن نسخه قدیمی
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
      {config.threadType === "group" ? (
        <button
          type="button"
          className="group-info-trigger"
          aria-label="اطلاعات گروه"
          title="اطلاعات گروه"
          onClick={onOpenGroupInfo}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58c.18-.14.23-.41.12-.61l-1.92-3.32c-.12-.22-.37-.29-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54c-.04-.24-.24-.41-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58c-.18.14-.23.41-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z" />
          </svg>
        </button>
      ) : null}
      <span className={`chat-top-avatar${config.threadType === "group" ? " chat-top-avatar-static" : ""}`} aria-hidden="true">
        {config.threadAvatarUrl ? (
          <span className="app-avatar">
            <img src={config.threadAvatarUrl} alt="" className="app-avatar-image" />
          </span>
        ) : (
          <span className="app-avatar app-avatar-placeholder">{config.threadAvatarInitial || "؟"}</span>
        )}
      </span>
      {config.threadType === "direct" ? (
        <button type="button" className="chat-top-title chat-top-title-button">
          {topBarTitle}
        </button>
      ) : (
        <span className="chat-top-title">{topBarTitle}</span>
      )}
      <span className="chat-top-status" id="crypto-status">
        {topBarStatus}
      </span>
      <SiteNotice notice={config.siteNotice} />
    </div>
  );
}
