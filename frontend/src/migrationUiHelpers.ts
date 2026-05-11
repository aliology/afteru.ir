import type { ChatMessage, MigrationCurrentCall, RecentThreadItem } from "@afteru/shared";
import type {
  MigrationAvatarEntry,
  MigrationBackendKind,
  MigrationRuntimeConfig,
  ReplyTargetMessage
} from "./migrationTypes";

export const quickReactionEmojis = ["❤️", "👍", "😂", "🔥", "😮", "😢"];

export const voiceWaveformHeights = [30, 52, 42, 68, 47, 58, 35, 72, 50, 76, 45, 64, 34, 57, 41, 70, 54, 78, 49, 60, 37, 66, 43, 74, 46, 62, 33, 56];

export const stickerPack = [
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
] as const;

export function resolveChatPreviewUrl(config: MigrationRuntimeConfig, thread: RecentThreadItem) {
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

export function formatMessageTime(timestamp: number) {
  if (!timestamp) {
    return "";
  }

  return new Date(timestamp * 1000).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit"
  });
}

export function formatAttachmentSize(sizeBytes: number) {
  if (sizeBytes <= 0) {
    return "";
  }

  const sizeInKilobytes = Math.round(sizeBytes / 1024);
  return sizeInKilobytes > 1024
    ? `${(sizeInKilobytes / 1024).toFixed(1)} MB`
    : `${sizeInKilobytes} KB`;
}

export function audioAttachmentTypeLabel(fileName: string, mimeType: string) {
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

export function formatVoiceDuration(durationMs: number) {
  const totalSeconds = Math.max(0, Math.floor(durationMs / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function callMediaModeLabel(call: MigrationCurrentCall | null) {
  if (!call) {
    return "";
  }

  return call.mediaMode === "voice_relay" ? "صوتی" : "تصویری";
}

export function currentCallStatusText(call: MigrationCurrentCall | null, myEmail: string) {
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

  if (call.endReason === "missed") {
    return `تماس ${mediaLabel} از دست رفت.`;
  }

  return `تماس ${mediaLabel} پایان یافت.`;
}

export function currentCallActionLabel(call: MigrationCurrentCall | null, myEmail: string, backendKind: MigrationBackendKind = "php") {
  if (!call) {
    return "";
  }

  const isIncoming = call.recipient.trim().toLowerCase() === myEmail.trim().toLowerCase();
  const backendLabel = backendKind === "api" ? "Node" : "PHP";
  if (call.status === "ringing") {
    if (call.mediaMode !== "voice_relay") {
      if (call.mediaMode === "video_relay") {
        return isIncoming ? "با پاسخ دادن، دوربین و میکروفون در حالت رله فعال می‌شود." : "در انتظار پاسخ طرف مقابل برای تماس تصویری رله.";
      }
      return `سیگنال تماس تصویری اینجا دیده می‌شود، اما تماس مستقیم WebRTC هنوز در مسیر ${backendLabel} کامل نشده است.`;
    }
    return isIncoming ? `با پاسخ دادن به رله صوتی زنده ${backendLabel} متصل می‌شوید.` : "در انتظار پاسخ طرف مقابل.";
  }

  if (call.status === "active" && call.mediaMode === "voice_relay") {
    return `حالت صحبت، صدا را در قطعه‌های کوتاه ضبط می‌کند و از مسیر تماس ${backendLabel} ارسال می‌کند.`;
  }

  if (call.status === "active" && call.mediaMode === "video_relay") {
    return `دوربین و میکروفون به‌صورت قطعه‌های کوتاه از مسیر تماس تصویری ${backendLabel} ارسال می‌شوند.`;
  }

  return `وضعیت فعلی تماس از گفت‌وگوی زنده ${backendLabel} خوانده می‌شود.`;
}

export function isEmojiOnlyMessage(text: string) {
  const compactText = text.trim();
  return compactText !== "" && compactText.length <= 8 && !/[A-Za-z0-9\u0600-\u06FF]/.test(compactText);
}

export function getDisplayName(config: MigrationRuntimeConfig, email: string) {
  return config.emailNameMap[email.trim().toLowerCase()] || email.trim().toLowerCase();
}

export function getAvatarEntry(config: MigrationRuntimeConfig, email: string): MigrationAvatarEntry {
  const avatarEntry = config.emailAvatarMap[email.trim().toLowerCase()];
  if (avatarEntry) {
    return {
      url: avatarEntry.url || "",
      initial: avatarEntry.initial || "؟"
    };
  }

  return {
    url: "",
    initial: "؟"
  };
}

export function buildReplyTargetMessage(message: ChatMessage): ReplyTargetMessage {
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

export function replyAuthorLabel(config: MigrationRuntimeConfig, message: ReplyTargetMessage | null) {
  if (!message) {
    return "پیام";
  }

  return message.from.trim().toLowerCase() === config.myEmail.trim().toLowerCase()
    ? "شما"
    : getDisplayName(config, message.from);
}

export function buildReplyPreviewText(message: ReplyTargetMessage | null) {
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
