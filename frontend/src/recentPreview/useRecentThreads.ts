import { useEffect, useRef, useState } from "react";
import type { RecentThreadItem } from "@afteru/shared";
import { buildMigrationBrowserRuntime, buildMigrationServiceWorkerPollConfig } from "../preview/migrationRuntimeContext";
import { fetchRecentThreadsPage } from "./recentDataService";
import type { RecentThreadsController } from "./recentHomeTypes";
import type {
  MigrationServiceWorkerMessage,
  MigrationThreadAttentionSnapshotItem
} from "../migrationTypes";

const RECENT_THREADS_PAGE_SIZE = 10;

function buildSnapshotStorageKey(myEmail: string) {
  return `message-notification-snapshot:${myEmail.trim().toLowerCase()}`;
}

function buildThreadAttentionSnapshot(threads: RecentThreadItem[]) {
  return threads.reduce<Record<string, MigrationThreadAttentionSnapshotItem>>((nextSnapshot, thread) => {
    nextSnapshot[thread.threadId] = {
      hasUnseenReaction: thread.hasUnseenReaction,
      latestReactionAt: thread.latestReactionAt,
      latestUnreadAt: thread.latestUnreadAt,
      notificationPreview: thread.notificationPreview,
      notificationSenderLabel: thread.notificationSenderLabel,
      threadId: thread.threadId,
      threadType: thread.type,
      unread: thread.unread,
      url: thread.url
    };
    return nextSnapshot;
  }, {});
}

function attentionTitle(baseTitle: string, threads: RecentThreadItem[]) {
  const unreadCount = threads.reduce((total, thread) => total + Math.max(0, thread.unread), 0);
  const hasReactionOnlyActivity = threads.some((thread) => thread.unread <= 0 && thread.hasUnseenReaction);
  if (unreadCount > 0) {
    return `(${unreadCount}) ${baseTitle}`;
  }
  if (hasReactionOnlyActivity) {
    return `(•) ${baseTitle}`;
  }
  return baseTitle;
}

function shouldShowBrowserNotification() {
  if (!window.SiteNotifications || typeof window.SiteNotifications.permission !== "function") {
    return false;
  }

  if (window.SiteNotifications.permission() !== "granted") {
    return false;
  }

  if (document.hidden) {
    return true;
  }

  return typeof document.hasFocus === "function" ? !document.hasFocus() : false;
}

function isIOSStandaloneMode() {
  const isAppleMobile = /iPad|iPhone|iPod/.test(navigator.userAgent || "")
    || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (!isAppleMobile) {
    return false;
  }

  const standaloneByNavigator = typeof navigator !== "undefined" && "standalone" in navigator && navigator.standalone === true;
  const standaloneByMedia = typeof window.matchMedia === "function" && window.matchMedia("(display-mode: standalone)").matches;
  return !!(standaloneByNavigator || standaloneByMedia);
}

function notificationTitle(thread: RecentThreadItem) {
  const senderLabel = thread.notificationSenderLabel.trim();
  const isReactionOnly = thread.unread <= 0 && thread.hasUnseenReaction;
  if (isReactionOnly) {
    if (thread.type === "group") {
      return `واکنش جدید در ${thread.label || "گروه"}`;
    }
    if (senderLabel !== "") {
      return `واکنش جدید در چت با ${senderLabel}`;
    }
    return "واکنش جدید";
  }

  if (thread.type === "group") {
    return `پیام جدید در ${thread.label || "گروه"}`;
  }
  if (senderLabel !== "") {
    return `پیام جدید از ${senderLabel}`;
  }
  return "پیام جدید";
}

function notificationBody(thread: RecentThreadItem) {
  const senderLabel = thread.notificationSenderLabel.trim();
  const preview = thread.notificationPreview.trim() || "پیام جدید";
  if (thread.unread <= 0 && thread.hasUnseenReaction) {
    return preview;
  }
  if (thread.type === "group" && senderLabel !== "") {
    return `${senderLabel}: ${preview}`;
  }
  return preview;
}

