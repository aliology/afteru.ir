import { useEffect, useRef, useState } from "react";
import type { ChatMessage, PhpCurrentCall, RecentThreadItem } from "@afteru/shared";
import type {
  MigrationRuntimeConfig,
  ReplyTargetMessage
} from "./migrationTypes";
import {
  audioAttachmentTypeLabel,
  buildReplyPreviewText,
  currentCallActionLabel,
  currentCallStatusText,
  formatAttachmentSize,
  formatMessageTime,
  formatVoiceDuration,
  getAvatarEntry,
  getDisplayName,
  isEmojiOnlyMessage,
  quickReactionEmojis,
  replyAuthorLabel,
  resolveChatPreviewUrl,
  stickerPack,
  voiceWaveformHeights
} from "./migrationUiHelpers";

function ThreadBadge({ thread }: { thread: RecentThreadItem }) {
  if (thread.unread > 0) {
    return <span className="unread-badge">{thread.unread}</span>;
  }

  if (thread.hasUnseenReaction) {
    return (
      <span className="reaction-badge" aria-label="واکنش جدید">
        ❤
      </span>
    );
  }

  return null;
}

function RecentThreadCard({ config, thread }: { config: MigrationRuntimeConfig; thread: RecentThreadItem }) {
  const isGroupThread = thread.type === "group";
  const hasUnread = thread.unread > 0;
  const hasReactionOnly = !hasUnread && thread.hasUnseenReaction;

  return (
    <li className="migrationRecentThreadItem">
      <a
        href={resolveChatPreviewUrl(config, thread)}
        className={[
          "start-chat-btn",
          "recent-chat-thread",
          isGroupThread ? "recent-chat-thread-group" : "",
          hasUnread ? "recent-chat-thread-unread" : "",
          hasReactionOnly ? "recent-chat-thread-reacted" : ""
        ]
          .filter(Boolean)
          .join(" ")}
      >
        <span className="recent-chat-thread-content">
          {thread.avatarUrl ? (
            <span className="app-avatar recent-chat-thread-avatar" aria-hidden="true">
              <img src={thread.avatarUrl} alt="" className="app-avatar-image" />
            </span>
          ) : (
            <span className="app-avatar app-avatar-placeholder recent-chat-thread-avatar" aria-hidden="true">
              {thread.avatarInitial || "؟"}
            </span>
          )}
          <span className="recent-chat-thread-label">{thread.label}</span>
        </span>
        {isGroupThread ? <span className="recent-chat-thread-kind">گروه</span> : null}
        <ThreadBadge thread={thread} />
      </a>
    </li>
  );
}

