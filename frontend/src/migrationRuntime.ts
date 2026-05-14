import type { ChatMessage, MigrationChatMessageRow } from "@afteru/shared";
import type { MigrationRuntimeConfig } from "./migrationTypes";
import { decryptPreviewChatMessage } from "./preview/chatCrypto";

function normalizeString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function normalizeNumber(value: unknown, fallbackValue: number): number {
  const nextValue = Number(value);
  return Number.isFinite(nextValue) ? nextValue : fallbackValue;
}

export function uploadAcceptValue(config: MigrationRuntimeConfig) {
  return config.uploadLimits.enableVideoUploads
    ? "image/*,.heic,.heif,video/*,audio/*,audio/mpeg,audio/mp3,audio/mp4,audio/x-m4a,.mp3,.m4a,application/pdf,.pdf"
    : "image/*,.heic,.heif,audio/*,audio/mpeg,audio/mp3,audio/mp4,audio/x-m4a,.mp3,.m4a,application/pdf,.pdf";
}

export function looksLikePdfFile(file: File | null) {
  if (!file) {
    return false;
  }

  return file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
}

export function looksLikeAudioAttachmentFile(file: File | null) {
  if (!file) {
    return false;
  }

  const fileName = file.name.toLowerCase();
  return file.type.startsWith("audio/") || fileName.endsWith(".mp3") || fileName.endsWith(".m4a");
}

export function looksLikeVideoFile(file: File | null) {
  return !!file && file.type.startsWith("video/");
}

export function looksLikeImageFile(file: File | null) {
  if (!file) {
    return false;
  }

  const fileName = file.name.toLowerCase();
  return file.type.startsWith("image/") || fileName.endsWith(".heic") || fileName.endsWith(".heif");
}