function attentionTitleFromSnapshot(
  baseTitle: string,
  snapshot: Record<string, MigrationThreadAttentionSnapshotItem>
) {
  const snapshotThreads = Object.values(snapshot).map((thread) => ({
    hasUnseenReaction: thread.hasUnseenReaction,
    latestReactionAt: thread.latestReactionAt,
    latestUnreadAt: thread.latestUnreadAt,
    threadId: thread.threadId,
    unread: thread.unread
  })) as Array<Pick<RecentThreadItem, "hasUnseenReaction" | "latestReactionAt" | "latestUnreadAt" | "threadId" | "unread">>;

  const unreadCount = snapshotThreads.reduce((total, thread) => total + Math.max(0, thread.unread), 0);
  const hasReactionOnlyActivity = snapshotThreads.some((thread) => thread.unread <= 0 && thread.hasUnseenReaction);
  if (unreadCount > 0) {
    return `(${unreadCount}) ${baseTitle}`;
  }
  if (hasReactionOnlyActivity) {
    return `(•) ${baseTitle}`;
  }
  return baseTitle;
}

function applySnapshotToThreads(
  threads: RecentThreadItem[],
  snapshot: Record<string, MigrationThreadAttentionSnapshotItem>
) {
  return threads.map((thread) => {
    const snapshotThread = snapshot[thread.threadId];
    if (!snapshotThread) {
      return thread;
    }

    return {
      ...thread,
      hasUnseenReaction: snapshotThread.hasUnseenReaction,
      latestReactionAt: snapshotThread.latestReactionAt,
      latestUnreadAt: snapshotThread.latestUnreadAt,
      notificationPreview: snapshotThread.notificationPreview,
      notificationSenderLabel: snapshotThread.notificationSenderLabel,
      unread: snapshotThread.unread
    };
  });
}

