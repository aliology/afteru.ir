import { useEffect, useRef, useState } from "react";
import type { RecentThreadItem } from "@afteru/shared";
import { fetchPhpRecentThreads } from "./lib/phpApiClient";

declare global {
  interface Window {
    AfteruMigrationConfig?: {
      pageTitle?: string;
      recentThreadsApiUrl?: string;
      pollIntervalMs?: number;
    };
  }
}

const migrationRuntimeConfig = {
  pageTitle:
    typeof window !== "undefined" && typeof window.AfteruMigrationConfig?.pageTitle === "string"
      ? window.AfteruMigrationConfig.pageTitle
      : "Afteru Migration Preview",
  recentThreadsApiUrl:
    typeof window !== "undefined" && typeof window.AfteruMigrationConfig?.recentThreadsApiUrl === "string"
      ? window.AfteruMigrationConfig.recentThreadsApiUrl
      : "api",
  pollIntervalMs:
    typeof window !== "undefined" && Number(window.AfteruMigrationConfig?.pollIntervalMs) >= 3000
      ? Number(window.AfteruMigrationConfig?.pollIntervalMs)
      : 12000
};

function buildRecentThreadsUrl(apiUrl: string, version: number) {
  const params = new URLSearchParams({
    action: "message_notifications"
  });

  if (version > 0) {
    params.set("since", String(version));
  }

  return `${apiUrl}?${params.toString()}`;
}

function ThreadBadge({ thread }: { thread: RecentThreadItem }) {
  if (thread.unread > 0) {
    return <span className="unread-badge">{thread.unread}</span>;
  }

  if (thread.hasUnseenReaction) {
    return (
      <span className="reaction-badge" aria-label="New reaction">
        ❤
      </span>
    );
  }

  return null;
}

function RecentThreadCard({ thread }: { thread: RecentThreadItem }) {
  const isGroupThread = thread.type === "group";
  const hasUnread = thread.unread > 0;
  const hasReactionOnly = !hasUnread && thread.hasUnseenReaction;

  return (
    <li className="migrationRecentThreadItem">
      <a
        href={thread.url}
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

function RecentThreadsSection({
  threads,
  isLoading,
  errorMessage
}: {
  threads: RecentThreadItem[];
  isLoading: boolean;
  errorMessage: string;
}) {
  if (isLoading) {
    return (
      <section className="migrationThreadsSection">
        <div className="migrationInlineLoader" aria-live="polite">
          <div className="app-page-loader-spinner" aria-hidden="true"></div>
          <div className="app-page-loader-text">Loading recent chats from the live PHP app...</div>
        </div>
      </section>
    );
  }

  if (errorMessage) {
    return (
      <section className="migrationThreadsSection">
        <div className="migrationStateCard migrationStateCardError">
          <h2 className="migrationStateTitle">Recent thread sync could not start</h2>
          <p className="migrationStateCopy">{errorMessage}</p>
        </div>
      </section>
    );
  }

  if (threads.length === 0) {
    return (
      <section className="migrationThreadsSection">
        <div className="migrationStateCard">
          <h2 className="migrationStateTitle">No recent chats returned yet</h2>
          <p className="migrationStateCopy">
            This read-only React slice is using the live session and current PHP notification endpoint.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className="migrationThreadsSection">
      <div className="migrationThreadsHeader">
        <b className="recent-chats">گفتگوهای اخیر شما:</b>
        <p className="migrationThreadsHint">Read-only React rendering backed by the current PHP endpoint.</p>
      </div>
      <ul className="user-list migrationRecentThreadsList">
        {threads.map((thread) => (
          <RecentThreadCard key={thread.threadId} thread={thread} />
        ))}
      </ul>
    </section>
  );
}

export function App() {
  const [threads, setThreads] = useState<RecentThreadItem[]>([]);
  const [errorMessage, setErrorMessage] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const versionRef = useRef(0);

  useEffect(() => {
    document.title = migrationRuntimeConfig.pageTitle;
  }, []);

  useEffect(() => {
    let isDisposed = false;
    let pollTimer = 0;

    async function loadThreads() {
      try {
        const response = await fetchPhpRecentThreads(buildRecentThreadsUrl(migrationRuntimeConfig.recentThreadsApiUrl, versionRef.current), {
          credentials: "same-origin",
          cache: "no-store"
        });

        if (isDisposed) {
          return;
        }

        if (!response.unchanged) {
          setThreads(response.threads);
        }

        versionRef.current = response.version > 0 ? response.version : versionRef.current;
        setErrorMessage("");
        setIsLoading(false);
      } catch (error) {
        if (isDisposed) {
          return;
        }

        setErrorMessage(error instanceof Error ? error.message : "Recent thread fetch failed.");
        setIsLoading(false);
      } finally {
        if (!isDisposed) {
          pollTimer = window.setTimeout(loadThreads, migrationRuntimeConfig.pollIntervalMs);
        }
      }
    }

    loadThreads();

    return () => {
      isDisposed = true;
      window.clearTimeout(pollTimer);
    };
  }, []);

  return (
    <main className="migrationAppShell">
      <section className="migrationCard">
        <span className="migrationEyebrow">Safe Migration Track</span>
        <h1 className="migrationTitle">React recent chats reading the live PHP app</h1>
        <p className="migrationCopy">
          This is the first real compatibility slice. It does not replace the current page yet, but it
          is already reading the live session and recent-thread data from the existing PHP backend.
        </p>
        <dl className="migrationFacts">
          <div>
            <dt>Migration step</dt>
            <dd>Read-only recent thread list</dd>
          </div>
          <div>
            <dt>Traffic source</dt>
            <dd>Current `message_notifications` PHP endpoint</dd>
          </div>
          <div>
            <dt>Risk posture</dt>
            <dd>No account, message, or decryption cutover yet.</dd>
          </div>
        </dl>
      </section>
      <RecentThreadsSection threads={threads} isLoading={isLoading} errorMessage={errorMessage} />
    </main>
  );
}
