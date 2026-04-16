import { useEffect, useMemo, useRef, useState } from "react";
import type { ChatMessage, CurrentUserCryptoState, PhpChatMessageRow, RecentThreadItem, ThreadType } from "@afteru/shared";
import { fetchPhpChatMessages, fetchPhpRecentThreads } from "./lib/phpApiClient";

type PageKind = "recentThreads" | "chatPreview";

interface MigrationAvatarEntry {
  url: string;
  initial: string;
}

interface MigrationRuntimeConfig {
  pageTitle: string;
  pageKind: PageKind;
  recentThreadsApiUrl: string;
  reactChatPreviewUrl: string;
  reactRecentPreviewUrl: string;
  pollIntervalMs: number;
  chatFetchApiUrl: string;
  threadType: ThreadType;
  threadTitle: string;
  threadSubtitle: string;
  threadAvatarUrl: string;
  threadAvatarInitial: string;
  cid: string;
  gid: string;
  myEmail: string;
  emailNameMap: Record<string, string>;
  emailAvatarMap: Record<string, MigrationAvatarEntry>;
  currentUserCrypto: CurrentUserCryptoState | null;
}

declare global {
  interface Window {
    AfteruMigrationConfig?: Partial<MigrationRuntimeConfig>;
    ChatCrypto?: {
      cryptoUnavailableMessage: () => string;
      decryptMessage: (row: unknown) => Promise<string>;
      ensureCurrentUserReady: () => Promise<void>;
      setStatus: (message: string, isError?: boolean) => void;
      supportsRequiredCrypto: () => boolean;
    };
  }
}

function normalizeString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function normalizeNumber(value: unknown, fallbackValue: number): number {
  const nextValue = Number(value);
  return Number.isFinite(nextValue) ? nextValue : fallbackValue;
}

function readMigrationRuntimeConfig(): MigrationRuntimeConfig {
  const runtimeConfig = window.AfteruMigrationConfig || {};
  const pageKind = runtimeConfig.pageKind === "chatPreview" ? "chatPreview" : "recentThreads";
  const threadType = runtimeConfig.threadType === "group" ? "group" : "direct";
  const emailNameMap =
    runtimeConfig.emailNameMap && typeof runtimeConfig.emailNameMap === "object" ? runtimeConfig.emailNameMap : {};
  const emailAvatarMap =
    runtimeConfig.emailAvatarMap && typeof runtimeConfig.emailAvatarMap === "object" ? runtimeConfig.emailAvatarMap : {};
  const currentUserCrypto =
    runtimeConfig.currentUserCrypto && typeof runtimeConfig.currentUserCrypto === "object"
      ? (runtimeConfig.currentUserCrypto as CurrentUserCryptoState)
      : null;

  return {
    pageTitle: normalizeString(runtimeConfig.pageTitle) || "Afteru Migration Preview",
    pageKind,
    recentThreadsApiUrl: normalizeString(runtimeConfig.recentThreadsApiUrl) || "api",
    reactChatPreviewUrl: normalizeString(runtimeConfig.reactChatPreviewUrl) || "react-chat-preview",
    reactRecentPreviewUrl: normalizeString(runtimeConfig.reactRecentPreviewUrl) || "react-recent-preview",
    pollIntervalMs: Math.max(3000, normalizeNumber(runtimeConfig.pollIntervalMs, 12000)),
    chatFetchApiUrl: normalizeString(runtimeConfig.chatFetchApiUrl) || "api",
    threadType,
    threadTitle: normalizeString(runtimeConfig.threadTitle) || "Chat preview",
    threadSubtitle: normalizeString(runtimeConfig.threadSubtitle),
    threadAvatarUrl: normalizeString(runtimeConfig.threadAvatarUrl),
    threadAvatarInitial: normalizeString(runtimeConfig.threadAvatarInitial) || "؟",
    cid: normalizeString(runtimeConfig.cid),
    gid: normalizeString(runtimeConfig.gid),
    myEmail: normalizeString(runtimeConfig.myEmail),
    emailNameMap,
    emailAvatarMap,
    currentUserCrypto
  };
}