export function useRecentThreads(
  config: {
    apiUrl: string;
    backendApiUrl: string;
    backendKind: "php" | "api";
    logoutApiUrl: string;
    myEmail: string;
    pageTitle: string;
    pollIntervalMs: number;
    recentThreadsApiUrl: string;
  }
): RecentThreadsController {
  const [threads, setThreads] = useState<RecentThreadItem[]>([]);
  const [errorMessage, setErrorMessage] = useState("");
  const [hasMore, setHasMore] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const versionRef = useRef(0);
  const pollTimerRef = useRef(0);
  const visibleLimitRef = useRef(RECENT_THREADS_PAGE_SIZE);
  const originalDocumentTitleRef = useRef("");
  const isDisposedRef = useRef(false);
  const snapshotRef = useRef<Record<string, MigrationThreadAttentionSnapshotItem>>({});
  const hasPrimedSnapshotRef = useRef(false);

  function syncBackgroundNotifications() {
    const bridge = window.AfteruAndroid;
    if (!bridge) {
      return;
    }
    const runtime = buildMigrationBrowserRuntime(config);

    const enabled = !!window.SiteNotifications
      && typeof window.SiteNotifications.permission === "function"
      && window.SiteNotifications.permission() === "granted";

    if (typeof bridge.configureBackgroundNotifications === "function") {
      try {
        bridge.configureBackgroundNotifications(runtime.absoluteApiUrl, enabled);
      } catch {
      }
    }

    if (typeof bridge.updateBackgroundNotificationSnapshot === "function") {
      try {
        bridge.updateBackgroundNotificationSnapshot(JSON.stringify(snapshotRef.current));
      } catch {
      }
    }
  }

  function sendToServiceWorker(message: MigrationServiceWorkerMessage) {
    if (!navigator.serviceWorker) {
      return;
    }

    void navigator.serviceWorker.ready.then((registration) => {
      registration.active?.postMessage(message as MigrationServiceWorkerMessage);
    }).catch(() => {});
  }

  function applyThreadAttention(nextThreads: RecentThreadItem[], version = versionRef.current) {
    const storageKey = buildSnapshotStorageKey(config.myEmail);
    const nextSnapshot = buildThreadAttentionSnapshot(nextThreads);
    originalDocumentTitleRef.current = originalDocumentTitleRef.current || document.title || config.pageTitle;
    document.title = attentionTitle(originalDocumentTitleRef.current, nextThreads);
    snapshotRef.current = nextSnapshot;
    hasPrimedSnapshotRef.current = true;

    try {
      window.localStorage.setItem(storageKey, JSON.stringify(nextSnapshot));
      window.localStorage.setItem(`${storageKey}:version`, String(Math.max(0, version)));
    } catch {
    }

    syncBackgroundNotifications();
  }

  function scheduleLoadThreads(delayMs: number) {
    window.clearTimeout(pollTimerRef.current);
    pollTimerRef.current = window.setTimeout(() => {
      void loadThreads();
    }, Math.max(900, delayMs));
  }

  async function loadThreads() {
    try {
      const response = await fetchRecentThreadsPage(config, versionRef.current, visibleLimitRef.current, 0);
      if (isDisposedRef.current) {
        return;
      }

      if (!response.unchanged) {
        const previousSnapshot = snapshotRef.current;
        const nextSnapshot = buildThreadAttentionSnapshot(response.threads);
        setThreads(response.threads);
        setHasMore(response.hasMore);
        if (hasPrimedSnapshotRef.current && shouldShowBrowserNotification()) {
          response.threads.forEach((thread) => {
            const previousThread = previousSnapshot[thread.threadId];
            const nextUnreadCount = Math.max(0, thread.unread);
            const nextUnreadTime = Math.max(0, thread.latestUnreadAt);
            const nextReactionTime = Math.max(0, thread.latestReactionAt);
            const previousUnreadTime = previousThread ? Math.max(0, previousThread.latestUnreadAt) : 0;
            const previousReactionTime = previousThread ? Math.max(0, previousThread.latestReactionAt) : 0;
            const hasReactionOnlyActivity = nextUnreadCount <= 0 && thread.hasUnseenReaction;
            const hasNewUnread = nextUnreadCount > 0 && nextUnreadTime > previousUnreadTime;
            const hasNewReactionOnly = hasReactionOnlyActivity && nextReactionTime > previousReactionTime;
            if (!hasNewUnread && !hasNewReactionOnly) {
              return;
            }

            void window.SiteNotifications?.showNotification(notificationTitle(thread), {
              body: notificationBody(thread),
              icon: "icon.png",
              tag: thread.threadId,
              url: thread.url
            });
          });
        }
        snapshotRef.current = nextSnapshot;
        applyThreadAttention(response.threads, response.version);
      }

      versionRef.current = response.version > 0 ? response.version : versionRef.current;
      setErrorMessage("");
      setIsLoading(false);
    } catch (error) {
      if (isDisposedRef.current) {
        return;
      }
      setErrorMessage(error instanceof Error ? error.message : "بارگذاری گفتگوهای اخیر انجام نشد.");
      setIsLoading(false);
    } finally {
      if (!isDisposedRef.current) {
        scheduleLoadThreads(config.pollIntervalMs);
      }
    }
  }

  async function handleLoadMore() {
    if (isLoadingMore || !hasMore) {
      return;
    }

    setIsLoadingMore(true);
    try {
      const response = await fetchRecentThreadsPage(config, 0, RECENT_THREADS_PAGE_SIZE, threads.length);
      if (isDisposedRef.current) {
        return;
      }

      setThreads((currentThreads) => {
        const existingIds = new Set(currentThreads.map((thread) => thread.threadId));
        const appendedThreads = response.threads.filter((thread) => !existingIds.has(thread.threadId));
        const nextThreads = [...currentThreads, ...appendedThreads];
        visibleLimitRef.current = Math.max(RECENT_THREADS_PAGE_SIZE, nextThreads.length);
        applyThreadAttention(nextThreads, response.version || versionRef.current);
        return nextThreads;
      });
      setHasMore(response.hasMore);
      versionRef.current = response.version > 0 ? response.version : versionRef.current;
      setErrorMessage("");
    } catch (error) {
      if (!isDisposedRef.current) {
        setErrorMessage(error instanceof Error ? error.message : "بارگذاری گفتگوهای بیشتر انجام نشد.");
      }
    } finally {
      if (!isDisposedRef.current) {
        setIsLoadingMore(false);
      }
    }
  }

  useEffect(() => {
    isDisposedRef.current = false;
    originalDocumentTitleRef.current = document.title || config.pageTitle;

    try {
      const savedSnapshot = window.localStorage.getItem(buildSnapshotStorageKey(config.myEmail));
      if (savedSnapshot) {
        const parsedSnapshot = JSON.parse(savedSnapshot) as Record<string, MigrationThreadAttentionSnapshotItem>;
        snapshotRef.current = parsedSnapshot;
        hasPrimedSnapshotRef.current = Object.keys(parsedSnapshot).length > 0;
        document.title = attentionTitleFromSnapshot(originalDocumentTitleRef.current, parsedSnapshot);
      }
    } catch {
    }

    void loadThreads();

    function handleStorage(event: StorageEvent) {
      const storageKey = buildSnapshotStorageKey(config.myEmail);
      if (event.key !== storageKey && event.key !== `${storageKey}:version`) {
        return;
      }

      try {
        const savedSnapshot = window.localStorage.getItem(storageKey);
        if (!savedSnapshot) {
          snapshotRef.current = {};
          hasPrimedSnapshotRef.current = false;
          document.title = originalDocumentTitleRef.current;
          return;
        }

        const parsedSnapshot = JSON.parse(savedSnapshot) as Record<string, MigrationThreadAttentionSnapshotItem>;
        snapshotRef.current = parsedSnapshot;
        hasPrimedSnapshotRef.current = Object.keys(parsedSnapshot).length > 0;
        setThreads((currentThreads) => {
          const nextThreads = applySnapshotToThreads(currentThreads, parsedSnapshot);
          document.title = attentionTitle(originalDocumentTitleRef.current, nextThreads);
          return nextThreads;
        });
      } catch {
      }
    }

    function handleFocus() {
      scheduleLoadThreads(900);
    }

    function handleOnline() {
      scheduleLoadThreads(1200);
    }

    function handleVisibilityChange() {
      if (document.hidden) {
        if (isIOSStandaloneMode()) {
          scheduleLoadThreads(1200);
          return;
        }

        window.clearTimeout(pollTimerRef.current);
        sendToServiceWorker({
          type: "notification-poll-start",
          pollConfig: buildMigrationServiceWorkerPollConfig(config, versionRef.current),
          snapshot: snapshotRef.current,
          version: versionRef.current
        });
        syncBackgroundNotifications();
        return;
      }

      sendToServiceWorker({ type: "notification-poll-stop" });
      syncBackgroundNotifications();
      scheduleLoadThreads(1200);
    }

    function handleBeforeUnload() {
      sendToServiceWorker({ type: "notification-poll-stop" });
    }

    window.SiteTabAttention = {
      markThreadRead(threadId: string) {
        if (threadId.trim() === "") {
          return false;
        }
        handleThreadOpen(threadId);
        return true;
      },
      refreshNow() {
        scheduleLoadThreads(900);
      }
    };
    window.refreshRecentChatsNow = () => {
      scheduleLoadThreads(900);
    };

    window.addEventListener("storage", handleStorage);
    window.addEventListener("focus", handleFocus);
    window.addEventListener("online", handleOnline);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("beforeunload", handleBeforeUnload);
    syncBackgroundNotifications();

    return () => {
      isDisposedRef.current = true;
      window.clearTimeout(pollTimerRef.current);
      document.title = originalDocumentTitleRef.current || config.pageTitle;
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener("focus", handleFocus);
      window.removeEventListener("online", handleOnline);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("beforeunload", handleBeforeUnload);
      delete window.SiteTabAttention;
      delete window.refreshRecentChatsNow;
    };
  }, [config.apiUrl, config.backendApiUrl, config.backendKind, config.myEmail, config.pageTitle, config.pollIntervalMs, config.recentThreadsApiUrl]);

  function handleThreadOpen(threadId: string) {
    if (threadId.trim() === "") {
      return;
    }

    setThreads((currentThreads) => {
      const nextThreads = currentThreads.map((thread) => (
        thread.threadId === threadId
          ? {
              ...thread,
              hasUnseenReaction: false,
              latestReactionAt: 0,
              latestUnreadAt: 0,
              unread: 0
            }
          : thread
      ));
      applyThreadAttention(nextThreads);
      return nextThreads;
    });
  }

  return {
    errorMessage,
    handleLoadMore,
    handleThreadOpen,
    hasMore,
    isLoading,
    isLoadingMore,
    threads
  };
}
