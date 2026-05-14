import type { ChatMessage } from "@afteru/shared";
import {
  useEffect,
  useState
} from "react";
import {
  quickReactionEmojis,
  stickerPack
} from "../migrationUiHelpers";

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
  const [shouldRender, setShouldRender] = useState(isOpen);
  const [isClosing, setIsClosing] = useState(false);
  const shownEmojiSet = new Set<string>();
  const reactionDetails = message?.reactions.filter((reaction) => reaction.users.length > 0) || [];

  useEffect(() => {
    let timeoutId: number | undefined;
    if (isOpen) {
      setShouldRender(true);
      setIsClosing(false);
    } else if (shouldRender) {
      setIsClosing(true);
      timeoutId = window.setTimeout(() => {
        setShouldRender(false);
        setIsClosing(false);
      }, 220);
    }

    return () => {
      if (timeoutId !== undefined) {
        window.clearTimeout(timeoutId);
      }
    };
  }, [isOpen, shouldRender]);

  if (!shouldRender) {
    return null;
  }

  return (
    <div
      className={`chat-action-sheet-overlay${isOpen && !isClosing ? " is-open" : ""}${isClosing ? " is-closing" : ""}`}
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
            {reactionDetails.length > 0 ? (
              <div className="chat-action-sheet-reaction-summary">
                {reactionDetails.map((reaction) => (
                  <div key={`${message?.id || "message"}-summary-${reaction.emoji}`} className="chat-action-sheet-reaction-summary-item">
                    <span className="chat-action-sheet-reaction-summary-emoji" aria-hidden="true">{reaction.emoji}</span>
                    <span className="chat-action-sheet-reaction-summary-text">{reaction.users.join("، ")}</span>
                  </div>
                ))}
              </div>
            ) : null}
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