const migrationRuntimeConfig = typeof window !== "undefined" ? readMigrationRuntimeConfig() : null;

function buildRecentThreadsUrl(apiUrl: string, version: number) {
  const params = new URLSearchParams({
    action: "message_notifications"
  });

  if (version > 0) {
    params.set("since", String(version));
  }

  return `${apiUrl}?${params.toString()}`;
}

function buildChatFetchUrl(config: MigrationRuntimeConfig, lastCursorTime: number) {
  const params = new URLSearchParams({
    action: "fetch",
    include_meta: "1",
    peek: "1"
  });

  if (config.gid) {
    params.set("gid", config.gid);
  } else {
    params.set("cid", config.cid);
  }

  if (lastCursorTime > 0) {
    params.set("last", String(lastCursorTime));
  }

  return `${config.chatFetchApiUrl}?${params.toString()}`;
}

function resolveChatPreviewUrl(config: MigrationRuntimeConfig, thread: RecentThreadItem) {
  if (!config.reactChatPreviewUrl) {
    return thread.url;
  }

  try {
    const threadUrl = new URL(thread.url, window.location.origin);
    const previewUrl = new URL(config.reactChatPreviewUrl, window.location.origin);
    const cid = threadUrl.searchParams.get("cid");
    const gid = threadUrl.searchParams.get("gid");

    if (gid) {
      previewUrl.searchParams.set("gid", gid);
    } else if (cid) {
      previewUrl.searchParams.set("cid", cid);
    } else {
      return thread.url;
    }

    return previewUrl.toString();
  } catch {
    return thread.url;
  }
}

function formatMessageTime(timestamp: number) {
  if (!timestamp) {
    return "";
  }

  return new Date(timestamp * 1000).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit"
  });
}

function isEmojiOnlyMessage(text: string) {
  const compactText = text.trim();
  return compactText !== "" && compactText.length <= 8 && !/[A-Za-z0-9\u0600-\u06FF]/.test(compactText);
}

function getDisplayName(config: MigrationRuntimeConfig, email: string) {
  const normalizedEmail = normalizeString(email).trim().toLowerCase();
  return normalizeString(config.emailNameMap[normalizedEmail]) || normalizedEmail;
}

function getAvatarEntry(config: MigrationRuntimeConfig, email: string): MigrationAvatarEntry {
  const normalizedEmail = normalizeString(email).trim().toLowerCase();
  const avatarEntry = config.emailAvatarMap[normalizedEmail];
  if (avatarEntry && typeof avatarEntry === "object") {
    return {
      url: normalizeString(avatarEntry.url),
      initial: normalizeString(avatarEntry.initial) || "؟"
    };
  }

  return {
    url: "",
    initial: "؟"
  };
}

