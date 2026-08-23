import type {
  MigrationBootstrapChatQuery,
  MigrationCallMediaFetchQuery,
  MigrationChatBootstrapResponse,
  MigrationChatFetchQuery,
  MigrationRecentBootstrapResponse,
  MigrationRecentReadStateQuery,
  MigrationRecentVersionedQuery
} from "@afteru/shared";
import { buildMigrationQueryParams, migrationApiRoutes } from "@afteru/shared";
import type {
  MigrationCallTransportContext,
  MigrationChatTransportContext,
  MigrationNotificationTransportContext,
  MigrationPageConfig,
  MigrationRecentTransportContext,
  MigrationRuntimeConfig,
  MigrationTransportContext
} from "./migrationTypes";

function normalizeString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function normalizeNumber(value: unknown, fallbackValue: number): number {
  const nextValue = Number(value);
  return Number.isFinite(nextValue) ? nextValue : fallbackValue;
}

export function normalizeEmailInput(value: string) {
  return value.trim().toLowerCase();
}

function buildMigrationApiUrl(baseUrl: string, path: string, searchParams?: URLSearchParams) {
  const normalizedBaseUrl = baseUrl.trim().replace(/\/+$/u, "");
  if (normalizedBaseUrl === "") {
    throw new Error("backendApiUrl is required when backendKind is set to api.");
  }

  const query = searchParams?.toString() || "";
  return `${normalizedBaseUrl}${path}${query !== "" ? `?${query}` : ""}`;
}

export function readMigrationPageConfig(): MigrationPageConfig | null {
  const runtimeConfig = window.AfteruMigrationConfig || {};
  if (!window.AfteruMigrationConfig) {
    const currentPath = window.location.pathname.replace(/\/+$/u, "") || "/";
    const isRecentPreviewPath = currentPath === "/react-recent-preview" || currentPath === "/home" || currentPath === "/home.php";
    const isChatPreviewPath = currentPath === "/react-chat-preview" || currentPath === "/chat" || currentPath === "/chat.php";
    if (!isRecentPreviewPath && !isChatPreviewPath) {
      return null;
    }

    const searchParams = new URLSearchParams(window.location.search);
    return {
      backendKind: "api",
      backendApiUrl: window.location.origin,
      pageTitle: isChatPreviewPath ? "Afteru" : "صفحه اصلی",
      pageKind: isChatPreviewPath ? "chatPreview" : "recentThreads",
      bootstrapApiUrl: "api",
      reactChatPreviewUrl: "/chat",
      reactRecentPreviewUrl: "/home",
      legacyChatUrl: "",
      legacyHomeUrl: "",
      pollIntervalMs: 12000,
      cid: normalizeString(searchParams.get("cid")),
      gid: normalizeString(searchParams.get("gid")),
      autoAnswerCallSessionId: normalizeString(searchParams.get("answer_call")).trim().toLowerCase()
    };
  }

  const pageKind = runtimeConfig.pageKind === "chatPreview" ? "chatPreview" : "recentThreads";

  return {
    backendKind: runtimeConfig.backendKind === "api" ? "api" : "php",
    backendApiUrl: normalizeString(runtimeConfig.backendApiUrl),
    pageTitle: normalizeString(runtimeConfig.pageTitle) || (pageKind === "chatPreview" ? "Afteru" : "صفحه اصلی"),
    pageKind,
    bootstrapApiUrl: normalizeString(runtimeConfig.bootstrapApiUrl) || "api",
    reactChatPreviewUrl: normalizeString(runtimeConfig.reactChatPreviewUrl) || "/chat",
    reactRecentPreviewUrl: normalizeString(runtimeConfig.reactRecentPreviewUrl) || "/home",
    legacyChatUrl: normalizeString(runtimeConfig.legacyChatUrl),
    legacyHomeUrl: normalizeString(runtimeConfig.legacyHomeUrl),
    pollIntervalMs: Math.max(3000, normalizeNumber(runtimeConfig.pollIntervalMs, 12000)),
    cid: normalizeString(runtimeConfig.cid),
    gid: normalizeString(runtimeConfig.gid),
    autoAnswerCallSessionId: normalizeString(runtimeConfig.autoAnswerCallSessionId).trim().toLowerCase()
  };
}

