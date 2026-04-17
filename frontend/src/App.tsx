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
  deletePhpMessageForMe,
  editPhpOwnMessage,
  fetchPhpChatMessages,
  fetchPhpChatPreviewBootstrap,
  fetchPhpRecentPreviewBootstrap,
  fetchPhpRecentThreads,
  sendPhpChatMessage,
  sendPhpChatMessageWithUploadProgress,
  setPhpMessageReaction
} from "./lib/phpApiClient";

type PageKind = "recentThreads" | "chatPreview";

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
  mediaRetentionHours: number;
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
    csrfToken: "",
    emailNameMap: {},
    emailAvatarMap: {},
    otherEmail: "",
    otherPublicKey: null,
    groupMemberKeys: {},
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
        This preview renders the live thread safely. Text, replies, reactions, edits, deletes, and standard file attachments now run through the live PHP chat actions, while full emoji-picker parity still stays on the PHP page for now.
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
  deletingMessageId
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
        <MessageAttachments message={message} />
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
  const [composerText, setComposerText] = useState("");
  const [composerError, setComposerError] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [isOptimizingImage, setIsOptimizingImage] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [highlightedMessageId, setHighlightedMessageId] = useState("");
  const [editingMessageId, setEditingMessageId] = useState("");
  const [isStickerPickerOpen, setIsStickerPickerOpen] = useState(false);
  const [replyingToMessage, setReplyingToMessage] = useState<ReplyTargetMessage | null>(null);
  const [reactionPickerMessageId, setReactionPickerMessageId] = useState("");
  const [reactingMessageId, setReactingMessageId] = useState("");
  const [deletingMessageId, setDeletingMessageId] = useState("");
  const [selectedAttachment, setSelectedAttachment] = useState<File | null>(null);
  const chatBoxRef = useRef<HTMLDivElement | null>(null);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const attachmentInputRef = useRef<HTMLInputElement | null>(null);
  const lastCursorTimeRef = useRef(0);
  const selectedAttachmentPreviewUrlRef = useRef("");
  const highlightedMessageTimerRef = useRef(0);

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

  useEffect(() => {
    return () => {
      if (selectedAttachmentPreviewUrlRef.current) {
        URL.revokeObjectURL(selectedAttachmentPreviewUrlRef.current);
      }
      window.clearTimeout(highlightedMessageTimerRef.current);
    };
  }, []);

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

  function closeStickerPicker() {
    setIsStickerPickerOpen(false);
  }

  function toggleReactionPicker(messageId: string) {
    setReactionPickerMessageId((currentMessageId) => currentMessageId === messageId ? "" : messageId);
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

  const isComposerBusy = isSending || isOptimizingImage;
  const uploadActivityText = uploadActivityLabel(selectedAttachment, isOptimizingImage, uploadProgress);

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
          />
        )) : null}
      </div>
      <form
        className={`chat-form migrationChatForm${(editingMessageId !== "" || replyingToMessage !== null || selectedAttachment !== null) ? " has-composer-overlay" : ""}`}
        onSubmit={handleComposerSubmit}
      >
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
                : isSending
                  ? "Sending message..."
                  : replyingToMessage
                    ? "Write your reply in the React migration preview..."
                    : editingMessageId !== ""
                      ? "Edit your message in the React migration preview..."
                    : "Write a message in the React migration preview..."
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
            type="submit"
            id="send-btn"
            className="migrationComposerSendButton"
            aria-label={editingMessageId !== "" ? "Save edited message" : "Send message"}
            title={editingMessageId !== "" ? "Save edited message" : "Send message"}
            disabled={((editingMessageId === "" && !composerText.trim() && !selectedAttachment) || (editingMessageId !== "" && !composerText.trim())) || isComposerBusy || isLoading || !!errorMessage}
          >
            <span aria-hidden="true">➤</span>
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
          Text, replies, reactions, edits, emoji insertion, and file attachments now use the current PHP chat flow. Images are optimized in the browser before upload, and attachment sends now report progress.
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
