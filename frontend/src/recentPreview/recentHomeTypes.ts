import type { FormEvent } from "react";
import type { MigrationIncomingCallSummary, RecentThreadItem } from "@afteru/shared";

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
  handleLoadMore: () => void;
  handleThreadOpen: (threadId: string) => void;
  hasMore: boolean;
  isLoading: boolean;
  isLoadingMore: boolean;
  threads: RecentThreadItem[];
}

export interface RecentIncomingCallController {
  handleAnswer: () => void;
  handleDecline: () => Promise<void>;
  incomingCall: MigrationIncomingCallSummary | null;
  isDeclining: boolean;
}

export interface RecentPreviewScreenController {
  home: RecentHomeController;
  incomingCall: RecentIncomingCallController;
  threads: RecentThreadsController;
}
