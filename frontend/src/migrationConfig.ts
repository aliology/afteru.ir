import type {
  PhpChatPreviewBootstrapResponse,
  PhpRecentPreviewBootstrapResponse
} from "@afteru/shared";
import type {
  MigrationPageConfig,
  MigrationRuntimeConfig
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

export function readMigrationPageConfig(): MigrationPageConfig {
  const runtimeConfig = window.AfteruMigrationConfig || {};

  return {
    backendKind: runtimeConfig.backendKind === "api" ? "api" : "php",
    backendApiUrl: normalizeString(runtimeConfig.backendApiUrl),
    pageTitle: normalizeString(runtimeConfig.pageTitle) || "Afteru",
    pageKind: runtimeConfig.pageKind === "chatPreview" ? "chatPreview" : "recentThreads",
    bootstrapApiUrl: normalizeString(runtimeConfig.bootstrapApiUrl) || "api",
    reactChatPreviewUrl: normalizeString(runtimeConfig.reactChatPreviewUrl) || "react-chat-preview",
    reactRecentPreviewUrl: normalizeString(runtimeConfig.reactRecentPreviewUrl) || "react-recent-preview",
    legacyChatUrl: normalizeString(runtimeConfig.legacyChatUrl),
    legacyHomeUrl: normalizeString(runtimeConfig.legacyHomeUrl),
    pollIntervalMs: Math.max(3000, normalizeNumber(runtimeConfig.pollIntervalMs, 12000)),
    cid: normalizeString(runtimeConfig.cid),
    gid: normalizeString(runtimeConfig.gid),
    autoAnswerCallSessionId: normalizeString(runtimeConfig.autoAnswerCallSessionId).trim().toLowerCase()
  };
}

export function buildPreviewBootstrapUrl(config: MigrationPageConfig) {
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

export function buildRuntimeConfigFromRecentBootstrap(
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
    csrfToken: bootstrap.csrf_token,
    emailNameMap: {},
    emailAvatarMap: {},
    otherEmail: "",
    otherPublicKey: null,
    groupMemberKeys: {},
    settingsUrl: bootstrap.settings_url,
    logoutApiUrl: bootstrap.logout_api_url || pageConfig.bootstrapApiUrl,
    showAppDownload: bootstrap.show_app_download,
    appDownloadUrl: bootstrap.app_download_url,
    currentUserDisplayName: bootstrap.current_user_name || bootstrap.current_user_email,
    currentUserAvatarUrl: bootstrap.current_user_avatar_url,
    currentUserAvatarInitial: bootstrap.current_user_avatar_initial || "؟",
    noticeAdminChatUrl: bootstrap.notice_admin_chat_url,
    legacyHomeUrl: bootstrap.legacy_home_url || pageConfig.legacyHomeUrl,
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
  bootstrap: PhpChatPreviewBootstrapResponse
): MigrationRuntimeConfig {
  return {
    ...pageConfig,
    pageTitle: bootstrap.page_title || pageConfig.pageTitle,
    recentThreadsApiUrl: pageConfig.bootstrapApiUrl,
    chatFetchApiUrl: bootstrap.chat_fetch_api_url || pageConfig.bootstrapApiUrl,
    threadType: bootstrap.thread_type === "group" ? "group" : "direct",
    threadTitle: bootstrap.thread_title || "گفت‌وگو",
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
    settingsUrl: "",
    logoutApiUrl: "",
    showAppDownload: false,
    appDownloadUrl: "",
    currentUserDisplayName: "",
    currentUserAvatarUrl: "",
    currentUserAvatarInitial: "؟",
    noticeAdminChatUrl: "",
    uploadLimits: {
      imageMaxBytes: bootstrap.upload_limits.image_max_bytes,
      imageMaxLabel: bootstrap.upload_limits.image_max_label,
      enableVideoUploads: bootstrap.upload_limits.enable_video_uploads,
      videoMaxBytes: bootstrap.upload_limits.video_max_bytes,
      videoMaxLabel: bootstrap.upload_limits.video_max_label,
      audioMaxBytes: bootstrap.upload_limits.audio_max_bytes,
      audioMaxLabel: bootstrap.upload_limits.audio_max_label,
      pdfMaxBytes: bootstrap.upload_limits.pdf_max_bytes,
      pdfMaxLabel: bootstrap.upload_limits.pdf_max_label,
      enableVoiceMessages: bootstrap.upload_limits.enable_voice_messages,
      voiceMaxBytes: bootstrap.upload_limits.voice_max_bytes,
      voiceMaxDurationSeconds: bootstrap.upload_limits.voice_max_duration_seconds,
      voiceRecordingBitsPerSecond: bootstrap.upload_limits.voice_recording_bits_per_second,
      callAudioMaxBytes: bootstrap.upload_limits.call_audio_max_bytes,
      callAudioMaxDurationSeconds: bootstrap.upload_limits.call_audio_max_duration_seconds,
      callVideoMaxBytes: bootstrap.upload_limits.call_video_max_bytes,
      callVideoMaxDurationSeconds: bootstrap.upload_limits.call_video_max_duration_seconds,
      mediaRetentionHours: bootstrap.upload_limits.media_retention_hours
    },
    currentUserCrypto: bootstrap.current_user_crypto
  };
}

export function buildRecentThreadsUrl(apiUrl: string, version: number) {
  const params = new URLSearchParams({
    action: "message_notifications"
  });

  if (version > 0) {
    params.set("since", String(version));
  }

  return `${apiUrl}?${params.toString()}`;
}

export function buildChatFetchUrl(config: MigrationRuntimeConfig, lastCursorTime: number, beforeCursorTime = 0, limit = 0) {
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
  if (beforeCursorTime > 0) {
    params.set("before", String(beforeCursorTime));
  }
  if (limit > 0) {
    params.set("limit", String(limit));
  }

  return `${config.chatFetchApiUrl}?${params.toString()}`;
}

export function buildChatSendUrl(config: MigrationRuntimeConfig) {
  return config.apiUrl;
}

export function buildCallAudioFetchUrl(config: MigrationRuntimeConfig, sessionId: string, afterSeq: number) {
  const params = new URLSearchParams({
    action: "call_audio_fetch",
    cid: config.cid,
    session_id: sessionId,
    after_seq: String(Math.max(0, afterSeq))
  });

  return `${config.apiUrl}?${params.toString()}`;
}

export function buildCallVideoFetchUrl(config: MigrationRuntimeConfig, sessionId: string, afterSeq: number) {
  const params = new URLSearchParams({
    action: "call_video_fetch",
    cid: config.cid,
    session_id: sessionId,
    after_seq: String(Math.max(0, afterSeq))
  });

  return `${config.apiUrl}?${params.toString()}`;
}
