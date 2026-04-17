import { useEffect, useRef, useState } from "react";
import type {
  ChatPublicKeyJwk,
  ChatMessage,
  CurrentUserCryptoState,
  PhpChatMessageRow,
  PhpChatPreviewBootstrapResponse,
  PhpCurrentCall,
  PhpRecentPreviewBootstrapResponse,
  RecentThreadItem,
  ThreadType
} from "@afteru/shared";
import {
  clearPhpChatForMe,
  createPhpHomeGroup,
  fetchPhpCallAudioChunks,
  fetchPhpCallVideoChunks,
  deletePhpMessageForMe,
  editPhpOwnMessage,
  fetchPhpChatMessages,
  fetchPhpChatPreviewBootstrap,
  fetchPhpRecentPreviewBootstrap,
  fetchPhpRecentThreads,
  logoutPhpHome,
  markPhpVoicePlayed,
  sendPhpChatMessage,
  sendPhpChatMessageWithUploadProgress,
  searchPhpHomeUser,
  submitPhpCallAction,
  setPhpMessageReaction
} from "./lib/phpApiClient";
import type { PhpCallAudioChunk, PhpCallVideoChunk } from "./lib/phpApiClient";

type PageKind = "recentThreads" | "chatPreview";

const CALL_AUDIO_SEGMENT_MS = 1200;
const CALL_VIDEO_SEGMENT_MS = 1300;

interface MigrationAvatarEntry {
  url: string;
  initial: string;
}

interface MigrationUploadLimits {
  imageMaxBytes: number;
  imageMaxLabel: string;
  enableVideoUploads: boolean;
  videoMaxBytes: number;
  videoMaxLabel: string;
  audioMaxBytes: number;
  audioMaxLabel: string;
  pdfMaxBytes: number;
  pdfMaxLabel: string;
  enableVoiceMessages: boolean;
  voiceMaxBytes: number;
  voiceMaxDurationSeconds: number;
  voiceRecordingBitsPerSecond: number;
  callAudioMaxBytes: number;
  callAudioMaxDurationSeconds: number;
  callVideoMaxBytes: number;
  callVideoMaxDurationSeconds: number;
  mediaRetentionHours: number;
}

interface MigrationPageConfig {
  pageTitle: string;
  pageKind: PageKind;
  bootstrapApiUrl: string;
  reactChatPreviewUrl: string;
  reactRecentPreviewUrl: string;
  legacyChatUrl: string;
  legacyHomeUrl: string;
  pollIntervalMs: number;
  cid: string;
  gid: string;
  autoAnswerCallSessionId: string;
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
  settingsUrl: string;
  logoutApiUrl: string;
  showAppDownload: boolean;
  appDownloadUrl: string;
  currentUserDisplayName: string;
  currentUserAvatarUrl: string;
  currentUserAvatarInitial: string;
  noticeAdminChatUrl: string;
  uploadLimits: MigrationUploadLimits;
  currentUserCrypto: CurrentUserCryptoState | null;
}

interface ReplyTargetMessage {
  id: string;
  from: string;
  text: string;
  imageUrl: string;
  imageExpired: boolean;
  videoUrl: string;
  videoExpired: boolean;
  audioUrl: string;
  audioExpired: boolean;
  voiceUrl: string;
  voiceExpired: boolean;
  pdfUrl: string;
  pdfExpired: boolean;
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

function normalizeEmailInput(value: string) {
  return value.trim().toLowerCase();
}

function readMigrationPageConfig(): MigrationPageConfig {
  const runtimeConfig = window.AfteruMigrationConfig || {};

  return {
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

const migrationPageConfig = typeof window !== "undefined" ? readMigrationPageConfig() : null;
const quickReactionEmojis = ["❤️", "👍", "😂", "🔥", "😮", "😢"];
const voiceWaveformHeights = [30, 52, 42, 68, 47, 58, 35, 72, 50, 76, 45, 64, 34, 57, 41, 70, 54, 78, 49, 60, 37, 66, 43, 74, 46, 62, 33, 56];
const stickerPack = [
  { emoji: "😀", label: "خنده" },
  { emoji: "😁", label: "شاد" },
  { emoji: "😂", label: "خنده شدید" },
  { emoji: "🤣", label: "از خنده" },
  { emoji: "😊", label: "لبخند" },
  { emoji: "😍", label: "عاشق" },
  { emoji: "😘", label: "بوس" },
  { emoji: "😎", label: "خفن" },
  { emoji: "🥳", label: "جشن" },
  { emoji: "🤩", label: "هیجان" },
  { emoji: "😇", label: "معصوم" },
  { emoji: "🙂", label: "آرام" },
  { emoji: "😉", label: "چشمک" },
  { emoji: "🤔", label: "فکر" },
  { emoji: "😴", label: "خواب" },
  { emoji: "😢", label: "ناراحت" },
  { emoji: "😭", label: "گریه" },
  { emoji: "😡", label: "عصبانی" },
  { emoji: "🥺", label: "ملتمس" },
  { emoji: "😱", label: "شوکه" },
  { emoji: "👍", label: "اوکی" },
  { emoji: "👏", label: "تشویق" },
  { emoji: "🙏", label: "ممنون" },
  { emoji: "❤️", label: "قلب" },
  { emoji: "🔥", label: "آتش" },
  { emoji: "🎉", label: "تبریک" },
  { emoji: "🌹", label: "گل" },
  { emoji: "🤝", label: "همراهی" },
  { emoji: "💯", label: "عالی" },
  { emoji: "✨", label: "درخشش" },
  { emoji: "😄", label: "خوشحال" },
  { emoji: "😅", label: "خنده با عرق" },
  { emoji: "😆", label: "خنده چشم بسته" },
  { emoji: "😋", label: "خوشمزه" },
  { emoji: "😌", label: "راحت" },
  { emoji: "🥰", label: "با محبت" },
  { emoji: "😜", label: "شیطون" },
  { emoji: "🤗", label: "بغل" },
  { emoji: "🫡", label: "احترام" },
  { emoji: "🤭", label: "خجالتی" },
  { emoji: "🫠", label: "آب شدن" },
  { emoji: "🙃", label: "وارونه" },
  { emoji: "😐", label: "معمولی" },
  { emoji: "😶", label: "بی‌حرف" },
  { emoji: "🙄", label: "چشم غره" },
  { emoji: "😏", label: "با نیشخند" },
  { emoji: "🤤", label: "هوس" },
  { emoji: "😬", label: "معذب" },
  { emoji: "🤯", label: "ذهن منفجر" },
  { emoji: "😮", label: "تعجب" },
  { emoji: "🥲", label: "اشک شوق" },
  { emoji: "😤", label: "پافشاری" },
  { emoji: "🤨", label: "مشکوک" },
  { emoji: "🫢", label: "دهان بسته" },
  { emoji: "👌", label: "عالیه" },
  { emoji: "✌️", label: "پیروزی" },
  { emoji: "🤟", label: "عشق" },
  { emoji: "💪", label: "قدرت" },
  { emoji: "🙌", label: "هورا" },
  { emoji: "🫶", label: "قلب با دست" },
  { emoji: "💖", label: "قلب درخشان" },
  { emoji: "💔", label: "قلب شکسته" },
  { emoji: "💐", label: "دسته گل" },
  { emoji: "🎁", label: "هدیه" },
  { emoji: "🎈", label: "بادکنک" },
  { emoji: "⭐", label: "ستاره" },
  { emoji: "🌟", label: "ستاره روشن" },
  { emoji: "⚡", label: "انرژی" },
  { emoji: "☀️", label: "آفتاب" }
];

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

function buildRecentThreadsUrl(apiUrl: string, version: number) {
  const params = new URLSearchParams({
    action: "message_notifications"
  });

  if (version > 0) {
    params.set("since", String(version));
  }

  return `${apiUrl}?${params.toString()}`;
}

function buildChatFetchUrl(config: MigrationRuntimeConfig, lastCursorTime: number, beforeCursorTime = 0, limit = 0) {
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

function buildChatSendUrl(config: MigrationRuntimeConfig) {
  return config.apiUrl;
}

function buildCallAudioFetchUrl(config: MigrationRuntimeConfig, sessionId: string, afterSeq: number) {
  const params = new URLSearchParams({
    action: "call_audio_fetch",
    cid: config.cid,
    session_id: sessionId,
    after_seq: String(Math.max(0, afterSeq))
  });

  return `${config.apiUrl}?${params.toString()}`;
}

function buildCallVideoFetchUrl(config: MigrationRuntimeConfig, sessionId: string, afterSeq: number) {
  const params = new URLSearchParams({
    action: "call_video_fetch",
    cid: config.cid,
    session_id: sessionId,
    after_seq: String(Math.max(0, afterSeq))
  });

  return `${config.apiUrl}?${params.toString()}`;
}

function uploadAcceptValue(config: MigrationRuntimeConfig) {
  return config.uploadLimits.enableVideoUploads
    ? "image/*,video/*,audio/*,audio/mpeg,audio/mp3,audio/mp4,audio/x-m4a,.mp3,.m4a,application/pdf,.pdf"
    : "image/*,audio/*,audio/mpeg,audio/mp3,audio/mp4,audio/x-m4a,.mp3,.m4a,application/pdf,.pdf";
}

function looksLikePdfFile(file: File | null) {
  if (!file) {
    return false;
  }

  return file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
}

function looksLikeAudioAttachmentFile(file: File | null) {
  if (!file) {
    return false;
  }

  const fileName = file.name.toLowerCase();
  return file.type.startsWith("audio/") || fileName.endsWith(".mp3") || fileName.endsWith(".m4a");
}

function looksLikeVideoFile(file: File | null) {
  return !!file && file.type.startsWith("video/");
}

function looksLikeImageFile(file: File | null) {
  return !!file && file.type.startsWith("image/");
}

function uploadLimitLabel(label: string, bytes: number) {
  if (label.trim() !== "") {
    return label;
  }

  if (bytes <= 0) {
    return "نامشخص";
  }

  const sizeUnits = ["بایت", "کیلوبایت", "مگابایت", "گیگابایت"];
  let value = bytes;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < sizeUnits.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }

  const roundedValue = value >= 10 || unitIndex === 0 ? Math.round(value) : Math.round(value * 10) / 10;
  return `${roundedValue} ${sizeUnits[unitIndex]}`;
}

function attachmentLimitNoteText(config: MigrationRuntimeConfig) {
  const parts = [
    `حداکثر تصویر: ${uploadLimitLabel(config.uploadLimits.imageMaxLabel, config.uploadLimits.imageMaxBytes)}`
  ];

  if (config.uploadLimits.enableVideoUploads) {
    parts.push(`حداکثر ویدیو: ${uploadLimitLabel(config.uploadLimits.videoMaxLabel, config.uploadLimits.videoMaxBytes)}`);
  }

  parts.push(`حداکثر فایل صوتی: ${uploadLimitLabel(config.uploadLimits.audioMaxLabel, config.uploadLimits.audioMaxBytes)}`);
  parts.push(`حداکثر PDF: ${uploadLimitLabel(config.uploadLimits.pdfMaxLabel, config.uploadLimits.pdfMaxBytes)}`);
  parts.push(`فایل‌ها پس از ${config.uploadLimits.mediaRetentionHours} ساعت حذف می‌شوند`);
  return parts.join(" | ");
}

function validateSelectedAttachment(file: File | null, config: MigrationRuntimeConfig) {
  if (!file) {
    return "فایلی انتخاب نشده است.";
  }

  if (looksLikeAudioAttachmentFile(file)) {
    if (config.uploadLimits.audioMaxBytes > 0 && file.size > config.uploadLimits.audioMaxBytes) {
      return `حجم فایل صوتی بیشتر از حد مجاز است. حداکثر ${uploadLimitLabel(config.uploadLimits.audioMaxLabel, config.uploadLimits.audioMaxBytes)}.`;
    }
    return "";
  }

  if (looksLikePdfFile(file)) {
    if (config.uploadLimits.pdfMaxBytes > 0 && file.size > config.uploadLimits.pdfMaxBytes) {
      return `حجم فایل PDF بیشتر از حد مجاز است. حداکثر ${uploadLimitLabel(config.uploadLimits.pdfMaxLabel, config.uploadLimits.pdfMaxBytes)}.`;
    }
    return "";
  }

  if (looksLikeVideoFile(file)) {
    if (!config.uploadLimits.enableVideoUploads) {
      return "ارسال ویدیو برای این حساب فعال نیست.";
    }
    if (config.uploadLimits.videoMaxBytes > 0 && file.size > config.uploadLimits.videoMaxBytes) {
      return `حجم فایل ویدیو بیشتر از حد مجاز است. حداکثر ${uploadLimitLabel(config.uploadLimits.videoMaxLabel, config.uploadLimits.videoMaxBytes)}.`;
    }
    return "";
  }

  if (!looksLikeImageFile(file)) {
    return "این نوع فایل فعلاً پشتیبانی نمی‌شود.";
  }

  if (config.uploadLimits.imageMaxBytes > 0 && file.size > config.uploadLimits.imageMaxBytes) {
    return `حجم فایل تصویر بیشتر از حد مجاز است. حداکثر ${uploadLimitLabel(config.uploadLimits.imageMaxLabel, config.uploadLimits.imageMaxBytes)}.`;
  }

  return "";
}

function attachmentKind(file: File | null) {
  if (looksLikePdfFile(file)) {
    return "pdf";
  }
  if (looksLikeAudioAttachmentFile(file)) {
    return "audio";
  }
  if (looksLikeVideoFile(file)) {
    return "video";
  }
  return "image";
}

function attachmentUploadTimeoutMs(file: File | null) {
  const sizeBytes = Math.max(0, Number(file?.size || 0));
  const sizeBlocks = Math.ceil(sizeBytes / (5 * 1024 * 1024));
  let timeoutMs = 300000;

  if (looksLikeVideoFile(file)) {
    timeoutMs = 900000;
  } else if (looksLikeAudioAttachmentFile(file)) {
    timeoutMs = 300000;
  } else if (looksLikePdfFile(file)) {
    timeoutMs = 480000;
  } else if (file) {
    timeoutMs = 420000;
  }

  return Math.min(1800000, timeoutMs + sizeBlocks * 45000);
}

function uploadActivityLabel(file: File | null, isOptimizingImage: boolean, uploadProgress: number) {
  if (isOptimizingImage) {
    return "در حال بهینه‌سازی تصویر پیش از ارسال...";
  }

  if (!file || uploadProgress <= 0) {
    return "";
  }

  const attachmentLabel = attachmentKind(file) === "pdf"
    ? "PDF"
    : attachmentKind(file) === "audio"
      ? "فایل صوتی"
      : attachmentKind(file) === "video"
        ? "ویدیو"
        : "تصویر";

  return `در حال ارسال ${attachmentLabel}... ${Math.max(1, Math.min(100, Math.round(uploadProgress)))}٪`;
}

function formatVoiceDuration(durationMs: number) {
  const totalSeconds = Math.max(0, Math.floor(durationMs / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function voiceUploadTimeoutMs(file: File | null) {
  const sizeBytes = Math.max(0, Number(file?.size || 0));
  const sizeBlocks = Math.ceil(sizeBytes / (512 * 1024));
  return Math.min(600000, 210000 + sizeBlocks * 15000);
}

function selectSupportedVoiceMimeType() {
  if (typeof MediaRecorder === "undefined") {
    return "";
  }

  const candidateMimeTypes = [
    "audio/mp4",
    "audio/webm;codecs=opus",
    "audio/webm",
    "video/webm;codecs=opus",
    "video/webm",
    "audio/ogg;codecs=opus",
    "audio/ogg"
  ];

  if (typeof MediaRecorder.isTypeSupported !== "function") {
    return candidateMimeTypes[0];
  }

  return candidateMimeTypes.find((mimeType) => MediaRecorder.isTypeSupported(mimeType)) || "";
}

function createVoiceMediaRecorder(stream: MediaStream, audioBitsPerSecond: number) {
  const mimeType = selectSupportedVoiceMimeType();
  const options: MediaRecorderOptions = {};

  if (audioBitsPerSecond > 0) {
    options.audioBitsPerSecond = audioBitsPerSecond;
  }
  if (mimeType) {
    options.mimeType = mimeType;
  }

  return new MediaRecorder(stream, options);
}

function voiceFileExtension(mimeType: string) {
  const normalizedMimeType = mimeType.toLowerCase();
  if (normalizedMimeType.includes("ogg")) {
    return "ogg";
  }
  if (normalizedMimeType.includes("mp4") || normalizedMimeType.includes("m4a") || normalizedMimeType.includes("aac")) {
    return "m4a";
  }
  return "webm";
}

function canvasToBlob(canvas: HTMLCanvasElement, mimeType: string, quality?: number) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error("فشرده‌سازی تصویر انجام نشد."));
        return;
      }

      resolve(blob);
    }, mimeType, quality);
  });
}

function loadImageElementFromFile(file: File) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const fileReader = new FileReader();
    fileReader.onerror = () => reject(new Error("پیش‌نمایش تصویر آماده نشد."));
    fileReader.onload = () => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("پیش‌نمایش تصویر آماده نشد."));
      image.src = typeof fileReader.result === "string" ? fileReader.result : "";
    };
    fileReader.readAsDataURL(file);
  });
}

async function optimizeImageForUpload(file: File) {
  if (!looksLikeImageFile(file)) {
    return file;
  }

  const normalizedType = file.type.toLowerCase();
  const shouldOptimize = normalizedType === "image/jpeg" || normalizedType === "image/png" || normalizedType === "image/webp";
  if (!shouldOptimize || typeof document.createElement !== "function" || typeof HTMLCanvasElement === "undefined") {
    return file;
  }

  const maxDimension = 1920;
  const jpegQuality = 0.82;
  const webpQuality = 0.8;
  const maxClientOptimizationBytes = 12 * 1024 * 1024;

  if ((file.size || 0) > maxClientOptimizationBytes) {
    return file;
  }

  const image = await loadImageElementFromFile(file);
  const sourceWidth = Math.max(1, Number(image.naturalWidth || image.width || 0));
  const sourceHeight = Math.max(1, Number(image.naturalHeight || image.height || 0));
  const scale = Math.min(1, maxDimension / sourceWidth, maxDimension / sourceHeight);
  const targetWidth = Math.max(1, Math.round(sourceWidth * scale));
  const targetHeight = Math.max(1, Math.round(sourceHeight * scale));

  const canvas = document.createElement("canvas");
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const context = canvas.getContext("2d", { alpha: true });
  if (!context) {
    return file;
  }

  context.drawImage(image, 0, 0, targetWidth, targetHeight);

  let outputType = "image/jpeg";
  let outputQuality = jpegQuality;
  if (file.type === "image/png" || file.type === "image/webp") {
    outputType = "image/webp";
    outputQuality = webpQuality;
  }

  const optimizedBlob = await canvasToBlob(canvas, outputType, outputQuality);
  if (optimizedBlob.size >= file.size && scale >= 1 && outputType === file.type) {
    return file;
  }

  const optimizedExtension = outputType === "image/webp" ? "webp" : "jpg";
  const optimizedName = file.name.replace(/\.[^.]+$/, "") + "." + optimizedExtension;
  return new File([optimizedBlob], optimizedName, {
    type: outputType,
    lastModified: Date.now()
  });
}

