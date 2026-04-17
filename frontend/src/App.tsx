import { useEffect, useRef, useState } from "react";
import type {
  ChatPublicKeyJwk,
  ChatMessage,
  CurrentUserCryptoState,
  PhpChatMessageRow,
  PhpChatPreviewBootstrapResponse,
  PhpRecentPreviewBootstrapResponse,
  RecentThreadItem,
  ThreadType
} from "@afteru/shared";
import {
  fetchPhpChatMessages,
  fetchPhpChatPreviewBootstrap,
  fetchPhpRecentPreviewBootstrap,
  fetchPhpRecentThreads,
  sendPhpChatMessage
} from "./lib/phpApiClient";

type PageKind = "recentThreads" | "chatPreview";

interface MigrationAvatarEntry {
  url: string;
  initial: string;
}

interface MigrationPageConfig {
  pageTitle: string;
  pageKind: PageKind;
  bootstrapApiUrl: string;
  reactChatPreviewUrl: string;
  reactRecentPreviewUrl: string;
  pollIntervalMs: number;
  cid: string;
  gid: string;
}

interface MigrationRuntimeConfig extends MigrationPageConfig {
  recentThreadsApiUrl: string;
  chatFetchApiUrl: string;
  threadType: ThreadType;
  threadTitle: string;
  threadSubtitle: string;
  threadAvatarUrl: string;
  threadAvatarInitial: string;
  myEmail: string;
  apiUrl: string;
  csrfToken: string;
  emailNameMap: Record<string, string>;
  emailAvatarMap: Record<string, MigrationAvatarEntry>;
  otherEmail: string;
  otherPublicKey: ChatPublicKeyJwk | null;
  groupMemberKeys: Record<string, ChatPublicKeyJwk | null>;
  currentUserCrypto: CurrentUserCryptoState | null;
}

declare global {
  interface Window {
    AfteruMigrationConfig?: Partial<MigrationPageConfig & MigrationRuntimeConfig>;
    API_URL?: string;
    CSRF_TOKEN?: string;
    ChatCrypto?: {
      cryptoUnavailableMessage: () => string;
      decryptMessage: (row: unknown) => Promise<string>;
      ensureCurrentUserReady: () => Promise<void>;
      encryptMessageFor: (otherEmail: string, otherPublicJwk: ChatPublicKeyJwk, plaintext: string) => Promise<unknown>;
      encryptMessageForMany: (publicKeyMap: Record<string, ChatPublicKeyJwk>, plaintext: string) => Promise<unknown>;
      hasAllPeerPublicKeys: (publicKeyMap: Record<string, ChatPublicKeyJwk | null | undefined>) => boolean;
      hasPeerPublicKey: (publicKey: ChatPublicKeyJwk | null | undefined) => boolean;
      setStatus: (message: string, isError?: boolean) => void;
      supportsRequiredCrypto: () => boolean;
    };
    CURRENT_USER_CRYPTO?: CurrentUserCryptoState | null;
    MY_EMAIL?: string;
  }
}

function normalizeString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function normalizeNumber(value: unknown, fallbackValue: number): number {
  const nextValue = Number(value);
  return Number.isFinite(nextValue) ? nextValue : fallbackValue;
}

function readMigrationPageConfig(): MigrationPageConfig {
  const runtimeConfig = window.AfteruMigrationConfig || {};

  return {
    pageTitle: normalizeString(runtimeConfig.pageTitle) || "Afteru Migration Preview",
    pageKind: runtimeConfig.pageKind === "chatPreview" ? "chatPreview" : "recentThreads",
    bootstrapApiUrl: normalizeString(runtimeConfig.bootstrapApiUrl) || "api",
    reactChatPreviewUrl: normalizeString(runtimeConfig.reactChatPreviewUrl) || "react-chat-preview",
    reactRecentPreviewUrl: normalizeString(runtimeConfig.reactRecentPreviewUrl) || "react-recent-preview",
    pollIntervalMs: Math.max(3000, normalizeNumber(runtimeConfig.pollIntervalMs, 12000)),
    cid: normalizeString(runtimeConfig.cid),
    gid: normalizeString(runtimeConfig.gid)
  };
}

const migrationPageConfig = typeof window !== "undefined" ? readMigrationPageConfig() : null;

function buildPreviewBootstrapUrl(config: MigrationPageConfig) {
  const params = new URLSearchParams({
    action: config.pageKind === "chatPreview" ? "react_chat_preview_bootstrap" : "react_recent_preview_bootstrap"
  });

  if (config.pageKind === "chatPreview") {
    if (config.gid) {
      params.set("gid", config.gid);
    } else if (config.cid) {
      params.set("cid", config.cid);
    }
  }

  return `${config.bootstrapApiUrl}?${params.toString()}`;
}

