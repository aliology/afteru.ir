import type { FormEvent } from "react";
import type { MigrationRuntimeConfig } from "../migrationTypes";

interface RecentHomeControlsProps {
  addGroupMember: () => void;
  config: MigrationRuntimeConfig;
  groupError: string;
  groupMemberInput: string;
  groupMembers: string[];
  groupName: string;
  isCreatingGroup: boolean;
  isLoggingOut: boolean;
  isSearching: boolean;
  logoutError: string;
  onCreateGroupSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onGroupMemberInputChange: (value: string) => void;
  onGroupNameChange: (value: string) => void;
  onLogout: () => void;
  onRemoveGroupMember: (email: string) => void;
  onSearchSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onSearchValueChange: (value: string) => void;
  searchError: string;
  searchValue: string;
}

export function RecentHomeControls({
  addGroupMember,
  config,
  groupError,
  groupMemberInput,
  groupMembers,
  groupName,
  isCreatingGroup,
  isLoggingOut,
  isSearching,
  logoutError,
  onCreateGroupSubmit,
  onGroupMemberInputChange,
  onGroupNameChange,
  onLogout,
  onRemoveGroupMember,
  onSearchSubmit,
  onSearchValueChange,
  searchError,
  searchValue
}: RecentHomeControlsProps) {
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
              onClick={onLogout}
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

      <form className="search-form" onSubmit={onSearchSubmit}>
        <input
          type="text"
          value={searchValue}
          onChange={(event) => onSearchValueChange(event.target.value)}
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
        <form className="group-create-form" onSubmit={onCreateGroupSubmit}>
          <input
            type="text"
            value={groupName}
            onChange={(event) => onGroupNameChange(event.target.value)}
            placeholder="نام گروه"
            disabled={isCreatingGroup}
          />
          <div className="group-member-picker">
            <div className="group-member-row">
              <input
                type="email"
                value={groupMemberInput}
                onChange={(event) => onGroupMemberInputChange(event.target.value)}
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
                    <button type="button" className="group-chip-remove" onClick={() => onRemoveGroupMember(member)} disabled={isCreatingGroup}>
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
    </>
  );
}