export function uploadLimitLabel(label: string, bytes: number) {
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

export function attachmentLimitNoteText(config: MigrationRuntimeConfig) {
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

export function validateSelectedAttachment(file: File | null, config: MigrationRuntimeConfig) {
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

export function attachmentKind(file: File | null) {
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

export function attachmentUploadTimeoutMs(file: File | null) {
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

export function uploadActivityLabel(file: File | null, isOptimizingImage: boolean, uploadProgress: number) {
  if (isOptimizingImage) {
    return "در حال بهینه‌سازی تصویر پیش از ارسال...";
  }

  if (!file || uploadProgress <= 0) {
    return "";
  }

  const kind = attachmentKind(file);
  const attachmentLabel = kind === "pdf"
    ? "PDF"
    : kind === "audio"
      ? "فایل صوتی"
      : kind === "video"
        ? "ویدیو"
        : "تصویر";

  return `در حال ارسال ${attachmentLabel}... ${Math.max(1, Math.min(100, Math.round(uploadProgress)))}٪`;
}

export function voiceUploadTimeoutMs(file: File | null) {
  const sizeBytes = Math.max(0, Number(file?.size || 0));
  const sizeBlocks = Math.ceil(sizeBytes / (512 * 1024));
  return Math.min(600000, 210000 + sizeBlocks * 15000);
}

export function selectSupportedVoiceMimeType() {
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

export function createVoiceMediaRecorder(stream: MediaStream, audioBitsPerSecond: number) {
  const mimeType = selectSupportedVoiceMimeType();
  const optionCandidates: MediaRecorderOptions[] = [];

  const preferredOptions: MediaRecorderOptions = {};
  if (audioBitsPerSecond > 0) {
    preferredOptions.audioBitsPerSecond = audioBitsPerSecond;
  }
  if (mimeType) {
    preferredOptions.mimeType = mimeType;
  }

  optionCandidates.push(preferredOptions);
  if (audioBitsPerSecond > 0) {
    optionCandidates.push({ audioBitsPerSecond });
  }
  optionCandidates.push({});

  let lastError: unknown = null;
  for (const options of optionCandidates) {
    try {
      return new MediaRecorder(stream, options);
    } catch (error) {
      lastError = error;
    }
  }

  throw lastError instanceof Error ? lastError : new Error("شروع ضبط پیام صوتی انجام نشد.");
}

export function recorderMimeNeedsSingleBlob(mimeType: string) {
  const normalizedMimeType = mimeType.toLowerCase();
  return normalizedMimeType.includes("mp4") || normalizedMimeType.includes("m4a") || normalizedMimeType.includes("aac");
}

export function voiceFileExtension(mimeType: string) {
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

export async function optimizeImageForUpload(file: File) {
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

export function callSupportsRequiredFeatures() {
  return !!(
    window.isSecureContext !== false &&
    navigator.mediaDevices &&
    typeof navigator.mediaDevices.getUserMedia === "function" &&
    typeof MediaRecorder !== "undefined"
  );
}

export function videoCallSupportsRequiredFeatures() {
  return !!(
    window.isSecureContext !== false &&
    navigator.mediaDevices &&
    typeof navigator.mediaDevices.getUserMedia === "function" &&
    typeof MediaRecorder !== "undefined"
  );
}

export function mapVideoCaptureError(error: unknown, fallbackMessage: string) {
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

export function selectSupportedCallVideoMimeType() {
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

export function createCallVideoMediaRecorder(stream: MediaStream) {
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

export function callVideoFileExtension(mimeType: string) {
  const normalizedMimeType = mimeType.toLowerCase();
  if (normalizedMimeType.includes("mp4")) {
    return "mp4";
  }
  if (normalizedMimeType.includes("ogg")) {
    return "ogv";
  }
  return "webm";
}

export function mapCallErrorMessage(errorMessage: string, fallbackMessage: string) {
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

export async function decryptChatRows(rows: MigrationChatMessageRow[], myEmail: string): Promise<ChatMessage[]> {
  return Promise.all(
    rows.map(async (row) => {
      let text = normalizeString(row.text);

      if (!text && normalizeString(row.version) && normalizeString(row.ciphertext) && normalizeString(row.iv)) {
        try {
          text = await decryptPreviewChatMessage(row);
        } catch {
          text = "پیام رمزگشایی نشد.";
        }
      }

      return {
        id: normalizeString(row.id),
        from: normalizeString(row.from),
        time: normalizeNumber(row.time, 0),
        cursorTime: normalizeNumber(row.cursorTime ?? row.time, 0),
        version: normalizeString(row.version) === "server-v1" || normalizeString(row.version) === "e2ee-v1"
          ? (normalizeString(row.version) as ChatMessage["version"])
          : "",
        text,
        imageUrl: normalizeString(row.imageUrl),
        imageDownloadUrl: normalizeString(row.imageDownloadUrl),
        imageDownloadName: normalizeString(row.imageDownloadName),
        imageExpired: !!row.imageExpired,
        videoUrl: normalizeString(row.videoUrl),
        videoDownloadUrl: normalizeString(row.videoDownloadUrl),
        videoDownloadName: normalizeString(row.videoDownloadName),
        videoExpired: !!row.videoExpired,
        voiceUrl: normalizeString(row.voiceUrl),
        voiceMime: normalizeString(row.voiceMime),
        voiceDurationMs: normalizeNumber(row.voiceDurationMs, 0),
        voiceExpired: !!row.voiceExpired,
        voiceNeedsRecipientPlayAck: !!row.voiceNeedsRecipientPlayAck,
        audioUrl: normalizeString(row.audioUrl),
        audioDownloadUrl: normalizeString(row.audioDownloadUrl),
        audioDownloadName: normalizeString(row.audioDownloadName),
        audioSize: normalizeNumber(row.audioSize, 0),
        audioMime: normalizeString(row.audioMime),
        audioExpired: !!row.audioExpired,
        pdfUrl: normalizeString(row.pdfUrl),
        pdfDownloadUrl: normalizeString(row.pdfDownloadUrl),
        pdfDownloadName: normalizeString(row.pdfDownloadName),
        pdfSize: normalizeNumber(row.pdfSize, 0),
        pdfExpired: !!row.pdfExpired,
        replyToId: normalizeString(row.replyToId),
        reactions: Array.isArray(row.reactions)
          ? row.reactions
              .filter((item) => !!item && typeof item === "object")
              .map((item) => ({
                emoji: normalizeString((item as { emoji?: unknown }).emoji),
                count: normalizeNumber((item as { count?: unknown }).count, 0),
                reacted: !!(item as { reacted?: unknown }).reacted,
                users: Array.isArray((item as { users?: unknown }).users)
                  ? ((item as { users?: unknown }).users as unknown[])
                      .map((entry) => normalizeString(entry))
                      .filter((entry) => entry !== "")
                  : []
              }))
              .filter((item) => item.emoji !== "")
          : [],
        ownReaction: normalizeString(row.ownReaction),
        canDelete: !!row.canDelete,
        canEdit: !!row.canEdit,
        seenByPeer: normalizeString(row.from).trim().toLowerCase() === myEmail.trim().toLowerCase() && !!row.seenByPeer
      };
    })
  );
}

export function mergeMessages(currentMessages: ChatMessage[], nextMessages: ChatMessage[]) {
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
