import { FormEvent, useState } from "react";
import type {
  MigrationChatGroupActionResponse,
  MigrationGroupMemberItem
} from "@afteru/shared";
import { migrationApiRoutes } from "@afteru/shared";
import type { MigrationRuntimeConfig } from "../migrationTypes";

async function postGroupAction(config: MigrationRuntimeConfig, body: Record<string, unknown> | FormData) {
  const isMultipart = body instanceof FormData;
  const response = await fetch(`${window.location.origin}${migrationApiRoutes.chatGroupAction}`, {
    body: isMultipart ? body : JSON.stringify({ csrf_token: config.csrfToken, gid: config.gid, ...body }),
    cache: "no-store",
    credentials: "include",
    headers: isMultipart ? undefined : {
      "content-type": "application/json"
    },
    method: "POST"
  });
  const payload = await response.json().catch(() => null) as (MigrationChatGroupActionResponse & { error?: string }) | null;
  if (!response.ok || !payload?.ok) {
    throw new Error(String(payload?.error || "بروزرسانی گروه انجام نشد."));
  }
  return payload;
}

function MemberRow({
  canManageGroup,
  isBusy,
  member,
  onRemove
}: {
  canManageGroup: boolean;
  isBusy: boolean;
  member: MigrationGroupMemberItem;
  onRemove: (email: string) => void;
}) {
  const label = member.isSelf ? "من" : member.label;
  return (
    <div className="groupMemberItem">
      <span className={`app-avatar${member.avatarUrl ? "" : " app-avatar-placeholder"}`} aria-hidden="true">
        {member.avatarUrl ? <img src={member.avatarUrl} alt="" className="app-avatar-image" /> : member.avatarInitial}
      </span>
      <span className="groupMemberMain">
        {member.chatUrl ? <a href={member.chatUrl}>{label}</a> : <strong>{label}</strong>}
        <small dir="ltr">{member.email}</small>
      </span>
      {member.isAdmin ? <span className="groupRoleBadge">مدیر</span> : null}
      {canManageGroup && !member.isSelf ? (
        <button type="button" className="groupPanelTextButton" disabled={isBusy} onClick={() => onRemove(member.email)}>حذف</button>
      ) : null}
    </div>
  );
}

