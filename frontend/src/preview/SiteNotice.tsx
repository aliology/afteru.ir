import type { MigrationSiteNotice } from "@afteru/shared";
import { SmoothDetails } from "./SmoothDetails";

function formatNoticeDate(timestamp: number) {
  if (!Number.isFinite(timestamp) || timestamp <= 0) {
    return "";
  }

  return new Intl.DateTimeFormat("fa-IR", {
    dateStyle: "medium"
  }).format(new Date(timestamp * 1000));
}

export function SiteNotice({ notice }: { notice: MigrationSiteNotice | null | undefined }) {
  if (!notice || (
    notice.primaryText.trim() === ""
    && notice.updatedAt <= 0
    && notice.latestAppUpdateAt <= 0
    && notice.adminChatUrl.trim() === ""
    && notice.adminAvatarUrl.trim() === ""
    && !notice.showDownload
  )) {
    return null;
  }

  const updatedDate = formatNoticeDate(notice.updatedAt);
  const latestAppUpdateDate = formatNoticeDate(notice.latestAppUpdateAt);

  return (
    <SmoothDetails
      className="site-notice migrationSiteNotice"
      summaryClassName="site-notice-summary"
      panelClassName="site-notice-panel"
      summary={(
        <>
        <span className="site-notice-summary-main">
          <span className="site-notice-summary-title">اطلاعیه</span>
          {updatedDate ? <span className="site-notice-summary-date">آخرین آپدیت: {updatedDate}</span> : null}
          <span className="site-notice-summary-hint">برای دیدن جزئیات بزنید</span>
        </span>
        <span className="site-notice-summary-icon" aria-hidden="true">
          <svg viewBox="0 0 20 20" fill="currentColor">
            <path d="M5.3 7.8a1 1 0 0 1 1.4 0L10 11l3.3-3.2a1 1 0 1 1 1.4 1.4l-4 3.9a1 1 0 0 1-1.4 0l-4-3.9a1 1 0 0 1 0-1.4z" />
          </svg>
        </span>
        </>
      )}
    >
        <div className="site-notice-action-row">
          {notice.adminChatUrl ? (
            <a href={notice.adminChatUrl} className="site-notice-download-button site-notice-admin-button">
              {notice.adminAvatarUrl ? (
                <span className="site-notice-admin-avatar" aria-hidden="true">
                  <img src={notice.adminAvatarUrl} alt="" className="site-notice-admin-avatar-image" />
                </span>
              ) : null}
              <span>ارتباط با ادمین</span>
            </a>
          ) : null}
          <a href={notice.telegramUrl || "https://t.me/afteruapp"} className="site-notice-download-button site-notice-telegram-button" target="_blank" rel="noopener noreferrer">
            <span className="site-notice-telegram-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="currentColor">
                <path d="M21.4 4.6a1.7 1.7 0 0 0-1.8-.2L3.2 11a1.5 1.5 0 0 0 .1 2.8l4.1 1.4 1.6 4.7a1.5 1.5 0 0 0 2.7.4l2.4-3.3 4.6 3.4a1.7 1.7 0 0 0 2.7-1l2.3-13.2a1.7 1.7 0 0 0-.6-1.6Zm-3.1 3.4-7.1 6.7a1 1 0 0 0-.3.5l-.4 2.5-.9-2.7a1 1 0 0 0-.6-.6l-2.6-.9 11.9-4.7Z" />
              </svg>
            </span>
            <span>گروه تلگرام</span>
          </a>
        </div>
        {notice.primaryText.split("\n").map((paragraph) => (
          <p className="site-notice-text" key={paragraph}>
            {paragraph}
          </p>
        ))}
        <p className="site-notice-text">
          نسخه اپلیکیشن را به‌روز نگه دارید تا از آخرین امکانات سایت استفاده کنید
          {latestAppUpdateDate ? (
            <span className="site-notice-inline-update">
              آخرین به روز رسانی اپلیکیشن: {latestAppUpdateDate}
            </span>
          ) : null}
        </p>
        {notice.showDownload && notice.appDownloadUrl ? (
          <div className="site-notice-update">
            <a href={notice.appDownloadUrl} className="site-notice-download-button" download>دانلود آخرین نسخه</a>
          </div>
        ) : null}
        <ul className="site-notice-list">
          <li>آپدیت مهم: برای حفظ امنیت و حریم خصوصی شما، پیام‌ها و فایل‌های ارسالی در چند مرحله رمزنگاری می‌شوند و محافظت هوشمند در برابر دسترسی غیرمجاز فعال است.</li>
          <li>تصاویر، PDF، فایل‌های صوتی و پیام‌های صوتی پس از ۲۴ ساعت به‌صورت خودکار حذف می‌شوند.</li>
          <li>تاریخچه چت‌های خصوصی و گروهی فقط تا ۷ روز نگهداری می‌شود و پیام‌های قدیمی‌تر روزانه پاک خواهند شد.</li>
        </ul>
    </SmoothDetails>
  );
}