function buildRuntimeConfigFromRecentBootstrap(
  pageConfig: MigrationPageConfig,
  bootstrap: PhpRecentPreviewBootstrapResponse
): MigrationRuntimeConfig {
  return {
    ...pageConfig,
    pageTitle: bootstrap.page_title || pageConfig.pageTitle,
    recentThreadsApiUrl: bootstrap.recent_threads_api_url || pageConfig.bootstrapApiUrl,
    chatFetchApiUrl: pageConfig.bootstrapApiUrl,
    threadType: "direct",
    threadTitle: "",
    threadSubtitle: "",
    threadAvatarUrl: "",
    threadAvatarInitial: "؟",
    myEmail: bootstrap.current_user_email,
    apiUrl: pageConfig.bootstrapApiUrl,
    csrfToken: "",
    emailNameMap: {},
    emailAvatarMap: {},
    otherEmail: "",
    otherPublicKey: null,
    groupMemberKeys: {},
    currentUserCrypto: null
  };
}

function buildRuntimeConfigFromChatBootstrap(
  pageConfig: MigrationPageConfig,
  bootstrap: PhpChatPreviewBootstrapResponse
): MigrationRuntimeConfig {
  return {
    ...pageConfig,
    pageTitle: bootstrap.page_title || pageConfig.pageTitle,
    recentThreadsApiUrl: pageConfig.bootstrapApiUrl,
    chatFetchApiUrl: bootstrap.chat_fetch_api_url || pageConfig.bootstrapApiUrl,
    threadType: bootstrap.thread_type === "group" ? "group" : "direct",
    threadTitle: bootstrap.thread_title || "Chat preview",
    threadSubtitle: bootstrap.thread_subtitle,
    threadAvatarUrl: bootstrap.thread_avatar_url,
    threadAvatarInitial: bootstrap.thread_avatar_initial || "؟",
    cid: bootstrap.cid || pageConfig.cid,
    gid: bootstrap.gid || pageConfig.gid,
    myEmail: bootstrap.my_email,
    apiUrl: bootstrap.api_url || pageConfig.bootstrapApiUrl,
    csrfToken: bootstrap.csrf_token,
    emailNameMap: bootstrap.email_name_map,
    emailAvatarMap: bootstrap.email_avatar_map,
    otherEmail: bootstrap.other_email,
    otherPublicKey: bootstrap.other_public_key,
    groupMemberKeys: bootstrap.group_member_keys,
    currentUserCrypto: bootstrap.current_user_crypto
  };
}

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