export function RecentThreadsSection({
  config,
  threads,
  isLoading,
  errorMessage
}: {
  config: MigrationRuntimeConfig;
  threads: RecentThreadItem[];
  isLoading: boolean;
  errorMessage: string;
}) {
  if (isLoading) {
    return (
      <section className="migrationThreadsSection">
        <div className="migrationInlineLoader" aria-live="polite">
          <div className="app-page-loader-spinner" aria-hidden="true"></div>
          <div className="app-page-loader-text">در حال بارگذاری گفتگوهای اخیر...</div>
        </div>
      </section>
    );
  }

  if (errorMessage) {
    return (
      <section className="migrationThreadsSection">
        <div className="migrationStateCard migrationStateCardError">
          <h2 className="migrationStateTitle">بارگذاری گفتگوهای اخیر انجام نشد</h2>
          <p className="migrationStateCopy">{errorMessage}</p>
        </div>
      </section>
    );
  }

  if (threads.length === 0) {
    return (
      <section className="migrationThreadsSection">
        <div className="migrationStateCard">
          <h2 className="migrationStateTitle">هنوز گفت‌وگوی اخیری وجود ندارد</h2>
          <p className="migrationStateCopy">به محض اینکه فهرست زنده گفتگوها داده برگرداند، گفتگوهای اخیر اینجا نمایش داده می‌شوند.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="migrationThreadsSection">
      <div className="migrationThreadsHeader">
        <b className="recent-chats">گفتگوهای اخیر شما:</b>
        <p className="migrationThreadsHint">این فهرست مستقیماً از مسیر فعلی PHP خوانده می‌شود.</p>
      </div>
      <ul className="user-list migrationRecentThreadsList">
        {threads.map((thread) => (
          <RecentThreadCard key={thread.threadId} config={config} thread={thread} />
        ))}
      </ul>
    </section>
  );
}

function MessageReactions({ message }: { message: ChatMessage }) {
  if (message.reactions.length === 0) {
    return null;
  }

  return (
    <div className="chat-message-reactions">
      {message.reactions.map((reaction) => (
        <span
          key={`${message.id}-${reaction.emoji}`}
          className={`chat-message-reaction${reaction.reacted ? " is-reacted" : ""}`}
        >
          <span className="chat-message-reaction-emoji">{reaction.emoji}</span>
          {reaction.count > 1 ? (
            <span className="chat-message-reaction-count">{reaction.count}</span>
          ) : null}
        </span>
      ))}
    </div>
  );
}

function isMessageActionExcludedTarget(target: EventTarget | null) {
  if (!(target instanceof Element)) {
    return false;
  }

  return !!target.closest(
    "a, button, input, textarea, select, video, audio, .chat-reply-reference, .chat-video-thumb, .chat-video-thumb-overlay, .chat-video-thumb-play-icon, .chat-message-image-link, .chat-image"
  );
}

function MessageReadReceipt({ seenByPeer }: { seenByPeer: boolean }) {
  return (
    <span className={`chat-message-receipt${seenByPeer ? " is-seen" : ""}`} aria-label={seenByPeer ? "دیده شده" : "ارسال شده"}>
      <svg viewBox="0 0 16 16" aria-hidden="true" className="chat-message-tick tick-primary">
        <path d="M6.2 11.6 2.9 8.3l1-1 2.3 2.3L12 3.8l1 1z" />
      </svg>
      <svg viewBox="0 0 16 16" aria-hidden="true" className="chat-message-tick tick-secondary">
        <path d="M6.2 11.6 2.9 8.3l1-1 2.3 2.3L12 3.8l1 1z" />
      </svg>
    </span>
  );
}

function MessageAttachments({
  message,
  onVoicePlay
}: {
  message: ChatMessage;
  onVoicePlay: (message: ChatMessage) => void;
}) {
  function buildVoiceAriaValueText(progressRatio: number, totalDurationMs: number) {
    const currentDurationMs = Math.round(Math.max(0, Math.min(1, progressRatio)) * totalDurationMs);
    return `${formatVoiceDuration(currentDurationMs)} از ${formatVoiceDuration(totalDurationMs)}`;
  }

  function VoiceMessagePlayer({
    currentMessage
  }: {
    currentMessage: ChatMessage;
  }) {
    const audioRef = useRef<HTMLAudioElement | null>(null);
    const pendingSeekRatioRef = useRef<number | null>(null);
    const isSeekingRef = useRef(false);
    const [progressRatio, setProgressRatio] = useState(0);
    const [displayDurationMs, setDisplayDurationMs] = useState(Math.max(0, currentMessage.voiceDurationMs));
    const [isPlaying, setIsPlaying] = useState(false);
    const [rateIndex, setRateIndex] = useState(0);

    function effectiveDurationMs() {
      const nextDuration = Number(audioRef.current?.duration || 0);
      return Number.isFinite(nextDuration) && nextDuration > 0
        ? Math.round(nextDuration * 1000)
        : Math.max(0, currentMessage.voiceDurationMs);
    }

    function syncFromAudio() {
      if (!audioRef.current || isSeekingRef.current) {
        return;
      }

      const nextDurationMs = effectiveDurationMs();
      const currentTimeMs = Math.max(0, Math.round((audioRef.current.currentTime || 0) * 1000));
      const nextProgressRatio = nextDurationMs > 0 ? Math.max(0, Math.min(1, currentTimeMs / nextDurationMs)) : 0;
      setDisplayDurationMs(currentTimeMs);
      setProgressRatio(nextProgressRatio);
    }

    function applyPendingSeek() {
      if (!audioRef.current || pendingSeekRatioRef.current === null) {
        return;
      }

      const nextDurationSeconds = Number(audioRef.current.duration || 0);
      if (!Number.isFinite(nextDurationSeconds) || nextDurationSeconds <= 0) {
        return;
      }

      audioRef.current.currentTime = pendingSeekRatioRef.current * nextDurationSeconds;
      pendingSeekRatioRef.current = null;
      syncFromAudio();
    }

    function scheduleSeek(nextProgressRatio: number) {
      const normalizedProgressRatio = Math.max(0, Math.min(1, nextProgressRatio));
      pendingSeekRatioRef.current = normalizedProgressRatio;
      setProgressRatio(normalizedProgressRatio);
      setDisplayDurationMs(Math.round(effectiveDurationMs() * normalizedProgressRatio));

      if (!audioRef.current) {
        return;
      }

      const nextDurationSeconds = Number(audioRef.current.duration || 0);
      if (Number.isFinite(nextDurationSeconds) && nextDurationSeconds > 0) {
        applyPendingSeek();
      }
    }

    async function togglePlayback() {
      if (!audioRef.current) {
        return;
      }

      if (audioRef.current.paused) {
        try {
          await audioRef.current.play();
        } catch {
          if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
            window.ChatCrypto.setStatus("پخش پیام صوتی انجام نشد.", true);
          }
        }
        return;
      }

      audioRef.current.pause();
    }

    useEffect(() => {
      if (!audioRef.current) {
        return;
      }

      audioRef.current.playbackRate = [1, 1.5, 2][rateIndex];
    }, [rateIndex]);

    useEffect(() => {
      const audioNode = audioRef.current;
      if (!audioNode) {
        return;
      }

      const handleLoaded = () => {
        applyPendingSeek();
        syncFromAudio();
      };
      const handleTimeUpdate = () => {
        syncFromAudio();
      };
      const handlePlay = () => {
        document.querySelectorAll<HTMLAudioElement>(".chat-voice-audio-element").forEach((otherAudioNode) => {
          if (otherAudioNode !== audioNode) {
            otherAudioNode.pause();
          }
        });
        setIsPlaying(true);
        onVoicePlay(currentMessage);
      };
      const handlePause = () => {
        setIsPlaying(false);
      };
      const handleEnded = () => {
        setIsPlaying(false);
        syncFromAudio();
      };
      const handleError = () => {
        if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
          window.ChatCrypto.setStatus("پخش پیام صوتی انجام نشد.", true);
        }
      };

      audioNode.addEventListener("loadedmetadata", handleLoaded);
      audioNode.addEventListener("canplay", handleLoaded);
      audioNode.addEventListener("timeupdate", handleTimeUpdate);
      audioNode.addEventListener("play", handlePlay);
      audioNode.addEventListener("pause", handlePause);
      audioNode.addEventListener("ended", handleEnded);
      audioNode.addEventListener("error", handleError);

      handleLoaded();

      return () => {
        audioNode.removeEventListener("loadedmetadata", handleLoaded);
        audioNode.removeEventListener("canplay", handleLoaded);
        audioNode.removeEventListener("timeupdate", handleTimeUpdate);
        audioNode.removeEventListener("play", handlePlay);
        audioNode.removeEventListener("pause", handlePause);
        audioNode.removeEventListener("ended", handleEnded);
        audioNode.removeEventListener("error", handleError);
      };
    }, [currentMessage, onVoicePlay]);

    const totalDurationMs = effectiveDurationMs();

    return (
      <div className="chat-voice-card">
        <div className="chat-voice-player">
          <audio
            ref={audioRef}
            className="chat-voice-audio-element"
            preload="metadata"
            playsInline
            src={currentMessage.voiceUrl}
          />
          <div className="chat-voice-controls">
            <button
              type="button"
              className={`chat-voice-play${isPlaying ? " is-playing" : ""}`}
              aria-label={isPlaying ? "توقف پخش" : "پخش پیام صوتی"}
              onClick={() => {
                void togglePlayback();
              }}
            >
              <span className="chat-voice-play-icon chat-voice-play-icon-play" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="currentColor">
                  <path d="M8 5v14l11-7z" />
                </svg>
              </span>
              <span className="chat-voice-play-icon chat-voice-play-icon-pause" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="currentColor">
                  <path d="M6 19h4V5H6zm8-14v14h4V5z" />
                </svg>
              </span>
            </button>
            <div className="chat-voice-timeline">
              <div className="chat-voice-progress">
                <div className="chat-voice-progress-visual" aria-hidden="true">
                  <div className="chat-voice-waveform is-base">
                    {voiceWaveformHeights.map((height, index) => (
                      <span
                        key={`voice-base-${currentMessage.id}-${index}`}
                        className="chat-voice-waveform-bar"
                        style={{ ["--voice-bar-height" as string]: `${height}%` }}
                      />
                    ))}
                  </div>
                  <div className="chat-voice-waveform is-active" style={{ width: `${progressRatio * 100}%` }}>
                    {voiceWaveformHeights.map((height, index) => (
                      <span
                        key={`voice-active-${currentMessage.id}-${index}`}
                        className="chat-voice-waveform-bar"
                        style={{ ["--voice-bar-height" as string]: `${height}%` }}
                      />
                    ))}
                  </div>
                  <span className="chat-voice-progress-handle" style={{ left: `${progressRatio * 100}%` }} />
                </div>
                <input
                  type="range"
                  className="chat-voice-progress-input"
                  min="0"
                  max="1000"
                  step="1"
                  value={Math.round(progressRatio * 1000)}
                  aria-label="محل پخش پیام صوتی"
                  aria-valuetext={buildVoiceAriaValueText(progressRatio, totalDurationMs)}
                  onPointerDown={() => {
                    isSeekingRef.current = true;
                  }}
                  onChange={(event) => {
                    scheduleSeek(Number(event.target.value || 0) / 1000);
                  }}
                  onPointerUp={() => {
                    isSeekingRef.current = false;
                  }}
                  onKeyDown={() => {
                    isSeekingRef.current = true;
                  }}
                  onKeyUp={() => {
                    isSeekingRef.current = false;
                  }}
                  onBlur={() => {
                    isSeekingRef.current = false;
                  }}
                />
              </div>
              <div className="chat-voice-time">
                {formatVoiceDuration(displayDurationMs)} / {formatVoiceDuration(totalDurationMs)}
              </div>
            </div>
            <button
              type="button"
              className="chat-voice-speed"
              aria-label="سرعت پخش"
              onClick={() => {
                setRateIndex((currentRateIndex) => (currentRateIndex + 1) % 3);
              }}
            >
              {String([1, 1.5, 2][rateIndex]).replace(".0", "")}x
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      {message.imageUrl ? (
        <a className="chat-message-image-link" href={message.imageUrl} target="_blank" rel="noreferrer">
          <img className="chat-image" src={message.imageUrl} alt="" />
        </a>
      ) : message.imageExpired ? (
        <div className="chat-image-expired">این تصویر منقضی شده است.</div>
      ) : null}
      {message.videoUrl ? (
        <a className="chat-video-thumb" href={message.videoUrl} target="_blank" rel="noreferrer" aria-label="باز کردن ویدیو">
          <video className="chat-video-thumb-el" preload="metadata" playsInline muted src={message.videoUrl} />
          <span className="chat-video-thumb-overlay" aria-hidden="true">
            <span className="chat-video-thumb-play-icon">
              <svg viewBox="0 0 24 24" fill="#fff" width="26" height="26">
                <path d="M8 5v14l11-7z" />
              </svg>
            </span>
          </span>
        </a>
      ) : message.videoExpired ? (
        <div className="chat-video-expired">این ویدیو منقضی شده است.</div>
      ) : null}
      {message.voiceUrl ? (
        <VoiceMessagePlayer currentMessage={message} />
      ) : message.voiceExpired ? (
        <div className="chat-voice-expired">این پیام صوتی منقضی شده است.</div>
      ) : null}
      {message.audioUrl ? (
        <div className="chat-audio-card">
          <div className="chat-audio-header">
            <span className="chat-pdf-icon" aria-hidden="true">
              {audioAttachmentTypeLabel(message.audioDownloadName, message.audioMime)}
            </span>
            <span className="chat-pdf-info">
              <span className="chat-pdf-name">{message.audioDownloadName || "فایل صوتی"}</span>
              {message.audioSize > 0 ? (
                <span className="chat-pdf-meta">{formatAttachmentSize(message.audioSize)}</span>
              ) : null}
            </span>
          </div>
          <audio className="chat-audio-element" controls preload="none" src={message.audioUrl} />
          {(message.audioDownloadUrl || message.audioUrl) ? (
            <div className="chat-audio-actions">
              <a
                className="chat-audio-download-button"
                href={message.audioDownloadUrl || message.audioUrl}
                target="_blank"
                rel="noreferrer"
                download={message.audioDownloadName || undefined}
              >
                دانلود فایل صوتی
              </a>
            </div>
          ) : null}
        </div>
      ) : message.audioExpired ? (
        <div className="chat-pdf-expired">این فایل صوتی منقضی شده است.</div>
      ) : null}
      {message.pdfUrl ? (
        <a
          className="chat-pdf-card"
          href={message.pdfDownloadUrl || message.pdfUrl}
          target="_blank"
          rel="noreferrer"
          download={message.pdfDownloadName || undefined}
          aria-label={`دانلود PDF: ${message.pdfDownloadName || "فایل PDF"}`}
        >
          <span className="chat-pdf-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="currentColor">
              <path d="M20 2H8a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2zm-8.5 7.5c0 .83-.67 1.5-1.5 1.5H9v2H7.5V7H10c.83 0 1.5.67 1.5 1.5v1zm5 2c0 .83-.67 1.5-1.5 1.5h-2.5V7H15c.83 0 1.5.67 1.5 1.5v3zm4-3H19v1h1.5V11H19v2h-1.5V7h3v1.5zM9 9.5h1v-1H9v1zM4 6H2v14a2 2 0 0 0 2 2h14v-2H4V6zm10 5.5h1v-3h-1v3z" />
            </svg>
          </span>
          <span className="chat-pdf-info">
            <span className="chat-pdf-name">{message.pdfDownloadName || "فایل PDF"}</span>
            {message.pdfSize > 0 ? (
              <span className="chat-pdf-meta">{formatAttachmentSize(message.pdfSize)}</span>
            ) : null}
          </span>
        </a>
      ) : message.pdfExpired ? (
        <div className="chat-pdf-expired">این فایل PDF منقضی شده است.</div>
      ) : null}
    </>
  );
}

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
  onOpenLegacyChat
}: {
  config: MigrationRuntimeConfig;
  currentCall: PhpCurrentCall | null;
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
}) {
  const hasLiveCall = !!currentCall && (currentCall.status === "ringing" || currentCall.status === "active");
  const topBarTitle = config.threadTitle || "گفت‌وگو";
  const topBarStatus = config.threadSubtitle || "گفت‌وگوی زنده";

  return (
    <div className="top-bar chat-top-bar">
      <a href={config.reactRecentPreviewUrl || "home"} className="chat-top-link">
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
                باز کردن نسخه فعلی
              </button>
            ) : null}
          </div>
        </div>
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
    </div>
  );
}

