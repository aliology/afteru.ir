import { useEffect, useRef, useState } from "react";
import type { ChatMessage } from "@afteru/shared";
import type {
  MigrationRuntimeConfig,
  ReplyTargetMessage
} from "../migrationTypes";
import {
  audioAttachmentTypeLabel,
  buildReplyPreviewText,
  formatAttachmentSize,
  formatMessageTime,
  formatVoiceDuration,
  getAvatarEntry,
  getDisplayName,
  isEmojiOnlyMessage,
  replyAuthorLabel,
  voiceWaveformHeights
} from "../migrationUiHelpers";
import { setPreviewCryptoStatus } from "../preview/chatCrypto";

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
    const voiceRetryCounterRef = useRef(0);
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
      ensureVoiceLoaded(false);

      const nextDurationSeconds = Number(audioRef.current.duration || 0);
      if (Number.isFinite(nextDurationSeconds) && nextDurationSeconds > 0) {
        applyPendingSeek();
      }
    }

    function voicePlaybackUrl(forceFresh: boolean) {
      if (!forceFresh) {
        return currentMessage.voiceUrl;
      }

      voiceRetryCounterRef.current += 1;
      const separator = currentMessage.voiceUrl.includes("?") ? "&" : "?";
      return `${currentMessage.voiceUrl}${separator}play_retry=${encodeURIComponent(`${Date.now()}_${voiceRetryCounterRef.current}`)}`;
    }

    function ensureVoiceLoaded(forceFresh: boolean) {
      const audioNode = audioRef.current;
      if (!audioNode) {
        return;
      }

      const nextUrl = voicePlaybackUrl(forceFresh);
      if (forceFresh) {
        audioNode.pause();
        audioNode.removeAttribute("src");
        audioNode.load();
      }
      if (audioNode.getAttribute("src") !== nextUrl) {
        audioNode.src = nextUrl;
        audioNode.preload = "auto";
        audioNode.load();
      }
    }

    async function togglePlayback() {
      if (!audioRef.current) {
        return;
      }

      if (audioRef.current.paused) {
        try {
          ensureVoiceLoaded(false);
          await audioRef.current.play();
        } catch {
          try {
            ensureVoiceLoaded(true);
            await audioRef.current.play();
          } catch {
            setPreviewCryptoStatus("پخش پیام صوتی انجام نشد.", true);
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
        setPreviewCryptoStatus("پخش پیام صوتی انجام نشد.", true);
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
            preload="none"
            playsInline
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
