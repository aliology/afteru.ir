import type { MutableRefObject } from "react";
import type { ChatMessage } from "@afteru/shared";
import {
  ChatPreviewMessage
} from "../migrationUiComponents";
import type {
  MigrationRuntimeConfig,
  ReplyTargetMessage
} from "../migrationTypes";

interface ChatPreviewMessageFeedProps {
  chatBoxRef: MutableRefObject<HTMLDivElement | null>;
  config: MigrationRuntimeConfig;
  errorMessage: string;
  hasOlderHistory: boolean;
  highlightedMessageId: string;
  isLoading: boolean;
  isLoadingOlderHistory: boolean;
  messageLookup: Map<string, ReplyTargetMessage>;
  messages: ChatMessage[];
  onLoadOlderHistory: () => void;
  onOpenActionSheet: (message: ChatMessage) => void;
  onReplyReferenceClick: (messageId: string) => void;
  onVoicePlay: (message: ChatMessage) => void;
}

export function ChatPreviewMessageFeed({
  chatBoxRef,
  config,
  errorMessage,
  hasOlderHistory,
  highlightedMessageId,
  isLoading,
  isLoadingOlderHistory,
  messageLookup,
  messages,
  onLoadOlderHistory,
  onOpenActionSheet,
  onReplyReferenceClick,
  onVoicePlay
}: ChatPreviewMessageFeedProps) {
  return (
    <div className="chat-box migrationChatBox" ref={chatBoxRef}>
      {!isLoading && !errorMessage && hasOlderHistory ? (
        <div className="migrationOlderHistoryBar">
          <button
            type="button"
            className="migrationOlderHistoryButton"
            onClick={onLoadOlderHistory}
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
          onReplyReferenceClick={onReplyReferenceClick}
          replyMessage={message.replyToId ? (messageLookup.get(message.replyToId) || null) : null}
          onOpenActionSheet={onOpenActionSheet}
          onVoicePlay={onVoicePlay}
        />
      )) : null}
    </div>
  );
}