export function buildPreviewBootstrapUrl(config: MigrationPageConfig) {
  if (config.backendKind === "api") {
    const searchParams = buildMigrationQueryParams({
      cid: config.pageKind === "chatPreview" && !config.gid ? config.cid : undefined,
      gid: config.pageKind === "chatPreview" ? config.gid : undefined
    } satisfies MigrationBootstrapChatQuery);

    return buildMigrationApiUrl(
      config.backendApiUrl,
      config.pageKind === "chatPreview" ? migrationApiRoutes.bootstrapChat : migrationApiRoutes.bootstrapRecent,
      searchParams
    );
  }

  const params = buildMigrationQueryParams({
    action: config.pageKind === "chatPreview" ? "react_chat_preview_bootstrap" : "react_recent_preview_bootstrap",
    cid: config.pageKind === "chatPreview" && !config.gid ? config.cid : undefined,
    gid: config.pageKind === "chatPreview" ? config.gid : undefined
  });

  return `${config.bootstrapApiUrl}?${params.toString()}`;
}

export function buildRuntimeConfigFromRecentBootstrap(
  pageConfig: MigrationPageConfig,
  bootstrap: MigrationRecentBootstrapResponse
): MigrationRuntimeConfig {
  return {
    ...pageConfig,
    pageTitle: bootstrap.pageTitle || pageConfig.pageTitle,
    pollIntervalMs: Math.max(3000, bootstrap.pollIntervalMs || pageConfig.pollIntervalMs),
    recentThreadsApiUrl: bootstrap.recentThreadsApiUrl || pageConfig.bootstrapApiUrl,
    chatFetchApiUrl: pageConfig.bootstrapApiUrl,
    threadType: "direct",
    threadTitle: "",
    threadSubtitle: "",
    threadAvatarUrl: "",
    threadAvatarInitial: "؟",
    myEmail: bootstrap.currentUserEmail,
    apiUrl: pageConfig.bootstrapApiUrl,
    csrfToken: bootstrap.csrfToken,
    emailNameMap: {},
    emailAvatarMap: {},
    otherEmail: "",
    otherPublicKey: null,
    groupMemberKeys: {},
    groupMembers: [],
    groupMemberCount: 0,
    canManageGroup: false,
    settingsUrl: bootstrap.settingsUrl,
    logoutApiUrl: bootstrap.logoutApiUrl || pageConfig.bootstrapApiUrl,
    showAppDownload: bootstrap.showAppDownload,
    appDownloadUrl: bootstrap.appDownloadUrl,
    currentUserDisplayName: bootstrap.currentUserName || bootstrap.currentUserEmail,
    currentUserAvatarUrl: bootstrap.currentUserAvatarUrl,
    currentUserAvatarInitial: bootstrap.currentUserAvatarInitial || "؟",
    noticeAdminChatUrl: bootstrap.noticeAdminChatUrl,
    siteNotice: bootstrap.siteNotice,
    legacyHomeUrl: bootstrap.legacyHomeUrl || pageConfig.legacyHomeUrl,
    uploadLimits: {
      imageMaxBytes: 0,
      imageMaxLabel: "",
      enableVideoUploads: false,
      videoMaxBytes: 0,
      videoMaxLabel: "",
      audioMaxBytes: 0,
      audioMaxLabel: "",
      pdfMaxBytes: 0,
      pdfMaxLabel: "",
      enableVoiceMessages: false,
      voiceMaxBytes: 0,
      voiceMaxDurationSeconds: 90,
      voiceRecordingBitsPerSecond: 24000,
      callAudioMaxBytes: 0,
      callAudioMaxDurationSeconds: 20,
      callVideoMaxBytes: 0,
      callVideoMaxDurationSeconds: 4,
      mediaRetentionHours: 24
    },
    currentUserCrypto: null
  };
}

