import { useEffect, useRef, useState } from "react";
import type { RecentThreadItem } from "@afteru/shared";
import {
  createPhpHomeGroup,
  fetchPhpRecentThreads,
  logoutPhpHome,
  searchPhpHomeUser
} from "./lib/phpApiClient";
import { buildRecentThreadsUrl, normalizeEmailInput } from "./migrationConfig";
import type { MigrationRuntimeConfig } from "./migrationTypes";
import { RecentThreadsSection } from "./migrationUiComponents";

export function RecentThreadsPreview({ config }: { config: MigrationRuntimeConfig }) {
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
