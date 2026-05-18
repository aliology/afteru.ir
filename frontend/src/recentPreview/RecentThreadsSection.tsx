import type { RecentThreadItem } from "@afteru/shared";
import { resolveChatPreviewUrl } from "../migrationUiHelpers";
import type { MigrationRuntimeConfig } from "../migrationTypes";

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

function RecentThreadCard({
  config,
  onThreadOpen,
  thread
}: {
  config: MigrationRuntimeConfig;
  onThreadOpen: (threadId: string) => void;
  thread: RecentThreadItem;
}) {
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
        onClick={() => {
          onThreadOpen(thread.threadId);
        }}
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
  hasMore,
  isLoading,
  isLoadingMore,
  onLoadMore,
  onThreadOpen,
  threads,
  errorMessage
}: {
  config: MigrationRuntimeConfig;
  hasMore: boolean;
  isLoading: boolean;
  isLoadingMore: boolean;
  onLoadMore: () => void;
  onThreadOpen: (threadId: string) => void;
  threads: RecentThreadItem[];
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
          <p className="migrationStateCopy">پس از شروع گفتگو، مکالمه‌های اخیر شما اینجا نمایش داده می‌شوند.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="migrationThreadsSection">
      <div className="migrationThreadsHeader">
        <b className="recent-chats">گفتگوهای اخیر شما:</b>
      </div>
      <ul className="user-list migrationRecentThreadsList">
        {threads.map((thread) => (
          <RecentThreadCard key={thread.threadId} config={config} onThreadOpen={onThreadOpen} thread={thread} />
        ))}
      </ul>
      {hasMore ? (
        <button
          type="button"
          className="recent-chats-load-more"
          disabled={isLoadingMore}
          onClick={onLoadMore}
        >
          {isLoadingMore ? "در حال بارگذاری..." : "نمایش گفتگوهای بیشتر"}
        </button>
      ) : null}
    </section>
  );
}