function resolveChatPreviewUrl(config: MigrationRuntimeConfig, thread: RecentThreadItem) {
  if (!config.reactChatPreviewUrl) {
    return thread.url;
  }

  try {
    const threadUrl = new URL(thread.url, window.location.origin);
    if (threadUrl.pathname === new URL(config.reactChatPreviewUrl, window.location.origin).pathname) {
      return threadUrl.toString();
    }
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

function formatAttachmentSize(sizeBytes: number) {
  if (sizeBytes <= 0) {
    return "";
  }

  const sizeInKilobytes = Math.round(sizeBytes / 1024);
  return sizeInKilobytes > 1024
    ? `${(sizeInKilobytes / 1024).toFixed(1)} MB`
    : `${sizeInKilobytes} KB`;
}

function audioAttachmentTypeLabel(fileName: string, mimeType: string) {
  const normalizedMimeType = mimeType.trim().toLowerCase();
  const normalizedFileName = fileName.trim().toLowerCase();

  if (
    normalizedMimeType.includes("m4a") ||
    normalizedMimeType.includes("mp4") ||
    normalizedFileName.endsWith(".m4a")
  ) {
    return "M4A";
  }

  if (
    normalizedMimeType.includes("mpeg") ||
    normalizedMimeType.includes("mp3") ||
    normalizedFileName.endsWith(".mp3")
  ) {
    return "MP3";
  }

  return "AUDIO";
}

function MessageReadReceipt({ seenByPeer }: { seenByPeer: boolean }) {
  return (
    <span className={`chat-message-receipt${seenByPeer ? " is-seen" : ""}`} aria-label={seenByPeer ? "دیده شده" : "ارسال شده"}>
      <svg viewBox="0 0 16 16" aria-hidden="true" className="chat-message-tick tick-primary">
        <path d="M6.2 11.6 2.9 8.3l1-1 2.3 2.3L12 3.8l1 1z" />
      </svg>
      <svg viewBox="0 0 16 16" aria-hidden="true" className="chat-message-tick tick-secondary">
        <path d="M6.2 11.6 2.9 8.3l1-1 2.3 2.3L12 3.8l1 1z" />
      </svg>
    </span>
  );
}

function callMediaModeLabel(call: PhpCurrentCall | null) {
  if (!call) {
    return "";
  }

  return call.media_mode === "voice_relay" ? "صوتی" : "تصویری";
}

function currentCallStatusText(call: PhpCurrentCall | null, myEmail: string) {
  if (!call) {
    return "";
  }

  const isInitiator = call.initiator.trim().toLowerCase() === myEmail.trim().toLowerCase();
  const mediaLabel = callMediaModeLabel(call);

  if (call.status === "ringing") {
    return isInitiator ? `تماس ${mediaLabel} در حال زنگ خوردن است...` : `تماس ${mediaLabel} ورودی...`;
  }

  if (call.status === "active") {
    return `تماس ${mediaLabel} فعال است.`;
  }

  if (call.status === "declined") {
    return `تماس ${mediaLabel} رد شد.`;
  }

  if (call.end_reason === "missed") {
    return `تماس ${mediaLabel} از دست رفت.`;
  }

  return `تماس ${mediaLabel} پایان یافت.`;
}

function callSupportsRequiredFeatures() {
  return !!(
    window.isSecureContext !== false &&
    navigator.mediaDevices &&
    typeof navigator.mediaDevices.getUserMedia === "function" &&
    typeof MediaRecorder !== "undefined"
  );
}

function videoCallSupportsRequiredFeatures() {
  return !!(
    window.isSecureContext !== false &&
    navigator.mediaDevices &&
    typeof navigator.mediaDevices.getUserMedia === "function" &&
    typeof MediaRecorder !== "undefined"
  );
}

function mapVideoCaptureError(error: unknown, fallbackMessage: string) {
  if (error instanceof DOMException && (error.name === "NotAllowedError" || error.name === "PermissionDeniedError")) {
    return "مجوز دوربین یا میکروفون داده نشد.";
  }
  if (error instanceof DOMException && error.name === "NotFoundError") {
    return "دوربین یا میکروفونی پیدا نشد.";
  }
  if (error instanceof DOMException && error.name === "NotReadableError") {
    return "دوربین یا میکروفون در دسترس نیست یا توسط برنامه دیگری استفاده می‌شود.";
  }
  if (error instanceof DOMException && error.name === "OverconstrainedError") {
    return "تنظیمات انتخاب‌شده دوربین پشتیبانی نمی‌شود.";
  }
  if (error instanceof Error && error.message.trim() !== "") {
    return error.message;
  }

  return fallbackMessage;
}

function selectSupportedCallVideoMimeType() {
  if (typeof MediaRecorder === "undefined") {
    return "";
  }

  const candidateMimeTypes = [
    "video/webm;codecs=vp8,opus",
    "video/webm;codecs=vp9,opus",
    "video/webm",
    "video/mp4"
  ];

  if (typeof MediaRecorder.isTypeSupported !== "function") {
    return candidateMimeTypes[0];
  }

  return candidateMimeTypes.find((mimeType) => MediaRecorder.isTypeSupported(mimeType)) || "";
}

function createCallVideoMediaRecorder(stream: MediaStream) {
  const preferredMimeType = selectSupportedCallVideoMimeType();
  const candidateOptions: MediaRecorderOptions[] = [];
  if (preferredMimeType !== "") {
    candidateOptions.push({
      mimeType: preferredMimeType,
      videoBitsPerSecond: 420000,
      audioBitsPerSecond: 32000
    });
  }
  candidateOptions.push({
    videoBitsPerSecond: 420000,
    audioBitsPerSecond: 32000
  });
  candidateOptions.push({});

  let lastError: unknown = null;
  for (const options of candidateOptions) {
    try {
      return new MediaRecorder(stream, options);
    } catch (error) {
      lastError = error;
    }
  }

  throw (lastError instanceof Error ? lastError : new Error("MediaRecorder برای رله ویدیویی در دسترس نیست."));
}

function callVideoFileExtension(mimeType: string) {
  const normalizedMimeType = mimeType.toLowerCase();
  if (normalizedMimeType.includes("mp4")) {
    return "mp4";
  }
  if (normalizedMimeType.includes("ogg")) {
    return "ogv";
  }
  return "webm";
}

function currentCallActionLabel(call: PhpCurrentCall | null, myEmail: string) {
  if (!call) {
    return "";
  }

  const isIncoming = call.recipient.trim().toLowerCase() === myEmail.trim().toLowerCase();
  if (call.status === "ringing") {
    if (call.media_mode !== "voice_relay") {
      if (call.media_mode === "video_relay") {
        return isIncoming ? "با پاسخ دادن، دوربین و میکروفون در حالت رله فعال می‌شود." : "در انتظار پاسخ طرف مقابل برای تماس تصویری رله.";
      }
      return "سیگنال تماس تصویری اینجا دیده می‌شود، اما تماس مستقیم WebRTC هنوز در صفحه PHP است.";
    }
    return isIncoming ? "با پاسخ دادن به رله صوتی زنده PHP متصل می‌شوید." : "در انتظار پاسخ طرف مقابل.";
  }

  if (call.status === "active" && call.media_mode === "voice_relay") {
    return "حالت صحبت، صدا را در قطعه‌های کوتاه ضبط می‌کند و از مسیر تماس PHP ارسال می‌کند.";
  }

  if (call.status === "active" && call.media_mode === "video_relay") {
    return "دوربین و میکروفون به‌صورت قطعه‌های کوتاه از مسیر تماس تصویری PHP ارسال می‌شوند.";
  }

  return "وضعیت فعلی تماس از گفت‌وگوی زنده PHP خوانده می‌شود.";
}

function mapCallErrorMessage(errorMessage: string, fallbackMessage: string) {
  const normalizedErrorMessage = errorMessage.trim().toUpperCase();
  if (normalizedErrorMessage === "BUSY") {
    return "برای این گفت‌وگو در حال حاضر تماس دیگری فعال است.";
  }
  if (normalizedErrorMessage === "STATE") {
    return "وضعیت تماس قبل از تکمیل عملیات تغییر کرد.";
  }
  if (normalizedErrorMessage === "CALL") {
    return "این نشست تماس دیگر در دسترس نیست.";
  }
  if (normalizedErrorMessage === "CHAT") {
    return "این گفت‌وگو دیگر برای تماس در دسترس نیست.";
  }
  if (normalizedErrorMessage === "REQUEST" || normalizedErrorMessage === "DENIED") {
    return fallbackMessage;
  }

  return errorMessage.trim() !== "" ? errorMessage : fallbackMessage;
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

function buildReplyTargetMessage(message: ChatMessage): ReplyTargetMessage {
  return {
    id: message.id,
    from: message.from,
    text: message.text,
    imageUrl: message.imageUrl,
    imageExpired: message.imageExpired,
    videoUrl: message.videoUrl,
    videoExpired: message.videoExpired,
    audioUrl: message.audioUrl,
    audioExpired: message.audioExpired,
    voiceUrl: message.voiceUrl,
    voiceExpired: message.voiceExpired,
    pdfUrl: message.pdfUrl,
    pdfExpired: message.pdfExpired
  };
}

function replyAuthorLabel(config: MigrationRuntimeConfig, message: ReplyTargetMessage | null) {
  if (!message) {
    return "پیام";
  }

  return message.from.trim().toLowerCase() === config.myEmail.trim().toLowerCase()
    ? "شما"
    : getDisplayName(config, message.from);
}

function buildReplyPreviewText(message: ReplyTargetMessage | null) {
  if (!message) {
    return "پیام اصلی در دسترس نیست.";
  }

  const messageText = message.text.trim();
  if (messageText !== "") {
    return messageText;
  }

  const parts: string[] = [];
  if (message.imageUrl) {
    parts.push("تصویر");
  } else if (message.imageExpired) {
    parts.push("تصویر منقضی‌شده");
  }
  if (message.videoUrl) {
    parts.push("ویدیو");
  } else if (message.videoExpired) {
    parts.push("ویدیوی منقضی‌شده");
  }
  if (message.audioUrl) {
    parts.push("فایل صوتی");
  } else if (message.audioExpired) {
    parts.push("فایل صوتی منقضی‌شده");
  }
  if (message.pdfUrl) {
    parts.push("PDF");
  } else if (message.pdfExpired) {
    parts.push("PDF منقضی‌شده");
  }
  if (message.voiceUrl) {
    parts.push("پیام صوتی");
  } else if (message.voiceExpired) {
    parts.push("پیام صوتی منقضی‌شده");
  }

  return parts.length > 0 ? parts.join(" و ") : "پیام در دسترس نیست.";
}

async function decryptChatRows(rows: PhpChatMessageRow[], myEmail: string): Promise<ChatMessage[]> {
  return Promise.all(
    rows.map(async (row) => {
      let text = normalizeString(row.text);

      if (!text && normalizeString(row.version) && normalizeString(row.ciphertext) && normalizeString(row.iv)) {
        try {
          text = window.ChatCrypto ? await window.ChatCrypto.decryptMessage(row) : "رمزگشایی پیام در دسترس نیست.";
        } catch {
          text = "پیام رمزگشایی نشد.";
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
      <span className="reaction-badge" aria-label="واکنش جدید">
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
          <p className="migrationStateCopy">به محض اینکه فهرست زنده گفتگوها داده برگرداند، گفتگوهای اخیر اینجا نمایش داده می‌شوند.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="migrationThreadsSection">
      <div className="migrationThreadsHeader">
        <b className="recent-chats">گفتگوهای اخیر شما:</b>
        <p className="migrationThreadsHint">این فهرست مستقیماً از مسیر فعلی PHP خوانده می‌شود.</p>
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
          {reaction.count > 1 ? (
            <span className="chat-message-reaction-count">{reaction.count}</span>
          ) : null}
        </span>
      ))}
    </div>
  );
}

function isMessageActionExcludedTarget(target: EventTarget | null) {
  if (!(target instanceof Element)) {
    return false;
  }

  return !!target.closest(
    "a, button, input, textarea, select, video, audio, .chat-reply-reference, .chat-video-thumb, .chat-video-thumb-overlay, .chat-video-thumb-play-icon, .chat-message-image-link, .chat-image"
  );
}

function MessageAttachments({
  message,
  onVoicePlay
}: {
  message: ChatMessage;
  onVoicePlay: (message: ChatMessage) => void;
}) {
  function buildVoiceAriaValueText(progressRatio: number, totalDurationMs: number) {
    const currentDurationMs = Math.round(Math.max(0, Math.min(1, progressRatio)) * totalDurationMs);
    return `${formatVoiceDuration(currentDurationMs)} از ${formatVoiceDuration(totalDurationMs)}`;
  }

  function VoiceMessagePlayer({
    currentMessage
  }: {
    currentMessage: ChatMessage;
  }) {
    const audioRef = useRef<HTMLAudioElement | null>(null);
    const pendingSeekRatioRef = useRef<number | null>(null);
    const isSeekingRef = useRef(false);
    const [progressRatio, setProgressRatio] = useState(0);
    const [displayDurationMs, setDisplayDurationMs] = useState(Math.max(0, currentMessage.voiceDurationMs));
    const [isPlaying, setIsPlaying] = useState(false);
    const [rateIndex, setRateIndex] = useState(0);

    function effectiveDurationMs() {
      const nextDuration = Number(audioRef.current?.duration || 0);
      return Number.isFinite(nextDuration) && nextDuration > 0
        ? Math.round(nextDuration * 1000)
        : Math.max(0, currentMessage.voiceDurationMs);
    }

    function syncFromAudio() {
      if (!audioRef.current || isSeekingRef.current) {
        return;
      }

      const nextDurationMs = effectiveDurationMs();
      const currentTimeMs = Math.max(0, Math.round((audioRef.current.currentTime || 0) * 1000));
      const nextProgressRatio = nextDurationMs > 0 ? Math.max(0, Math.min(1, currentTimeMs / nextDurationMs)) : 0;
      setDisplayDurationMs(currentTimeMs);
      setProgressRatio(nextProgressRatio);
    }

    function applyPendingSeek() {
      if (!audioRef.current || pendingSeekRatioRef.current === null) {
        return;
      }

      const nextDurationSeconds = Number(audioRef.current.duration || 0);
      if (!Number.isFinite(nextDurationSeconds) || nextDurationSeconds <= 0) {
        return;
      }

      audioRef.current.currentTime = pendingSeekRatioRef.current * nextDurationSeconds;
      pendingSeekRatioRef.current = null;
      syncFromAudio();
    }

    function scheduleSeek(nextProgressRatio: number) {
      const normalizedProgressRatio = Math.max(0, Math.min(1, nextProgressRatio));
      pendingSeekRatioRef.current = normalizedProgressRatio;
      setProgressRatio(normalizedProgressRatio);
      setDisplayDurationMs(Math.round(effectiveDurationMs() * normalizedProgressRatio));

      if (!audioRef.current) {
        return;
      }

      const nextDurationSeconds = Number(audioRef.current.duration || 0);
      if (Number.isFinite(nextDurationSeconds) && nextDurationSeconds > 0) {
        applyPendingSeek();
      }
    }

    async function togglePlayback() {
      if (!audioRef.current) {
        return;
      }

      if (audioRef.current.paused) {
        try {
          await audioRef.current.play();
        } catch {
          if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
            window.ChatCrypto.setStatus("پخش پیام صوتی انجام نشد.", true);
          }
        }
        return;
      }

      audioRef.current.pause();
    }

    useEffect(() => {
      if (!audioRef.current) {
        return;
      }

      audioRef.current.playbackRate = [1, 1.5, 2][rateIndex];
    }, [rateIndex]);

    useEffect(() => {
      const audioNode = audioRef.current;
      if (!audioNode) {
        return;
      }

      const handleLoaded = () => {
        applyPendingSeek();
        syncFromAudio();
      };
      const handleTimeUpdate = () => {
        syncFromAudio();
      };
      const handlePlay = () => {
        document.querySelectorAll<HTMLAudioElement>(".chat-voice-audio-element").forEach((otherAudioNode) => {
          if (otherAudioNode !== audioNode) {
            otherAudioNode.pause();
          }
        });
        setIsPlaying(true);
        onVoicePlay(currentMessage);
      };
      const handlePause = () => {
        setIsPlaying(false);
      };
      const handleEnded = () => {
        setIsPlaying(false);
        syncFromAudio();
      };
      const handleError = () => {
        if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
          window.ChatCrypto.setStatus("پخش پیام صوتی انجام نشد.", true);
        }
      };

      audioNode.addEventListener("loadedmetadata", handleLoaded);
      audioNode.addEventListener("canplay", handleLoaded);
      audioNode.addEventListener("timeupdate", handleTimeUpdate);
      audioNode.addEventListener("play", handlePlay);
      audioNode.addEventListener("pause", handlePause);
      audioNode.addEventListener("ended", handleEnded);
      audioNode.addEventListener("error", handleError);

      handleLoaded();

      return () => {
        audioNode.removeEventListener("loadedmetadata", handleLoaded);
        audioNode.removeEventListener("canplay", handleLoaded);
        audioNode.removeEventListener("timeupdate", handleTimeUpdate);
        audioNode.removeEventListener("play", handlePlay);
        audioNode.removeEventListener("pause", handlePause);
        audioNode.removeEventListener("ended", handleEnded);
        audioNode.removeEventListener("error", handleError);
      };
    }, [currentMessage, onVoicePlay]);

    const totalDurationMs = effectiveDurationMs();

    return (
      <div className="chat-voice-card">
        <div className="chat-voice-player">
          <audio
            ref={audioRef}
            className="chat-voice-audio-element"
            preload="metadata"
            playsInline
            src={currentMessage.voiceUrl}
          />
          <div className="chat-voice-controls">
            <button
              type="button"
              className={`chat-voice-play${isPlaying ? " is-playing" : ""}`}
              aria-label={isPlaying ? "توقف پخش" : "پخش پیام صوتی"}
              onClick={() => {
                void togglePlayback();
              }}
            >
              <span className="chat-voice-play-icon chat-voice-play-icon-play" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="currentColor">
                  <path d="M8 5v14l11-7z" />
                </svg>
              </span>
              <span className="chat-voice-play-icon chat-voice-play-icon-pause" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="currentColor">
                  <path d="M6 19h4V5H6zm8-14v14h4V5z" />
                </svg>
              </span>
            </button>
            <div className="chat-voice-timeline">
              <div className="chat-voice-progress">
                <div className="chat-voice-progress-visual" aria-hidden="true">
                  <div className="chat-voice-waveform is-base">
                    {voiceWaveformHeights.map((height, index) => (
                      <span
                        key={`voice-base-${currentMessage.id}-${index}`}
                        className="chat-voice-waveform-bar"
                        style={{ ["--voice-bar-height" as string]: `${height}%` }}
                      />
                    ))}
                  </div>
                  <div className="chat-voice-waveform is-active" style={{ width: `${progressRatio * 100}%` }}>
                    {voiceWaveformHeights.map((height, index) => (
                      <span
                        key={`voice-active-${currentMessage.id}-${index}`}
                        className="chat-voice-waveform-bar"
                        style={{ ["--voice-bar-height" as string]: `${height}%` }}
                      />
                    ))}
                  </div>
                  <span className="chat-voice-progress-handle" style={{ left: `${progressRatio * 100}%` }} />
                </div>
                <input
                  type="range"
                  className="chat-voice-progress-input"
                  min="0"
                  max="1000"
                  step="1"
                  value={Math.round(progressRatio * 1000)}
                  aria-label="محل پخش پیام صوتی"
                  aria-valuetext={buildVoiceAriaValueText(progressRatio, totalDurationMs)}
                  onPointerDown={() => {
                    isSeekingRef.current = true;
                  }}
                  onChange={(event) => {
                    scheduleSeek(Number(event.target.value || 0) / 1000);
                  }}
                  onPointerUp={() => {
                    isSeekingRef.current = false;
                  }}
                  onKeyDown={() => {
                    isSeekingRef.current = true;
                  }}
                  onKeyUp={() => {
                    isSeekingRef.current = false;
                  }}
                  onBlur={() => {
                    isSeekingRef.current = false;
                  }}
                />
              </div>
              <div className="chat-voice-time">
                {formatVoiceDuration(displayDurationMs)} / {formatVoiceDuration(totalDurationMs)}
              </div>
            </div>
            <button
              type="button"
              className="chat-voice-speed"
              aria-label="سرعت پخش"
              onClick={() => {
                setRateIndex((currentRateIndex) => (currentRateIndex + 1) % 3);
              }}
            >
              {String([1, 1.5, 2][rateIndex]).replace(".0", "")}x
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      {message.imageUrl ? (
        <a className="chat-message-image-link" href={message.imageUrl} target="_blank" rel="noreferrer">
          <img className="chat-image" src={message.imageUrl} alt="" />
        </a>
      ) : message.imageExpired ? (
        <div className="chat-image-expired">این تصویر منقضی شده است.</div>
      ) : null}
      {message.videoUrl ? (
        <a className="chat-video-thumb" href={message.videoUrl} target="_blank" rel="noreferrer" aria-label="باز کردن ویدیو">
          <video className="chat-video-thumb-el" preload="metadata" playsInline muted src={message.videoUrl} />
          <span className="chat-video-thumb-overlay" aria-hidden="true">
            <span className="chat-video-thumb-play-icon">
              <svg viewBox="0 0 24 24" fill="#fff" width="26" height="26">
                <path d="M8 5v14l11-7z" />
              </svg>
            </span>
          </span>
        </a>
      ) : message.videoExpired ? (
        <div className="chat-video-expired">این ویدیو منقضی شده است.</div>
      ) : null}
      {message.voiceUrl ? (
        <VoiceMessagePlayer currentMessage={message} />
      ) : message.voiceExpired ? (
        <div className="chat-voice-expired">این پیام صوتی منقضی شده است.</div>
      ) : null}
      {message.audioUrl ? (
        <div className="chat-audio-card">
          <div className="chat-audio-header">
            <span className="chat-pdf-icon" aria-hidden="true">
              {audioAttachmentTypeLabel(message.audioDownloadName, message.audioMime)}
            </span>
            <span className="chat-pdf-info">
              <span className="chat-pdf-name">{message.audioDownloadName || "فایل صوتی"}</span>
              {message.audioSize > 0 ? (
                <span className="chat-pdf-meta">{formatAttachmentSize(message.audioSize)}</span>
              ) : null}
            </span>
          </div>
          <audio className="chat-audio-element" controls preload="none" src={message.audioUrl} />
          {(message.audioDownloadUrl || message.audioUrl) ? (
            <div className="chat-audio-actions">
              <a
                className="chat-audio-download-button"
                href={message.audioDownloadUrl || message.audioUrl}
                target="_blank"
                rel="noreferrer"
                download={message.audioDownloadName || undefined}
              >
                دانلود فایل صوتی
              </a>
            </div>
          ) : null}
        </div>
      ) : message.audioExpired ? (
        <div className="chat-pdf-expired">این فایل صوتی منقضی شده است.</div>
      ) : null}
      {message.pdfUrl ? (
        <a
          className="chat-pdf-card"
          href={message.pdfDownloadUrl || message.pdfUrl}
          target="_blank"
          rel="noreferrer"
          download={message.pdfDownloadName || undefined}
          aria-label={`دانلود PDF: ${message.pdfDownloadName || "فایل PDF"}`}
        >
          <span className="chat-pdf-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="currentColor">
              <path d="M20 2H8a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2zm-8.5 7.5c0 .83-.67 1.5-1.5 1.5H9v2H7.5V7H10c.83 0 1.5.67 1.5 1.5v1zm5 2c0 .83-.67 1.5-1.5 1.5h-2.5V7H15c.83 0 1.5.67 1.5 1.5v3zm4-3H19v1h1.5V11H19v2h-1.5V7h3v1.5zM9 9.5h1v-1H9v1zM4 6H2v14a2 2 0 0 0 2 2h14v-2H4V6zm10 5.5h1v-3h-1v3z" />
            </svg>
          </span>
          <span className="chat-pdf-info">
            <span className="chat-pdf-name">{message.pdfDownloadName || "فایل PDF"}</span>
            {message.pdfSize > 0 ? (
              <span className="chat-pdf-meta">{formatAttachmentSize(message.pdfSize)}</span>
            ) : null}
          </span>
        </a>
      ) : message.pdfExpired ? (
        <div className="chat-pdf-expired">این فایل PDF منقضی شده است.</div>
      ) : null}
    </>
  );
}

function ChatPreviewTopBar({
  config,
  currentCall,
  isCallActionBusy,
  isChatActionsOpen,
  isCallLauncherOpen,
  isClearingChat,
  onStartVoiceCall,
  onStartVideoCall,
  onToggleChatActions,
  onToggleCallLauncher,
  onClearChat,
  onOpenLegacyChat
}: {
  config: MigrationRuntimeConfig;
  currentCall: PhpCurrentCall | null;
  isCallActionBusy: boolean;
  isChatActionsOpen: boolean;
  isCallLauncherOpen: boolean;
  isClearingChat: boolean;
  onStartVoiceCall: () => void;
  onStartVideoCall: () => void;
  onToggleChatActions: () => void;
  onToggleCallLauncher: () => void;
  onClearChat: () => void;
  onOpenLegacyChat: () => void;
}) {
  const hasLiveCall = !!currentCall && (currentCall.status === "ringing" || currentCall.status === "active");
  const topBarTitle = config.threadTitle || "گفت‌وگو";
  const topBarStatus = config.threadSubtitle || "گفت‌وگوی زنده";

  return (
    <div className="top-bar chat-top-bar">
      <a href={config.reactRecentPreviewUrl || "home"} className="chat-top-link">
        &#8592; بازگشت به لیست گفتگوها
      </a>
      {config.threadType === "direct" ? (
        <div className="chat-call-launcher">
          <button
            type="button"
            className="chat-call-button"
            aria-label="گزینه‌های تماس"
            title="گزینه‌های تماس"
            onClick={onToggleCallLauncher}
            disabled={isCallActionBusy}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6.6 10.8a15.5 15.5 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.24c1.08.36 2.24.54 3.4.54a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1C10.73 21 3 13.27 3 3.8a1 1 0 0 1 1-1H7.5a1 1 0 0 1 1 1c0 1.16.18 2.32.54 3.4a1 1 0 0 1-.24 1z" />
            </svg>
          </button>
          <div
            className={`chat-call-panel${isCallLauncherOpen ? " is-open" : ""}`}
            hidden={!isCallLauncherOpen}
          >
            <button
              type="button"
              className="chat-call-panel-item"
              onClick={onStartVoiceCall}
              disabled={isCallActionBusy || hasLiveCall}
            >
              <span className="chat-call-panel-item-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24">
                  <path d="M6.6 10.8a15.5 15.5 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.24c1.08.36 2.24.54 3.4.54a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1C10.73 21 3 13.27 3 3.8a1 1 0 0 1 1-1H7.5a1 1 0 0 1 1 1c0 1.16.18 2.32.54 3.4a1 1 0 0 1-.24 1z" />
                </svg>
              </span>
              <span>تماس صوتی</span>
            </button>
            <button
              type="button"
              className="chat-call-panel-item"
              onClick={onStartVideoCall}
              disabled={isCallActionBusy || hasLiveCall}
            >
              <span className="chat-call-panel-item-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24">
                  <path d="M15 10.5V7.75A2.75 2.75 0 0 0 12.25 5h-6.5A2.75 2.75 0 0 0 3 7.75v8.5A2.75 2.75 0 0 0 5.75 19h6.5A2.75 2.75 0 0 0 15 16.25V13.5l4.2 3a1.1 1.1 0 0 0 1.73-.9V8.4a1.1 1.1 0 0 0-1.73-.9z" />
                </svg>
              </span>
              <span>تماس تصویری</span>
            </button>
          </div>
        </div>
      ) : null}
      {config.threadType === "direct" ? (
        <div className="chat-header-menu">
          <button
            type="button"
            className="chat-header-menu-toggle"
            aria-label="منوی گفتگو"
            onClick={onToggleChatActions}
          >
            ⋮
          </button>
          <div
            className={`chat-header-menu-panel${isChatActionsOpen ? " is-open" : ""}`}
            hidden={!isChatActionsOpen}
          >
            <button type="button" className="chat-header-menu-item" onClick={onClearChat} disabled={isClearingChat}>
              {isClearingChat ? "در حال پاک‌سازی..." : "پاک کردن گفتگو برای من"}
            </button>
            {config.legacyChatUrl ? (
              <button type="button" className="chat-header-menu-item" onClick={onOpenLegacyChat}>
                باز کردن نسخه فعلی
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
      <span
        className={`chat-top-avatar${config.threadType === "group" ? " chat-top-avatar-static" : ""}`}
        aria-hidden="true"
      >
        {config.threadAvatarUrl ? (
          <span className="app-avatar">
            <img src={config.threadAvatarUrl} alt="" className="app-avatar-image" />
          </span>
        ) : (
          <span className="app-avatar app-avatar-placeholder">{config.threadAvatarInitial || "؟"}</span>
        )}
      </span>
      {config.threadType === "direct" ? (
        <button type="button" className="chat-top-title chat-top-title-button">
          {topBarTitle}
        </button>
      ) : (
        <span className="chat-top-title">{topBarTitle}</span>
      )}
      <span className="chat-top-status" id="crypto-status">
        {topBarStatus}
      </span>
    </div>
  );
}

function ChatPreviewVideoStage({
  call,
  threadTitle,
  myEmail,
  callLiveStatus,
  isRecordingCallVideo,
  isSendingCallVideo,
  isCallActionBusy,
  localVideoRef,
  remoteVideoRef,
  onAnswerVideoCall,
  onDeclineCall,
  onEndCall,
  onRemoteEnded,
  onRemoteError,
  onRemotePlaying
}: {
  call: PhpCurrentCall | null;
  threadTitle: string;
  myEmail: string;
  callLiveStatus: string;
  isRecordingCallVideo: boolean;
  isSendingCallVideo: boolean;
  isCallActionBusy: boolean;
  localVideoRef: { current: HTMLVideoElement | null };
  remoteVideoRef: { current: HTMLVideoElement | null };
  onAnswerVideoCall: () => void;
  onDeclineCall: () => void;
  onEndCall: () => void;
  onRemoteEnded: () => void;
  onRemoteError: () => void;
  onRemotePlaying: () => void;
}) {
  if (!call || call.media_mode !== "video_relay") {
    return null;
  }

  let remotePlaceholder = "در انتظار ویدیوی طرف مقابل...";
  if (call.status === "ringing") {
    remotePlaceholder = "تماس تصویری رله در حال زنگ خوردن است...";
  } else if (call.status === "declined") {
    remotePlaceholder = "تماس تصویری رد شد.";
  } else if (call.status === "ended") {
    remotePlaceholder = call.end_reason === "missed" ? "تماس تصویری از دست رفت." : "تماس تصویری پایان یافت.";
  }

  const isIncoming = call.recipient.trim().toLowerCase() === myEmail.trim().toLowerCase();

  return (
    <div className="chat-video-overlay">
      <div className="chat-video-backdrop" />
      <div className="chat-video-dialog" role="dialog" aria-modal="true" aria-label="تماس تصویری">
        <div className="chat-video-title">تماس تصویری با {threadTitle}</div>
        <div className="chat-video-status">{currentCallStatusText(call, myEmail)}</div>
        <div className="chat-video-note">{callLiveStatus || currentCallActionLabel(call, myEmail)}</div>
        <div className="chat-video-stage">
        <video
          ref={remoteVideoRef}
          className="chat-video-remote"
          playsInline
          preload="none"
          onEnded={onRemoteEnded}
          onError={onRemoteError}
          onPlaying={onRemotePlaying}
        />
        <canvas className="chat-video-remote-freeze" hidden aria-hidden="true" />
        <div className="chat-video-remote-placeholder" hidden={call.status === "active" && !callLiveStatus}>
          {callLiveStatus || remotePlaceholder}
        </div>
        <video
          ref={localVideoRef}
          className="chat-video-local"
          playsInline
          muted
          autoPlay
        />
      </div>
        <div className="chat-video-actions">
          {call.status === "ringing" && isIncoming ? (
            <button type="button" className="chat-call-action is-answer" onClick={onAnswerVideoCall} disabled={isCallActionBusy}>
              پاسخ
            </button>
          ) : null}
          {call.status === "ringing" && isIncoming ? (
            <button type="button" className="chat-call-action is-decline" onClick={onDeclineCall} disabled={isCallActionBusy}>
              رد تماس
            </button>
          ) : null}
          {call.status === "ringing" && !isIncoming ? (
            <button type="button" className="chat-call-action is-hangup" onClick={onEndCall} disabled={isCallActionBusy}>
              لغو
            </button>
          ) : null}
          {call.status === "active" ? (
            <button type="button" className="chat-call-action is-hangup" onClick={onEndCall} disabled={isCallActionBusy}>
              {isRecordingCallVideo ? "در حال ضبط دوربین..." : isSendingCallVideo ? "در حال ارسال..." : "قطع تماس"}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function ChatPreviewCallBanner({
  call,
  threadTitle,
  myEmail,
  isCallActionBusy,
  isRecordingCallAudio,
  isSendingCallAudio,
  callLiveStatus,
  onAnswerCall,
  onDeclineCall,
  onEndCall,
  onToggleTalkCapture
}: {
  call: PhpCurrentCall | null;
  threadTitle: string;
  myEmail: string;
  isCallActionBusy: boolean;
  isRecordingCallAudio: boolean;
  isSendingCallAudio: boolean;
  callLiveStatus: string;
  onAnswerCall: () => void;
  onDeclineCall: () => void;
  onEndCall: () => void;
  onToggleTalkCapture: () => void;
}) {
  if (!call || call.media_mode !== "voice_relay") {
    return null;
  }

  const isIncoming = call.recipient.trim().toLowerCase() === myEmail.trim().toLowerCase();
  const isVoiceRelayCall = call.media_mode === "voice_relay";
  const isActiveVoiceCall = call.status === "active" && isVoiceRelayCall;

  return (
    <div className="chat-call-overlay">
      <div className="chat-call-backdrop" />
      <div className="chat-call-dialog" role="dialog" aria-modal="true" aria-label="تماس صوتی">
        <div className="chat-call-eyebrow">تماس واکی تاکی</div>
        <h2 className="chat-call-title">{threadTitle}</h2>
        <div className="chat-call-status">{currentCallStatusText(call, myEmail)}</div>
        <div className="chat-call-note">{callLiveStatus || currentCallActionLabel(call, myEmail)}</div>
        <div className="chat-call-live" hidden={!isActiveVoiceCall}>
          <button
            type="button"
            className={`chat-call-ptt-button${isRecordingCallAudio ? " is-recording" : ""}`}
            onClick={onToggleTalkCapture}
            disabled={isCallActionBusy}
          >
            {isRecordingCallAudio ? "برای توقف صحبت لمس کنید" : "برای شروع صحبت لمس کنید"}
          </button>
          <div className="chat-call-live-status">
            {isRecordingCallAudio ? "در حال صحبت..." : isSendingCallAudio ? "در حال ارسال صدای شما..." : "در انتظار صدای مخاطب..."}
          </div>
        </div>
        <div className="chat-call-actions">
          {call.status === "ringing" && isIncoming && isVoiceRelayCall ? (
            <button type="button" className="chat-call-action is-answer" onClick={onAnswerCall} disabled={isCallActionBusy}>
              پاسخ
            </button>
          ) : null}
          {call.status === "ringing" && isIncoming && isVoiceRelayCall ? (
            <button type="button" className="chat-call-action is-decline" onClick={onDeclineCall} disabled={isCallActionBusy}>
              رد تماس
            </button>
          ) : null}
          {call.status === "ringing" && !isIncoming ? (
            <button type="button" className="chat-call-action is-hangup" onClick={onEndCall} disabled={isCallActionBusy}>
              لغو
            </button>
          ) : null}
          {call.status === "active" ? (
            <button type="button" className="chat-call-action is-hangup" onClick={onEndCall} disabled={isCallActionBusy}>
              پایان تماس
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function ChatPreviewMessage({
  config,
  message,
  highlightedMessageId,
  onReplyReferenceClick,
  replyMessage,
  onOpenActionSheet,
  onVoicePlay
}: {
  config: MigrationRuntimeConfig;
  message: ChatMessage;
  highlightedMessageId: string;
  onReplyReferenceClick: (messageId: string) => void;
  replyMessage: ReplyTargetMessage | null;
  onOpenActionSheet: (message: ChatMessage) => void;
  onVoicePlay: (message: ChatMessage) => void;
}) {
  const isMine = message.from.trim().toLowerCase() === config.myEmail.trim().toLowerCase();
  const authorLabel = getDisplayName(config, message.from);
  const authorAvatar = getAvatarEntry(config, message.from);
  const hasVisualMedia = !!(message.imageUrl || message.videoUrl);
  const hasAnyAttachment = !!(message.imageUrl || message.videoUrl || message.voiceUrl || message.audioUrl || message.pdfUrl);
  const isMediaOnly = !message.text && !message.replyToId && hasAnyAttachment;
  const isHighlighted = highlightedMessageId !== "" && highlightedMessageId === message.id;

  return (
    <div className={`chat-message ${isMine ? "mine" : "theirs"}${isHighlighted ? " is-highlighted" : ""}`} data-message-id={message.id}>
      {config.threadType === "group" && !isMine ? (
        <span className="app-avatar chat-message-avatar" aria-hidden="true">
          {authorAvatar.url ? (
            <img src={authorAvatar.url} alt="" className="app-avatar-image" />
          ) : (
            <span className="chat-message-avatar-placeholder">{authorAvatar.initial}</span>
          )}
        </span>
      ) : null}
      <div
        className={`chat-bubble${hasVisualMedia ? " has-visual-media" : ""}${isMediaOnly ? " is-media-only" : ""}`}
        onClick={(event) => {
          if (window.getSelection && String(window.getSelection() || "").trim() !== "") {
            return;
          }
          if (isMessageActionExcludedTarget(event.target)) {
            return;
          }
          onOpenActionSheet(message);
        }}
        onContextMenu={(event) => {
          if (isMessageActionExcludedTarget(event.target)) {
            return;
          }
          event.preventDefault();
          onOpenActionSheet(message);
        }}
      >
        {config.threadType === "group" && !isMine ? <div className="chat-message-label">{authorLabel}</div> : null}
        {message.replyToId ? (
          <button
            type="button"
            className={`chat-reply-reference${replyMessage ? "" : " is-missing"}`}
            onClick={() => onReplyReferenceClick(message.replyToId)}
          >
            <span className="chat-reply-reference-author">{replyAuthorLabel(config, replyMessage)}</span>
            <span className="chat-reply-reference-text">{buildReplyPreviewText(replyMessage)}</span>
          </button>
        ) : null}
        {message.text ? (
          <div className={`chat-message-text${isEmojiOnlyMessage(message.text) ? " is-emoji-only" : ""}`}>{message.text}</div>
        ) : null}
        <MessageAttachments message={message} onVoicePlay={onVoicePlay} />
        <div className="chat-message-meta">
          <MessageReactions message={message} />
          <span className="chat-message-time">{formatMessageTime(message.time)}</span>
          {isMine ? <MessageReadReceipt seenByPeer={message.seenByPeer} /> : null}
        </div>
      </div>
    </div>
  );
}

function MessageActionSheet({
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
  const shownEmojiSet = new Set<string>();

  return (
    <div
      className={`chat-action-sheet-overlay${isOpen ? " is-open" : ""}`}
      hidden={!isOpen}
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

function ConfirmDialog({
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

function ChatPreviewSection({ config }: { config: MigrationRuntimeConfig }) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [errorMessage, setErrorMessage] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingOlderHistory, setIsLoadingOlderHistory] = useState(false);
  const [hasOlderHistory, setHasOlderHistory] = useState(false);
  const [currentCall, setCurrentCall] = useState<PhpCurrentCall | null>(null);
  const [callLiveStatus, setCallLiveStatus] = useState("");
  const [isStartingVoiceCall, setIsStartingVoiceCall] = useState(false);
  const [isStartingVideoCall, setIsStartingVideoCall] = useState(false);
  const [isAnsweringCall, setIsAnsweringCall] = useState(false);
  const [isEndingCall, setIsEndingCall] = useState(false);
  const [isRecordingCallAudio, setIsRecordingCallAudio] = useState(false);
  const [isSendingCallAudio, setIsSendingCallAudio] = useState(false);
  const [isRecordingCallVideo, setIsRecordingCallVideo] = useState(false);
  const [isSendingCallVideo, setIsSendingCallVideo] = useState(false);
  const [composerText, setComposerText] = useState("");
  const [composerError, setComposerError] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [isOptimizingImage, setIsOptimizingImage] = useState(false);
  const [isVoiceCapturePending, setIsVoiceCapturePending] = useState(false);
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [isUploadingVoice, setIsUploadingVoice] = useState(false);
  const [recordingDurationMs, setRecordingDurationMs] = useState(0);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [highlightedMessageId, setHighlightedMessageId] = useState("");
  const [editingMessageId, setEditingMessageId] = useState("");
  const [isStickerPickerOpen, setIsStickerPickerOpen] = useState(false);
  const [replyingToMessage, setReplyingToMessage] = useState<ReplyTargetMessage | null>(null);
  const [actionSheetMessage, setActionSheetMessage] = useState<ChatMessage | null>(null);
  const [isActionSheetExpanded, setIsActionSheetExpanded] = useState(false);
  const [deleteConfirmMessage, setDeleteConfirmMessage] = useState<ChatMessage | null>(null);
  const [reactingMessageId, setReactingMessageId] = useState("");
  const [deletingMessageId, setDeletingMessageId] = useState("");
  const [isChatActionsOpen, setIsChatActionsOpen] = useState(false);
  const [isCallLauncherOpen, setIsCallLauncherOpen] = useState(false);
  const [isClearingChat, setIsClearingChat] = useState(false);
  const [selectedAttachment, setSelectedAttachment] = useState<File | null>(null);
  const chatBoxRef = useRef<HTMLDivElement | null>(null);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const attachmentInputRef = useRef<HTMLInputElement | null>(null);
  const lastCursorTimeRef = useRef(0);
  const selectedAttachmentPreviewUrlRef = useRef("");
  const highlightedMessageTimerRef = useRef(0);
  const markedVoicePlaybackIdsRef = useRef(new Set<string>());
  const voiceRecorderRef = useRef<MediaRecorder | null>(null);
  const voiceStreamRef = useRef<MediaStream | null>(null);
  const voiceChunksRef = useRef<Blob[]>([]);
  const voiceStartedAtRef = useRef(0);
  const voiceRecordingTickerRef = useRef(0);
  const voiceRecordingMimeTypeRef = useRef("");
  const olderHistoryScrollRestoreRef = useRef<{ previousScrollHeight: number; previousScrollTop: number } | null>(null);
  const shouldScrollToBottomRef = useRef(true);
  const callRemoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const callRemoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const callLocalVideoRef = useRef<HTMLVideoElement | null>(null);
  const callLocalStreamRef = useRef<MediaStream | null>(null);
  const callLocalVideoStreamRef = useRef<MediaStream | null>(null);
  const callRecorderRef = useRef<MediaRecorder | null>(null);
  const callVideoRecorderRef = useRef<MediaRecorder | null>(null);
  const callTalkPressActiveRef = useRef(false);
  const callRecordingChunkStartedAtRef = useRef(0);
  const callVideoRecordingChunkStartedAtRef = useRef(0);
  const callTalkTimerRef = useRef(0);
  const callOutgoingAudioQueueRef = useRef<Array<{ blob: Blob; durationMs: number }>>([]);
  const callOutgoingAudioDrainInFlightRef = useRef(false);
  const callOutgoingVideoQueueRef = useRef<Array<{ blob: Blob; durationMs: number }>>([]);
  const callOutgoingVideoDrainInFlightRef = useRef(false);
  const callAudioPollTimerRef = useRef(0);
  const callAudioPollInFlightRef = useRef(false);
  const callVideoPollTimerRef = useRef(0);
  const callVideoPollInFlightRef = useRef(false);
  const callPlaybackQueueRef = useRef<PhpCallAudioChunk[]>([]);
  const playedCallChunkIdsRef = useRef(new Set<string>());
  const isCallChunkPlayingRef = useRef(false);
  const lastCallAudioSeqRef = useRef(0);
  const currentCallAudioSessionIdRef = useRef("");
  const callVideoPlaybackQueueRef = useRef<PhpCallVideoChunk[]>([]);
  const playedCallVideoChunkIdsRef = useRef(new Set<string>());
  const isCallVideoChunkPlayingRef = useRef(false);
  const lastCallVideoSeqRef = useRef(0);
  const currentCallVideoSessionIdRef = useRef("");

  useEffect(() => {
    let isDisposed = false;
    let pollTimer = 0;

    async function loadMessages(isInitialLoad: boolean) {
      try {
        if (isInitialLoad) {
          if (!window.ChatCrypto || typeof window.ChatCrypto.ensureCurrentUserReady !== "function") {
            throw new Error("ماژول رمزنگاری گفتگو در این صفحه در دسترس نیست.");
          }

          if (!window.ChatCrypto.supportsRequiredCrypto()) {
            throw new Error(window.ChatCrypto.cryptoUnavailableMessage());
          }

          await window.ChatCrypto.ensureCurrentUserReady();
          window.ChatCrypto.setStatus("رمزنگاری گفتگو آماده است.", false);
        }

        const payload = await fetchPhpChatMessages(buildChatFetchUrl(config, isInitialLoad ? 0 : lastCursorTimeRef.current), {
          credentials: "same-origin",
          cache: "no-store"
        });

        const nextMessages = await decryptChatRows(payload.messages, config.myEmail);
        if (isDisposed) {
          return;
        }

        shouldScrollToBottomRef.current = isInitialLoad || nextMessages.length > 0;
        setMessages((currentMessages) => {
          const mergedMessages = isInitialLoad ? nextMessages : mergeMessages(currentMessages, nextMessages);
          lastCursorTimeRef.current = mergedMessages.reduce((latestCursorTime, message) => {
            const nextCursorTime = message.cursorTime || message.time;
            return nextCursorTime > latestCursorTime ? nextCursorTime : latestCursorTime;
          }, lastCursorTimeRef.current);
          if (config.threadType !== "direct" || payload.peerLastRead === null) {
            return mergedMessages;
          }

          const peerLastRead = payload.peerLastRead;
          return mergedMessages.map((message) => (
            message.from.trim().toLowerCase() === config.myEmail.trim().toLowerCase()
              ? {
                  ...message,
                  seenByPeer: message.time > 0 && message.time <= peerLastRead
                }
              : message
          ));
        });
        setHasOlderHistory(payload.hasOlder);
        if (config.threadType === "direct" && payload.currentCall !== undefined) {
          setCurrentCall(payload.currentCall);
        }

        setErrorMessage("");
        setIsLoading(false);
      } catch (error) {
        if (isDisposed) {
          return;
        }

        const nextMessage = error instanceof Error ? error.message : "بارگذاری گفتگو انجام نشد.";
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

    if (olderHistoryScrollRestoreRef.current) {
      const { previousScrollHeight, previousScrollTop } = olderHistoryScrollRestoreRef.current;
      chatBoxRef.current.scrollTop = chatBoxRef.current.scrollHeight - previousScrollHeight + previousScrollTop;
      olderHistoryScrollRestoreRef.current = null;
      return;
    }

    if (!shouldScrollToBottomRef.current) {
      return;
    }

    chatBoxRef.current.scrollTop = chatBoxRef.current.scrollHeight;
    shouldScrollToBottomRef.current = false;
  }, [messages]);

  function stopCallTalkTimer() {
    window.clearTimeout(callTalkTimerRef.current);
    callTalkTimerRef.current = 0;
  }

  function stopCallAudioPolling() {
    window.clearTimeout(callAudioPollTimerRef.current);
    callAudioPollTimerRef.current = 0;
  }

  function stopCallVideoPolling() {
    window.clearTimeout(callVideoPollTimerRef.current);
    callVideoPollTimerRef.current = 0;
  }

  function stopCallLocalStream() {
    if (!callLocalStreamRef.current) {
      return;
    }

    callLocalStreamRef.current.getTracks().forEach((track) => {
      track.stop();
    });
    callLocalStreamRef.current = null;
  }

  function stopCallLocalVideoStream() {
    if (!callLocalVideoStreamRef.current) {
      return;
    }

    callLocalVideoStreamRef.current.getTracks().forEach((track) => {
      track.stop();
    });
    callLocalVideoStreamRef.current = null;
    if (callLocalVideoRef.current) {
      callLocalVideoRef.current.srcObject = null;
    }
  }

  function resetCallAudioPlayback() {
    stopCallAudioPolling();
    callPlaybackQueueRef.current = [];
    playedCallChunkIdsRef.current = new Set<string>();
    isCallChunkPlayingRef.current = false;
    lastCallAudioSeqRef.current = 0;
    currentCallAudioSessionIdRef.current = "";
    if (callRemoteAudioRef.current) {
      try {
        callRemoteAudioRef.current.pause();
      } catch {
      }
      callRemoteAudioRef.current.removeAttribute("src");
      callRemoteAudioRef.current.load();
    }
  }

  function resetCallVideoPlayback() {
    stopCallVideoPolling();
    callVideoPlaybackQueueRef.current = [];
    playedCallVideoChunkIdsRef.current = new Set<string>();
    isCallVideoChunkPlayingRef.current = false;
    lastCallVideoSeqRef.current = 0;
    currentCallVideoSessionIdRef.current = "";
    if (callRemoteVideoRef.current) {
      try {
        callRemoteVideoRef.current.pause();
      } catch {
      }
      callRemoteVideoRef.current.srcObject = null;
      callRemoteVideoRef.current.removeAttribute("src");
      callRemoteVideoRef.current.load();
    }
  }

  function resetCallPeerState() {
    stopCallTalkTimer();
    if (callRecorderRef.current && callRecorderRef.current.state !== "inactive") {
      try {
        callRecorderRef.current.stop();
      } catch {
      }
    }
    if (callVideoRecorderRef.current && callVideoRecorderRef.current.state !== "inactive") {
      try {
        callVideoRecorderRef.current.stop();
      } catch {
      }
    }
    callRecorderRef.current = null;
    callVideoRecorderRef.current = null;
    callTalkPressActiveRef.current = false;
    callRecordingChunkStartedAtRef.current = 0;
    callVideoRecordingChunkStartedAtRef.current = 0;
    callOutgoingAudioQueueRef.current = [];
    callOutgoingAudioDrainInFlightRef.current = false;
    callOutgoingVideoQueueRef.current = [];
    callOutgoingVideoDrainInFlightRef.current = false;
    setIsRecordingCallAudio(false);
    setIsSendingCallAudio(false);
    setIsRecordingCallVideo(false);
    setIsSendingCallVideo(false);
    stopCallLocalStream();
    stopCallLocalVideoStream();
    resetCallAudioPlayback();
    resetCallVideoPlayback();
  }

  async function ensureCallLocalStream() {
    if (callLocalStreamRef.current) {
      return callLocalStreamRef.current;
    }

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true
      }
    });
    callLocalStreamRef.current = stream;
    return stream;
  }

  async function ensureCallLocalVideoStream() {
    if (callLocalVideoStreamRef.current) {
      return callLocalVideoStreamRef.current;
    }

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true
      },
      video: {
        facingMode: "user",
        width: { ideal: 480, max: 640 },
        height: { ideal: 360, max: 480 },
        frameRate: { ideal: 10, max: 12 }
      }
    });
    callLocalVideoStreamRef.current = stream;

    if (callLocalVideoRef.current) {
      callLocalVideoRef.current.srcObject = stream;
      callLocalVideoRef.current.muted = true;
      void callLocalVideoRef.current.play().catch(() => {});
    }

    return stream;
  }

  function scheduleCallAudioPoll(delayMs: number) {
    stopCallAudioPolling();
    callAudioPollTimerRef.current = window.setTimeout(() => {
      void runCallAudioPollCycle();
    }, Math.max(300, delayMs));
  }

  function scheduleCallVideoPoll(delayMs: number) {
    stopCallVideoPolling();
    callVideoPollTimerRef.current = window.setTimeout(() => {
      void runCallVideoPollCycle();
    }, Math.max(300, delayMs));
  }

  function playNextCallChunk() {
    if (isCallChunkPlayingRef.current || !callRemoteAudioRef.current || callPlaybackQueueRef.current.length === 0) {
      return;
    }

    const nextChunk = callPlaybackQueueRef.current.shift();
    if (!nextChunk || nextChunk.streamUrl === "") {
      playNextCallChunk();
      return;
    }

    isCallChunkPlayingRef.current = true;
    setCallLiveStatus("در حال پخش صدای طرف مقابل...");
    callRemoteAudioRef.current.src = nextChunk.streamUrl;
    callRemoteAudioRef.current.play().catch(() => {
      isCallChunkPlayingRef.current = false;
      setCallLiveStatus("پخش خودکار صدای تماس ورودی مسدود شد.");
      playNextCallChunk();
    });
  }

  function playNextCallVideoChunk() {
    if (isCallVideoChunkPlayingRef.current || !callRemoteVideoRef.current || callVideoPlaybackQueueRef.current.length === 0) {
      return;
    }

    const nextChunk = callVideoPlaybackQueueRef.current.shift();
    if (!nextChunk || nextChunk.streamUrl === "") {
      playNextCallVideoChunk();
      return;
    }

    isCallVideoChunkPlayingRef.current = true;
    setCallLiveStatus("در حال پخش ویدیوی طرف مقابل...");
    callRemoteVideoRef.current.srcObject = null;
    callRemoteVideoRef.current.src = nextChunk.streamUrl;
    void callRemoteVideoRef.current.play().catch(() => {
      isCallVideoChunkPlayingRef.current = false;
      setCallLiveStatus("پخش خودکار ویدیوی تماس ورودی مسدود شد.");
      playNextCallVideoChunk();
    });
  }

  async function runCallAudioPollCycle() {
    if (
      !currentCall ||
      currentCall.status !== "active" ||
      currentCall.media_mode !== "voice_relay" ||
      currentCall.session_id === ""
    ) {
      stopCallAudioPolling();
      return;
    }

    if (callAudioPollInFlightRef.current) {
      scheduleCallAudioPoll(700);
      return;
    }

    callAudioPollInFlightRef.current = true;

    try {
      const chunks = await fetchPhpCallAudioChunks(
        buildCallAudioFetchUrl(config, currentCall.session_id, lastCallAudioSeqRef.current),
        {
          credentials: "same-origin",
          cache: "no-store"
        }
      );

      chunks.forEach((chunk) => {
        if (playedCallChunkIdsRef.current.has(chunk.id)) {
          return;
        }

        playedCallChunkIdsRef.current.add(chunk.id);
        lastCallAudioSeqRef.current = Math.max(lastCallAudioSeqRef.current, chunk.seq);
        callPlaybackQueueRef.current.push(chunk);
      });

      playNextCallChunk();
      scheduleCallAudioPoll(450);
    } catch {
      setCallLiveStatus("دریافت صدای تماس ورودی انجام نشد. تلاش دوباره...");
      scheduleCallAudioPoll(1200);
    } finally {
      callAudioPollInFlightRef.current = false;
    }
  }

  async function runCallVideoPollCycle() {
    if (
      !currentCall ||
      currentCall.status !== "active" ||
      currentCall.media_mode !== "video_relay" ||
      currentCall.session_id === ""
    ) {
      stopCallVideoPolling();
      return;
    }

    if (callVideoPollInFlightRef.current) {
      scheduleCallVideoPoll(700);
      return;
    }

    callVideoPollInFlightRef.current = true;

    try {
      const chunks = await fetchPhpCallVideoChunks(
        buildCallVideoFetchUrl(config, currentCall.session_id, lastCallVideoSeqRef.current),
        {
          credentials: "same-origin",
          cache: "no-store"
        }
      );

      chunks.forEach((chunk) => {
        if (playedCallVideoChunkIdsRef.current.has(chunk.id)) {
          return;
        }

        playedCallVideoChunkIdsRef.current.add(chunk.id);
        lastCallVideoSeqRef.current = Math.max(lastCallVideoSeqRef.current, chunk.seq);
        callVideoPlaybackQueueRef.current.push(chunk);
      });

      playNextCallVideoChunk();
      scheduleCallVideoPoll(450);
    } catch {
      setCallLiveStatus("دریافت ویدیوی تماس ورودی انجام نشد. تلاش دوباره...");
      scheduleCallVideoPoll(1200);
    } finally {
      callVideoPollInFlightRef.current = false;
    }
  }

  async function sendCallAudioChunk(blob: Blob, durationMs: number) {
    if (!currentCall || currentCall.status !== "active" || currentCall.session_id === "") {
      return;
    }

    if (blob.size <= 0) {
      return;
    }

    if (config.uploadLimits.callAudioMaxBytes > 0 && blob.size > config.uploadLimits.callAudioMaxBytes) {
      throw new Error("حجم صدای تماس از محدودیت فعلی PHP بیشتر است.");
    }

    const mimeType = blob.type || "audio/webm";
    const voiceFile = new File([blob], `call-${Date.now()}.${voiceFileExtension(mimeType)}`, {
      type: mimeType,
      lastModified: Date.now()
    });
    const body = new FormData();
    body.set("action", "call_audio_push");
    body.set("csrf_token", config.csrfToken);
    body.set("cid", config.cid);
    body.set("session_id", currentCall.session_id);
    body.set("voice", voiceFile);
    body.set("voice_duration_ms", String(durationMs));

    setIsSendingCallAudio(true);
    setCallLiveStatus("در حال ارسال صدای زنده شما...");

    try {
      await submitPhpCallAction(buildChatSendUrl(config), body, "ارسال صدای تماس انجام نشد.");
      if (!isRecordingCallAudio) {
        setCallLiveStatus("آخرین قطعه صدای تماس ارسال شد. در انتظار طرف مقابل...");
      }
    } finally {
      setIsSendingCallAudio(false);
    }
  }

  async function sendCallVideoChunk(blob: Blob, durationMs: number) {
    if (
      !currentCall ||
      currentCall.status !== "active" ||
      currentCall.session_id === "" ||
      currentCall.media_mode !== "video_relay"
    ) {
      return;
    }

    if (blob.size <= 0) {
      return;
    }

    if (config.uploadLimits.callVideoMaxBytes > 0 && blob.size > config.uploadLimits.callVideoMaxBytes) {
      throw new Error("حجم ویدیوی تماس از محدودیت فعلی PHP بیشتر است.");
    }

    const mimeType = blob.type || "video/webm";
    const videoFile = new File([blob], `call-video-${Date.now()}.${callVideoFileExtension(mimeType)}`, {
      type: mimeType,
      lastModified: Date.now()
    });
    const body = new FormData();
    body.set("action", "call_video_push");
    body.set("csrf_token", config.csrfToken);
    body.set("cid", config.cid);
    body.set("session_id", currentCall.session_id);
    body.set("video", videoFile);
    body.set("video_duration_ms", String(durationMs));

    setIsSendingCallVideo(true);
    setCallLiveStatus("در حال ارسال ویدیوی زنده شما...");

    try {
      await submitPhpCallAction(buildChatSendUrl(config), body, "ارسال ویدیوی تماس انجام نشد.");
      if (!isRecordingCallVideo) {
        setCallLiveStatus("آخرین قطعه ویدیو ارسال شد. در انتظار طرف مقابل...");
      }
    } finally {
      setIsSendingCallVideo(false);
    }
  }

  async function drainCallAudioChunkQueue() {
    if (callOutgoingAudioDrainInFlightRef.current) {
      return;
    }

    callOutgoingAudioDrainInFlightRef.current = true;

    try {
      while (callOutgoingAudioQueueRef.current.length > 0) {
        const nextChunk = callOutgoingAudioQueueRef.current.shift();
        if (!nextChunk || nextChunk.blob.size <= 0) {
          continue;
        }

        await sendCallAudioChunk(nextChunk.blob, nextChunk.durationMs);
      }
    } finally {
      callOutgoingAudioDrainInFlightRef.current = false;
    }
  }

  async function drainCallVideoChunkQueue() {
    if (callOutgoingVideoDrainInFlightRef.current) {
      return;
    }

    callOutgoingVideoDrainInFlightRef.current = true;

    try {
      while (callOutgoingVideoQueueRef.current.length > 0) {
        const nextChunk = callOutgoingVideoQueueRef.current.shift();
        if (!nextChunk || nextChunk.blob.size <= 0) {
          continue;
        }

        await sendCallVideoChunk(nextChunk.blob, nextChunk.durationMs);
      }
    } finally {
      callOutgoingVideoDrainInFlightRef.current = false;
    }
  }

  function queueCallAudioChunk(blob: Blob, durationMs: number) {
    if (blob.size <= 0) {
      return;
    }

    callOutgoingAudioQueueRef.current.push({
      blob,
      durationMs: Math.max(1, durationMs)
    });

    void drainCallAudioChunkQueue().catch((error) => {
      const nextMessage = error instanceof Error ? error.message : "ارسال صدای تماس انجام نشد.";
      setCallLiveStatus(nextMessage);
      if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
        window.ChatCrypto.setStatus(nextMessage, true);
      }
    });
  }

  function queueCallVideoChunk(blob: Blob, durationMs: number) {
    if (blob.size <= 0) {
      return;
    }

    if (callOutgoingVideoQueueRef.current.length >= 2) {
      callOutgoingVideoQueueRef.current.shift();
    }

    callOutgoingVideoQueueRef.current.push({
      blob,
      durationMs: Math.max(1, durationMs)
    });

    void drainCallVideoChunkQueue().catch((error) => {
      const nextMessage = error instanceof Error ? error.message : "ارسال ویدیوی تماس انجام نشد.";
      setCallLiveStatus(nextMessage);
      if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
        window.ChatCrypto.setStatus(nextMessage, true);
      }
    });
  }

  async function startCallAudioSegment(stream: MediaStream) {
    if (!callTalkPressActiveRef.current || !currentCall || currentCall.status !== "active") {
      return;
    }

    const recorder = createVoiceMediaRecorder(stream, config.uploadLimits.voiceRecordingBitsPerSecond);
    callRecorderRef.current = recorder;
    callRecordingChunkStartedAtRef.current = Date.now();
    let segmentFinalized = false;

    recorder.addEventListener("dataavailable", (event) => {
      if (segmentFinalized || !event.data || event.data.size <= 0) {
        return;
      }

      segmentFinalized = true;
      queueCallAudioChunk(event.data, Date.now() - callRecordingChunkStartedAtRef.current);
    });

    recorder.addEventListener("stop", () => {
      if (callRecorderRef.current === recorder) {
        callRecorderRef.current = null;
      }
      callRecordingChunkStartedAtRef.current = 0;

      if (callTalkPressActiveRef.current && currentCall && currentCall.status === "active") {
        void startCallAudioSegment(stream);
        return;
      }

      setIsRecordingCallAudio(false);
      if (!isSendingCallAudio) {
        setCallLiveStatus("در انتظار طرف مقابل...");
      }
    }, { once: true });

    recorder.start();
    window.setTimeout(() => {
      if (callRecorderRef.current !== recorder || recorder.state === "inactive") {
        return;
      }

      try {
        recorder.stop();
      } catch {
      }
    }, CALL_AUDIO_SEGMENT_MS);
  }

  async function startCallVideoSegment(stream: MediaStream) {
    if (!currentCall || currentCall.status !== "active" || currentCall.media_mode !== "video_relay") {
      return;
    }

    const recorder = createCallVideoMediaRecorder(stream);
    callVideoRecorderRef.current = recorder;
    callVideoRecordingChunkStartedAtRef.current = Date.now();
    let segmentFinalized = false;

    recorder.addEventListener("dataavailable", (event) => {
      if (segmentFinalized || !event.data || event.data.size <= 0) {
        return;
      }

      segmentFinalized = true;
      queueCallVideoChunk(event.data, Date.now() - callVideoRecordingChunkStartedAtRef.current);
    });

    recorder.addEventListener("stop", () => {
      if (callVideoRecorderRef.current === recorder) {
        callVideoRecorderRef.current = null;
      }
      callVideoRecordingChunkStartedAtRef.current = 0;

      if (currentCall && currentCall.status === "active" && currentCall.media_mode === "video_relay") {
        void startCallVideoSegment(stream).catch((error) => {
          setIsRecordingCallVideo(false);
          const nextMessage = error instanceof Error ? error.message : "ادامه ضبط ویدیوی زنده انجام نشد.";
          setCallLiveStatus(nextMessage);
        });
        return;
      }

      setIsRecordingCallVideo(false);
      void drainCallVideoChunkQueue().catch((error) => {
        const nextMessage = error instanceof Error ? error.message : "ارسال ویدیوی تماس انجام نشد.";
        setCallLiveStatus(nextMessage);
      });
    }, { once: true });

    recorder.start();
    setIsRecordingCallVideo(true);
    window.setTimeout(() => {
      if (callVideoRecorderRef.current !== recorder || recorder.state === "inactive") {
        return;
      }

      try {
        recorder.stop();
      } catch {
      }
    }, Math.min(CALL_VIDEO_SEGMENT_MS, Math.max(900, config.uploadLimits.callVideoMaxDurationSeconds * 1000)));
  }

  async function startCallVideoCapture() {
    if (
      isRecordingCallVideo ||
      callVideoRecorderRef.current ||
      !currentCall ||
      currentCall.status !== "active" ||
      currentCall.media_mode !== "video_relay"
    ) {
      return;
    }

    if (!videoCallSupportsRequiredFeatures()) {
      throw new Error("این مرورگر از رله زنده ویدیو پشتیبانی نمی‌کند.");
    }

    const stream = await ensureCallLocalVideoStream();
    if (!currentCall || currentCall.status !== "active" || currentCall.media_mode !== "video_relay") {
      return;
    }

    setCallLiveStatus("در حال همگام‌سازی ویدیوی زنده...");
    await startCallVideoSegment(stream);
  }

  async function beginCallTalkCapture() {
    if (!currentCall || currentCall.status !== "active" || isRecordingCallAudio) {
      return;
    }

    if (!callSupportsRequiredFeatures()) {
      const nextMessage = "این مرورگر از رله زنده صدا پشتیبانی نمی‌کند.";
      setCallLiveStatus(nextMessage);
      if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
        window.ChatCrypto.setStatus(nextMessage, true);
      }
      return;
    }

    try {
      const stream = await ensureCallLocalStream();
      if (!callTalkPressActiveRef.current) {
        return;
      }

      setIsRecordingCallAudio(true);
      setCallLiveStatus("در حال صحبت زنده...");
      await startCallAudioSegment(stream);
      stopCallTalkTimer();
      callTalkTimerRef.current = window.setTimeout(() => {
        callTalkPressActiveRef.current = false;
        stopCallTalkCapture();
      }, config.uploadLimits.callAudioMaxDurationSeconds * 1000);
    } catch {
      callTalkPressActiveRef.current = false;
      setIsRecordingCallAudio(false);
      setCallLiveStatus("شروع ضبط میکروفون تماس انجام نشد.");
    }
  }

  function stopCallTalkCapture() {
    stopCallTalkTimer();

    if (!callRecorderRef.current || callRecorderRef.current.state === "inactive") {
      callTalkPressActiveRef.current = false;
      setIsRecordingCallAudio(false);
      return;
    }

    try {
      callRecorderRef.current.stop();
    } catch {
      callTalkPressActiveRef.current = false;
      setIsRecordingCallAudio(false);
      callRecorderRef.current = null;
    }
  }

  function toggleCallTalkCapture() {
    if (!currentCall || currentCall.status !== "active" || currentCall.media_mode !== "voice_relay") {
      return;
    }

    if (isRecordingCallAudio || callTalkPressActiveRef.current) {
      callTalkPressActiveRef.current = false;
      stopCallTalkCapture();
      return;
    }

    callTalkPressActiveRef.current = true;
    void beginCallTalkCapture();
  }

  useEffect(() => {
    return () => {
      if (selectedAttachmentPreviewUrlRef.current) {
        URL.revokeObjectURL(selectedAttachmentPreviewUrlRef.current);
      }
      window.clearTimeout(highlightedMessageTimerRef.current);
      window.clearInterval(voiceRecordingTickerRef.current);
      if (voiceRecorderRef.current && voiceRecorderRef.current.state !== "inactive") {
        try {
          voiceRecorderRef.current.stop();
        } catch {
        }
      }
      if (voiceStreamRef.current) {
        voiceStreamRef.current.getTracks().forEach((track) => {
          track.stop();
        });
      }
      resetCallPeerState();
    };
  }, []);

  useEffect(() => {
    if (!currentCall) {
      setCallLiveStatus("");
      resetCallPeerState();
      return;
    }

    if (currentCall.status === "active" && currentCall.media_mode === "voice_relay") {
      if (currentCallAudioSessionIdRef.current !== currentCall.session_id) {
        resetCallAudioPlayback();
        currentCallAudioSessionIdRef.current = currentCall.session_id;
      }
      if (!isRecordingCallAudio && !isSendingCallAudio) {
        setCallLiveStatus("در انتظار طرف مقابل...");
      }
      scheduleCallAudioPoll(250);
      return;
    }

    if (currentCall.status === "active" && currentCall.media_mode === "video_relay") {
      if (currentCallVideoSessionIdRef.current !== currentCall.session_id) {
        resetCallVideoPlayback();
        currentCallVideoSessionIdRef.current = currentCall.session_id;
      }
      if (!isRecordingCallVideo && !isSendingCallVideo) {
        setCallLiveStatus("در انتظار ویدیوی طرف مقابل...");
      }
      scheduleCallVideoPoll(250);
      void startCallVideoCapture().catch((error) => {
        const nextMessage = mapVideoCaptureError(error, "شروع ضبط رله ویدیو انجام نشد.");
        setCallLiveStatus(nextMessage);
        if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
          window.ChatCrypto.setStatus(nextMessage, true);
        }
      });
      return;
    }

    if (currentCall.status === "ringing" && currentCall.media_mode === "video_relay") {
      setCallLiveStatus("");
      return;
    }

    if (currentCall.status === "ringing") {
      setCallLiveStatus("");
      resetCallPeerState();
      return;
    }

    if (currentCall.status === "declined" || currentCall.status === "ended") {
      setCallLiveStatus("");
      resetCallPeerState();
    }
  }, [currentCall, isRecordingCallAudio, isSendingCallAudio, isRecordingCallVideo, isSendingCallVideo]);

  useEffect(() => {
    if (!callLocalVideoRef.current || !callLocalVideoStreamRef.current) {
      return;
    }

    if (callLocalVideoRef.current.srcObject !== callLocalVideoStreamRef.current) {
      callLocalVideoRef.current.srcObject = callLocalVideoStreamRef.current;
    }
    callLocalVideoRef.current.muted = true;
    void callLocalVideoRef.current.play().catch(() => {});
  }, [currentCall]);

  const pendingAutoAnswerCallSessionIdRef = useRef(config.autoAnswerCallSessionId);

  useEffect(() => {
    pendingAutoAnswerCallSessionIdRef.current = config.autoAnswerCallSessionId;
  }, [config.autoAnswerCallSessionId]);

  useEffect(() => {
    const pendingSessionId = pendingAutoAnswerCallSessionIdRef.current;
    if (
      pendingSessionId === "" ||
      !currentCall ||
      currentCall.session_id !== pendingSessionId ||
      currentCall.status !== "ringing" ||
      currentCall.recipient.trim().toLowerCase() !== config.myEmail.trim().toLowerCase() ||
      isAnsweringCall ||
      isStartingVoiceCall ||
      isStartingVideoCall
    ) {
      return;
    }

    pendingAutoAnswerCallSessionIdRef.current = "";
    if (currentCall.media_mode === "video_relay") {
      void answerIncomingVideoCall();
      return;
    }
    if (currentCall.media_mode === "voice_relay") {
      void answerIncomingCall();
    }
  }, [currentCall, config.myEmail, isAnsweringCall, isStartingVideoCall, isStartingVoiceCall]);

  function focusComposer() {
    window.setTimeout(() => {
      composerRef.current?.focus();
    }, 0);
  }

  function clearReplyState() {
    setReplyingToMessage(null);
  }

  function clearEditingState() {
    setEditingMessageId("");
  }

  function closeActionSheet() {
    setActionSheetMessage(null);
    setIsActionSheetExpanded(false);
  }

  function openActionSheet(message: ChatMessage) {
    closeTopBarMenus();
    closeStickerPicker();
    setActionSheetMessage(message);
    setIsActionSheetExpanded(false);
  }

  function closeTopBarMenus() {
    setIsChatActionsOpen(false);
    setIsCallLauncherOpen(false);
  }

  function closeStickerPicker() {
    setIsStickerPickerOpen(false);
  }

  function stopVoiceRecordingTicker() {
    window.clearInterval(voiceRecordingTickerRef.current);
    voiceRecordingTickerRef.current = 0;
  }

  function stopVoiceRecordingStream() {
    if (!voiceStreamRef.current) {
      return;
    }

    voiceStreamRef.current.getTracks().forEach((track) => {
      track.stop();
    });
    voiceStreamRef.current = null;
  }

  function resetVoiceRecordingState() {
    voiceRecorderRef.current = null;
    voiceChunksRef.current = [];
    voiceStartedAtRef.current = 0;
    voiceRecordingMimeTypeRef.current = "";
    setRecordingDurationMs(0);
    setIsRecordingVoice(false);
    setIsVoiceCapturePending(false);
  }

  function toggleChatActions() {
    closeActionSheet();
    closeStickerPicker();
    setIsCallLauncherOpen(false);
    setIsChatActionsOpen((currentValue) => !currentValue);
  }

  function toggleCallLauncher() {
    closeActionSheet();
    closeStickerPicker();
    setIsChatActionsOpen(false);
    setIsCallLauncherOpen((currentValue) => !currentValue);
  }

  function highlightMessage(messageId: string) {
    window.clearTimeout(highlightedMessageTimerRef.current);
    setHighlightedMessageId(messageId);
    highlightedMessageTimerRef.current = window.setTimeout(() => {
      setHighlightedMessageId("");
    }, 1600);
  }

  function scrollToMessage(messageId: string) {
    if (messageId === "") {
      return;
    }

    const messageNode = chatBoxRef.current?.querySelector<HTMLElement>(`[data-message-id="${messageId}"]`);
    if (!messageNode) {
      return;
    }

    messageNode.scrollIntoView({ block: "center", behavior: "smooth" });
    highlightMessage(messageId);
  }

  function handleReplyMessage(message: ChatMessage) {
    clearEditingState();
    closeActionSheet();
    closeTopBarMenus();
    closeStickerPicker();
    setReplyingToMessage(buildReplyTargetMessage(message));
    setComposerError("");
    if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
      window.ChatCrypto.setStatus("پاسخ آماده ارسال است.", false);
    }
    focusComposer();
  }

  function handleEditMessage(message: ChatMessage) {
    clearReplyState();
    closeActionSheet();
    closeTopBarMenus();
    clearSelectedAttachment();
    closeStickerPicker();
    setComposerError("");
    setEditingMessageId(message.id);
    setComposerText(message.text);
    if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
      window.ChatCrypto.setStatus("پیام برای ویرایش آماده است.", false);
    }
    focusComposer();
  }

  async function handleCopyMessage(message: ChatMessage) {
    const textToCopy = message.text.trim();
    if (textToCopy === "") {
      return;
    }

    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        await navigator.clipboard.writeText(textToCopy);
      } else {
        const textArea = document.createElement("textarea");
        textArea.value = textToCopy;
        textArea.setAttribute("readonly", "true");
        textArea.style.position = "fixed";
        textArea.style.opacity = "0";
        textArea.style.pointerEvents = "none";
        document.body.appendChild(textArea);
        textArea.select();
        document.execCommand("copy");
        document.body.removeChild(textArea);
      }

      closeActionSheet();
      if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
        window.ChatCrypto.setStatus("پیام کپی شد.", false);
      }
    } catch {
      if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
        window.ChatCrypto.setStatus("کپی پیام انجام نشد.", true);
      }
    }
  }

  async function handleDeleteMessage(message: ChatMessage) {
    if (!message.id || deletingMessageId === message.id) {
      return;
    }

    const body = new URLSearchParams({
      action: "delete_message_for_me",
      csrf_token: config.csrfToken,
      message_id: message.id
    });
    if (config.threadType === "group") {
      body.set("gid", config.gid);
    } else {
      body.set("cid", config.cid);
    }

    try {
      setDeletingMessageId(message.id);
      await deletePhpMessageForMe(buildChatSendUrl(config), body);
      shouldScrollToBottomRef.current = false;
      setMessages((currentMessages) => currentMessages.filter((currentMessage) => currentMessage.id !== message.id));
      closeActionSheet();
      setDeleteConfirmMessage(null);
      if (editingMessageId === message.id) {
        clearEditingState();
        setComposerText("");
      }
      if (replyingToMessage?.id === message.id) {
        clearReplyState();
      }
      closeStickerPicker();
    } catch (error) {
      const nextMessage = error instanceof Error ? error.message : "حذف پیام انجام نشد.";
      if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
        window.ChatCrypto.setStatus(nextMessage, true);
      }
    } finally {
      setDeletingMessageId("");
    }
  }

  async function handleReactMessage(message: ChatMessage, emoji: string) {
    if (!message.id || reactingMessageId === message.id) {
      return;
    }

    const body = new URLSearchParams({
      action: "react_message",
      csrf_token: config.csrfToken,
      message_id: message.id,
      emoji
    });
    if (config.threadType === "group") {
      body.set("gid", config.gid);
    } else {
      body.set("cid", config.cid);
    }

    try {
      setReactingMessageId(message.id);
      const updatedRow = await setPhpMessageReaction(buildChatSendUrl(config), body);
      const [updatedMessage] = await decryptChatRows([updatedRow], config.myEmail);
      if (updatedMessage) {
        shouldScrollToBottomRef.current = false;
        setMessages((currentMessages) => mergeMessages(currentMessages, [updatedMessage]));
      }
      closeActionSheet();
      closeStickerPicker();
    } catch (error) {
      const nextMessage = error instanceof Error ? error.message : "ذخیره واکنش انجام نشد.";
      if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
        window.ChatCrypto.setStatus(nextMessage, true);
      }
    } finally {
      setReactingMessageId("");
    }
  }

  async function handleVoicePlay(message: ChatMessage) {
    if (
      config.threadType !== "direct" ||
      !message.id ||
      !message.voiceNeedsRecipientPlayAck ||
      markedVoicePlaybackIdsRef.current.has(message.id)
    ) {
      return;
    }

    const body = new URLSearchParams({
      action: "mark_voice_played",
      csrf_token: config.csrfToken,
      cid: config.cid,
      message_id: message.id
    });

    markedVoicePlaybackIdsRef.current.add(message.id);

    try {
      await markPhpVoicePlayed(buildChatSendUrl(config), body);
      shouldScrollToBottomRef.current = false;
      setMessages((currentMessages) => currentMessages.map((currentMessage) => (
        currentMessage.id === message.id
          ? {
              ...currentMessage,
              voiceNeedsRecipientPlayAck: false
            }
          : currentMessage
      )));
    } catch (error) {
      markedVoicePlaybackIdsRef.current.delete(message.id);
      if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
        window.ChatCrypto.setStatus(
          error instanceof Error ? error.message : "ثبت پخش پیام صوتی انجام نشد.",
          
          true
        );
      }
    }
  }

  async function startVoiceCall() {
    if (
      config.threadType !== "direct" ||
      isStartingVoiceCall ||
      isStartingVideoCall ||
      isAnsweringCall ||
      isEndingCall ||
      (currentCall && (currentCall.status === "ringing" || currentCall.status === "active"))
    ) {
      return;
    }

    if (!callSupportsRequiredFeatures()) {
      const nextMessage = "این مرورگر از جریان تماس صوتی رله PHP پشتیبانی نمی‌کند.";
      setCallLiveStatus(nextMessage);
      if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
        window.ChatCrypto.setStatus(nextMessage, true);
      }
      return;
    }

    try {
      setIsStartingVoiceCall(true);
      closeTopBarMenus();
      setCallLiveStatus("");
      resetCallPeerState();

      const body = new FormData();
      body.set("action", "call_start");
      body.set("csrf_token", config.csrfToken);
      body.set("cid", config.cid);
      body.set("media_mode", "voice_relay");
      body.set("offer", JSON.stringify({
        type: "offer",
        sdp: "relay-call"
      }));

      setCurrentCall(await submitPhpCallAction(buildChatSendUrl(config), body, "شروع تماس صوتی انجام نشد."));
    } catch (error) {
      const nextMessage = mapCallErrorMessage(
        error instanceof Error ? error.message : "",
        "شروع تماس صوتی انجام نشد."
      );
      setCallLiveStatus(nextMessage);
      if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
        window.ChatCrypto.setStatus(nextMessage, true);
      }
    } finally {
      setIsStartingVoiceCall(false);
    }
  }

  async function startVideoCall() {
    if (
      config.threadType !== "direct" ||
      isStartingVoiceCall ||
      isStartingVideoCall ||
      isAnsweringCall ||
      isEndingCall ||
      (currentCall && (currentCall.status === "ringing" || currentCall.status === "active"))
    ) {
      return;
    }

    if (!videoCallSupportsRequiredFeatures()) {
      const nextMessage = "این مرورگر از جریان رله تصویری PHP پشتیبانی نمی‌کند.";
      setCallLiveStatus(nextMessage);
      if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
        window.ChatCrypto.setStatus(nextMessage, true);
      }
      return;
    }

    try {
      setIsStartingVideoCall(true);
      closeTopBarMenus();
      setCallLiveStatus("");
      resetCallPeerState();
      await ensureCallLocalVideoStream();

      const body = new FormData();
      body.set("action", "call_start");
      body.set("csrf_token", config.csrfToken);
      body.set("cid", config.cid);
      body.set("media_mode", "video_relay");
      body.set("offer", JSON.stringify({
        type: "offer",
        sdp: "relay-video"
      }));

      setCurrentCall(await submitPhpCallAction(buildChatSendUrl(config), body, "شروع تماس تصویری انجام نشد."));
    } catch (error) {
      resetCallPeerState();
      const nextMessage = mapVideoCaptureError(error, "شروع تماس تصویری انجام نشد.");
      setCallLiveStatus(nextMessage);
      if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
        window.ChatCrypto.setStatus(nextMessage, true);
      }
    } finally {
      setIsStartingVideoCall(false);
    }
  }

  async function answerIncomingCall() {
    if (
      config.threadType !== "direct" ||
      !currentCall ||
      currentCall.status !== "ringing" ||
      currentCall.recipient.trim().toLowerCase() !== config.myEmail.trim().toLowerCase() ||
      currentCall.media_mode !== "voice_relay" ||
      isAnsweringCall ||
      isStartingVoiceCall ||
      isStartingVideoCall
    ) {
      return;
    }

    if (!callSupportsRequiredFeatures()) {
      const nextMessage = "این مرورگر از جریان تماس صوتی رله PHP پشتیبانی نمی‌کند.";
      setCallLiveStatus(nextMessage);
      if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
        window.ChatCrypto.setStatus(nextMessage, true);
      }
      return;
    }

    try {
      setIsAnsweringCall(true);
      resetCallPeerState();

      const body = new FormData();
      body.set("action", "call_answer");
      body.set("csrf_token", config.csrfToken);
      body.set("cid", config.cid);
      body.set("session_id", currentCall.session_id);
      body.set("answer", JSON.stringify({
        type: "answer",
        sdp: "relay-call"
      }));

      setCurrentCall(await submitPhpCallAction(buildChatSendUrl(config), body, "پاسخ به تماس صوتی انجام نشد."));
    } catch (error) {
      const nextMessage = mapCallErrorMessage(
        error instanceof Error ? error.message : "",
        "پاسخ به تماس صوتی انجام نشد."
      );
      setCallLiveStatus(nextMessage);
      if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
        window.ChatCrypto.setStatus(nextMessage, true);
      }
    } finally {
      setIsAnsweringCall(false);
    }
  }

  async function answerIncomingVideoCall() {
    if (
      config.threadType !== "direct" ||
      !currentCall ||
      currentCall.status !== "ringing" ||
      currentCall.recipient.trim().toLowerCase() !== config.myEmail.trim().toLowerCase() ||
      currentCall.media_mode !== "video_relay" ||
      isAnsweringCall ||
      isStartingVoiceCall ||
      isStartingVideoCall
    ) {
      return;
    }

    if (!videoCallSupportsRequiredFeatures()) {
      const nextMessage = "این مرورگر از جریان رله تصویری PHP پشتیبانی نمی‌کند.";
      setCallLiveStatus(nextMessage);
      if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
        window.ChatCrypto.setStatus(nextMessage, true);
      }
      return;
    }

    try {
      setIsAnsweringCall(true);
      await ensureCallLocalVideoStream();

      const body = new FormData();
      body.set("action", "call_answer");
      body.set("csrf_token", config.csrfToken);
      body.set("cid", config.cid);
      body.set("session_id", currentCall.session_id);
      body.set("answer", JSON.stringify({
        type: "answer",
        sdp: "relay-video"
      }));

      setCurrentCall(await submitPhpCallAction(buildChatSendUrl(config), body, "پاسخ به تماس تصویری انجام نشد."));
    } catch (error) {
      resetCallPeerState();
      const nextMessage = mapVideoCaptureError(error, "پاسخ به تماس تصویری انجام نشد.");
      setCallLiveStatus(nextMessage);
      if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
        window.ChatCrypto.setStatus(nextMessage, true);
      }
    } finally {
      setIsAnsweringCall(false);
    }
  }

  async function endCurrentCall(nextAction: "call_decline" | "call_end") {
    if (config.threadType !== "direct" || !currentCall || isEndingCall) {
      return;
    }

    try {
      setIsEndingCall(true);

      const body = new FormData();
      body.set("action", nextAction);
      body.set("csrf_token", config.csrfToken);
      body.set("cid", config.cid);
      body.set("session_id", currentCall.session_id);

      setCurrentCall(await submitPhpCallAction(
        buildChatSendUrl(config),
        body,
        nextAction === "call_decline" ? "رد تماس انجام نشد." : "پایان تماس انجام نشد."
      ));
    } catch (error) {
      const nextMessage = mapCallErrorMessage(
        error instanceof Error ? error.message : "",
        nextAction === "call_decline" ? "رد تماس انجام نشد." : "پایان تماس انجام نشد."
      );
      setCallLiveStatus(nextMessage);
      if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
        window.ChatCrypto.setStatus(nextMessage, true);
      }
    } finally {
      setIsEndingCall(false);
    }
  }

  async function handleClearChatForMe() {
    if (isClearingChat) {
      return;
    }

    const body = new URLSearchParams({
      action: "clear_chat_for_me",
      csrf_token: config.csrfToken
    });

    if (config.threadType === "group") {
      body.set("gid", config.gid);
    } else {
      body.set("cid", config.cid);
    }

    try {
      setIsClearingChat(true);
      await clearPhpChatForMe(buildChatSendUrl(config), body);
      shouldScrollToBottomRef.current = false;
      setMessages([]);
      setHasOlderHistory(false);
      closeTopBarMenus();
      clearReplyState();
      clearEditingState();
      setComposerText("");
      closeActionSheet();
      closeStickerPicker();
      if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
        window.ChatCrypto.setStatus("گفت‌وگو برای این حساب پاک شد.", false);
      }
    } catch (error) {
      const nextMessage = error instanceof Error ? error.message : "پاک‌سازی گفتگو انجام نشد.";
      if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
        window.ChatCrypto.setStatus(nextMessage, true);
      }
    } finally {
      setIsClearingChat(false);
    }
  }

  async function handleLoadOlderHistory() {
    if (isLoadingOlderHistory || !hasOlderHistory || messages.length === 0) {
      return;
    }

    const oldestLoadedCursorTime = messages.reduce((oldestCursorTime, message) => {
      const currentCursorTime = message.cursorTime || message.time;
      if (currentCursorTime <= 0) {
        return oldestCursorTime;
      }

      return oldestCursorTime === 0 || currentCursorTime < oldestCursorTime ? currentCursorTime : oldestCursorTime;
    }, 0);

    if (oldestLoadedCursorTime <= 0) {
      return;
    }

    try {
      setIsLoadingOlderHistory(true);
      const previousScrollHeight = chatBoxRef.current?.scrollHeight || 0;
      const previousScrollTop = chatBoxRef.current?.scrollTop || 0;
      const payload = await fetchPhpChatMessages(buildChatFetchUrl(config, 0, oldestLoadedCursorTime, 100), {
        credentials: "same-origin",
        cache: "no-store"
      });
      const olderMessages = await decryptChatRows(payload.messages, config.myEmail);

      if (olderMessages.length === 0) {
        setHasOlderHistory(false);
        if (config.threadType === "direct" && payload.currentCall !== undefined) {
          setCurrentCall(payload.currentCall);
        }
        return;
      }

      olderHistoryScrollRestoreRef.current = {
        previousScrollHeight,
        previousScrollTop
      };

      shouldScrollToBottomRef.current = false;
      setMessages((currentMessages) => {
        const mergedMessages = mergeMessages(currentMessages, olderMessages);
        if (config.threadType !== "direct" || payload.peerLastRead === null) {
          return mergedMessages;
        }

        const peerLastRead = payload.peerLastRead;
        return mergedMessages.map((message) => (
          message.from.trim().toLowerCase() === config.myEmail.trim().toLowerCase()
            ? {
                ...message,
                seenByPeer: message.time > 0 && message.time <= peerLastRead
              }
            : message
        ));
      });
      setHasOlderHistory(payload.hasOlder);
      if (config.threadType === "direct" && payload.currentCall !== undefined) {
        setCurrentCall(payload.currentCall);
      }
    } catch (error) {
      const nextMessage = error instanceof Error ? error.message : "بارگذاری پیام‌های قبلی انجام نشد.";
      if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
        window.ChatCrypto.setStatus(nextMessage, true);
      }
    } finally {
      setIsLoadingOlderHistory(false);
    }
  }

  async function beginVoiceRecording() {
    if (
      !config.uploadLimits.enableVoiceMessages ||
      isVoiceCapturePending ||
      isRecordingVoice ||
      isSending ||
      isLoading ||
      !!errorMessage ||
      editingMessageId !== "" ||
      !!selectedAttachment ||
      composerText.trim() !== ""
    ) {
      return;
    }

    closeStickerPicker();
    closeActionSheet();
    setComposerError("");

    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function" || typeof MediaRecorder === "undefined") {
      const nextMessage = "این مرورگر از ضبط پیام صوتی پشتیبانی نمی‌کند.";
      setComposerError(nextMessage);
      if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
        window.ChatCrypto.setStatus(nextMessage, true);
      }
      return;
    }

    if (window.isSecureContext === false) {
      const nextMessage = "ضبط پیام صوتی فقط در صفحه امن HTTPS فعال است.";
      setComposerError(nextMessage);
      if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
        window.ChatCrypto.setStatus(nextMessage, true);
      }
      return;
    }

    setIsVoiceCapturePending(true);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        }
      });
      const recorder = createVoiceMediaRecorder(stream, config.uploadLimits.voiceRecordingBitsPerSecond);

      voiceRecorderRef.current = recorder;
      voiceStreamRef.current = stream;
      voiceChunksRef.current = [];
      voiceStartedAtRef.current = Date.now();
      voiceRecordingMimeTypeRef.current = recorder.mimeType || selectSupportedVoiceMimeType() || "audio/webm";

      recorder.addEventListener("dataavailable", (event) => {
        if (event.data && event.data.size > 0) {
          voiceChunksRef.current.push(event.data);
        }
      });

      recorder.start(1000);
      setIsRecordingVoice(true);
      setRecordingDurationMs(0);

      voiceRecordingTickerRef.current = window.setInterval(() => {
        const elapsedMs = Date.now() - voiceStartedAtRef.current;
        const maxDurationMs = config.uploadLimits.voiceMaxDurationSeconds * 1000;
        const nextDurationMs = Math.min(elapsedMs, maxDurationMs);
        setRecordingDurationMs(nextDurationMs);
        if (elapsedMs >= maxDurationMs) {
          void finishVoiceRecording();
        }
      }, 250);

      if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
        window.ChatCrypto.setStatus("در حال ضبط پیام صوتی...", false);
      }
    } catch (error) {
      stopVoiceRecordingStream();
      resetVoiceRecordingState();

      let nextMessage = "شروع ضبط پیام صوتی انجام نشد.";
      if (error instanceof DOMException && error.name === "NotAllowedError") {
        nextMessage = "مجوز میکروفون داده نشد.";
      } else if (error instanceof DOMException && error.name === "NotFoundError") {
        nextMessage = "میکروفونی پیدا نشد.";
      } else if (error instanceof DOMException && error.name === "NotReadableError") {
        nextMessage = "میکروفون در دسترس نیست یا توسط برنامه دیگری استفاده می‌شود.";
      }

      setComposerError(nextMessage);
      if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
        window.ChatCrypto.setStatus(nextMessage, true);
      }
    } finally {
      setIsVoiceCapturePending(false);
    }
  }

  async function finishVoiceRecording(options?: { discard?: boolean }) {
    const recorder = voiceRecorderRef.current;
    if (!recorder || recorder.state === "inactive") {
      return;
    }

    const shouldDiscard = !!options?.discard;
    const durationMs = Math.max(1, Date.now() - voiceStartedAtRef.current);

    stopVoiceRecordingTicker();
    setIsRecordingVoice(false);
    setRecordingDurationMs(durationMs);
    if (!shouldDiscard) {
      setIsSending(true);
      setIsUploadingVoice(true);
      setUploadProgress(1);
    }

    voiceRecorderRef.current = null;

    recorder.addEventListener("stop", async () => {
      stopVoiceRecordingStream();

      const recordedChunks = voiceChunksRef.current.slice();
      const recordedMimeType = voiceRecordingMimeTypeRef.current || recorder.mimeType || "audio/webm";
      resetVoiceRecordingState();

      if (shouldDiscard) {
        if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
          window.ChatCrypto.setStatus("ضبط پیام صوتی لغو شد.", false);
        }
        focusComposer();
        return;
      }

      const voiceBlob = new Blob(recordedChunks, { type: recordedMimeType });
      if (voiceBlob.size <= 0) {
        const nextMessage = "پیام صوتی ضبط نشد.";
        setComposerError(nextMessage);
        if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
          window.ChatCrypto.setStatus(nextMessage, true);
        }
        setIsUploadingVoice(false);
        setUploadProgress(0);
        setIsSending(false);
        focusComposer();
        return;
      }

      if (config.uploadLimits.voiceMaxBytes > 0 && voiceBlob.size > config.uploadLimits.voiceMaxBytes) {
        const nextMessage = `حجم پیام صوتی بیشتر از حد مجاز است. حداکثر ${uploadLimitLabel("", config.uploadLimits.voiceMaxBytes)}.`;
        setComposerError(nextMessage);
        if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
          window.ChatCrypto.setStatus(nextMessage, true);
        }
        setIsUploadingVoice(false);
        setUploadProgress(0);
        setIsSending(false);
        focusComposer();
        return;
      }

      const voiceFile = new File([voiceBlob], `voice-${Date.now()}.${voiceFileExtension(recordedMimeType)}`, {
        type: recordedMimeType,
        lastModified: Date.now()
      });

      try {
        const body = new FormData();
        body.set("action", "send");
        body.set("csrf_token", config.csrfToken);
        body.set("response_format", "json");
        body.set("voice", voiceFile);
        body.set("voice_duration_ms", String(durationMs));
        if (replyingToMessage?.id) {
          body.set("reply_to_id", replyingToMessage.id);
        }
        if (config.threadType === "group") {
          body.set("gid", config.gid);
        } else {
          body.set("cid", config.cid);
        }

        const sentRow = await sendPhpChatMessageWithUploadProgress(
          buildChatSendUrl(config),
          body,
          voiceUploadTimeoutMs(voiceFile),
          (progressValue) => {
            setUploadProgress(progressValue);
          }
        );
        const [nextMessage] = await decryptChatRows([sentRow], config.myEmail);

        shouldScrollToBottomRef.current = true;
        setMessages((currentMessages) => {
          const mergedMessages = mergeMessages(currentMessages, nextMessage ? [nextMessage] : []);
          lastCursorTimeRef.current = mergedMessages.reduce((latestCursorTime, currentMessage) => {
            const nextCursorTime = currentMessage.cursorTime || currentMessage.time;
            return nextCursorTime > latestCursorTime ? nextCursorTime : latestCursorTime;
          }, lastCursorTimeRef.current);
          return mergedMessages;
        });

        clearReplyState();
        closeActionSheet();
        closeStickerPicker();
        if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
          window.ChatCrypto.setStatus("پیام صوتی با مسیر فعلی PHP ارسال شد.", false);
        }
      } catch (error) {
        const nextMessage = error instanceof Error ? error.message : "ارسال پیام صوتی انجام نشد.";
        setComposerError(nextMessage);
        if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
          window.ChatCrypto.setStatus(nextMessage, true);
        }
      } finally {
        setIsUploadingVoice(false);
        setUploadProgress(0);
        setIsSending(false);
        focusComposer();
      }
    }, { once: true });

    try {
      if (typeof recorder.requestData === "function" && recorder.state === "recording") {
        try {
          recorder.requestData();
        } catch {
        }
      }
      recorder.stop();
    } catch {
      stopVoiceRecordingStream();
      resetVoiceRecordingState();
      setIsUploadingVoice(false);
      setUploadProgress(0);
      setIsSending(false);
      const nextMessage = "نهایی‌سازی پیام صوتی انجام نشد.";
      setComposerError(nextMessage);
      if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
        window.ChatCrypto.setStatus(nextMessage, true);
      }
    }
  }

  const messageLookup = new Map(messages.map((message) => [message.id, buildReplyTargetMessage(message)]));

  function clearSelectedAttachment() {
    if (selectedAttachmentPreviewUrlRef.current) {
      URL.revokeObjectURL(selectedAttachmentPreviewUrlRef.current);
      selectedAttachmentPreviewUrlRef.current = "";
    }
    if (attachmentInputRef.current) {
      attachmentInputRef.current.value = "";
    }
    setUploadProgress(0);
    setSelectedAttachment(null);
  }

  function insertStickerAtCursor(emoji: string) {
    if (!emoji || !composerRef.current) {
      return;
    }

    const input = composerRef.current;
    const start = typeof input.selectionStart === "number" ? input.selectionStart : composerText.length;
    const end = typeof input.selectionEnd === "number" ? input.selectionEnd : composerText.length;
    const nextText = composerText.slice(0, start) + emoji + composerText.slice(end);
    const nextCaretPosition = start + emoji.length;

    setComposerText(nextText);
    closeStickerPicker();
    window.requestAnimationFrame(() => {
      input.focus();
      if (typeof input.setSelectionRange === "function") {
        input.setSelectionRange(nextCaretPosition, nextCaretPosition);
      }
    });
  }

  function toggleStickerPicker() {
    if (isComposerBusy || isLoading || !!errorMessage) {
      return;
    }

    closeActionSheet();
    setIsStickerPickerOpen((currentValue) => !currentValue);
    window.requestAnimationFrame(() => {
      composerRef.current?.focus();
    });
  }

  function selectedAttachmentPreviewUrl() {
    if (!selectedAttachment || (!looksLikeImageFile(selectedAttachment) && !looksLikeVideoFile(selectedAttachment))) {
      return "";
    }

    if (!selectedAttachmentPreviewUrlRef.current) {
      selectedAttachmentPreviewUrlRef.current = URL.createObjectURL(selectedAttachment);
    }

    return selectedAttachmentPreviewUrlRef.current;
  }

  function handleAttachmentButtonClick() {
    if (isSending || isLoading || !!errorMessage) {
      return;
    }

    attachmentInputRef.current?.click();
  }

  function handleAttachmentChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] || null;
    if (!file) {
      clearSelectedAttachment();
      return;
    }

    const attachmentError = validateSelectedAttachment(file, config);
    if (attachmentError) {
      clearSelectedAttachment();
      setComposerError(attachmentError);
      if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
        window.ChatCrypto.setStatus(attachmentError, true);
      }
      return;
    }

    if (selectedAttachmentPreviewUrlRef.current) {
      URL.revokeObjectURL(selectedAttachmentPreviewUrlRef.current);
      selectedAttachmentPreviewUrlRef.current = "";
    }

    setComposerError("");
    setUploadProgress(0);
    setSelectedAttachment(file);
    if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
      window.ChatCrypto.setStatus("فایل برای ارسال آماده است.", false);
    }
  }

  async function handleComposerSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const messageText = composerText.trim();
    if (((editingMessageId === "" && !messageText && !selectedAttachment) || (editingMessageId !== "" && !messageText)) || isSending || isLoading || !!errorMessage) {
      return;
    }

    let sentSecurely = false;

    try {
      setIsSending(true);
      setComposerError("");
      setUploadProgress(0);

      if (editingMessageId !== "") {
        const body = new URLSearchParams({
          action: "edit_own_message",
          csrf_token: config.csrfToken,
          message_id: editingMessageId
        });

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

        await editPhpOwnMessage(buildChatSendUrl(config), body);
        shouldScrollToBottomRef.current = false;
        setMessages((currentMessages) => currentMessages.map((currentMessage) => (
          currentMessage.id === editingMessageId
            ? {
                ...currentMessage,
                text: messageText
              }
            : currentMessage
        )));
      setComposerText("");
      clearEditingState();
      closeStickerPicker();
      if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
          window.ChatCrypto.setStatus(
            sentSecurely ? "پیام با رمزنگاری سرتاسری ویرایش شد." : "پیام با مسیر فعلی PHP ویرایش شد.",
            false
          );
        }
        focusComposer();
        return;
      }

      const body = new FormData();
      body.set("action", "send");
      body.set("csrf_token", config.csrfToken);
      body.set("response_format", "json");
      if (replyingToMessage?.id) {
        body.set("reply_to_id", replyingToMessage.id);
      }

      let attachmentToSend = selectedAttachment;
      if (attachmentToSend && attachmentKind(attachmentToSend) === "image") {
        setIsOptimizingImage(true);
        if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
          window.ChatCrypto.setStatus("در حال بهینه‌سازی تصویر پیش از ارسال...", false);
        }
        attachmentToSend = await optimizeImageForUpload(attachmentToSend);
        setIsOptimizingImage(false);
      }

      const attachmentError = validateSelectedAttachment(attachmentToSend, config);
      if (attachmentError) {
        throw new Error(attachmentError);
      }

      if (attachmentToSend) {
        if (attachmentKind(attachmentToSend) === "pdf") {
          body.set("pdf", attachmentToSend);
        } else if (attachmentKind(attachmentToSend) === "audio") {
          body.set("audio", attachmentToSend);
        } else if (attachmentKind(attachmentToSend) === "video") {
          body.set("video", attachmentToSend);
        } else {
          body.set("image", attachmentToSend);
        }
      }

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

      const sentRow = attachmentToSend
        ? await sendPhpChatMessageWithUploadProgress(
            buildChatSendUrl(config),
            body,
            attachmentUploadTimeoutMs(attachmentToSend),
            (progressValue) => {
              setUploadProgress(progressValue);
            }
          )
        : await sendPhpChatMessage(buildChatSendUrl(config), {
            method: "POST",
            body,
            credentials: "same-origin",
            cache: "no-store"
          });
      const [nextMessage] = await decryptChatRows([sentRow], config.myEmail);

      shouldScrollToBottomRef.current = true;
      setMessages((currentMessages) => {
        const mergedMessages = mergeMessages(currentMessages, nextMessage ? [nextMessage] : []);
        lastCursorTimeRef.current = mergedMessages.reduce((latestCursorTime, message) => {
          const nextCursorTime = message.cursorTime || message.time;
          return nextCursorTime > latestCursorTime ? nextCursorTime : latestCursorTime;
        }, lastCursorTimeRef.current);
        return mergedMessages;
      });
      setComposerText("");
      setUploadProgress(0);
      clearReplyState();
      closeActionSheet();
      closeStickerPicker();
      clearSelectedAttachment();

      if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
        window.ChatCrypto.setStatus(
          sentSecurely
            ? (attachmentToSend ? "پیام و فایل با رمزنگاری سرتاسری ارسال شد." : "پیام با رمزنگاری سرتاسری ارسال شد.")
            : (attachmentToSend ? "فایل با مسیر فعلی PHP ارسال شد." : "پیام با مسیر فعلی PHP ارسال شد."),
          false
        );
      }

      window.setTimeout(() => {
        composerRef.current?.focus();
      }, 0);
    } catch (error) {
      const nextMessage = error instanceof Error ? error.message : "ارسال پیام انجام نشد.";
      setComposerError(nextMessage);
      if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
        window.ChatCrypto.setStatus(nextMessage, true);
      }
    } finally {
      setIsOptimizingImage(false);
      setUploadProgress(0);
      setIsSending(false);
    }
  }

  function handleComposerKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.shiftKey) {
      return;
    }

    event.preventDefault();
    if ((((editingMessageId === "" && !composerText.trim() && !selectedAttachment) || (editingMessageId !== "" && !composerText.trim()))) || isComposerBusy || isLoading || !!errorMessage) {
      return;
    }

    event.currentTarget.form?.requestSubmit();
  }

  function handlePrimaryComposerAction() {
    if (shouldShowVoiceRecorderTrigger) {
      void beginVoiceRecording();
      return;
    }

    composerRef.current?.form?.requestSubmit();
  }

  const isComposerBusy = isSending || isOptimizingImage || isVoiceCapturePending || isRecordingVoice;
  const isCallActionBusy = isStartingVoiceCall || isStartingVideoCall || isAnsweringCall || isEndingCall;
  const shouldShowVoiceRecorderTrigger =
    config.uploadLimits.enableVoiceMessages &&
    editingMessageId === "" &&
    !selectedAttachment &&
    composerText.trim() === "" &&
    !isComposerBusy &&
    !isLoading &&
    !errorMessage;
  const uploadActivityText = isUploadingVoice && uploadProgress > 0
    ? `در حال ارسال پیام صوتی... ${Math.max(1, Math.min(100, Math.round(uploadProgress)))}٪`
    : uploadActivityLabel(selectedAttachment, isOptimizingImage, uploadProgress);

  return (
    <main className="chat-container migrationChatPreviewRoot">
      <ChatPreviewTopBar
        config={config}
        currentCall={currentCall}
        isCallActionBusy={isCallActionBusy}
        isChatActionsOpen={isChatActionsOpen}
        isCallLauncherOpen={isCallLauncherOpen}
        isClearingChat={isClearingChat}
        onStartVoiceCall={startVoiceCall}
        onStartVideoCall={startVideoCall}
        onToggleChatActions={toggleChatActions}
        onToggleCallLauncher={toggleCallLauncher}
        onClearChat={() => {
          void handleClearChatForMe();
        }}
        onOpenLegacyChat={() => {
          closeTopBarMenus();
          if (config.legacyChatUrl) {
            window.location.assign(config.legacyChatUrl);
          }
        }}
      />
      <div className="chat-page-toast">
        این نسخه آزمایشی ری‌اکت فعلاً برای پیام‌ها، فایل‌ها، پاسخ، واکنش، ویرایش، حذف، وضعیت خوانده‌شدن و کنترل تماس‌ها از همان مسیر زنده PHP استفاده می‌کند.
      </div>
      {config.threadType === "direct" ? (
        <ChatPreviewCallBanner
          call={currentCall}
          threadTitle={config.threadTitle}
          myEmail={config.myEmail}
          isCallActionBusy={isCallActionBusy}
          isRecordingCallAudio={isRecordingCallAudio}
          isSendingCallAudio={isSendingCallAudio}
          callLiveStatus={callLiveStatus}
          onAnswerCall={answerIncomingCall}
          onDeclineCall={() => {
            void endCurrentCall("call_decline");
          }}
          onEndCall={() => {
            void endCurrentCall("call_end");
          }}
          onToggleTalkCapture={toggleCallTalkCapture}
        />
      ) : null}
      <ChatPreviewVideoStage
        call={currentCall}
        threadTitle={config.threadTitle}
        myEmail={config.myEmail}
        callLiveStatus={callLiveStatus}
        isRecordingCallVideo={isRecordingCallVideo}
        isSendingCallVideo={isSendingCallVideo}
        isCallActionBusy={isCallActionBusy}
        localVideoRef={callLocalVideoRef}
        remoteVideoRef={callRemoteVideoRef}
        onAnswerVideoCall={answerIncomingVideoCall}
        onDeclineCall={() => {
          void endCurrentCall("call_decline");
        }}
        onEndCall={() => {
          void endCurrentCall("call_end");
        }}
        onRemoteEnded={() => {
          isCallVideoChunkPlayingRef.current = false;
          if (!isRecordingCallVideo && !isSendingCallVideo) {
            setCallLiveStatus("در انتظار ویدیوی طرف مقابل...");
          }
          playNextCallVideoChunk();
        }}
        onRemoteError={() => {
          isCallVideoChunkPlayingRef.current = false;
          setCallLiveStatus("پخش ویدیوی تماس ورودی انجام نشد.");
          playNextCallVideoChunk();
        }}
        onRemotePlaying={() => {
          isCallVideoChunkPlayingRef.current = true;
          if (!isSendingCallVideo) {
            setCallLiveStatus("در حال دریافت ویدیوی طرف مقابل...");
          }
        }}
      />
      <audio
        ref={callRemoteAudioRef}
        hidden
        preload="none"
        onEnded={() => {
          isCallChunkPlayingRef.current = false;
          if (!isRecordingCallAudio && !isSendingCallAudio) {
            setCallLiveStatus("در انتظار طرف مقابل...");
          }
          playNextCallChunk();
        }}
        onError={() => {
          isCallChunkPlayingRef.current = false;
          setCallLiveStatus("پخش صدای تماس ورودی انجام نشد.");
          playNextCallChunk();
        }}
      />
      <div className="chat-box migrationChatBox" ref={chatBoxRef}>
        {!isLoading && !errorMessage && hasOlderHistory ? (
          <div className="migrationOlderHistoryBar">
            <button
              type="button"
              className="migrationOlderHistoryButton"
              onClick={() => {
                void handleLoadOlderHistory();
              }}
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
            onReplyReferenceClick={scrollToMessage}
            replyMessage={message.replyToId ? (messageLookup.get(message.replyToId) || null) : null}
            onOpenActionSheet={openActionSheet}
            onVoicePlay={handleVoicePlay}
          />
        )) : null}
      </div>
      <MessageActionSheet
        message={actionSheetMessage}
        isExpanded={isActionSheetExpanded}
        isOpen={actionSheetMessage !== null}
        isReacting={actionSheetMessage?.id === reactingMessageId}
        isDeleting={actionSheetMessage?.id === deletingMessageId}
        onClose={closeActionSheet}
        onCopy={(message) => {
          void handleCopyMessage(message);
        }}
        onDelete={(message) => {
          closeActionSheet();
          setDeleteConfirmMessage(message);
        }}
        onEdit={handleEditMessage}
        onReact={(message, emoji) => {
          void handleReactMessage(message, emoji);
        }}
        onReply={handleReplyMessage}
        onToggleExpanded={() => {
          setIsActionSheetExpanded((currentValue) => !currentValue);
        }}
      />
      <ConfirmDialog
        approveLabel="حذف"
        cancelLabel="انصراف"
        isOpen={deleteConfirmMessage !== null}
        message="این پیام فقط از گفتگوی شما حذف می‌شود. ادامه می‌دهید؟"
        onApprove={() => {
          if (!deleteConfirmMessage) {
            return;
          }
          void handleDeleteMessage(deleteConfirmMessage);
        }}
        onCancel={() => {
          setDeleteConfirmMessage(null);
        }}
      />
      <form
        className={`chat-form migrationChatForm${(editingMessageId !== "" || replyingToMessage !== null || selectedAttachment !== null || isRecordingVoice) ? " has-composer-overlay" : ""}`}
        onSubmit={handleComposerSubmit}
      >
        <div className="chat-voice-modal" hidden={!isRecordingVoice}>
          <div className="chat-voice-modal-backdrop" />
          <div className="chat-voice-modal-dialog" role="dialog" aria-modal="true" aria-labelledby="migration-voice-modal-title">
            <div className="chat-voice-modal-eyebrow">ضبط پیام صوتی</div>
            <div className="chat-voice-modal-status" id="migration-voice-modal-title">در حال ضبط پیام صوتی...</div>
            <div className="chat-voice-modal-timer">{formatVoiceDuration(recordingDurationMs)}</div>
            <div className="chat-voice-modal-note">
              بعد از پایان ضبط، روی «ارسال» بزنید. اگر منصرف شدید، «لغو» را انتخاب کنید.
            </div>
            <div className="chat-voice-modal-actions">
              <button
                type="button"
                className="chat-voice-modal-button is-cancel"
                onClick={() => {
                  void finishVoiceRecording({ discard: true });
                }}
              >
                لغو
              </button>
              <button
                type="button"
                className="chat-voice-modal-button is-send"
                onClick={() => {
                  void finishVoiceRecording();
                }}
              >
                ارسال
              </button>
            </div>
          </div>
        </div>
        <div
          className={`chat-sticker-backdrop${isStickerPickerOpen ? " is-open" : ""}`}
          hidden={!isStickerPickerOpen}
          onClick={closeStickerPicker}
        />
        <div className={`chat-sticker-picker${isStickerPickerOpen ? " is-open" : ""}`} hidden={!isStickerPickerOpen}>
          <div className="chat-sticker-picker-handle" />
          <div className="chat-sticker-picker-header">
            <span className="chat-sticker-picker-title">ایموجی‌ها</span>
            <button type="button" className="chat-sticker-picker-close" onClick={closeStickerPicker} aria-label="بستن ایموجی‌ها">
              ×
            </button>
          </div>
          <div className="chat-sticker-grid">
            {stickerPack.map((sticker) => (
              <button
                key={`${sticker.emoji}-${sticker.label}`}
                type="button"
                className="chat-sticker-item"
                aria-label={sticker.label}
                title={sticker.label}
                onClick={() => insertStickerAtCursor(sticker.emoji)}
              >
                <span className="chat-sticker-item-glyph" aria-hidden="true">{sticker.emoji}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="chat-edit-bar" hidden={editingMessageId === ""}>
          <span className="chat-edit-label">ویرایش پیام</span>
          <button
            type="button"
            className="chat-edit-cancel"
            onClick={() => {
              clearEditingState();
              setComposerText("");
            }}
            disabled={isComposerBusy}
          >
            لغو
          </button>
        </div>
        <div className="chat-reply-bar" hidden={!replyingToMessage}>
          <div className="chat-reply-meta">
            <span className="chat-reply-label">در حال پاسخ به {replyAuthorLabel(config, replyingToMessage)}</span>
            <span className="chat-reply-text">{buildReplyPreviewText(replyingToMessage)}</span>
          </div>
          <button type="button" className="chat-reply-cancel" onClick={clearReplyState} disabled={isComposerBusy}>لغو</button>
        </div>
        <div className="chat-attachment-preview" hidden={!selectedAttachment}>
          {selectedAttachment && looksLikeImageFile(selectedAttachment) ? (
            <img
              className="chat-attachment-thumb"
              src={selectedAttachmentPreviewUrl()}
              alt=""
            />
          ) : null}
          {selectedAttachment && looksLikeVideoFile(selectedAttachment) ? (
            <video
              className="chat-attachment-thumb chat-attachment-video"
              src={selectedAttachmentPreviewUrl()}
              muted
              playsInline
            />
          ) : null}
          <div className="chat-attachment-meta">
            <span className="chat-attachment-name">
              {selectedAttachment?.name || "فایل انتخاب‌شده"}
            </span>
            <span className="chat-attachment-note">{attachmentLimitNoteText(config)}</span>
          </div>
          <button
            type="button"
            className="chat-attachment-remove"
            onClick={clearSelectedAttachment}
            aria-label="حذف فایل"
            disabled={isComposerBusy}
          >
            ×
          </button>
        </div>
        <div id="chat-bar">
          <input
            ref={attachmentInputRef}
            type="file"
            hidden
            accept={uploadAcceptValue(config)}
            onChange={handleAttachmentChange}
          />
          <button
            type="button"
            id="chat-sticker-button"
            className={`chat-attach-button chat-sticker-button${isStickerPickerOpen ? " is-active" : ""}`}
            aria-label="باز کردن انتخاب‌گر ایموجی"
            title="باز کردن انتخاب‌گر ایموجی"
            onClick={toggleStickerPicker}
            disabled={isComposerBusy || isLoading || !!errorMessage}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 22a10 10 0 1 1 0-20 10 10 0 0 1 0 20Zm-3.25-12a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5Zm6.5 0a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5ZM8.8 14.8a1 1 0 1 0-1.6 1.2A6.16 6.16 0 0 0 12 18.3c1.92 0 3.71-.87 4.8-2.3a1 1 0 1 0-1.6-1.2A4.14 4.14 0 0 1 12 16.3a4.14 4.14 0 0 1-3.2-1.5Z" />
            </svg>
          </button>
          <textarea
            id="msg"
            ref={composerRef}
            placeholder={
              isOptimizingImage
                ? "در حال بهینه‌سازی تصویر..."
                : isVoiceCapturePending
                  ? "در حال آماده‌سازی ضبط صدا..."
                : isSending
                    ? "در حال ارسال پیام..."
                  : replyingToMessage
                    ? "پاسخ خود را بنویسید..."
                    : editingMessageId !== ""
                      ? "پیام خود را ویرایش کنید..."
                    : "پیام خود را بنویسید..."
            }
            rows={1}
            value={composerText}
            onChange={(event) => setComposerText(event.target.value)}
            onKeyDown={handleComposerKeyDown}
            disabled={isComposerBusy || isLoading || !!errorMessage}
          />
          <button
            type="button"
            id="attach-image-button"
            className="chat-attach-button"
            aria-label="افزودن فایل"
            title={config.uploadLimits.enableVideoUploads ? "افزودن تصویر، ویدیو، فایل صوتی یا PDF" : "افزودن تصویر، فایل صوتی یا PDF"}
            onClick={handleAttachmentButtonClick}
            disabled={editingMessageId !== "" || isComposerBusy || isLoading || !!errorMessage}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M16.5 6.5v8.75a4.25 4.25 0 1 1-8.5 0v-9.5a2.75 2.75 0 1 1 5.5 0v8.5a1.25 1.25 0 1 1-2.5 0V7.5h1.5v6.75a.25.25 0 1 0 .5 0v-8.5a1.25 1.25 0 1 0-2.5 0v9.5a2.75 2.75 0 1 0 5.5 0V6.5h1.5z" />
            </svg>
          </button>
          <button
            type="button"
            id="send-btn"
            className={shouldShowVoiceRecorderTrigger ? "is-mic-mode" : ""}
            aria-label={
              shouldShowVoiceRecorderTrigger
                ? "ضبط پیام صوتی"
                : editingMessageId !== ""
                  ? "ذخیره ویرایش"
                  : "ارسال پیام"
            }
            title={
              shouldShowVoiceRecorderTrigger
                ? "ضبط پیام صوتی"
                : editingMessageId !== ""
                  ? "ذخیره ویرایش"
                  : "ارسال پیام"
            }
            onClick={handlePrimaryComposerAction}
            disabled={(
              !shouldShowVoiceRecorderTrigger &&
              (
                (editingMessageId === "" && !composerText.trim() && !selectedAttachment) ||
                (editingMessageId !== "" && !composerText.trim())
              )
            ) || isComposerBusy || isLoading || !!errorMessage}
          >
            <span className="chat-send-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" />
              </svg>
            </span>
            <span className="chat-mic-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <path d="M12 15.5a3.5 3.5 0 0 0 3.5-3.5V6.5a3.5 3.5 0 1 0-7 0V12a3.5 3.5 0 0 0 3.5 3.5zm6-3.5a1 1 0 1 1 2 0 8 8 0 0 1-7 7.94V22h2a1 1 0 1 1 0 2H9a1 1 0 1 1 0-2h2v-2.06A8 8 0 0 1 4 12a1 1 0 0 1 2 0 6 6 0 1 0 12 0z" />
              </svg>
            </span>
          </button>
        </div>
        {uploadActivityText ? (
          <div className="migrationComposerProgress" aria-live="polite">
            <div className="migrationComposerProgressLabel">{uploadActivityText}</div>
            <div className="migrationComposerProgressTrack" aria-hidden="true">
              <div
                className={`migrationComposerProgressBar${isOptimizingImage ? " is-indeterminate" : ""}`}
                style={isOptimizingImage ? undefined : { width: `${Math.max(4, Math.min(100, uploadProgress || 4))}%` }}
              />
            </div>
          </div>
        ) : null}
        {composerError ? <div className="migrationComposerError">{composerError}</div> : null}
      </form>
    </main>
  );
}

function RecentThreadsPreview({ config }: { config: MigrationRuntimeConfig }) {
  const [threads, setThreads] = useState<RecentThreadItem[]>([]);
  const [errorMessage, setErrorMessage] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [searchValue, setSearchValue] = useState("");
  const [searchError, setSearchError] = useState("");
  const [isSearching, setIsSearching] = useState(false);
  const [groupName, setGroupName] = useState("");
  const [groupMemberInput, setGroupMemberInput] = useState("");
  const [groupMembers, setGroupMembers] = useState<string[]>([]);
  const [groupError, setGroupError] = useState("");
  const [isCreatingGroup, setIsCreatingGroup] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const [isLoggingOut, setIsLoggingOut] = useState(false);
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

        setErrorMessage(error instanceof Error ? error.message : "بارگذاری گفتگوهای اخیر انجام نشد.");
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

  function addGroupMember() {
    const normalizedEmail = normalizeEmailInput(groupMemberInput);
    if (normalizedEmail === "") {
      setGroupError("ایمیل عضو را وارد کنید.");
      return;
    }

    if (normalizedEmail === config.myEmail) {
      setGroupError("نیازی نیست ایمیل خودتان را به گروه اضافه کنید.");
      return;
    }

    if (groupMembers.includes(normalizedEmail)) {
      setGroupError("این ایمیل قبلاً اضافه شده است.");
      return;
    }

    setGroupMembers((currentMembers) => [...currentMembers, normalizedEmail]);
    setGroupMemberInput("");
    setGroupError("");
  }

  function removeGroupMember(email: string) {
    setGroupMembers((currentMembers) => currentMembers.filter((member) => member !== email));
  }

  async function handleSearchSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const normalizedEmail = normalizeEmailInput(searchValue);
    if (normalizedEmail === "") {
      setSearchError("ایمیل مخاطب را وارد کنید.");
      return;
    }

    try {
      setIsSearching(true);
      setSearchError("");
      const body = new URLSearchParams({
        action: "react_home_search_user",
        csrf_token: config.csrfToken,
        search: normalizedEmail
      });
      const chatUrl = await searchPhpHomeUser(config.apiUrl, body);
      window.location.assign(chatUrl);
    } catch (error) {
      setSearchError(error instanceof Error ? error.message : "جستجوی کاربر انجام نشد.");
    } finally {
      setIsSearching(false);
    }
  }

  async function handleCreateGroupSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (groupName.trim() === "") {
      setGroupError("نام گروه را وارد کنید.");
      return;
    }

    if (groupMembers.length === 0) {
      setGroupError("حداقل یک عضو دیگر برای گروه وارد کنید.");
      return;
    }

    try {
      setIsCreatingGroup(true);
      setGroupError("");
      const body = new URLSearchParams({
        action: "react_home_create_group",
        csrf_token: config.csrfToken,
        group_name: groupName.trim(),
        group_members_json: JSON.stringify(groupMembers)
      });
      const chatUrl = await createPhpHomeGroup(config.apiUrl, body);
      window.location.assign(chatUrl);
    } catch (error) {
      setGroupError(error instanceof Error ? error.message : "ساخت گروه انجام نشد.");
    } finally {
      setIsCreatingGroup(false);
    }
  }

  async function handleLogout() {
    try {
      setIsLoggingOut(true);
      setLogoutError("");
      const body = new URLSearchParams({
        action: "react_logout",
        csrf_token: config.csrfToken
      });
      const redirectUrl = await logoutPhpHome(config.logoutApiUrl || config.apiUrl, body);
      window.location.assign(redirectUrl);
    } catch (error) {
      setLogoutError(error instanceof Error ? error.message : "خروج از حساب انجام نشد.");
    } finally {
      setIsLoggingOut(false);
    }
  }

  return (
    <>
      <div className="top-bar home-top-bar">
        <div className="home-top-bar-meta">
          <span id="crypto-status" className="home-top-bar-status">رمزنگاری گفتگوها آماده است.</span>
          <div className="top-bar-group home-top-bar-actions">
            {config.settingsUrl ? <a href={config.settingsUrl} className="top-link">تنظیمات</a> : null}
            {config.legacyHomeUrl ? <a href={config.legacyHomeUrl} className="top-link">نسخه فعلی</a> : null}
            <button
              type="button"
              className="top-link top-link-button"
              onClick={() => {
                void handleLogout();
              }}
              disabled={isLoggingOut}
            >
              {isLoggingOut ? "در حال خروج..." : "خروج"}
            </button>
          </div>
        </div>
        <div className="top-bar-account">
          {config.currentUserAvatarUrl ? (
            <span className="app-avatar-link" aria-hidden="true">
              <span className="app-avatar">
                <img src={config.currentUserAvatarUrl} alt="" className="app-avatar-image" />
              </span>
            </span>
          ) : (
            <span className="app-avatar-link" aria-hidden="true">
              <span className="app-avatar app-avatar-placeholder">{config.currentUserAvatarInitial || "؟"}</span>
            </span>
          )}
        </div>
      </div>

      {config.showAppDownload && config.appDownloadUrl ? (
        <a href={config.appDownloadUrl} className="app-download-button home-download-button" download>
          دانلود اپلیکیشن اندروید
        </a>
      ) : null}

      <form className="search-form" onSubmit={handleSearchSubmit}>
        <input
          type="text"
          value={searchValue}
          onChange={(event) => setSearchValue(event.target.value)}
          placeholder="ایمیل مخاطب مورد نظر را وارد کنید"
          disabled={isSearching}
        />
        <button type="submit" disabled={isSearching}>
          {isSearching ? "در حال جستجو..." : "جستجو"}
        </button>
      </form>

      {searchError ? <div className="error home-search-error">{searchError}</div> : null}
      {logoutError ? <div className="error home-search-error">{logoutError}</div> : null}

      <details className="group-create-panel" open={groupError !== "" || groupMembers.length > 0 || groupName.trim() !== ""}>
        <summary className="group-create-toggle">ساخت گروه جدید</summary>
        <form className="group-create-form" onSubmit={handleCreateGroupSubmit}>
          <input
            type="text"
            value={groupName}
            onChange={(event) => setGroupName(event.target.value)}
            placeholder="نام گروه"
            disabled={isCreatingGroup}
          />
          <div className="group-member-picker">
            <div className="group-member-row">
              <input
                type="email"
                value={groupMemberInput}
                onChange={(event) => setGroupMemberInput(event.target.value)}
                placeholder="ایمیل عضو را وارد کنید"
                disabled={isCreatingGroup}
              />
              <button type="button" className="group-member-add-button" onClick={addGroupMember} disabled={isCreatingGroup}>
                افزودن عضو
              </button>
            </div>
            {groupMembers.length > 0 ? (
              <div className="group-selected-members">
                {groupMembers.map((member) => (
                  <div key={member} className="group-selected-chip">
                    <span>{member}</span>
                    <button type="button" className="group-chip-remove" onClick={() => removeGroupMember(member)} disabled={isCreatingGroup}>
                      حذف
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="group-selected-members">
                <div className="group-selected-empty">هنوز عضوی اضافه نشده است.</div>
              </div>
            )}
          </div>
          {groupError ? <div className="error" style={{ marginTop: "10px" }}>{groupError}</div> : null}
          <button type="submit" className="group-create-submit" disabled={isCreatingGroup}>
            {isCreatingGroup ? "در حال ایجاد گروه..." : "ایجاد گروه"}
          </button>
        </form>
      </details>

      {config.noticeAdminChatUrl ? (
        <div className="tw-text-center tw-mt-4">
          <a href={config.noticeAdminChatUrl} className="top-link">گفت‌وگو با ادمین</a>
        </div>
      ) : null}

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
    const rootNodes = [document.documentElement, document.body];
    const chatVariantClassNames = ["chat-direct", "chat-group"];

    rootNodes.forEach((node) => {
      chatVariantClassNames.forEach((className) => node.classList.remove(className));
    });

    if (config?.pageKind === "chatPreview") {
      const threadTypeClassName = config.threadType === "group" ? "chat-group" : "chat-direct";
      rootNodes.forEach((node) => {
        node.classList.add(threadTypeClassName);
      });
    }

    return () => {
      rootNodes.forEach((node) => {
        chatVariantClassNames.forEach((className) => node.classList.remove(className));
      });
    };
  }, [config]);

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
            throw new Error("راه‌اندازی اولیه گفت‌وگو انجام نشد.");
          }
          nextConfig = buildRuntimeConfigFromChatBootstrap(currentPageConfig, bootstrap);
        } else {
          const bootstrap = await fetchPhpRecentPreviewBootstrap(bootstrapUrl, {
            credentials: "same-origin",
            cache: "no-store"
          });
          if (!bootstrap.ok) {
            throw new Error("راه‌اندازی اولیه صفحه گفتگوهای اخیر انجام نشد.");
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

        setBootstrapError(error instanceof Error ? error.message : "راه‌اندازی اولیه برنامه انجام نشد.");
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
            <div className="app-page-loader-text">در حال آماده‌سازی برنامه...</div>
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
            <h1 className="migrationStateTitle">برنامه شروع نشد</h1>
            <p className="migrationStateCopy">{bootstrapError || "داده قابل استفاده‌ای از راه‌اندازی اولیه دریافت نشد."}</p>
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
