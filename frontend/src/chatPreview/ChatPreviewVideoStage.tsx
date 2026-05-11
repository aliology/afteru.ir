import type { MigrationCurrentCall } from "@afteru/shared";
import type { MigrationBackendKind } from "../migrationTypes";
import {
  currentCallActionLabel,
  currentCallStatusText
} from "../migrationUiHelpers";

export function ChatPreviewVideoStage({
  call,
  backendKind,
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
  call: MigrationCurrentCall | null;
  backendKind: MigrationBackendKind;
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
  if (!call || call.mediaMode !== "video_relay") {
    return null;
  }

  let remotePlaceholder = "در انتظار ویدیوی طرف مقابل...";
  if (call.status === "ringing") {
    remotePlaceholder = "تماس تصویری رله در حال زنگ خوردن است...";
  } else if (call.status === "declined") {
    remotePlaceholder = "تماس تصویری رد شد.";
  } else if (call.status === "ended") {
    remotePlaceholder = call.endReason === "missed" ? "تماس تصویری از دست رفت." : "تماس تصویری پایان یافت.";
  }

  const isIncoming = call.recipient.trim().toLowerCase() === myEmail.trim().toLowerCase();

  return (
    <div className="chat-video-overlay">
      <div className="chat-video-backdrop" />
      <div className="chat-video-dialog" role="dialog" aria-modal="true" aria-label="تماس تصویری">
        <div className="chat-video-title">تماس تصویری با {threadTitle}</div>
        <div className="chat-video-status">{currentCallStatusText(call, myEmail)}</div>
        <div className="chat-video-note">{callLiveStatus || currentCallActionLabel(call, myEmail, backendKind)}</div>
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
