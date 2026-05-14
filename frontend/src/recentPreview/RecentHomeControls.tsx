import type { MigrationRuntimeConfig } from "../migrationTypes";
import {
  HelpGuide,
  openHelpGuide
} from "../preview/HelpGuide";
import { SiteNotice } from "../preview/SiteNotice";
import type { RecentHomeController } from "./recentHomeTypes";

interface RecentHomeControlsProps {
  config: MigrationRuntimeConfig;
  controller: RecentHomeController;
}

export function RecentHomeControls({
  config,
  controller
}: RecentHomeControlsProps) {
  return (
    <>
      <div className="top-bar home-top-bar">
        <div className="home-top-bar-meta">
          <span id="crypto-status" className="home-top-bar-status">رمزنگاری گفتگوها آماده است.</span>
          <div className="top-bar-group home-top-bar-actions">
            <button
              type="button"
              className="top-link top-link-button"
              onClick={() => openHelpGuide("app-guide-home")}
            >
              راهنما
            </button>
            {config.settingsUrl ? <a href={config.settingsUrl} className="top-link">تنظیمات</a> : null}
            {config.legacyHomeUrl ? <a href={config.legacyHomeUrl} className="top-link">نسخه قدیمی</a> : null}
            <button
              type="button"
              className="top-link top-link-button"
              onClick={() => {
                void controller.handleLogout();
              }}
              disabled={controller.isLoggingOut}
            >
              {controller.isLoggingOut ? "در حال خروج..." : "خروج"}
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
        <SiteNotice notice={config.siteNotice} />
      </div>

      {config.showAppDownload && config.appDownloadUrl ? (
        <a href={config.appDownloadUrl} className="app-download-button home-download-button" download>
          دانلود اپلیکیشن اندروید
        </a>
      ) : null}

      <form className="search-form" onSubmit={controller.handleSearchSubmit}>
        <input
          type="text"
          value={controller.searchValue}
          onChange={(event) => controller.setSearchValue(event.target.value)}
          placeholder="ایمیل مخاطب مورد نظر را وارد کنید"
          disabled={controller.isSearching}
        />
        <button type="submit" disabled={controller.isSearching}>
          {controller.isSearching ? "در حال جستجو..." : "جستجو"}
        </button>
      </form>

      {controller.searchError ? <div className="error home-search-error">{controller.searchError}</div> : null}
      {controller.logoutError ? <div className="error home-search-error">{controller.logoutError}</div> : null}

      <HelpGuide context="home" id="app-guide-home" />

      <details
        className="group-create-panel"
        open={controller.groupError !== "" || controller.groupMembers.length > 0 || controller.groupName.trim() !== ""}
      >
        <summary className="group-create-toggle">ساخت گروه جدید</summary>
        <form className="group-create-form" onSubmit={controller.handleCreateGroupSubmit}>
          <input
            type="text"
            value={controller.groupName}
            onChange={(event) => controller.setGroupName(event.target.value)}
            placeholder="نام گروه"
            disabled={controller.isCreatingGroup}
          />
          <div className="group-member-picker">
            <div className="group-member-row">
              <input
                type="email"
                value={controller.groupMemberInput}
                onChange={(event) => controller.setGroupMemberInput(event.target.value)}
                placeholder="ایمیل عضو را وارد کنید"
                disabled={controller.isCreatingGroup}
              />
              <button
                type="button"
                className="group-member-add-button"
                onClick={controller.addGroupMember}
                disabled={controller.isCreatingGroup}
              >
                افزودن عضو
              </button>
            </div>
            {controller.groupMembers.length > 0 ? (
              <div className="group-selected-members">
                {controller.groupMembers.map((member) => (
                  <div key={member} className="group-selected-chip">
                    <span>{member}</span>
                    <button
                      type="button"
                      className="group-chip-remove"
                      onClick={() => controller.removeGroupMember(member)}
                      disabled={controller.isCreatingGroup}
                    >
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
          {controller.groupError ? <div className="error" style={{ marginTop: "10px" }}>{controller.groupError}</div> : null}
          <button type="submit" className="group-create-submit" disabled={controller.isCreatingGroup}>
            {controller.isCreatingGroup ? "در حال ایجاد گروه..." : "ایجاد گروه"}
          </button>
        </form>
      </details>
    </>
  );
}