export function ChatPreviewVideoStage({
  call,
  threadTitle,
  myEmail,
  callLiveStatus,
  isRecordingCallVideo,
  isSendingCallVideo,
  isCallActionBusy,
  localVideoRef,
  remoteVideoRef,
  onAnswerVideoCall,
  onDeclineCall,
  onEndCall,
  onRemoteEnded,
  onRemoteError,
  onRemotePlaying
}: {
  call: PhpCurrentCall | null;
  threadTitle: string;
  myEmail: string;
  callLiveStatus: string;
  isRecordingCallVideo: boolean;
  isSendingCallVideo: boolean;
  isCallActionBusy: boolean;
  localVideoRef: { current: HTMLVideoElement | null };
  remoteVideoRef: { current: HTMLVideoElement | null };
  onAnswerVideoCall: () => void;
  onDeclineCall: () => void;
  onEndCall: () => void;
  onRemoteEnded: () => void;
  onRemoteError: () => void;
  onRemotePlaying: () => void;
}) {
  if (!call || call.media_mode !== "video_relay") {
    return null;
  }

  let remotePlaceholder = "در انتظار ویدیوی طرف مقابل...";
  if (call.status === "ringing") {
    remotePlaceholder = "تماس تصویری رله در حال زنگ خوردن است...";
  } else if (call.status === "declined") {
    remotePlaceholder = "تماس تصویری رد شد.";
  } else if (call.status === "ended") {
    remotePlaceholder = call.end_reason === "missed" ? "تماس تصویری از دست رفت." : "تماس تصویری پایان یافت.";
  }

  const isIncoming = call.recipient.trim().toLowerCase() === myEmail.trim().toLowerCase();

  return (
    <div className="chat-video-overlay">
      <div className="chat-video-backdrop" />
      <div className="chat-video-dialog" role="dialog" aria-modal="true" aria-label="تماس تصویری">
        <div className="chat-video-title">تماس تصویری با {threadTitle}</div>
        <div className="chat-video-status">{currentCallStatusText(call, myEmail)}</div>
        <div className="chat-video-note">{callLiveStatus || currentCallActionLabel(call, myEmail)}</div>
        <div className="chat-video-stage">
          <video
            ref={remoteVideoRef}
            className="chat-video-remote"
            playsInline
            preload="none"
            onEnded={onRemoteEnded}
            onError={onRemoteError}
            onPlaying={onRemotePlaying}
          />
          <canvas className="chat-video-remote-freeze" hidden aria-hidden="true" />
          <div className="chat-video-remote-placeholder" hidden={call.status === "active" && !callLiveStatus}>
            {callLiveStatus || remotePlaceholder}
          </div>
          <video ref={localVideoRef} className="chat-video-local" playsInline muted autoPlay />
        </div>
        <div className="chat-video-actions">
          {call.status === "ringing" && isIncoming ? (
            <button type="button" className="chat-call-action is-answer" onClick={onAnswerVideoCall} disabled={isCallActionBusy}>
              پاسخ
            </button>
          ) : null}
          {call.status === "ringing" && isIncoming ? (
            <button type="button" className="chat-call-action is-decline" onClick={onDeclineCall} disabled={isCallActionBusy}>
              رد تماس
            </button>
          ) : null}
          {call.status === "ringing" && !isIncoming ? (
            <button type="button" className="chat-call-action is-hangup" onClick={onEndCall} disabled={isCallActionBusy}>
              لغو
            </button>
          ) : null}
          {call.status === "active" ? (
            <button type="button" className="chat-call-action is-hangup" onClick={onEndCall} disabled={isCallActionBusy}>
              {isRecordingCallVideo ? "در حال ضبط دوربین..." : isSendingCallVideo ? "در حال ارسال..." : "قطع تماس"}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function ChatPreviewCallBanner({
  call,
  threadTitle,
  myEmail,
  isCallActionBusy,
  isRecordingCallAudio,
  isSendingCallAudio,
  callLiveStatus,
  onAnswerCall,
  onDeclineCall,
  onEndCall,
  onToggleTalkCapture
}: {
  call: PhpCurrentCall | null;
  threadTitle: string;
  myEmail: string;
  isCallActionBusy: boolean;
  isRecordingCallAudio: boolean;
  isSendingCallAudio: boolean;
  callLiveStatus: string;
  onAnswerCall: () => void;
  onDeclineCall: () => void;
  onEndCall: () => void;
  onToggleTalkCapture: () => void;
}) {
  if (!call || call.media_mode !== "voice_relay") {
    return null;
  }

  const isIncoming = call.recipient.trim().toLowerCase() === myEmail.trim().toLowerCase();
  const isVoiceRelayCall = call.media_mode === "voice_relay";
  const isActiveVoiceCall = call.status === "active" && isVoiceRelayCall;

  return (
    <div className="chat-call-overlay">
      <div className="chat-call-backdrop" />
      <div className="chat-call-dialog" role="dialog" aria-modal="true" aria-label="تماس صوتی">
        <div className="chat-call-eyebrow">تماس واکی تاکی</div>
        <h2 className="chat-call-title">{threadTitle}</h2>
        <div className="chat-call-status">{currentCallStatusText(call, myEmail)}</div>
        <div className="chat-call-note">{callLiveStatus || currentCallActionLabel(call, myEmail)}</div>
        <div className="chat-call-live" hidden={!isActiveVoiceCall}>
          <button
            type="button"
            className={`chat-call-ptt-button${isRecordingCallAudio ? " is-recording" : ""}`}
            onClick={onToggleTalkCapture}
            disabled={isCallActionBusy}
          >
            {isRecordingCallAudio ? "برای توقف صحبت لمس کنید" : "برای شروع صحبت لمس کنید"}
          </button>
          <div className="chat-call-live-status">
            {isRecordingCallAudio ? "در حال صحبت..." : isSendingCallAudio ? "در حال ارسال صدای شما..." : "در انتظار صدای مخاطب..."}
          </div>
        </div>
        <div className="chat-call-actions">
          {call.status === "ringing" && isIncoming && isVoiceRelayCall ? (
            <button type="button" className="chat-call-action is-answer" onClick={onAnswerCall} disabled={isCallActionBusy}>
              پاسخ
            </button>
          ) : null}
          {call.status === "ringing" && isIncoming && isVoiceRelayCall ? (
            <button type="button" className="chat-call-action is-decline" onClick={onDeclineCall} disabled={isCallActionBusy}>
              رد تماس
            </button>
          ) : null}
          {call.status === "ringing" && !isIncoming ? (
            <button type="button" className="chat-call-action is-hangup" onClick={onEndCall} disabled={isCallActionBusy}>
              لغو
            </button>
          ) : null}
          {call.status === "active" ? (
            <button type="button" className="chat-call-action is-hangup" onClick={onEndCall} disabled={isCallActionBusy}>
              پایان تماس
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function ChatPreviewMessage({
  config,
  message,
  highlightedMessageId,
  onReplyReferenceClick,
  replyMessage,
  onOpenActionSheet,
  onVoicePlay
}: {
  config: MigrationRuntimeConfig;
  message: ChatMessage;
  highlightedMessageId: string;
  onReplyReferenceClick: (messageId: string) => void;
  replyMessage: ReplyTargetMessage | null;
  onOpenActionSheet: (message: ChatMessage) => void;
  onVoicePlay: (message: ChatMessage) => void;
}) {
  const isMine = message.from.trim().toLowerCase() === config.myEmail.trim().toLowerCase();
  const authorLabel = getDisplayName(config, message.from);
  const authorAvatar = getAvatarEntry(config, message.from);
  const hasVisualMedia = !!(message.imageUrl || message.videoUrl);
  const hasAnyAttachment = !!(message.imageUrl || message.videoUrl || message.voiceUrl || message.audioUrl || message.pdfUrl);
  const isMediaOnly = !message.text && !message.replyToId && hasAnyAttachment;
  const isHighlighted = highlightedMessageId !== "" && highlightedMessageId === message.id;

  return (
    <div className={`chat-message ${isMine ? "mine" : "theirs"}${isHighlighted ? " is-highlighted" : ""}`} data-message-id={message.id}>
      {config.threadType === "group" && !isMine ? (
        <span className="app-avatar chat-message-avatar" aria-hidden="true">
          {authorAvatar.url ? (
            <img src={authorAvatar.url} alt="" className="app-avatar-image" />
          ) : (
            <span className="chat-message-avatar-placeholder">{authorAvatar.initial}</span>
          )}
        </span>
      ) : null}
      <div
        className={`chat-bubble${hasVisualMedia ? " has-visual-media" : ""}${isMediaOnly ? " is-media-only" : ""}`}
        onClick={(event) => {
          if (window.getSelection && String(window.getSelection() || "").trim() !== "") {
            return;
          }
          if (isMessageActionExcludedTarget(event.target)) {
            return;
          }
          onOpenActionSheet(message);
        }}
        onContextMenu={(event) => {
          if (isMessageActionExcludedTarget(event.target)) {
            return;
          }
          event.preventDefault();
          onOpenActionSheet(message);
        }}
      >
        {config.threadType === "group" && !isMine ? <div className="chat-message-label">{authorLabel}</div> : null}
        {message.replyToId ? (
          <button
            type="button"
            className={`chat-reply-reference${replyMessage ? "" : " is-missing"}`}
            onClick={() => onReplyReferenceClick(message.replyToId)}
          >
            <span className="chat-reply-reference-author">{replyAuthorLabel(config, replyMessage)}</span>
            <span className="chat-reply-reference-text">{buildReplyPreviewText(replyMessage)}</span>
          </button>
        ) : null}
        {message.text ? (
          <div className={`chat-message-text${isEmojiOnlyMessage(message.text) ? " is-emoji-only" : ""}`}>{message.text}</div>
        ) : null}
        <MessageAttachments message={message} onVoicePlay={onVoicePlay} />
        <div className="chat-message-meta">
          <MessageReactions message={message} />
          <span className="chat-message-time">{formatMessageTime(message.time)}</span>
          {isMine ? <MessageReadReceipt seenByPeer={message.seenByPeer} /> : null}
        </div>
      </div>
    </div>
  );
}

export function MessageActionSheet({
  message,
  isExpanded,
  isOpen,
  isReacting,
  isDeleting,
  onClose,
  onCopy,
  onDelete,
  onEdit,
  onReact,
  onReply,
  onToggleExpanded
}: {
  message: ChatMessage | null;
  isExpanded: boolean;
  isOpen: boolean;
  isReacting: boolean;
  isDeleting: boolean;
  onClose: () => void;
  onCopy: (message: ChatMessage) => void;
  onDelete: (message: ChatMessage) => void;
  onEdit: (message: ChatMessage) => void;
  onReact: (message: ChatMessage, emoji: string) => void;
  onReply: (message: ChatMessage) => void;
  onToggleExpanded: () => void;
}) {
  const shownEmojiSet = new Set<string>();

  return (
    <div
      className={`chat-action-sheet-overlay${isOpen ? " is-open" : ""}`}
      hidden={!isOpen}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="chat-action-sheet">
        {message ? (
          <>
            <div className="chat-action-sheet-reactions">
              {quickReactionEmojis.map((emoji) => (
                <button
                  key={`${message.id}-quick-${emoji}`}
                  type="button"
                  className={`chat-action-sheet-reaction-button${message.ownReaction === emoji ? " is-active" : ""}`}
                  aria-label={`واکنش ${emoji}`}
                  disabled={isReacting}
                  onClick={() => onReact(message, emoji)}
                >
                  {emoji}
                </button>
              ))}
              <button
                type="button"
                className={`chat-action-sheet-reaction-button is-expand${isExpanded ? " is-active" : ""}`}
                aria-label={isExpanded ? "بستن فهرست ایموجی‌ها" : "نمایش ایموجی‌های بیشتر"}
                onClick={onToggleExpanded}
              >
                <span aria-hidden="true">{isExpanded ? "×" : "+"}</span>
              </button>
            </div>
            <div className="chat-action-sheet-reaction-grid" hidden={!isExpanded}>
              {stickerPack.map((sticker) => {
                if (shownEmojiSet.has(sticker.emoji)) {
                  return null;
                }
                shownEmojiSet.add(sticker.emoji);

                return (
                  <button
                    key={`${message.id}-grid-${sticker.emoji}`}
                    type="button"
                    className={`chat-action-sheet-reaction-button${message.ownReaction === sticker.emoji ? " is-active" : ""}`}
                    aria-label={`واکنش ${sticker.label}`}
                    disabled={isReacting}
                    onClick={() => onReact(message, sticker.emoji)}
                  >
                    {sticker.emoji}
                  </button>
                );
              })}
            </div>
            <button type="button" className="chat-action-sheet-item" onClick={() => onReply(message)}>
              پاسخ
            </button>
            <button type="button" className="chat-action-sheet-item" hidden={!message.canEdit} onClick={() => onEdit(message)}>
              ویرایش پیام
            </button>
            <button type="button" className="chat-action-sheet-item" hidden={!message.canDelete} disabled={isDeleting} onClick={() => onDelete(message)}>
              {isDeleting ? "در حال حذف..." : "حذف از گفتگوی من"}
            </button>
            <button type="button" className="chat-action-sheet-item" hidden={message.text.trim() === ""} onClick={() => onCopy(message)}>
              کپی پیام
            </button>
          </>
        ) : null}
        <button type="button" className="chat-action-sheet-item is-cancel" onClick={onClose}>
          انصراف
        </button>
      </div>
    </div>
  );
}

export function ConfirmDialog({
  approveLabel,
  cancelLabel,
  isOpen,
  message,
  onApprove,
  onCancel
}: {
  approveLabel: string;
  cancelLabel: string;
  isOpen: boolean;
  message: string;
  onApprove: () => void;
  onCancel: () => void;
}) {
  return (
    <div
      className="chat-confirm-overlay"
      hidden={!isOpen}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onCancel();
        }
      }}
    >
      <div className="chat-confirm-dialog">
        <div className="chat-confirm-message">{message}</div>
        <div className="chat-confirm-actions">
          <button type="button" className="chat-confirm-button chat-confirm-cancel" onClick={onCancel}>
            {cancelLabel}
          </button>
          <button type="button" className="chat-confirm-button chat-confirm-approve" onClick={onApprove}>
            {approveLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