async function decryptChatRows(rows: PhpChatMessageRow[], myEmail: string): Promise<ChatMessage[]> {
  return Promise.all(
    rows.map(async (row) => {
      let text = normalizeString(row.text);

      if (!text && normalizeString(row.version) && normalizeString(row.ciphertext) && normalizeString(row.iv)) {
        try {
          text = window.ChatCrypto ? await window.ChatCrypto.decryptMessage(row) : "Message decryption is unavailable.";
        } catch {
          text = "Message could not be decrypted.";
        }
      }

      return {
        id: normalizeString(row.id),
        from: normalizeString(row.from),
        time: normalizeNumber(row.time, 0),
        cursorTime: normalizeNumber(row.cursor_time ?? row.time, 0),
        version: normalizeString(row.version) === "server-v1" || normalizeString(row.version) === "e2ee-v1"
          ? (normalizeString(row.version) as ChatMessage["version"])
          : "",
        text,
        imageUrl: normalizeString(row.image_url),
        imageDownloadUrl: normalizeString(row.image_download_url),
        imageDownloadName: normalizeString(row.image_download_name),
        imageExpired: !!row.image_expired,
        videoUrl: normalizeString(row.video_url),
        videoDownloadUrl: normalizeString(row.video_download_url),
        videoDownloadName: normalizeString(row.video_download_name),
        videoExpired: !!row.video_expired,
        voiceUrl: normalizeString(row.voice_url),
        voiceMime: normalizeString(row.voice_mime),
        voiceDurationMs: normalizeNumber(row.voice_duration_ms, 0),
        voiceExpired: !!row.voice_expired,
        voiceNeedsRecipientPlayAck: !!row.voice_needs_recipient_play_ack,
        audioUrl: normalizeString(row.audio_url),
        audioDownloadUrl: normalizeString(row.audio_download_url),
        audioDownloadName: normalizeString(row.audio_download_name),
        audioSize: normalizeNumber(row.audio_size, 0),
        audioMime: normalizeString(row.audio_mime),
        audioExpired: !!row.audio_expired,
        pdfUrl: normalizeString(row.pdf_url),
        pdfDownloadUrl: normalizeString(row.pdf_download_url),
        pdfDownloadName: normalizeString(row.pdf_download_name),
        pdfSize: normalizeNumber(row.pdf_size, 0),
        pdfExpired: !!row.pdf_expired,
        replyToId: normalizeString(row.reply_to_id),
        reactions: Array.isArray(row.reactions)
          ? row.reactions
              .filter((item) => !!item && typeof item === "object")
              .map((item) => ({
                emoji: normalizeString((item as { emoji?: unknown }).emoji),
                count: normalizeNumber((item as { count?: unknown }).count, 0),
                reacted: !!(item as { reacted?: unknown }).reacted
              }))
              .filter((item) => item.emoji !== "")
          : [],
        ownReaction: normalizeString(row.own_reaction),
        canDelete: !!row.can_delete,
        canEdit: !!row.can_edit,
        seenByPeer: normalizeString(row.from).trim().toLowerCase() === myEmail.trim().toLowerCase() && !!row.seen_by_peer
      };
    })
  );
}

function mergeMessages(currentMessages: ChatMessage[], nextMessages: ChatMessage[]) {
  const messageMap = new Map(currentMessages.map((message) => [message.id, message]));
  nextMessages.forEach((message) => {
    messageMap.set(message.id, message);
  });

  return Array.from(messageMap.values()).sort((leftMessage, rightMessage) => {
    const leftTime = leftMessage.cursorTime || leftMessage.time;
    const rightTime = rightMessage.cursorTime || rightMessage.time;
    if (leftTime !== rightTime) {
      return leftTime - rightTime;
    }

    return leftMessage.id.localeCompare(rightMessage.id);
  });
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

function RecentThreadsSection({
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
          <span className="chat-message-reaction-count">{reaction.count}</span>
        </span>
      ))}
    </div>
  );
}

function MessageAttachments({ message }: { message: ChatMessage }) {
  return (
    <>
      {message.imageUrl ? (
        <a className="chat-message-image-link migrationMediaLink" href={message.imageUrl} target="_blank" rel="noreferrer">
          <img className="chat-image migrationImagePreview" src={message.imageUrl} alt="" />
        </a>
      ) : null}
      {message.videoUrl ? (
        <video className="migrationMediaPreview" controls preload="metadata" src={message.videoUrl} />
      ) : null}
      {message.voiceUrl ? (
        <audio className="migrationAudioPreview" controls preload="none" src={message.voiceUrl} />
      ) : null}
      {message.audioUrl ? (
        <audio className="migrationAudioPreview" controls preload="none" src={message.audioUrl} />
      ) : null}
      {message.pdfUrl ? (
        <a className="migrationFileLink" href={message.pdfUrl} target="_blank" rel="noreferrer">
          {message.pdfDownloadName || "PDF attachment"}
        </a>
      ) : null}
    </>
  );
}

