import type { MigrationCurrentCall } from "@afteru/shared";
import type { MigrationBackendKind } from "../migrationTypes";
import {
  currentCallActionLabel,
  currentCallStatusText
} from "../migrationUiHelpers";

export function ChatPreviewCallBanner({
  call,
  backendKind,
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
  call: MigrationCurrentCall | null;
  backendKind: MigrationBackendKind;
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
  if (!call || call.mediaMode !== "voice_relay") {
    return null;
  }

  const isIncoming = call.recipient.trim().toLowerCase() === myEmail.trim().toLowerCase();
  const isVoiceRelayCall = call.mediaMode === "voice_relay";
  const isActiveVoiceCall = call.status === "active" && isVoiceRelayCall;

  return (
    <div className="chat-call-overlay">
      <div className="chat-call-backdrop" />
      <div className="chat-call-dialog" role="dialog" aria-modal="true" aria-label="تماس صوتی">
        <div className="chat-call-eyebrow">تماس واکی تاکی</div>
        <h2 className="chat-call-title">{threadTitle}</h2>
        <div className="chat-call-status">{currentCallStatusText(call, myEmail)}</div>
        <div className="chat-call-note">{callLiveStatus || currentCallActionLabel(call, myEmail, backendKind)}</div>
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
