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
