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
    reactChatPreviewUrl: normalizeString(runtimeConfig.reactChatPreviewUrl) || "chat",
    reactRecentPreviewUrl: normalizeString(runtimeConfig.reactRecentPreviewUrl) || "home",
    legacyChatUrl: normalizeString(runtimeConfig.legacyChatUrl),
    legacyHomeUrl: normalizeString(runtimeConfig.legacyHomeUrl),
    pollIntervalMs: Math.max(3000, normalizeNumber(runtimeConfig.pollIntervalMs, 12000)),
    cid: normalizeString(runtimeConfig.cid),
    gid: normalizeString(runtimeConfig.gid),
    autoAnswerCallSessionId: normalizeString(runtimeConfig.autoAnswerCallSessionId).trim().toLowerCase()
  };
}

const migrationPageConfig = typeof window !== "undefined" ? readMigrationPageConfig() : null;
const quickReactionEmojis = ["👍", "❤️", "😂", "😮", "😢", "🙏"];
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
    threadTitle: bootstrap.thread_title || "Chat",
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
    return "unknown";
  }

  const sizeUnits = ["B", "KB", "MB", "GB"];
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
    `Max image: ${uploadLimitLabel(config.uploadLimits.imageMaxLabel, config.uploadLimits.imageMaxBytes)}`
  ];

  if (config.uploadLimits.enableVideoUploads) {
    parts.push(`Max video: ${uploadLimitLabel(config.uploadLimits.videoMaxLabel, config.uploadLimits.videoMaxBytes)}`);
  }

  parts.push(`Max audio: ${uploadLimitLabel(config.uploadLimits.audioMaxLabel, config.uploadLimits.audioMaxBytes)}`);
  parts.push(`Max PDF: ${uploadLimitLabel(config.uploadLimits.pdfMaxLabel, config.uploadLimits.pdfMaxBytes)}`);
  parts.push(`Files are removed after ${config.uploadLimits.mediaRetentionHours} hours`);
  return parts.join(" | ");
}

function validateSelectedAttachment(file: File | null, config: MigrationRuntimeConfig) {
  if (!file) {
    return "No file was selected.";
  }

  if (looksLikeAudioAttachmentFile(file)) {
    if (config.uploadLimits.audioMaxBytes > 0 && file.size > config.uploadLimits.audioMaxBytes) {
      return `Audio file is too large. Max ${uploadLimitLabel(config.uploadLimits.audioMaxLabel, config.uploadLimits.audioMaxBytes)}.`;
    }
    return "";
  }

  if (looksLikePdfFile(file)) {
    if (config.uploadLimits.pdfMaxBytes > 0 && file.size > config.uploadLimits.pdfMaxBytes) {
      return `PDF file is too large. Max ${uploadLimitLabel(config.uploadLimits.pdfMaxLabel, config.uploadLimits.pdfMaxBytes)}.`;
    }
    return "";
  }

  if (looksLikeVideoFile(file)) {
    if (!config.uploadLimits.enableVideoUploads) {
      return "Video uploads are not enabled for this account.";
    }
    if (config.uploadLimits.videoMaxBytes > 0 && file.size > config.uploadLimits.videoMaxBytes) {
      return `Video file is too large. Max ${uploadLimitLabel(config.uploadLimits.videoMaxLabel, config.uploadLimits.videoMaxBytes)}.`;
    }
    return "";
  }

  if (!looksLikeImageFile(file)) {
    return "The selected file type is not supported yet.";
  }

  if (config.uploadLimits.imageMaxBytes > 0 && file.size > config.uploadLimits.imageMaxBytes) {
    return `Image file is too large. Max ${uploadLimitLabel(config.uploadLimits.imageMaxLabel, config.uploadLimits.imageMaxBytes)}.`;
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
    return "Optimizing image before upload...";
  }

  if (!file || uploadProgress <= 0) {
    return "";
  }

  const attachmentLabel = attachmentKind(file) === "pdf"
    ? "PDF"
    : attachmentKind(file) === "audio"
      ? "audio"
      : attachmentKind(file) === "video"
        ? "video"
        : "image";

  return `Uploading ${attachmentLabel}... ${Math.max(1, Math.min(100, Math.round(uploadProgress)))}%`;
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
        reject(new Error("Image compression failed."));
        return;
      }

      resolve(blob);
    }, mimeType, quality);
  });
}

function loadImageElementFromFile(file: File) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const fileReader = new FileReader();
    fileReader.onerror = () => reject(new Error("Image preview could not be prepared."));
    fileReader.onload = () => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("Image preview could not be prepared."));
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

function callMediaModeLabel(call: PhpCurrentCall | null) {
  if (!call) {
    return "";
  }

  return call.media_mode === "voice_relay" ? "Voice" : "Video";
}

function currentCallStatusText(call: PhpCurrentCall | null, myEmail: string) {
  if (!call) {
    return "";
  }

  const isInitiator = call.initiator.trim().toLowerCase() === myEmail.trim().toLowerCase();
  const mediaLabel = callMediaModeLabel(call);

  if (call.status === "ringing") {
    return isInitiator ? `${mediaLabel} call is ringing...` : `Incoming ${mediaLabel.toLowerCase()} call...`;
  }

  if (call.status === "active") {
    return `${mediaLabel} call is active.`;
  }

  if (call.status === "declined") {
    return `${mediaLabel} call was declined.`;
  }

  if (call.end_reason === "missed") {
    return `Missed ${mediaLabel.toLowerCase()} call.`;
  }

  return `${mediaLabel} call ended.`;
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
    return "Camera or microphone permission was denied.";
  }
  if (error instanceof DOMException && error.name === "NotFoundError") {
    return "No camera or microphone was found.";
  }
  if (error instanceof DOMException && error.name === "NotReadableError") {
    return "The camera or microphone is busy or unavailable.";
  }
  if (error instanceof DOMException && error.name === "OverconstrainedError") {
    return "The selected camera settings are not supported.";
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

  throw (lastError instanceof Error ? lastError : new Error("MediaRecorder is unavailable for video relay."));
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
        return isIncoming ? "Answering will start the camera and microphone in relay mode." : "Waiting for the other person to answer the video relay call.";
      }
      return "Video call signaling is visible here, but direct WebRTC video still stays on the PHP page.";
    }
    return isIncoming ? "Your answer will join the live PHP voice relay." : "Waiting for the other person to answer.";
  }

  if (call.status === "active" && call.media_mode === "voice_relay") {
    return "Talk mode records short voice segments and relays them through the existing PHP call endpoints.";
  }

  if (call.status === "active" && call.media_mode === "video_relay") {
    return "Camera and microphone are being relayed through the existing PHP video-call endpoints as short clips.";
  }

  return "Current call state is coming from the live PHP chat thread.";
}

