import type { RecentIncomingCallController } from "./recentHomeTypes";

export function RecentIncomingCallOverlay({
  controller
}: {
  controller: RecentIncomingCallController;
}) {
  if (!controller.incomingCall) {
    return null;
  }

  const peerLabel = controller.incomingCall.peer_name || controller.incomingCall.peer_email || "مخاطب";

  return (
    <div className="chat-call-overlay">
      <div className="chat-call-backdrop" />
      <div className="chat-call-dialog" role="dialog" aria-modal="true" aria-label="تماس ورودی">
        <div className="chat-call-eyebrow">تماس ورودی</div>
        <h2 className="chat-call-title">{peerLabel}</h2>
        <div className="chat-call-status">{peerLabel} در حال تماس با شماست.</div>
        <div className="chat-call-note">برای پاسخ وارد گفت‌وگو شوید یا همین‌جا تماس را رد کنید.</div>
        <div className="chat-call-actions">
          <button type="button" className="chat-call-action is-answer" onClick={controller.handleAnswer}>
            پاسخ
          </button>
          <button
            type="button"
            className="chat-call-action is-decline"
            onClick={() => {
              void controller.handleDecline();
            }}
            disabled={controller.isDeclining}
          >
            {controller.isDeclining ? "در حال رد تماس..." : "رد تماس"}
          </button>
        </div>
      </div>
    </div>
  );
}
