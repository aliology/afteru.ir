import type {
  MigrationIncomingCallPollResponse,
  MigrationIncomingCallSummary,
  MigrationMessageNotificationsResponse,
  MigrationCallMediaChunk,
  MigrationCurrentCall,
  MigrationChatBootstrapResponse,
  MigrationChatFetchResponse,
  MigrationChatMessageRow,
  MigrationRecentBootstrapResponse,
  MigrationRecentReadStateResponse,
  RecentThreadItem
} from "@afteru/shared";
import {
  clearPhpChatForMe,
  createPhpHomeGroup,
  deletePhpMessageForMe,
  editPhpOwnMessage,
  fetchPhpCallAudioChunks,
  fetchPhpCallVideoChunks,
  fetchPhpChatMessages,
  fetchPhpChatPreviewBootstrap,
  fetchPhpIncomingCallPoll,
  fetchPhpMessageNotifications,
  fetchPhpReadState,
  fetchPhpRecentPreviewBootstrap,
  fetchPhpRecentThreads,
  logoutPhpHome,
  markPhpVoicePlayed,
  searchPhpHomeUser,
  sendPhpChatMessage,
  sendPhpChatMessageWithUploadProgress,
  setPhpMessageReaction,
  submitPhpCallAction
} from "./phpApiClient";

export interface MigrationBootstrapApi {
  fetchChatPreviewBootstrap: (url: string, init?: RequestInit) => Promise<MigrationChatBootstrapResponse>;
  fetchRecentPreviewBootstrap: (url: string, init?: RequestInit) => Promise<MigrationRecentBootstrapResponse>;
}

export interface MigrationRecentApi {
  createHomeGroup: (url: string, body: URLSearchParams) => Promise<string>;
  fetchIncomingCallPoll: (url: string, init?: RequestInit) => Promise<MigrationIncomingCallPollResponse>;
  fetchMessageNotifications: (url: string, init?: RequestInit) => Promise<MigrationMessageNotificationsResponse>;
  fetchReadState: (url: string, init?: RequestInit) => Promise<MigrationRecentReadStateResponse>;
  fetchRecentThreads: (
    url: string,
    init?: RequestInit
  ) => Promise<{
    hasMore: boolean;
    limit: number;
    offset: number;
    threads: RecentThreadItem[];
    total: number;
    unchanged: boolean;
    version: number;
  }>;
  logoutHome: (url: string, body: URLSearchParams) => Promise<string>;
  searchHomeUser: (url: string, body: URLSearchParams) => Promise<string>;
}

export interface MigrationChatApi {
  clearChatForMe: (url: string, body: URLSearchParams) => Promise<void>;
  deleteMessageForMe: (url: string, body: URLSearchParams) => Promise<void>;
  editOwnMessage: (url: string, body: URLSearchParams) => Promise<void>;
  fetchChatMessages: (url: string, init?: RequestInit) => Promise<MigrationChatFetchResponse>;
  markVoicePlayed: (url: string, body: URLSearchParams) => Promise<number>;
  sendMessage: (url: string, init?: RequestInit) => Promise<MigrationChatMessageRow>;
  sendMessageWithUploadProgress: (
    url: string,
    body: FormData,
    timeoutMs: number,
    onProgress?: (progressValue: number) => void
  ) => Promise<MigrationChatMessageRow>;
  setMessageReaction: (url: string, body: URLSearchParams) => Promise<MigrationChatMessageRow>;
}

export interface MigrationCallApi {
  fetchAudioChunks: (url: string, init?: RequestInit) => Promise<MigrationCallMediaChunk[]>;
  fetchVideoChunks: (url: string, init?: RequestInit) => Promise<MigrationCallMediaChunk[]>;
  submitAction: (url: string, body: FormData, fallbackMessage: string) => Promise<MigrationCurrentCall | null>;
}

export const migrationBootstrapApi: MigrationBootstrapApi = {
  fetchChatPreviewBootstrap: fetchPhpChatPreviewBootstrap,
  fetchRecentPreviewBootstrap: fetchPhpRecentPreviewBootstrap
};

export const migrationRecentApi: MigrationRecentApi = {
  createHomeGroup: createPhpHomeGroup,
  fetchIncomingCallPoll: fetchPhpIncomingCallPoll,
  fetchMessageNotifications: fetchPhpMessageNotifications,
  fetchReadState: fetchPhpReadState,
  fetchRecentThreads: fetchPhpRecentThreads,
  logoutHome: logoutPhpHome,
  searchHomeUser: searchPhpHomeUser
};

export const migrationChatApi: MigrationChatApi = {
  clearChatForMe: clearPhpChatForMe,
  deleteMessageForMe: deletePhpMessageForMe,
  editOwnMessage: editPhpOwnMessage,
  fetchChatMessages: fetchPhpChatMessages,
  markVoicePlayed: markPhpVoicePlayed,
  sendMessage: sendPhpChatMessage,
  sendMessageWithUploadProgress: sendPhpChatMessageWithUploadProgress,
  setMessageReaction: setPhpMessageReaction
};

export const migrationCallApi: MigrationCallApi = {
  fetchAudioChunks: fetchPhpCallAudioChunks,
  fetchVideoChunks: fetchPhpCallVideoChunks,
  submitAction: submitPhpCallAction
};