function ChatPreviewMessage({
  config,
  message
}: {
  config: MigrationRuntimeConfig;
  message: ChatMessage;
}) {
  const isMine = message.from.trim().toLowerCase() === config.myEmail.trim().toLowerCase();
  const authorLabel = getDisplayName(config, message.from);
  const authorAvatar = getAvatarEntry(config, message.from);
  const hasVisualMedia = !!(message.imageUrl || message.videoUrl);

  return (
    <div className={`chat-message ${isMine ? "mine" : "theirs"}`}>
      {config.threadType === "group" && !isMine ? (
        <span className="app-avatar chat-message-avatar" aria-hidden="true">
          {authorAvatar.url ? (
            <img src={authorAvatar.url} alt="" className="app-avatar-image" />
          ) : (
            <span className="chat-message-avatar-placeholder">{authorAvatar.initial}</span>
          )}
        </span>
      ) : null}
      <div className={`chat-bubble${hasVisualMedia ? " has-visual-media" : ""}`}>
        {config.threadType === "group" && !isMine ? <div className="chat-message-label">{authorLabel}</div> : null}
        {message.replyToId ? <div className="migrationReplyReference">Reply to #{message.replyToId.slice(0, 8)}</div> : null}
        {message.text ? (
          <div className={`chat-message-text${isEmojiOnlyMessage(message.text) ? " is-emoji-only" : ""}`}>{message.text}</div>
        ) : null}
        <MessageAttachments message={message} />
        <div className="chat-message-meta">
          <MessageReactions message={message} />
          <span className="chat-message-time">{formatMessageTime(message.time)}</span>
          {isMine ? (
            <span className={`migrationSeenState${message.seenByPeer ? " is-seen" : ""}`}>
              {message.seenByPeer ? "Seen" : "Sent"}
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function ChatPreviewSection({ config }: { config: MigrationRuntimeConfig }) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [errorMessage, setErrorMessage] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const chatBoxRef = useRef<HTMLDivElement | null>(null);
  const lastCursorTimeRef = useRef(0);

  useEffect(() => {
    let isDisposed = false;
    let pollTimer = 0;

    async function loadMessages(isInitialLoad: boolean) {
      try {
        if (isInitialLoad) {
          if (!window.ChatCrypto || typeof window.ChatCrypto.ensureCurrentUserReady !== "function") {
            throw new Error("ChatCrypto is not available on this preview page.");
          }

          if (!window.ChatCrypto.supportsRequiredCrypto()) {
            throw new Error(window.ChatCrypto.cryptoUnavailableMessage());
          }

          await window.ChatCrypto.ensureCurrentUserReady();
          window.ChatCrypto.setStatus("Conversation encryption is ready.", false);
        }

        const payload = await fetchPhpChatMessages(buildChatFetchUrl(config, isInitialLoad ? 0 : lastCursorTimeRef.current), {
          credentials: "same-origin",
          cache: "no-store"
        });

        const nextMessages = await decryptChatRows(payload.messages, config.myEmail);
        if (isDisposed) {
          return;
        }

        setMessages((currentMessages) => {
          const mergedMessages = isInitialLoad ? nextMessages : mergeMessages(currentMessages, nextMessages);
          lastCursorTimeRef.current = mergedMessages.reduce((latestCursorTime, message) => {
            const nextCursorTime = message.cursorTime || message.time;
            return nextCursorTime > latestCursorTime ? nextCursorTime : latestCursorTime;
          }, lastCursorTimeRef.current);
          return mergedMessages;
        });

        setErrorMessage("");
        setIsLoading(false);
      } catch (error) {
        if (isDisposed) {
          return;
        }

        const nextMessage = error instanceof Error ? error.message : "Chat preview failed to load.";
        setErrorMessage(nextMessage);
        setIsLoading(false);
        if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
          window.ChatCrypto.setStatus(nextMessage, true);
        }
      } finally {
        if (!isDisposed) {
          pollTimer = window.setTimeout(() => {
            loadMessages(false);
          }, config.pollIntervalMs);
        }
      }
    }

    loadMessages(true);

    return () => {
      isDisposed = true;
      window.clearTimeout(pollTimer);
    };
  }, [config]);

  useEffect(() => {
    if (!chatBoxRef.current || messages.length === 0) {
      return;
    }

    chatBoxRef.current.scrollTop = chatBoxRef.current.scrollHeight;
  }, [messages]);

  const headerAvatar = useMemo(
    () => ({
      url: config.threadAvatarUrl,
      initial: config.threadAvatarInitial || "؟"
    }),
    [config.threadAvatarInitial, config.threadAvatarUrl]
  );

  return (
    <main className="chat-container migrationChatPreviewRoot">
      <div className="top-bar chat-top-bar">
        <a href={config.reactRecentPreviewUrl || "react-recent-preview"} className="chat-top-link">
          &#8592; Back to migration previews
        </a>
        <span className="chat-top-avatar chat-top-avatar-static" aria-hidden="true">
          {headerAvatar.url ? (
            <span className="app-avatar">
              <img src={headerAvatar.url} alt="" className="app-avatar-image" />
            </span>
          ) : (
            <span className="app-avatar app-avatar-placeholder">{headerAvatar.initial}</span>
          )}
        </span>
        <span className="chat-top-title">{config.threadTitle}</span>
        <span className="chat-top-status" id="crypto-status">
          Preparing encryption...
        </span>
      </div>
      <div className="chat-box migrationChatBox" ref={chatBoxRef}>
        {isLoading ? (
          <div className="chat-message-loader" aria-live="polite">
            <div className="app-page-loader-spinner" aria-hidden="true"></div>
            <div className="app-page-loader-text">Loading chat preview messages...</div>
          </div>
        ) : null}
        {!isLoading && errorMessage ? (
          <div className="migrationChatErrorCard">
            <h2 className="migrationStateTitle">Chat preview could not load</h2>
            <p className="migrationStateCopy">{errorMessage}</p>
          </div>
        ) : null}
        {!isLoading && !errorMessage && messages.length === 0 ? (
          <div className="migrationChatEmptyCard">
            <h2 className="migrationStateTitle">No messages returned yet</h2>
            <p className="migrationStateCopy">
              This preview uses the live fetch endpoint in read-only mode and does not affect unread state.
            </p>
          </div>
        ) : null}
        {!errorMessage ? messages.map((message) => (
          <ChatPreviewMessage key={message.id} config={config} message={message} />
        )) : null}
      </div>
    </main>
  );
}

function RecentThreadsPreview({ config }: { config: MigrationRuntimeConfig }) {
  const [threads, setThreads] = useState<RecentThreadItem[]>([]);
  const [errorMessage, setErrorMessage] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const versionRef = useRef(0);

  useEffect(() => {
    let isDisposed = false;
    let pollTimer = 0;

    async function loadThreads() {
      try {
        const response = await fetchPhpRecentThreads(buildRecentThreadsUrl(config.recentThreadsApiUrl, versionRef.current), {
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
          pollTimer = window.setTimeout(loadThreads, config.pollIntervalMs);
        }
      }
    }

    loadThreads();

    return () => {
      isDisposed = true;
      window.clearTimeout(pollTimer);
    };
  }, [config]);

  return (
    <>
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
      <RecentThreadsSection config={config} threads={threads} isLoading={isLoading} errorMessage={errorMessage} />
    </>
  );
}

export function App() {
  const config = migrationRuntimeConfig;

  useEffect(() => {
    if (!config) {
      return;
    }

    document.title = config.pageTitle;
  }, [config]);

  if (!config) {
    return null;
  }

  if (config.pageKind === "chatPreview") {
    return <ChatPreviewSection config={config} />;
  }

  return (
    <main className="migrationAppShell">
      <RecentThreadsPreview config={config} />
    </main>
  );
}