export function buildRuntimeConfigFromChatBootstrap(
  pageConfig: MigrationPageConfig,
  bootstrap: MigrationChatBootstrapResponse
): MigrationRuntimeConfig {
  return {
    ...pageConfig,
    pageTitle: bootstrap.pageTitle || pageConfig.pageTitle,
    pollIntervalMs: Math.max(3000, bootstrap.pollIntervalMs || pageConfig.pollIntervalMs),
    recentThreadsApiUrl: pageConfig.bootstrapApiUrl,
    chatFetchApiUrl: bootstrap.chatFetchApiUrl || pageConfig.bootstrapApiUrl,
    threadType: bootstrap.threadType === "group" ? "group" : "direct",
    threadTitle: bootstrap.threadTitle || "گفت‌وگو",
    threadSubtitle: bootstrap.threadSubtitle,
    threadAvatarUrl: bootstrap.threadAvatarUrl,
    threadAvatarInitial: bootstrap.threadAvatarInitial || "؟",
    cid: bootstrap.cid || pageConfig.cid,
    gid: bootstrap.gid || pageConfig.gid,
    myEmail: bootstrap.myEmail,
    apiUrl: bootstrap.apiUrl || pageConfig.bootstrapApiUrl,
    csrfToken: bootstrap.csrfToken,
    emailNameMap: bootstrap.emailNameMap,
    emailAvatarMap: bootstrap.emailAvatarMap,
    otherEmail: bootstrap.otherEmail,
    otherPublicKey: bootstrap.otherPublicKey,
    groupMemberKeys: bootstrap.groupMemberKeys,
    groupMembers: bootstrap.groupMembers,
    groupMemberCount: bootstrap.groupMemberCount,
    canManageGroup: bootstrap.canManageGroup,
    settingsUrl: "",
    logoutApiUrl: "",
    showAppDownload: false,
    appDownloadUrl: "",
    currentUserDisplayName: "",
    currentUserAvatarUrl: "",
    currentUserAvatarInitial: "؟",
    noticeAdminChatUrl: "",
    siteNotice: bootstrap.siteNotice,
    uploadLimits: {
      imageMaxBytes: bootstrap.uploadLimits.imageMaxBytes,
      imageMaxLabel: bootstrap.uploadLimits.imageMaxLabel,
      enableVideoUploads: bootstrap.uploadLimits.enableVideoUploads,
      videoMaxBytes: bootstrap.uploadLimits.videoMaxBytes,
      videoMaxLabel: bootstrap.uploadLimits.videoMaxLabel,
      audioMaxBytes: bootstrap.uploadLimits.audioMaxBytes,
      audioMaxLabel: bootstrap.uploadLimits.audioMaxLabel,
      pdfMaxBytes: bootstrap.uploadLimits.pdfMaxBytes,
      pdfMaxLabel: bootstrap.uploadLimits.pdfMaxLabel,
      enableVoiceMessages: bootstrap.uploadLimits.enableVoiceMessages,
      voiceMaxBytes: bootstrap.uploadLimits.voiceMaxBytes,
      voiceMaxDurationSeconds: bootstrap.uploadLimits.voiceMaxDurationSeconds,
      voiceRecordingBitsPerSecond: bootstrap.uploadLimits.voiceRecordingBitsPerSecond,
      callAudioMaxBytes: bootstrap.uploadLimits.callAudioMaxBytes,
      callAudioMaxDurationSeconds: bootstrap.uploadLimits.callAudioMaxDurationSeconds,
      callVideoMaxBytes: bootstrap.uploadLimits.callVideoMaxBytes,
      callVideoMaxDurationSeconds: bootstrap.uploadLimits.callVideoMaxDurationSeconds,
      mediaRetentionHours: bootstrap.uploadLimits.mediaRetentionHours
    },
    currentUserCrypto: bootstrap.currentUserCrypto
  };
}

export function buildRecentThreadsUrl(
  config: MigrationRecentTransportContext,
  version: number,
  limit = 10,
  offset = 0
) {
  const params = buildMigrationQueryParams({
    limit: String(Math.max(1, limit)),
    offset: String(Math.max(0, offset)),
    since: version > 0 ? String(version) : undefined
  });

  if (config.backendKind === "api") {
    return buildMigrationApiUrl(config.backendApiUrl, migrationApiRoutes.recentThreads, params);
  }

  return `${config.recentThreadsApiUrl}?${buildMigrationQueryParams({
    action: "recent_threads",
    limit: params.get("limit") || undefined,
    offset: params.get("offset") || undefined,
    since: params.get("since") || undefined
  }).toString()}`;
}

