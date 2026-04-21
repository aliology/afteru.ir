import type { FormEvent } from "react";
import type { RecentThreadItem } from "@afteru/shared";

export interface RecentHomeController {
  addGroupMember: () => void;
  groupError: string;
  groupMemberInput: string;
  groupMembers: string[];
  groupName: string;
  handleCreateGroupSubmit: (event: FormEvent<HTMLFormElement>) => void;
  handleLogout: () => Promise<void>;
  handleSearchSubmit: (event: FormEvent<HTMLFormElement>) => void;
  isCreatingGroup: boolean;
  isLoggingOut: boolean;
  isSearching: boolean;
  logoutError: string;
  removeGroupMember: (email: string) => void;
  searchError: string;
  searchValue: string;
  setGroupMemberInput: (value: string) => void;
  setGroupName: (value: string) => void;
  setSearchValue: (value: string) => void;
}

export interface RecentThreadsController {
  errorMessage: string;
  isLoading: boolean;
  threads: RecentThreadItem[];
}

export interface RecentPreviewScreenController {
  home: RecentHomeController;
  threads: RecentThreadsController;
}