function mapCallErrorMessage(errorMessage: string, fallbackMessage: string) {
  const normalizedErrorMessage = errorMessage.trim().toUpperCase();
  if (normalizedErrorMessage === "BUSY") {
    return "A call is already in progress for this chat.";
  }
  if (normalizedErrorMessage === "STATE") {
    return "The call state changed before the action completed.";
  }
  if (normalizedErrorMessage === "CALL") {
    return "That call session is no longer available.";
  }
  if (normalizedErrorMessage === "CHAT") {
    return "This chat is no longer available for calling.";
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
    return "Message";
  }

  return message.from.trim().toLowerCase() === config.myEmail.trim().toLowerCase()
    ? "You"
    : getDisplayName(config, message.from);
}

function buildReplyPreviewText(message: ReplyTargetMessage | null) {
  if (!message) {
    return "Original message is not available.";
  }

  const messageText = message.text.trim();
  if (messageText !== "") {
    return messageText;
  }

  const parts: string[] = [];
  if (message.imageUrl) {
    parts.push("Image");
  } else if (message.imageExpired) {
    parts.push("Expired image");
  }
  if (message.videoUrl) {
    parts.push("Video");
  } else if (message.videoExpired) {
    parts.push("Expired video");
  }
  if (message.audioUrl) {
    parts.push("Audio file");
  } else if (message.audioExpired) {
    parts.push("Expired audio file");
  }
  if (message.pdfUrl) {
    parts.push("PDF");
  } else if (message.pdfExpired) {
    parts.push("Expired PDF");
  }
  if (message.voiceUrl) {
    parts.push("Voice message");
  } else if (message.voiceExpired) {
    parts.push("Expired voice message");
  }

  return parts.length > 0 ? parts.join(" and ") : "Message is not available.";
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
          <div className="app-page-loader-text">Loading recent chats...</div>
        </div>
      </section>
    );
  }

  if (errorMessage) {
    return (
      <section className="migrationThreadsSection">
        <div className="migrationStateCard migrationStateCardError">
          <h2 className="migrationStateTitle">Recent chats could not load</h2>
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
          <p className="migrationStateCopy">Your recent chats will appear here as soon as the live thread list returns data.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="migrationThreadsSection">
      <div className="migrationThreadsHeader">
        <b className="recent-chats">گفتگوهای اخیر شما:</b>
        <p className="migrationThreadsHint">Live thread list backed by the current PHP endpoint.</p>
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

function MessageReactionPicker({
  message,
  onReactMessage,
  reactingMessageId
}: {
  message: ChatMessage;
  onReactMessage: (message: ChatMessage, emoji: string) => void;
  reactingMessageId: string;
}) {
  return (
    <div className="migrationReactionPicker">
      {quickReactionEmojis.map((emoji) => (
        <button
          key={`${message.id}-${emoji}`}
          type="button"
          className={`migrationReactionPickerButton${message.ownReaction === emoji ? " is-active" : ""}`}
          onClick={() => onReactMessage(message, emoji)}
          disabled={reactingMessageId === message.id}
        >
          {emoji}
        </button>
      ))}
    </div>
  );
}

function MessageAttachments({
  message,
  onVoicePlay
}: {
  message: ChatMessage;
  onVoicePlay: (message: ChatMessage) => void;
}) {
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
        <audio
          className="migrationAudioPreview"
          controls
          preload="none"
          src={message.voiceUrl}
          onPlay={() => onVoicePlay(message)}
        />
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
  icon,
  disabled = false,
  onClick
}: {
  label: string;
  icon: string;
  disabled?: boolean;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      className="migrationChatActionButton"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
    >
      <span aria-hidden="true">{icon}</span>
    </button>
  );
}

function ChatPreviewTopBar({
  config,
  currentCall,
  isCallActionBusy,
  isChatActionsOpen,
  onStartVoiceCall,
  onStartVideoCall,
  onToggleChatActions
}: {
  config: MigrationRuntimeConfig;
  currentCall: PhpCurrentCall | null;
  isCallActionBusy: boolean;
  isChatActionsOpen: boolean;
  onStartVoiceCall: () => void;
  onStartVideoCall: () => void;
  onToggleChatActions: () => void;
}) {
  const hasLiveCall = !!currentCall && (currentCall.status === "ringing" || currentCall.status === "active");

  return (
    <div className="top-bar chat-top-bar migrationChatTopBar">
      <a href={config.reactRecentPreviewUrl || "home"} className="chat-top-link migrationChatBackLink">
        &#8592; Back to chats
      </a>
      <div className="migrationChatHeaderRow">
        <div className="migrationChatHeaderActions migrationChatHeaderActionsStart">
          {config.threadType === "direct" ? (
            <PreviewActionButton
              label={hasLiveCall ? "Voice call is already active" : "Start voice call"}
              icon="📞"
              disabled={isCallActionBusy || hasLiveCall}
              onClick={onStartVoiceCall}
            />
          ) : null}
          {config.threadType === "direct" ? (
            <PreviewActionButton
              label={hasLiveCall ? "Video call is already active" : "Start video call"}
              icon="📹"
              disabled={isCallActionBusy || hasLiveCall}
              onClick={onStartVideoCall}
            />
          ) : null}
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
            <span className="migrationChatHeaderSubtitle">{config.threadSubtitle || "Live chat"}</span>
            <span className="chat-top-status" id="crypto-status">
              Preparing encryption...
            </span>
          </div>
        </div>
        <div className="migrationChatHeaderActions migrationChatHeaderActionsEnd">
          <PreviewActionButton
            label={isChatActionsOpen ? "Close chat actions" : "Open chat actions"}
            icon="⋯"
            onClick={onToggleChatActions}
          />
        </div>
      </div>
      <div className="migrationPreviewBanner" role="note">
        This React chat now uses the live PHP chat flow for messaging, attachments, replies, reactions, edits, deletes, read-state updates, and direct-call voice/video relay controls.
      </div>
    </div>
  );
}

function ChatPreviewVideoStage({
  call,
  callLiveStatus,
  isRecordingCallVideo,
  isSendingCallVideo,
  localVideoRef,
  remoteVideoRef,
  onRemoteEnded,
  onRemoteError,
  onRemotePlaying
}: {
  call: PhpCurrentCall | null;
  callLiveStatus: string;
  isRecordingCallVideo: boolean;
  isSendingCallVideo: boolean;
  localVideoRef: { current: HTMLVideoElement | null };
  remoteVideoRef: { current: HTMLVideoElement | null };
  onRemoteEnded: () => void;
  onRemoteError: () => void;
  onRemotePlaying: () => void;
}) {
  if (!call || call.media_mode !== "video_relay") {
    return null;
  }

  let remotePlaceholder = "Waiting for the other person’s video...";
  if (call.status === "ringing") {
    remotePlaceholder = "Video relay call is ringing...";
  } else if (call.status === "declined") {
    remotePlaceholder = "Video call was declined.";
  } else if (call.status === "ended") {
    remotePlaceholder = call.end_reason === "missed" ? "Missed video call." : "Video call ended.";
  }

  return (
    <section className="migrationVideoStageCard" aria-label="Live video relay preview">
      <div className="migrationVideoStage">
        <video
          ref={remoteVideoRef}
          className="migrationVideoStageRemote"
          playsInline
          preload="none"
          onEnded={onRemoteEnded}
          onError={onRemoteError}
          onPlaying={onRemotePlaying}
        />
        <div className="migrationVideoStagePlaceholder">
          <div className="migrationVideoStagePlaceholderTitle">{remotePlaceholder}</div>
          <div className="migrationVideoStagePlaceholderText">
            {callLiveStatus || "Short video clips are exchanged through the live PHP relay endpoints."}
          </div>
        </div>
        <video
          ref={localVideoRef}
          className="migrationVideoStageLocal"
          playsInline
          muted
          autoPlay
        />
      </div>
      <div className="migrationVideoStageMeta">
        <span className="migrationVideoStageNote">Relay mode keeps the React chat aligned with the existing PHP video-call flow.</span>
        {call.status === "active" ? (
          <span className="migrationVideoStageSignal">
            {isRecordingCallVideo ? "Capturing camera..." : isSendingCallVideo ? "Sending latest clip..." : "Live relay is active."}
          </span>
        ) : null}
      </div>
    </section>
  );
}

function ChatPreviewActionsPanel({
  isOpen,
  isClearingChat,
  legacyChatUrl,
  onClose,
  onClearChat
}: {
  isOpen: boolean;
  isClearingChat: boolean;
  legacyChatUrl: string;
  onClose: () => void;
  onClearChat: () => void;
}) {
  return (
    <>
      <div
        className={`migrationChatActionsBackdrop${isOpen ? " is-open" : ""}`}
        hidden={!isOpen}
        onClick={onClose}
      />
      <div className={`migrationChatActionsPanel${isOpen ? " is-open" : ""}`} hidden={!isOpen}>
        <div className="migrationChatActionsTitle">Chat actions</div>
        <div className="migrationChatActionsCopy">
          These actions run on the live PHP chat state. Clearing only affects your own chat visibility.
        </div>
        <div className="migrationChatActionsButtons">
          {legacyChatUrl ? (
            <a
              className="migrationChatActionsButton"
              href={legacyChatUrl}
            >
              Open legacy tools
            </a>
          ) : null}
          <button
            type="button"
            className="migrationChatActionsButton is-danger"
            onClick={onClearChat}
            disabled={isClearingChat}
          >
            {isClearingChat ? "Clearing..." : "Clear chat for me"}
          </button>
          <button
            type="button"
            className="migrationChatActionsButton"
            onClick={onClose}
            disabled={isClearingChat}
          >
            Close
          </button>
        </div>
      </div>
    </>
  );
}

function ChatPreviewCallBanner({
  call,
  myEmail,
  isCallActionBusy,
  isRecordingCallAudio,
  isSendingCallAudio,
  callLiveStatus,
  onAnswerCall,
  onAnswerVideoCall,
  onDeclineCall,
  onEndCall,
  onToggleTalkCapture
}: {
  call: PhpCurrentCall | null;
  myEmail: string;
  isCallActionBusy: boolean;
  isRecordingCallAudio: boolean;
  isSendingCallAudio: boolean;
  callLiveStatus: string;
  onAnswerCall: () => void;
  onAnswerVideoCall: () => void;
  onDeclineCall: () => void;
  onEndCall: () => void;
  onToggleTalkCapture: () => void;
}) {
  if (!call) {
    return null;
  }

  const isIncoming = call.recipient.trim().toLowerCase() === myEmail.trim().toLowerCase();
  const isVoiceRelayCall = call.media_mode === "voice_relay";
  const isActiveVoiceCall = call.status === "active" && isVoiceRelayCall;

  return (
    <div className={`migrationCallStateBanner is-${call.status}`}>
      <span className="migrationCallStateLabel">{currentCallStatusText(call, myEmail)}</span>
      <span className="migrationCallStateDetail">{callLiveStatus || currentCallActionLabel(call, myEmail)}</span>
      <div className="migrationCallStateActions">
        {call.status === "ringing" && isIncoming && isVoiceRelayCall ? (
          <button
            type="button"
            className="migrationCallStateButton is-answer"
            onClick={onAnswerCall}
            disabled={isCallActionBusy}
          >
            Answer
          </button>
        ) : null}
        {call.status === "ringing" && isIncoming && isVoiceRelayCall ? (
          <button
            type="button"
            className="migrationCallStateButton is-danger"
            onClick={onDeclineCall}
            disabled={isCallActionBusy}
          >
            Decline
          </button>
        ) : null}
        {call.status === "ringing" && isIncoming && call.media_mode === "video_relay" ? (
          <button
            type="button"
            className="migrationCallStateButton is-answer"
            onClick={onAnswerVideoCall}
            disabled={isCallActionBusy}
          >
            Answer video
          </button>
        ) : null}
        {call.status === "ringing" && isIncoming && call.media_mode === "video_relay" ? (
          <button
            type="button"
            className="migrationCallStateButton is-danger"
            onClick={onDeclineCall}
            disabled={isCallActionBusy}
          >
            Decline
          </button>
        ) : null}
        {call.status === "ringing" && !isIncoming ? (
          <button
            type="button"
            className="migrationCallStateButton is-secondary"
            onClick={onEndCall}
            disabled={isCallActionBusy}
          >
            Cancel
          </button>
        ) : null}
        {isActiveVoiceCall ? (
          <button
            type="button"
            className={`migrationCallStateButton${isRecordingCallAudio ? " is-live" : ""}`}
            onClick={onToggleTalkCapture}
            disabled={isCallActionBusy}
          >
            {isRecordingCallAudio ? "Stop talking" : isSendingCallAudio ? "Sending..." : "Talk"}
          </button>
        ) : null}
        {call.status === "active" ? (
          <button
            type="button"
            className="migrationCallStateButton is-danger"
            onClick={onEndCall}
            disabled={isCallActionBusy}
          >
            End call
          </button>
        ) : null}
      </div>
    </div>
  );
}

function ChatPreviewMessage({
  config,
  message,
  highlightedMessageId,
  onReplyMessage,
  onReplyReferenceClick,
  replyMessage,
  onToggleReactionPicker,
  onReactMessage,
  reactingMessageId,
  isReactionPickerOpen,
  onEditMessage,
  onDeleteMessage,
  deletingMessageId,
  onVoicePlay
}: {
  config: MigrationRuntimeConfig;
  message: ChatMessage;
  highlightedMessageId: string;
  onReplyMessage: (message: ChatMessage) => void;
  onReplyReferenceClick: (messageId: string) => void;
  replyMessage: ReplyTargetMessage | null;
  onToggleReactionPicker: (messageId: string) => void;
  onReactMessage: (message: ChatMessage, emoji: string) => void;
  reactingMessageId: string;
  isReactionPickerOpen: boolean;
  onEditMessage: (message: ChatMessage) => void;
  onDeleteMessage: (message: ChatMessage) => void;
  deletingMessageId: string;
  onVoicePlay: (message: ChatMessage) => void;
}) {
  const isMine = message.from.trim().toLowerCase() === config.myEmail.trim().toLowerCase();
  const authorLabel = getDisplayName(config, message.from);
  const authorAvatar = getAvatarEntry(config, message.from);
  const hasVisualMedia = !!(message.imageUrl || message.videoUrl);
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
      <div className={`chat-bubble${hasVisualMedia ? " has-visual-media" : ""}`}>
        {config.threadType === "group" && !isMine ? <div className="chat-message-label">{authorLabel}</div> : null}
        {message.replyToId ? (
          <button
            type="button"
            className={`migrationReplyReference${replyMessage ? "" : " is-missing"}`}
            onClick={() => onReplyReferenceClick(message.replyToId)}
          >
            <span className="migrationReplyReferenceAuthor">{replyAuthorLabel(config, replyMessage)}</span>
            <span className="migrationReplyReferenceText">{buildReplyPreviewText(replyMessage)}</span>
          </button>
        ) : null}
        {message.text ? (
          <div className={`chat-message-text${isEmojiOnlyMessage(message.text) ? " is-emoji-only" : ""}`}>{message.text}</div>
        ) : null}
        <MessageAttachments message={message} onVoicePlay={onVoicePlay} />
        {isReactionPickerOpen ? (
          <MessageReactionPicker
            message={message}
            onReactMessage={onReactMessage}
            reactingMessageId={reactingMessageId}
          />
        ) : null}
        <div className="chat-message-meta">
          <MessageReactions message={message} />
          <button
            type="button"
            className="migrationReplyButton"
            onClick={() => onToggleReactionPicker(message.id)}
            disabled={reactingMessageId === message.id}
          >
            React
          </button>
          <button type="button" className="migrationReplyButton" onClick={() => onReplyMessage(message)}>
            Reply
          </button>
          {message.canEdit ? (
            <button type="button" className="migrationReplyButton" onClick={() => onEditMessage(message)}>
              Edit
            </button>
          ) : null}
          {message.canDelete ? (
            <button
              type="button"
              className="migrationReplyButton"
              onClick={() => onDeleteMessage(message)}
              disabled={deletingMessageId === message.id}
            >
              {deletingMessageId === message.id ? "Deleting..." : "Delete"}
            </button>
          ) : null}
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
  const [reactionPickerMessageId, setReactionPickerMessageId] = useState("");
  const [reactingMessageId, setReactingMessageId] = useState("");
  const [deletingMessageId, setDeletingMessageId] = useState("");
  const [isChatActionsOpen, setIsChatActionsOpen] = useState(false);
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
            throw new Error("ChatCrypto is not available on this page.");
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

        const nextMessage = error instanceof Error ? error.message : "Chat could not load.";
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
    setCallLiveStatus("Playing the other person's voice...");
    callRemoteAudioRef.current.src = nextChunk.streamUrl;
    callRemoteAudioRef.current.play().catch(() => {
      isCallChunkPlayingRef.current = false;
      setCallLiveStatus("Auto-play was blocked for the incoming call audio.");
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
    setCallLiveStatus("Playing the other person's video...");
    callRemoteVideoRef.current.srcObject = null;
    callRemoteVideoRef.current.src = nextChunk.streamUrl;
    void callRemoteVideoRef.current.play().catch(() => {
      isCallVideoChunkPlayingRef.current = false;
      setCallLiveStatus("Auto-play was blocked for the incoming call video.");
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
      setCallLiveStatus("Incoming call audio could not be fetched. Retrying...");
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
      setCallLiveStatus("Incoming call video could not be fetched. Retrying...");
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
      throw new Error("Call audio is larger than the current PHP limit.");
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
    setCallLiveStatus("Sending your live call audio...");

    try {
      await submitPhpCallAction(buildChatSendUrl(config), body, "Call audio could not be sent.");
      if (!isRecordingCallAudio) {
        setCallLiveStatus("Latest call audio sent. Waiting for the other person...");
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
      throw new Error("Call video is larger than the current PHP limit.");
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
    setCallLiveStatus("Sending your live video...");

    try {
      await submitPhpCallAction(buildChatSendUrl(config), body, "Call video could not be sent.");
      if (!isRecordingCallVideo) {
        setCallLiveStatus("Latest video clip sent. Waiting for the other person...");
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
      const nextMessage = error instanceof Error ? error.message : "Call audio could not be sent.";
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
      const nextMessage = error instanceof Error ? error.message : "Call video could not be sent.";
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
        setCallLiveStatus("Waiting for the other person...");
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
          const nextMessage = error instanceof Error ? error.message : "Live video capture could not continue.";
          setCallLiveStatus(nextMessage);
        });
        return;
      }

      setIsRecordingCallVideo(false);
      void drainCallVideoChunkQueue().catch((error) => {
        const nextMessage = error instanceof Error ? error.message : "Call video could not be sent.";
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
      throw new Error("This browser does not support live video relay.");
    }

    const stream = await ensureCallLocalVideoStream();
    if (!currentCall || currentCall.status !== "active" || currentCall.media_mode !== "video_relay") {
      return;
    }

    setCallLiveStatus("Syncing live video...");
    await startCallVideoSegment(stream);
  }

  async function beginCallTalkCapture() {
    if (!currentCall || currentCall.status !== "active" || isRecordingCallAudio) {
      return;
    }

    if (!callSupportsRequiredFeatures()) {
      const nextMessage = "This browser does not support live voice relay.";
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
      setCallLiveStatus("Talking live...");
      await startCallAudioSegment(stream);
      stopCallTalkTimer();
      callTalkTimerRef.current = window.setTimeout(() => {
        callTalkPressActiveRef.current = false;
        stopCallTalkCapture();
      }, config.uploadLimits.callAudioMaxDurationSeconds * 1000);
    } catch {
      callTalkPressActiveRef.current = false;
      setIsRecordingCallAudio(false);
      setCallLiveStatus("Call microphone capture could not start.");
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
        setCallLiveStatus("Waiting for the other person...");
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
        setCallLiveStatus("Waiting for the other person's video...");
      }
      scheduleCallVideoPoll(250);
      void startCallVideoCapture().catch((error) => {
        const nextMessage = mapVideoCaptureError(error, "Video relay capture could not start.");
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

  function closeChatActions() {
    setIsChatActionsOpen(false);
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

  function toggleReactionPicker(messageId: string) {
    setReactionPickerMessageId((currentMessageId) => currentMessageId === messageId ? "" : messageId);
  }

  function toggleChatActions() {
    setReactionPickerMessageId("");
    closeStickerPicker();
    setIsChatActionsOpen((currentValue) => !currentValue);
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
    setReactionPickerMessageId("");
    closeStickerPicker();
    setReplyingToMessage(buildReplyTargetMessage(message));
    setComposerError("");
    if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
      window.ChatCrypto.setStatus("Reply is ready to send.", false);
    }
    focusComposer();
  }

  function handleEditMessage(message: ChatMessage) {
    clearReplyState();
    clearSelectedAttachment();
    setReactionPickerMessageId("");
    closeStickerPicker();
    setComposerError("");
    setEditingMessageId(message.id);
    setComposerText(message.text);
    if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
      window.ChatCrypto.setStatus("Message is ready to edit.", false);
    }
    focusComposer();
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
      if (editingMessageId === message.id) {
        clearEditingState();
        setComposerText("");
      }
      if (replyingToMessage?.id === message.id) {
        clearReplyState();
      }
      setReactionPickerMessageId("");
      closeStickerPicker();
    } catch (error) {
      const nextMessage = error instanceof Error ? error.message : "Message delete failed.";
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
      setReactionPickerMessageId("");
      closeStickerPicker();
    } catch (error) {
      const nextMessage = error instanceof Error ? error.message : "Reaction could not be saved.";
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
          error instanceof Error ? error.message : "Voice playback acknowledgement failed.",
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
      const nextMessage = "This browser does not support the PHP voice relay call flow.";
      setCallLiveStatus(nextMessage);
      if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
        window.ChatCrypto.setStatus(nextMessage, true);
      }
      return;
    }

    try {
      setIsStartingVoiceCall(true);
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

      setCurrentCall(await submitPhpCallAction(buildChatSendUrl(config), body, "Voice call could not be started."));
    } catch (error) {
      const nextMessage = mapCallErrorMessage(
        error instanceof Error ? error.message : "",
        "Voice call could not be started."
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
      const nextMessage = "This browser does not support the PHP video relay flow.";
      setCallLiveStatus(nextMessage);
      if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
        window.ChatCrypto.setStatus(nextMessage, true);
      }
      return;
    }

    try {
      setIsStartingVideoCall(true);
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

      setCurrentCall(await submitPhpCallAction(buildChatSendUrl(config), body, "Video call could not be started."));
    } catch (error) {
      resetCallPeerState();
      const nextMessage = mapVideoCaptureError(error, "Video call could not be started.");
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
      const nextMessage = "This browser does not support the PHP voice relay call flow.";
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

      setCurrentCall(await submitPhpCallAction(buildChatSendUrl(config), body, "Voice call could not be answered."));
    } catch (error) {
      const nextMessage = mapCallErrorMessage(
        error instanceof Error ? error.message : "",
        "Voice call could not be answered."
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
      const nextMessage = "This browser does not support the PHP video relay flow.";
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

      setCurrentCall(await submitPhpCallAction(buildChatSendUrl(config), body, "Video call could not be answered."));
    } catch (error) {
      resetCallPeerState();
      const nextMessage = mapVideoCaptureError(error, "Video call could not be answered.");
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
        nextAction === "call_decline" ? "Voice call could not be declined." : "Voice call could not be ended."
      ));
    } catch (error) {
      const nextMessage = mapCallErrorMessage(
        error instanceof Error ? error.message : "",
        nextAction === "call_decline" ? "Voice call could not be declined." : "Voice call could not be ended."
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
      closeChatActions();
      clearReplyState();
      clearEditingState();
      setComposerText("");
      setReactionPickerMessageId("");
      closeStickerPicker();
      if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
        window.ChatCrypto.setStatus("Chat was cleared for this account using the PHP action.", false);
      }
    } catch (error) {
      const nextMessage = error instanceof Error ? error.message : "Chat clear failed.";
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
      const nextMessage = error instanceof Error ? error.message : "Older messages could not be loaded.";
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
    setReactionPickerMessageId("");
    setComposerError("");

    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function" || typeof MediaRecorder === "undefined") {
      const nextMessage = "This browser does not support voice recording.";
      setComposerError(nextMessage);
      if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
        window.ChatCrypto.setStatus(nextMessage, true);
      }
      return;
    }

    if (window.isSecureContext === false) {
      const nextMessage = "Voice recording requires a secure HTTPS chat page.";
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
        window.ChatCrypto.setStatus("Recording voice message...", false);
      }
    } catch (error) {
      stopVoiceRecordingStream();
      resetVoiceRecordingState();

      let nextMessage = "Voice recording could not start.";
      if (error instanceof DOMException && error.name === "NotAllowedError") {
        nextMessage = "Microphone permission was denied.";
      } else if (error instanceof DOMException && error.name === "NotFoundError") {
        nextMessage = "No microphone was found.";
      } else if (error instanceof DOMException && error.name === "NotReadableError") {
        nextMessage = "The microphone is busy or unavailable.";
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
          window.ChatCrypto.setStatus("Voice recording canceled.", false);
        }
        focusComposer();
        return;
      }

      const voiceBlob = new Blob(recordedChunks, { type: recordedMimeType });
      if (voiceBlob.size <= 0) {
        const nextMessage = "Voice message was not recorded.";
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
        const nextMessage = `Voice message is too large. Max ${uploadLimitLabel("", config.uploadLimits.voiceMaxBytes)}.`;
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
        setReactionPickerMessageId("");
        closeStickerPicker();
        if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
          window.ChatCrypto.setStatus("Voice message sent using PHP compatibility mode.", false);
        }
      } catch (error) {
        const nextMessage = error instanceof Error ? error.message : "Voice message send failed.";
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
      const nextMessage = "Voice recording could not be finalized.";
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

    setReactionPickerMessageId("");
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
      window.ChatCrypto.setStatus("Attachment is ready to send.", false);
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
            sentSecurely ? "Message edited with end-to-end encryption." : "Message edited using PHP compatibility mode.",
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
          window.ChatCrypto.setStatus("Optimizing image before upload...", false);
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
      setReactionPickerMessageId("");
      closeStickerPicker();
      clearSelectedAttachment();

      if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
        window.ChatCrypto.setStatus(
          sentSecurely
            ? (attachmentToSend ? "Attachment and message sent with end-to-end encryption." : "Message sent with end-to-end encryption.")
            : (attachmentToSend ? "Attachment sent using PHP compatibility mode." : "Message sent using PHP compatibility mode."),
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
    ? `Uploading voice message... ${Math.max(1, Math.min(100, Math.round(uploadProgress)))}%`
    : uploadActivityLabel(selectedAttachment, isOptimizingImage, uploadProgress);

  return (
    <main className="chat-container migrationChatPreviewRoot">
      <ChatPreviewTopBar
        config={config}
        currentCall={currentCall}
        isCallActionBusy={isCallActionBusy}
        isChatActionsOpen={isChatActionsOpen}
        onStartVoiceCall={startVoiceCall}
        onStartVideoCall={startVideoCall}
        onToggleChatActions={toggleChatActions}
      />
      <ChatPreviewActionsPanel
        isOpen={isChatActionsOpen}
        isClearingChat={isClearingChat}
        legacyChatUrl={config.legacyChatUrl}
        onClose={closeChatActions}
        onClearChat={() => {
          void handleClearChatForMe();
        }}
      />
      {config.threadType === "direct" ? (
        <ChatPreviewCallBanner
          call={currentCall}
          myEmail={config.myEmail}
          isCallActionBusy={isCallActionBusy}
          isRecordingCallAudio={isRecordingCallAudio}
          isSendingCallAudio={isSendingCallAudio}
          callLiveStatus={callLiveStatus}
          onAnswerCall={answerIncomingCall}
          onAnswerVideoCall={answerIncomingVideoCall}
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
        callLiveStatus={callLiveStatus}
        isRecordingCallVideo={isRecordingCallVideo}
        isSendingCallVideo={isSendingCallVideo}
        localVideoRef={callLocalVideoRef}
        remoteVideoRef={callRemoteVideoRef}
        onRemoteEnded={() => {
          isCallVideoChunkPlayingRef.current = false;
          if (!isRecordingCallVideo && !isSendingCallVideo) {
            setCallLiveStatus("Waiting for the other person's video...");
          }
          playNextCallVideoChunk();
        }}
        onRemoteError={() => {
          isCallVideoChunkPlayingRef.current = false;
          setCallLiveStatus("Incoming call video could not be played.");
          playNextCallVideoChunk();
        }}
        onRemotePlaying={() => {
          isCallVideoChunkPlayingRef.current = true;
          if (!isSendingCallVideo) {
            setCallLiveStatus("Receiving the other person's video...");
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
            setCallLiveStatus("Waiting for the other person...");
          }
          playNextCallChunk();
        }}
        onError={() => {
          isCallChunkPlayingRef.current = false;
          setCallLiveStatus("Incoming call audio could not be played.");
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
              {isLoadingOlderHistory ? "Loading older messages..." : "Load older messages"}
            </button>
          </div>
        ) : null}
        {isLoading ? (
          <div className="chat-message-loader" aria-live="polite">
            <div className="app-page-loader-spinner" aria-hidden="true"></div>
            <div className="app-page-loader-text">Loading chat messages...</div>
          </div>
        ) : null}
        {!isLoading && errorMessage ? (
          <div className="migrationChatErrorCard">
            <h2 className="migrationStateTitle">Chat could not load</h2>
            <p className="migrationStateCopy">{errorMessage}</p>
          </div>
        ) : null}
        {!isLoading && !errorMessage && messages.length === 0 ? (
          <div className="migrationChatEmptyCard">
            <h2 className="migrationStateTitle">No messages returned yet</h2>
            <p className="migrationStateCopy">This chat will populate as soon as the live thread returns messages.</p>
          </div>
        ) : null}
        {!errorMessage ? messages.map((message) => (
          <ChatPreviewMessage
            key={message.id}
            config={config}
            message={message}
            highlightedMessageId={highlightedMessageId}
            onReplyMessage={handleReplyMessage}
            onReplyReferenceClick={scrollToMessage}
            replyMessage={message.replyToId ? (messageLookup.get(message.replyToId) || null) : null}
            onToggleReactionPicker={toggleReactionPicker}
            onReactMessage={handleReactMessage}
            reactingMessageId={reactingMessageId}
            isReactionPickerOpen={reactionPickerMessageId === message.id}
            onEditMessage={handleEditMessage}
            onDeleteMessage={handleDeleteMessage}
            deletingMessageId={deletingMessageId}
            onVoicePlay={handleVoicePlay}
          />
        )) : null}
      </div>
      <form
        className={`chat-form migrationChatForm${(editingMessageId !== "" || replyingToMessage !== null || selectedAttachment !== null || isRecordingVoice) ? " has-composer-overlay" : ""}`}
        onSubmit={handleComposerSubmit}
      >
        <div className={`migrationVoiceModal${isRecordingVoice ? " is-open" : ""}`} hidden={!isRecordingVoice}>
          <div className="migrationVoiceModalBackdrop" />
          <div className="migrationVoiceModalDialog" role="dialog" aria-modal="true" aria-labelledby="migration-voice-modal-title">
            <div className="migrationVoiceModalEyebrow">Voice message</div>
            <div className="migrationVoiceModalStatus" id="migration-voice-modal-title">Recording is in progress...</div>
            <div className="migrationVoiceModalTimer">{formatVoiceDuration(recordingDurationMs)}</div>
            <div className="migrationVoiceModalNote">
              React records voice locally, then sends it through the existing PHP <code>send</code> action with the same limits as the legacy page.
            </div>
            <div className="migrationVoiceModalActions">
              <button
                type="button"
                className="migrationVoiceModalButton is-cancel"
                onClick={() => {
                  void finishVoiceRecording({ discard: true });
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                className="migrationVoiceModalButton is-send"
                onClick={() => {
                  void finishVoiceRecording();
                }}
              >
                Send voice
              </button>
            </div>
          </div>
        </div>
        <div
          className={`migrationStickerBackdrop${isStickerPickerOpen ? " is-open" : ""}`}
          hidden={!isStickerPickerOpen}
          onClick={closeStickerPicker}
        />
        <div className={`migrationStickerPicker${isStickerPickerOpen ? " is-open" : ""}`} hidden={!isStickerPickerOpen}>
          <div className="migrationStickerPickerHandle" />
          <div className="migrationStickerPickerHeader">
            <span className="migrationStickerPickerTitle">Emoji picker</span>
            <button type="button" className="migrationStickerPickerClose" onClick={closeStickerPicker} aria-label="Close emoji picker">
              ×
            </button>
          </div>
          <div className="migrationStickerGrid">
            {stickerPack.map((sticker) => (
              <button
                key={`${sticker.emoji}-${sticker.label}`}
                type="button"
                className="migrationStickerItem"
                aria-label={sticker.label}
                title={sticker.label}
                onClick={() => insertStickerAtCursor(sticker.emoji)}
              >
                <span className="migrationStickerGlyph" aria-hidden="true">{sticker.emoji}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="chat-edit-bar migrationComposerOverlay" hidden={editingMessageId === ""}>
          <span className="chat-edit-label">Editing message</span>
          <button
            type="button"
            className="chat-edit-cancel"
            onClick={() => {
              clearEditingState();
              setComposerText("");
            }}
            disabled={isComposerBusy}
          >
            Cancel
          </button>
        </div>
        <div className="chat-reply-bar migrationComposerOverlay" hidden={!replyingToMessage}>
          <div className="chat-reply-meta">
            <span className="chat-reply-label">Replying to {replyAuthorLabel(config, replyingToMessage)}</span>
            <span className="chat-reply-text">{buildReplyPreviewText(replyingToMessage)}</span>
          </div>
          <button type="button" className="chat-reply-cancel" onClick={clearReplyState} disabled={isComposerBusy}>Cancel</button>
        </div>
        <div className="chat-attachment-preview migrationComposerOverlay" hidden={!selectedAttachment}>
          {selectedAttachment && looksLikeImageFile(selectedAttachment) ? (
            <img
              className="chat-attachment-thumb migrationAttachmentThumb"
              src={selectedAttachmentPreviewUrl()}
              alt=""
            />
          ) : null}
          {selectedAttachment && looksLikeVideoFile(selectedAttachment) ? (
            <video
              className="chat-attachment-thumb chat-attachment-video migrationAttachmentThumb"
              src={selectedAttachmentPreviewUrl()}
              muted
              playsInline
            />
          ) : null}
          <div className="chat-attachment-meta">
            <span className="chat-attachment-name">
              {selectedAttachment?.name || "Selected attachment"}
            </span>
            <span className="chat-attachment-note">{attachmentLimitNoteText(config)}</span>
          </div>
          <button
            type="button"
            className="chat-attachment-remove"
            onClick={clearSelectedAttachment}
            aria-label="Remove file"
            disabled={isComposerBusy}
          >
            ×
          </button>
        </div>
        <div id="chat-bar" className="migrationChatComposer">
          <input
            ref={attachmentInputRef}
            type="file"
            hidden
            accept={uploadAcceptValue(config)}
            onChange={handleAttachmentChange}
          />
          <button
            type="button"
            className="chat-attach-button migrationComposerButton"
            aria-label="Toggle emoji picker"
            title="Toggle emoji picker"
            onClick={toggleStickerPicker}
            disabled={isComposerBusy || isLoading || !!errorMessage}
          >
            <span aria-hidden="true">☺</span>
          </button>
          <textarea
            id="msg"
            ref={composerRef}
            className="migrationComposerInput"
            placeholder={
              isOptimizingImage
                ? "Optimizing image..."
                : isVoiceCapturePending
                  ? "Preparing voice recording..."
                : isSending
                    ? "Sending message..."
                  : replyingToMessage
                    ? "Write your reply..."
                    : editingMessageId !== ""
                      ? "Edit your message..."
                    : "Write a message..."
            }
            rows={1}
            value={composerText}
            onChange={(event) => setComposerText(event.target.value)}
            onKeyDown={handleComposerKeyDown}
            disabled={isComposerBusy || isLoading || !!errorMessage}
          />
          <button
            type="button"
            className="chat-attach-button migrationComposerButton"
            aria-label="Add attachment"
            title={config.uploadLimits.enableVideoUploads ? "Add image, video, audio file, or PDF" : "Add image, audio file, or PDF"}
            onClick={handleAttachmentButtonClick}
            disabled={editingMessageId !== "" || isComposerBusy || isLoading || !!errorMessage}
          >
            <span aria-hidden="true">📎</span>
          </button>
          <button
            type="button"
            id="send-btn"
            className="migrationComposerSendButton"
            aria-label={
              shouldShowVoiceRecorderTrigger
                ? "Record voice message"
                : editingMessageId !== ""
                  ? "Save edited message"
                  : "Send message"
            }
            title={
              shouldShowVoiceRecorderTrigger
                ? "Record voice message"
                : editingMessageId !== ""
                  ? "Save edited message"
                  : "Send message"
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
            <span aria-hidden="true">{shouldShowVoiceRecorderTrigger ? "🎙" : "➤"}</span>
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
        <div className="migrationComposerHint">
          Text, replies, reactions, edits, emoji insertion, older-history paging, live read receipts, file attachments, voice recording, and direct-chat voice/video relay calls all run through the current PHP chat flow. Images are still optimized in the browser before upload, and attachment uploads report progress.
        </div>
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
      setSearchError(error instanceof Error ? error.message : "User search failed.");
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
      setGroupError(error instanceof Error ? error.message : "Group creation failed.");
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
      setLogoutError(error instanceof Error ? error.message : "Logout failed.");
    } finally {
      setIsLoggingOut(false);
    }
  }

  return (
    <>
      <section className="migrationCard migrationHomeCard">
        <div className="migrationHomeHeader">
          <div className="migrationHomeIdentity">
            {config.currentUserAvatarUrl ? (
              <span className="app-avatar migrationHomeAvatar" aria-hidden="true">
                <img src={config.currentUserAvatarUrl} alt="" className="app-avatar-image" />
              </span>
            ) : (
              <span className="app-avatar app-avatar-placeholder migrationHomeAvatar" aria-hidden="true">
                {config.currentUserAvatarInitial || "؟"}
              </span>
            )}
            <div className="migrationHomeIdentityText">
              <span className="migrationEyebrow">Afteru</span>
              <h1 className="migrationTitle migrationHomeTitle">خانه در نسخه آزمایشی</h1>
              <p className="migrationCopy">
                {config.currentUserDisplayName || config.myEmail}، خوش آمدید. در این مسیر آزمایشی می‌توانید جستجو، ساخت گروه و گفت‌وگوهای اخیر را در نسخه ری‌اکت بررسی کنید.
              </p>
            </div>
          </div>
          <div className="migrationHomeUtilityActions">
            {config.settingsUrl ? (
              <a href={config.settingsUrl} className="migrationUtilityButton">
                تنظیمات
              </a>
            ) : null}
            {config.legacyHomeUrl ? (
              <a href={config.legacyHomeUrl} className="migrationUtilityButton">
                نسخه فعلی
              </a>
            ) : null}
            <button
              type="button"
              className="migrationUtilityButton"
              onClick={() => {
                void handleLogout();
              }}
              disabled={isLoggingOut}
            >
              {isLoggingOut ? "در حال خروج..." : "خروج"}
            </button>
          </div>
        </div>
        <div className="migrationHomeQuickLinks">
          {config.noticeAdminChatUrl ? (
            <a href={config.noticeAdminChatUrl} className="migrationQuickLink">
              گفت‌وگو با ادمین
            </a>
          ) : null}
          {config.showAppDownload && config.appDownloadUrl ? (
            <a href={config.appDownloadUrl} className="migrationQuickLink" download>
              دانلود اپلیکیشن اندروید
            </a>
          ) : null}
        </div>
        <div className="migrationHomeControlGrid">
          <form className="migrationHomeActionCard" onSubmit={handleSearchSubmit}>
            <div className="migrationHomeActionEyebrow">گفت‌وگوی خصوصی</div>
            <h2 className="migrationHomeActionTitle">جستجوی کاربر با ایمیل</h2>
            <p className="migrationHomeActionCopy">از همین‌جا یک گفت‌وگوی خصوصی را در نسخه آزمایشی باز کنید.</p>
            <input
              className="migrationHomeInput"
              type="email"
              value={searchValue}
              onChange={(event) => setSearchValue(event.target.value)}
              placeholder="ایمیل کاربر را وارد کنید"
              disabled={isSearching}
            />
            {searchError ? <div className="migrationHomeError">{searchError}</div> : null}
            <button type="submit" className="migrationHomePrimaryButton" disabled={isSearching}>
              {isSearching ? "در حال باز کردن گفت‌وگو..." : "باز کردن گفت‌وگو"}
            </button>
          </form>
          <form className="migrationHomeActionCard" onSubmit={handleCreateGroupSubmit}>
            <div className="migrationHomeActionEyebrow">گفت‌وگوی گروهی</div>
            <h2 className="migrationHomeActionTitle">ساخت گروه</h2>
            <p className="migrationHomeActionCopy">اعضا را اضافه کنید و مستقیماً وارد گروه آزمایشی شوید.</p>
            <input
              className="migrationHomeInput"
              type="text"
              value={groupName}
              onChange={(event) => setGroupName(event.target.value)}
              placeholder="نام گروه"
              disabled={isCreatingGroup}
            />
            <div className="migrationHomeInlineRow">
              <input
                className="migrationHomeInput"
                type="email"
                value={groupMemberInput}
                onChange={(event) => setGroupMemberInput(event.target.value)}
                placeholder="ایمیل عضو"
                disabled={isCreatingGroup}
              />
              <button
                type="button"
                className="migrationUtilityButton"
                onClick={addGroupMember}
                disabled={isCreatingGroup}
              >
                افزودن
              </button>
            </div>
            {groupMembers.length > 0 ? (
              <div className="migrationMemberChipList">
                {groupMembers.map((member) => (
                  <button
                    key={member}
                    type="button"
                    className="migrationMemberChip"
                    onClick={() => removeGroupMember(member)}
                    disabled={isCreatingGroup}
                  >
                    <span>{member}</span>
                    <span aria-hidden="true">×</span>
                  </button>
                ))}
              </div>
            ) : null}
            {groupError ? <div className="migrationHomeError">{groupError}</div> : null}
            <button type="submit" className="migrationHomePrimaryButton" disabled={isCreatingGroup}>
              {isCreatingGroup ? "در حال ساخت گروه..." : "ایجاد گروه"}
            </button>
          </form>
        </div>
        {logoutError ? <div className="migrationHomeError migrationHomeErrorStandalone">{logoutError}</div> : null}
        <dl className="migrationFacts">
          <div>
            <dt>منبع</dt>
            <dd>داده زنده گفت‌وگوهای اخیر</dd>
          </div>
          <div>
            <dt>مسیر</dt>
            <dd>مسیر فعلی `message_notifications` در PHP</dd>
          </div>
          <div>
            <dt>وضعیت</dt>
            <dd>این صفحه فقط برای آزمایش نسخه ری‌اکت است و نسخه اصلی سایت همچنان جداگانه فعال است.</dd>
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
            throw new Error("Chat bootstrap failed.");
          }
          nextConfig = buildRuntimeConfigFromChatBootstrap(currentPageConfig, bootstrap);
        } else {
          const bootstrap = await fetchPhpRecentPreviewBootstrap(bootstrapUrl, {
            credentials: "same-origin",
            cache: "no-store"
          });
          if (!bootstrap.ok) {
            throw new Error("Recent chats bootstrap failed.");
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

        setBootstrapError(error instanceof Error ? error.message : "Bootstrap failed.");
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
            <div className="app-page-loader-text">Loading app bootstrap...</div>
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
            <h1 className="migrationStateTitle">App could not start</h1>
            <p className="migrationStateCopy">{bootstrapError || "Bootstrap returned no usable data."}</p>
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
