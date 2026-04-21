import { useState } from "react";
import type { FormEvent } from "react";
import { migrationRecentApi } from "../lib/migrationGateway";
import { normalizeEmailInput } from "../migrationConfig";
import type { MigrationRuntimeConfig } from "../migrationTypes";
import type { RecentHomeController } from "./recentHomeTypes";

export function useRecentHomeActions(config: MigrationRuntimeConfig): RecentHomeController {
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

  async function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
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
      const chatUrl = await migrationRecentApi.searchHomeUser(config.apiUrl, body);
      window.location.assign(chatUrl);
    } catch (error) {
      setSearchError(error instanceof Error ? error.message : "جستجوی کاربر انجام نشد.");
    } finally {
      setIsSearching(false);
    }
  }

  async function handleCreateGroupSubmit(event: FormEvent<HTMLFormElement>) {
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
      const chatUrl = await migrationRecentApi.createHomeGroup(config.apiUrl, body);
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
      const redirectUrl = await migrationRecentApi.logoutHome(config.logoutApiUrl || config.apiUrl, body);
      window.location.assign(redirectUrl);
    } catch (error) {
      setLogoutError(error instanceof Error ? error.message : "خروج از حساب انجام نشد.");
    } finally {
      setIsLoggingOut(false);
    }
  }

  return {
    addGroupMember,
    groupError,
    groupMemberInput,
    groupMembers,
    groupName,
    handleCreateGroupSubmit,
    handleLogout,
    handleSearchSubmit,
    isCreatingGroup,
    isLoggingOut,
    isSearching,
    logoutError,
    removeGroupMember,
    searchError,
    searchValue,
    setGroupMemberInput,
    setGroupName,
    setSearchValue
  };
}