export function buildRecentIncomingCallPollUrl(
  config: MigrationRecentTransportContext,
  version: number
) {
  const params = buildMigrationQueryParams({
    since: version > 0 ? String(version) : undefined
  } satisfies MigrationRecentVersionedQuery);

  if (config.backendKind === "api") {
    return buildMigrationApiUrl(config.backendApiUrl, migrationApiRoutes.recentIncomingCalls, params);
  }

  return `${config.recentThreadsApiUrl}?${buildMigrationQueryParams({
    action: "incoming_calls",
    since: params.get("since") || undefined
  }).toString()}`;
}

export function buildRecentMessageNotificationsUrl(
  config: MigrationRecentTransportContext,
  version: number
) {
  const params = buildMigrationQueryParams({
    since: version > 0 ? String(version) : undefined
  } satisfies MigrationRecentVersionedQuery);

  if (config.backendKind === "api") {
    return buildMigrationApiUrl(config.backendApiUrl, migrationApiRoutes.recentMessageNotifications, params);
  }

  return `${config.recentThreadsApiUrl}?${buildMigrationQueryParams({
    action: "message_notifications",
    since: params.get("since") || undefined
  }).toString()}`;
}

export function buildRecentReadStateUrl(
  config: MigrationRecentTransportContext,
  cid: string
) {
  const params = buildMigrationQueryParams({
    cid
  } satisfies MigrationRecentReadStateQuery);

  if (config.backendKind === "api") {
    return buildMigrationApiUrl(config.backendApiUrl, migrationApiRoutes.recentReadState, params);
  }

  return `${config.recentThreadsApiUrl}?${buildMigrationQueryParams({
    action: "read_state",
    cid
  }).toString()}`;
}

export function buildRecentHomeSearchUrl(
  config: MigrationTransportContext
) {
  return config.backendKind === "api"
    ? buildMigrationApiUrl(config.backendApiUrl, migrationApiRoutes.recentHomeSearch)
    : config.apiUrl;
}

export function buildRecentHomeCreateGroupUrl(
  config: MigrationTransportContext
) {
  return config.backendKind === "api"
    ? buildMigrationApiUrl(config.backendApiUrl, migrationApiRoutes.recentHomeCreateGroup)
    : config.apiUrl;
}

export function buildRecentHomeLogoutUrl(
  config: MigrationRecentTransportContext
) {
  if (config.backendKind === "api") {
    return buildMigrationApiUrl(config.backendApiUrl, migrationApiRoutes.recentHomeLogout);
  }

  return config.logoutApiUrl || config.apiUrl;
}

export function buildNotificationPushPublicKeyUrl(
  config: MigrationNotificationTransportContext
) {
  if (config.backendKind === "api") {
    return buildMigrationApiUrl(config.backendApiUrl, migrationApiRoutes.notificationPushPublicKey);
  }

  const params = buildMigrationQueryParams({
    action: "push_public_key"
  });
  return `${config.apiUrl}?${params.toString()}`;
}

export function buildNotificationPushPollUrl(
  config: MigrationNotificationTransportContext
) {
  if (config.backendKind === "api") {
    return buildMigrationApiUrl(config.backendApiUrl, migrationApiRoutes.notificationPushPoll);
  }

  const params = buildMigrationQueryParams({
    action: "push_poll"
  });
  return `${config.apiUrl}?${params.toString()}`;
}

export function buildNotificationPushAckUrl(
  config: MigrationNotificationTransportContext
) {
  return config.backendKind === "api"
    ? buildMigrationApiUrl(config.backendApiUrl, migrationApiRoutes.notificationPushAck)
    : config.apiUrl;
}

export function buildNotificationPushSubscribeUrl(
  config: MigrationNotificationTransportContext
) {
  return config.backendKind === "api"
    ? buildMigrationApiUrl(config.backendApiUrl, migrationApiRoutes.notificationPushSubscribe)
    : config.apiUrl;
}

export function buildNotificationPushUnsubscribeUrl(
  config: MigrationNotificationTransportContext
) {
  return config.backendKind === "api"
    ? buildMigrationApiUrl(config.backendApiUrl, migrationApiRoutes.notificationPushUnsubscribe)
    : config.apiUrl;
}

export function buildNotificationPushTestUrl(
  config: MigrationNotificationTransportContext
) {
  return config.backendKind === "api"
    ? buildMigrationApiUrl(config.backendApiUrl, migrationApiRoutes.notificationPushTest)
    : config.apiUrl;
}