function buildChatSendUrl(config: MigrationRuntimeConfig) {
  return config.apiUrl;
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

function PreviewActionButton({
  label,
  icon
}: {
  label: string;
  icon: string;
}) {
  return (
    <button type="button" className="migrationChatActionButton" aria-label={label} title={label} disabled>
      <span aria-hidden="true">{icon}</span>
    </button>
  );
}

function ChatPreviewTopBar({ config }: { config: MigrationRuntimeConfig }) {
  return (
    <div className="top-bar chat-top-bar migrationChatTopBar">
      <a href={config.reactRecentPreviewUrl || "react-recent-preview"} className="chat-top-link migrationChatBackLink">
        &#8592; Back to migration previews
      </a>
      <div className="migrationChatHeaderRow">
        <div className="migrationChatHeaderActions migrationChatHeaderActionsStart">
          {config.threadType === "direct" ? <PreviewActionButton label="Voice call preview" icon="📞" /> : null}
          {config.threadType === "direct" ? <PreviewActionButton label="Video call preview" icon="📹" /> : null}
        </div>
        <div className="migrationChatHeaderIdentity">
          <span className="chat-top-avatar migrationChatTopAvatar" aria-hidden="true">
            {config.threadAvatarUrl ? (
              <span className="app-avatar">
                <img src={config.threadAvatarUrl} alt="" className="app-avatar-image" />
              </span>
            ) : (
              <span className="app-avatar app-avatar-placeholder">{config.threadAvatarInitial || "؟"}</span>
            )}
          </span>
          <div className="migrationChatHeaderText">
            <span className="chat-top-title">{config.threadTitle}</span>
            <span className="migrationChatHeaderSubtitle">{config.threadSubtitle || "Read-only migration preview"}</span>
            <span className="chat-top-status" id="crypto-status">
              Preparing encryption...
            </span>
          </div>
        </div>
        <div className="migrationChatHeaderActions migrationChatHeaderActionsEnd">
          <PreviewActionButton label="Chat actions preview" icon="⋯" />
        </div>
      </div>
      <div className="migrationPreviewBanner" role="note">
        This preview renders the live thread safely. Text messages now post through the live PHP endpoint, while attachments and advanced actions stay on the PHP page for now.
      </div>
    </div>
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
  const [composerText, setComposerText] = useState("");
  const [composerError, setComposerError] = useState("");
  const [isSending, setIsSending] = useState(false);
  const chatBoxRef = useRef<HTMLDivElement | null>(null);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);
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

  async function handleComposerSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const messageText = composerText.trim();
    if (!messageText || isSending || isLoading || !!errorMessage) {
      return;
    }

    const body = new FormData();
    body.set("action", "send");
    body.set("csrf_token", config.csrfToken);
    body.set("response_format", "json");

    let sentSecurely = false;

    try {
      setIsSending(true);
      setComposerError("");

      if (config.threadType === "group") {
        body.set("gid", config.gid);
        const peerKeys = Object.entries(config.groupMemberKeys).reduce<Record<string, ChatPublicKeyJwk>>(
          (nextKeys, [email, publicKey]) => {
            if (email !== config.myEmail && publicKey) {
              nextKeys[email] = publicKey;
            }
            return nextKeys;
          },
          {}
        );

        if (
          window.ChatCrypto &&
          typeof window.ChatCrypto.encryptMessageForMany === "function" &&
          typeof window.ChatCrypto.hasAllPeerPublicKeys === "function" &&
          window.ChatCrypto.hasAllPeerPublicKeys(peerKeys)
        ) {
          await window.ChatCrypto.ensureCurrentUserReady();
          body.set("payload", JSON.stringify(await window.ChatCrypto.encryptMessageForMany(peerKeys, messageText)));
          sentSecurely = true;
        } else {
          body.set("msg", messageText);
        }
      } else {
        body.set("cid", config.cid);

        if (
          config.otherEmail &&
          config.otherPublicKey &&
          window.ChatCrypto &&
          typeof window.ChatCrypto.encryptMessageFor === "function" &&
          typeof window.ChatCrypto.hasPeerPublicKey === "function" &&
          window.ChatCrypto.hasPeerPublicKey(config.otherPublicKey)
        ) {
          await window.ChatCrypto.ensureCurrentUserReady();
          body.set(
            "payload",
            JSON.stringify(await window.ChatCrypto.encryptMessageFor(config.otherEmail, config.otherPublicKey, messageText))
          );
          sentSecurely = true;
        } else {
          body.set("msg", messageText);
        }
      }

      const sentRow = await sendPhpChatMessage(buildChatSendUrl(config), {
        method: "POST",
        body,
        credentials: "same-origin",
        cache: "no-store"
      });
      const [nextMessage] = await decryptChatRows([sentRow], config.myEmail);

      setMessages((currentMessages) => {
        const mergedMessages = mergeMessages(currentMessages, nextMessage ? [nextMessage] : []);
        lastCursorTimeRef.current = mergedMessages.reduce((latestCursorTime, message) => {
          const nextCursorTime = message.cursorTime || message.time;
          return nextCursorTime > latestCursorTime ? nextCursorTime : latestCursorTime;
        }, lastCursorTimeRef.current);
        return mergedMessages;
      });
      setComposerText("");

      if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
        window.ChatCrypto.setStatus(
          sentSecurely ? "Message sent with end-to-end encryption." : "Message sent using PHP compatibility mode.",
          false
        );
      }

      window.setTimeout(() => {
        composerRef.current?.focus();
      }, 0);
    } catch (error) {
      const nextMessage = error instanceof Error ? error.message : "Message send failed.";
      setComposerError(nextMessage);
      if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
        window.ChatCrypto.setStatus(nextMessage, true);
      }
    } finally {
      setIsSending(false);
    }
  }

  function handleComposerKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.shiftKey) {
      return;
    }

    event.preventDefault();
    if (!composerText.trim() || isSending || isLoading || !!errorMessage) {
      return;
    }

    event.currentTarget.form?.requestSubmit();
  }

  return (
    <main className="chat-container migrationChatPreviewRoot">
      <ChatPreviewTopBar config={config} />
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
      <form className="chat-form migrationChatForm" onSubmit={handleComposerSubmit}>
        <div className="chat-edit-bar migrationComposerOverlay" hidden>
          <span className="chat-edit-label">Editing will be connected in a later migration step</span>
          <button type="button" className="chat-edit-cancel" disabled>Cancel</button>
        </div>
        <div className="chat-reply-bar migrationComposerOverlay" hidden>
          <div className="chat-reply-meta">
            <span className="chat-reply-label">Reply preview</span>
            <span className="chat-reply-text">Reply selection will be wired in a later step.</span>
          </div>
          <button type="button" className="chat-reply-cancel" disabled>Cancel</button>
        </div>
        <div className="chat-attachment-preview migrationComposerOverlay" hidden>
          <div className="chat-attachment-meta">
            <span className="chat-attachment-name">Attachment preview shell</span>
            <span className="chat-attachment-note">Uploads stay on the live PHP chat until the send step lands.</span>
          </div>
          <button type="button" className="chat-attachment-remove" disabled aria-label="Remove file">×</button>
        </div>
        <div id="chat-bar" className="migrationChatComposer">
          <button
            type="button"
            className="chat-attach-button migrationComposerButton"
            aria-label="Emoji picker comes next"
            title="Emoji picker comes next"
            disabled
          >
            <span aria-hidden="true">☺</span>
          </button>
          <textarea
            id="msg"
            ref={composerRef}
            className="migrationComposerInput"
            placeholder={isSending ? "Sending message..." : "Write a message in the React migration preview..."}
            rows={1}
            value={composerText}
            onChange={(event) => setComposerText(event.target.value)}
            onKeyDown={handleComposerKeyDown}
            disabled={isSending || isLoading || !!errorMessage}
          />
          <button
            type="button"
            className="chat-attach-button migrationComposerButton"
            aria-label="Attachments come next"
            title="Attachments come next"
            disabled
          >
            <span aria-hidden="true">📎</span>
          </button>
          <button
            type="submit"
            id="send-btn"
            className="migrationComposerSendButton"
            aria-label="Send message"
            title="Send message"
            disabled={!composerText.trim() || isSending || isLoading || !!errorMessage}
          >
            <span aria-hidden="true">➤</span>
          </button>
        </div>
        {composerError ? <div className="migrationComposerError">{composerError}</div> : null}
        <div className="migrationComposerHint">
          Text sending is now using the current PHP `send` endpoint. Attachments, reply, edit, and emoji are still queued for the next step.
        </div>
      </form>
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
  const pageConfig = migrationPageConfig;
  const [config, setConfig] = useState<MigrationRuntimeConfig | null>(null);
  const [bootstrapError, setBootstrapError] = useState("");
  const [isBootstrapping, setIsBootstrapping] = useState(true);

  useEffect(() => {
    if (!pageConfig) {
      return;
    }

    const currentPageConfig = pageConfig;
    let isDisposed = false;

    async function loadBootstrap() {
      try {
        const bootstrapUrl = buildPreviewBootstrapUrl(currentPageConfig);
        let nextConfig: MigrationRuntimeConfig;

        if (currentPageConfig.pageKind === "chatPreview") {
          const bootstrap = await fetchPhpChatPreviewBootstrap(bootstrapUrl, {
            credentials: "same-origin",
            cache: "no-store"
          });
          if (!bootstrap.ok) {
            throw new Error("Chat preview bootstrap failed.");
          }
          nextConfig = buildRuntimeConfigFromChatBootstrap(currentPageConfig, bootstrap);
        } else {
          const bootstrap = await fetchPhpRecentPreviewBootstrap(bootstrapUrl, {
            credentials: "same-origin",
            cache: "no-store"
          });
          if (!bootstrap.ok) {
            throw new Error("Recent preview bootstrap failed.");
          }
          nextConfig = buildRuntimeConfigFromRecentBootstrap(currentPageConfig, bootstrap);
        }

        if (isDisposed) {
          return;
        }

        document.title = nextConfig.pageTitle;
        if (currentPageConfig.pageKind === "chatPreview") {
          window.API_URL = new URL(nextConfig.apiUrl, window.location.origin).toString();
          window.CSRF_TOKEN = nextConfig.csrfToken;
          window.MY_EMAIL = nextConfig.myEmail;
          window.CURRENT_USER_CRYPTO = nextConfig.currentUserCrypto;
        }

        setConfig(nextConfig);
        setBootstrapError("");
      } catch (error) {
        if (isDisposed) {
          return;
        }

        setBootstrapError(error instanceof Error ? error.message : "Preview bootstrap failed.");
      } finally {
        if (!isDisposed) {
          setIsBootstrapping(false);
        }
      }
    }

    loadBootstrap();

    return () => {
      isDisposed = true;
    };
  }, [pageConfig]);

  if (!pageConfig) {
    return null;
  }

  if (isBootstrapping) {
    return (
      <main className="migrationAppShell">
        <section className="migrationThreadsSection">
          <div className="migrationInlineLoader" aria-live="polite">
            <div className="app-page-loader-spinner" aria-hidden="true"></div>
            <div className="app-page-loader-text">Loading migration preview bootstrap...</div>
          </div>
        </section>
      </main>
    );
  }

  if (!config) {
    return (
      <main className="migrationAppShell">
        <section className="migrationThreadsSection">
          <div className="migrationStateCard migrationStateCardError">
            <h1 className="migrationStateTitle">Migration preview could not start</h1>
            <p className="migrationStateCopy">{bootstrapError || "Preview bootstrap returned no usable data."}</p>
          </div>
        </section>
      </main>
    );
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