export function GroupInfoPanel({
  config,
  isOpen,
  onClose
}: {
  config: MigrationRuntimeConfig;
  isOpen: boolean;
  onClose: () => void;
}) {
  const [groupName, setGroupName] = useState(config.threadTitle);
  const [groupAvatarFile, setGroupAvatarFile] = useState<File | null>(null);
  const [memberEmail, setMemberEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [isBusy, setIsBusy] = useState(false);

  if (!isOpen || config.threadType !== "group") {
    return null;
  }

  async function runAction(body: Record<string, unknown> | FormData, successMessage: string) {
    setError("");
    setMessage("");
    setIsBusy(true);
    try {
      const payload = await postGroupAction(config, body);
      const action = body instanceof FormData ? String(body.get("action") || "") : String(body.action || "");
      if (payload.redirectUrl && (action === "delete_group" || action === "leave_group")) {
        window.location.assign(payload.redirectUrl);
        return;
      }
      setMessage(successMessage);
      window.setTimeout(() => {
        window.location.reload();
      }, 450);
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : "بروزرسانی گروه انجام نشد.");
      setIsBusy(false);
    }
  }

  function submitRename(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void runAction({
      action: "rename_group",
      group_name: groupName
    }, "نام گروه بروزرسانی شد.");
  }

  function submitAddMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void runAction({
      action: "add_group_members",
      group_members: [memberEmail]
    }, "عضو جدید اضافه شد.");
  }

  function submitGroupAvatar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!groupAvatarFile) {
      setError("تصویر گروه را انتخاب کنید.");
      return;
    }
    const body = new FormData();
    body.set("action", "update_group_avatar");
    body.set("csrf_token", config.csrfToken);
    body.set("gid", config.gid);
    body.set("group_avatar", groupAvatarFile);
    void runAction(body, "تصویر گروه بروزرسانی شد.");
  }

  function removeMember(email: string) {
    if (!window.confirm("آیا حذف این عضو از گروه را تأیید می‌کنید؟")) {
      return;
    }
    void runAction({
      action: "remove_group_member",
      member_email: email
    }, "عضو از گروه حذف شد.");
  }

  function leaveGroup() {
    if (!window.confirm("آیا ترک این گروه را تأیید می‌کنید؟")) {
      return;
    }
    void runAction({ action: "leave_group" }, "از گروه خارج شدید.");
  }

  function deleteGroup() {
    if (!window.confirm("با حذف گروه، پیام‌ها و فایل‌های این گروه حذف می‌شود. مطمئن هستید؟")) {
      return;
    }
    void runAction({ action: "delete_group" }, "گروه حذف شد.");
  }

  return (
    <div className="groupInfoOverlay" role="dialog" aria-modal="true" aria-label="اطلاعات گروه">
      <button type="button" className="groupInfoBackdrop" aria-label="بستن" onClick={onClose}></button>
      <div className="groupInfoBody">
        <button type="button" className="groupInfoClose" aria-label="بستن" onClick={onClose}>×</button>
        {message ? <div className="migrationSettingsMessage is-success">{message}</div> : null}
        {error ? <div className="migrationSettingsMessage is-error">{error}</div> : null}
        <div className="groupInfoHeader">
          <div>
            <div className="groupInfoTitle">{config.threadTitle}</div>
            <div className="groupInfoSubtitle">{config.groupMemberCount || config.groupMembers.length} عضو</div>
          </div>
          <span className={`app-avatar app-avatar-large${config.threadAvatarUrl ? "" : " app-avatar-placeholder"}`} aria-hidden="true">
            {config.threadAvatarUrl ? <img src={config.threadAvatarUrl} alt="" className="app-avatar-image" /> : config.threadAvatarInitial}
          </span>
        </div>

        <details className="groupPanelSection" open>
          <summary>فهرست اعضای گروه</summary>
          <div className="groupMemberList">
            {config.groupMembers.map((member) => (
              <MemberRow
                key={member.email}
                canManageGroup={config.canManageGroup}
                isBusy={isBusy}
                member={member}
                onRemove={removeMember}
              />
            ))}
          </div>
        </details>

        {config.canManageGroup ? (
          <>
            <details className="groupPanelSection" open>
              <summary>تنظیمات گروه</summary>
              <form className="groupPanelForm" onSubmit={submitRename}>
                <label htmlFor="group-panel-name">نام گروه</label>
                <input id="group-panel-name" type="text" value={groupName} onChange={(event) => setGroupName(event.target.value)} />
                <button type="submit" disabled={isBusy}>ذخیره نام گروه</button>
              </form>
              <form className="groupPanelForm" onSubmit={submitGroupAvatar}>
                <label htmlFor="group-panel-avatar">تصویر گروه</label>
                <input
                  id="group-panel-avatar"
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif"
                  onChange={(event) => setGroupAvatarFile(event.target.files?.[0] || null)}
                />
                <button type="submit" disabled={isBusy || !groupAvatarFile}>ذخیره تصویر گروه</button>
              </form>
              <button type="button" className="groupDangerButton" disabled={isBusy} onClick={deleteGroup}>حذف گروه</button>
            </details>
            <details className="groupPanelSection">
              <summary>افزودن عضو</summary>
              <form className="groupPanelForm" onSubmit={submitAddMember}>
                <label htmlFor="group-panel-member">ایمیل عضو</label>
                <input id="group-panel-member" type="email" value={memberEmail} onChange={(event) => setMemberEmail(event.target.value)} dir="ltr" />
                <button type="submit" disabled={isBusy}>افزودن عضو</button>
              </form>
            </details>
          </>
        ) : (
          <button type="button" className="groupDangerButton" disabled={isBusy} onClick={leaveGroup}>ترک گروه</button>
        )}
      </div>
    </div>
  );
}
