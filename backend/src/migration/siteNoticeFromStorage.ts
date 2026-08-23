import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { dirname, extname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { migrationApiRoutes, type MigrationSiteNotice } from "@afteru/shared";
import { resolveStoragePath } from "./storagePaths";

const APP_DOWNLOAD_URL = "https://afteru.ir/app.apk";
const moduleDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(moduleDir, "../../../");
const SITE_NOTICE_ADMIN_AVATAR_FILE = "4e2f08166937d9e2ae7afc9c34ac1174.jpg";
const SITE_NOTICE_UPDATED_AT = Math.floor(Date.parse("2026-05-26T19:15:02+02:00") / 1000);
const TELEGRAM_URL = "https://t.me/afteruapp";
const SITE_NOTICE_PRIMARY_TEXT = "این پلتفرم از اولین روز تا امروز، بدون هیچ تیمی و به‌ صورت کاملاً مستقل توسط من توسعه داده و نگهداری شده است.\nنه تیم توسعه‌ای در کار است، نه طراح و نه حمایت مالی و این مسیر را به‌تنهایی پیش برده‌ام، با امید به اینکه بتواند برای دیگران مفید باشد.\nباور عمیقی به دسترسی آزاد دارم؛ به همین دلیل این سرویس همیشه رایگان خواهد ماند و هیچ برنامه‌ای برای پریمیوم کردن یا جذب حمایت مالی ندارم و نخواهم داشت.\nهمچنین تأکید می‌کنم که این پروژه هرگز برای کسب شهرت، درآمد یا هیچ منفعت شخصی دیگری استفاده نخواهد شد. این صرفاً یک راه‌حل موقتی برای شرایط فعلی محدودیت اینترنت است و به محض بازگشت اینترنت آزاد، این سرویس نیز متوقف خواهد شد.\nتمام امکانات فعلی و هر آنچه در آینده اضافه شود، بدون هیچ هزینه‌ای در اختیار همه خواهد بود.\nاین پروژه برای من یک سرویس نیست، بلکه کاری است که با علاقه و برای استفاده همه ساخته شده است💛";
const SITE_NOTICE_ITEMS = [
  "آپدیت مهم: برای حفظ امنیت و حریم خصوصی شما، تمامی پیام‌ها (شامل متن، تصویر، فایل‌های PDF و پیام‌های صوتی) و هر نوع فایل ارسالی، در ۳ مرحله رمزنگاری می‌شوند تا اطلاعات شما کاملاً محافظت شود. همچنین یک سیستم هوشمند محافظتی در نظر گرفته شده است: اگر سیستم هرگونه دسترسی غیرمجاز یا رفتار مشکوک را تشخیص دهد، به‌صورت خودکار پروفایل و تمام اطلاعات مرتبط با آن را حذف می‌کند. به زبان ساده، این یعنی اگر کسی بخواهد به حساب شما دسترسی غیرمجاز پیدا کند، سیستم قبل از هرگونه سوءاستفاده، اطلاعات را پاک می‌کند تا از شما محافظت شود.",
  "تصاویر، فایل‌های PDF، فایل‌های صوتی و پیام‌های صوتی پس از ۲۴ ساعت به‌صورت خودکار حذف می‌شوند. این کار برای آزادسازی منابع سرور و حفظ پایداری و رایگان ماندن سرویس انجام می‌شود.",
  "برای سبک نگه داشتن سرویس و کاهش فشار روی سرور، تاریخچه چت‌های خصوصی و گروهی فقط تا ۷ روز نگهداری می‌شود و پیام‌ها و فایل‌های قدیمی‌تر به‌صورت خودکار هر روز پاک خواهند شد."
];

function isIosUserAgent(userAgent: string) {
  return /\b(iPhone|iPad|iPod)\b/iu.test(userAgent) || (userAgent.includes("Macintosh") && userAgent.includes("Mobile/"));
}

function isEmbeddedAppUserAgent(userAgent: string) {
  return userAgent.includes("AfteruAppWebView") || /(?:;\s*wv\)|\bwv\b)/iu.test(userAgent);
}

function mimeTypeForPath(path: string) {
  const extension = extname(path).toLowerCase();
  if (extension === ".jpg" || extension === ".jpeg") {
    return "image/jpeg";
  }
  if (extension === ".png") {
    return "image/png";
  }
  if (extension === ".webp") {
    return "image/webp";
  }
  if (extension === ".gif") {
    return "image/gif";
  }
  return "application/octet-stream";
}

async function fileTimestamp(path: string) {
  try {
    const fileStat = await stat(path);
    return fileStat.isFile() ? Math.floor(fileStat.mtimeMs / 1000) : 0;
  } catch {
    return 0;
  }
}

async function latestAppUpdateTimestamp() {
  const timestamps = await Promise.all([
    fileTimestamp(resolve(repoRoot, "app.apk")),
    fileTimestamp(resolve(repoRoot, "android-app", "app", "build", "outputs", "apk", "debug", "app-debug.apk"))
  ]);
  return Math.max(0, ...timestamps);
}

async function adminAvatarTimestamp() {
  return fileTimestamp(resolveStoragePath("profiles", SITE_NOTICE_ADMIN_AVATAR_FILE));
}

export async function buildSiteNoticePayload(
  myEmail: string,
  userAgent: unknown,
  options: { showDownload?: boolean } = {}
): Promise<MigrationSiteNotice> {
  const normalizedUserAgent = String(userAgent || "");
  const latestAppUpdateAt = await latestAppUpdateTimestamp();
  const avatarUpdatedAt = await adminAvatarTimestamp();
  const adminChatUrl = `chat?cid=${encodeURIComponent(Buffer.from(`${myEmail < "admin@afteru.ir" ? myEmail : "admin@afteru.ir"}|${myEmail < "admin@afteru.ir" ? "admin@afteru.ir" : myEmail}`, "utf8").toString("base64"))}`;
  const defaultShowDownload = !isIosUserAgent(normalizedUserAgent) && !isEmbeddedAppUserAgent(normalizedUserAgent);

  return {
    adminAvatarUrl: avatarUpdatedAt > 0 ? `${migrationApiRoutes.siteNoticeAdminAvatar}?v=${avatarUpdatedAt}` : "",
    adminChatUrl,
    appDownloadUrl: APP_DOWNLOAD_URL,
    items: SITE_NOTICE_ITEMS,
    latestAppUpdateAt,
    primaryText: SITE_NOTICE_PRIMARY_TEXT,
    showDownload: options.showDownload ?? defaultShowDownload,
    telegramUrl: TELEGRAM_URL,
    updatedAt: SITE_NOTICE_UPDATED_AT
  };
}

export async function streamSiteNoticeAdminAvatar(reply: {
  code: (statusCode: number) => unknown;
  header: (name: string, value: string) => unknown;
  send: (payload: unknown) => unknown;
}) {
  const path = resolveStoragePath("profiles", SITE_NOTICE_ADMIN_AVATAR_FILE);
  const fileStat = await stat(path).catch(() => null);
  if (!fileStat?.isFile()) {
    reply.code(404);
    return "IMAGE";
  }

  reply.header("content-type", mimeTypeForPath(path));
  reply.header("content-length", String(fileStat.size));
  reply.header("cache-control", "public, max-age=86400");
  return reply.send(createReadStream(path));
}