export function buildChatFetchUrl(
  config: MigrationChatTransportContext,
  lastCursorTime: number,
  beforeCursorTime = 0,
  limit = 0
) {
  const params = buildMigrationQueryParams({
    before: beforeCursorTime > 0 ? String(beforeCursorTime) : undefined,
    cid: config.gid ? undefined : config.cid,
    gid: config.gid || undefined,
    last: lastCursorTime > 0 ? String(lastCursorTime) : undefined,
    limit: limit > 0 ? String(limit) : undefined
  } satisfies MigrationChatFetchQuery);

  if (config.backendKind === "api") {
    return buildMigrationApiUrl(config.backendApiUrl, migrationApiRoutes.chatFetch, params);
  }

  return `${config.chatFetchApiUrl}?${buildMigrationQueryParams({
    action: "fetch",
    before: params.get("before") || undefined,
    cid: params.get("cid") || undefined,
    gid: params.get("gid") || undefined,
    include_meta: "1",
    last: params.get("last") || undefined,
    limit: params.get("limit") || undefined,
    peek: "1"
  }).toString()}`;
}

export function buildChatSendUrl(config: MigrationTransportContext) {
  return config.backendKind === "api"
    ? buildMigrationApiUrl(config.backendApiUrl, migrationApiRoutes.chatSend)
    : config.apiUrl;
}

export function buildChatEditOwnMessageUrl(config: MigrationTransportContext) {
  return config.backendKind === "api"
    ? buildMigrationApiUrl(config.backendApiUrl, migrationApiRoutes.chatEditOwnMessage)
    : config.apiUrl;
}

export function buildChatDeleteMessageForMeUrl(
  config: MigrationTransportContext
) {
  return config.backendKind === "api"
    ? buildMigrationApiUrl(config.backendApiUrl, migrationApiRoutes.chatDeleteMessageForMe)
    : config.apiUrl;
}

export function buildChatClearForMeUrl(config: MigrationTransportContext) {
  return config.backendKind === "api"
    ? buildMigrationApiUrl(config.backendApiUrl, migrationApiRoutes.chatClearForMe)
    : config.apiUrl;
}

export function buildChatReactMessageUrl(config: MigrationTransportContext) {
  return config.backendKind === "api"
    ? buildMigrationApiUrl(config.backendApiUrl, migrationApiRoutes.chatReactMessage)
    : config.apiUrl;
}

export function buildChatMarkVoicePlayedUrl(
  config: MigrationTransportContext
) {
  return config.backendKind === "api"
    ? buildMigrationApiUrl(config.backendApiUrl, migrationApiRoutes.chatMarkVoicePlayed)
    : config.apiUrl;
}

export function buildCallAudioFetchUrl(
  config: MigrationCallTransportContext,
  sessionId: string,
  afterSeq: number
) {
  const params = buildMigrationQueryParams({
    cid: config.cid,
    session_id: sessionId,
    after_seq: String(Math.max(0, afterSeq))
  } satisfies MigrationCallMediaFetchQuery);

  if (config.backendKind === "api") {
    return buildMigrationApiUrl(config.backendApiUrl, migrationApiRoutes.callAudioFetch, params);
  }

  return `${config.apiUrl}?${buildMigrationQueryParams({
    action: "call_audio_fetch",
    after_seq: params.get("after_seq") || undefined,
    cid: config.cid,
    session_id: sessionId
  }).toString()}`;
}

export function buildCallVideoFetchUrl(
  config: MigrationCallTransportContext,
  sessionId: string,
  afterSeq: number
) {
  const params = buildMigrationQueryParams({
    cid: config.cid,
    session_id: sessionId,
    after_seq: String(Math.max(0, afterSeq))
  } satisfies MigrationCallMediaFetchQuery);

  if (config.backendKind === "api") {
    return buildMigrationApiUrl(config.backendApiUrl, migrationApiRoutes.callVideoFetch, params);
  }

  return `${config.apiUrl}?${buildMigrationQueryParams({
    action: "call_video_fetch",
    after_seq: params.get("after_seq") || undefined,
    cid: config.cid,
    session_id: sessionId
  }).toString()}`;
}

export function buildCallActionUrl(config: MigrationTransportContext) {
  return config.backendKind === "api"
    ? buildMigrationApiUrl(config.backendApiUrl, migrationApiRoutes.callAction)
    : config.apiUrl;
}
