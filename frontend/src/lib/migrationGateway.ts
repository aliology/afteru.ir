import type {
  NormalizedPhpChatFetchPayload,
  NormalizedPhpReadStateResponse,
  PhpChatMessageRow,
  PhpChatPreviewBootstrapResponse,
  PhpCurrentCall,
  PhpIncomingCallPollResponse,
  PhpMessageNotificationsResponse,
  PhpRecentPreviewBootstrapResponse,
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
import type { PhpCallAudioChunk, PhpCallVideoChunk } from "./phpApiClient";

export type { PhpCallAudioChunk, PhpCallVideoChunk } from "./phpApiClient";

export interface MigrationBootstrapApi {
  fetchChatPreviewBootstrap: (url: string, init?: RequestInit) => Promise<PhpChatPreviewBootstrapResponse>;
  fetchRecentPreviewBootstrap: (url: string, init?: RequestInit) => Promise<PhpRecentPreviewBootstrapResponse>;
}

export interface MigrationRecentApi {
  createHomeGroup: (url: string, body: URLSearchParams) => Promise<string>;
  fetchIncomingCallPoll: (url: string, init?: RequestInit) => Promise<PhpIncomingCallPollResponse>;
  fetchMessageNotifications: (url: string, init?: RequestInit) => Promise<PhpMessageNotificationsResponse>;
  fetchReadState: (url: string, init?: RequestInit) => Promise<NormalizedPhpReadStateResponse>;
  fetchRecentThreads: (
    url: string,
    init?: RequestInit
  ) => Promise<{ unchanged: boolean; version: number; threads: RecentThreadItem[] }>;
  logoutHome: (url: string, body: URLSearchParams) => Promise<string>;
  searchHomeUser: (url: string, body: URLSearchParams) => Promise<string>;
}

export interface MigrationChatApi {
  clearChatForMe: (url: string, body: URLSearchParams) => Promise<void>;
  deleteMessageForMe: (url: string, body: URLSearchParams) => Promise<void>;
  editOwnMessage: (url: string, body: URLSearchParams) => Promise<void>;
  fetchChatMessages: (url: string, init?: RequestInit) => Promise<NormalizedPhpChatFetchPayload>;
  markVoicePlayed: (url: string, body: URLSearchParams) => Promise<number>;
  sendMessage: (url: string, init?: RequestInit) => Promise<PhpChatMessageRow>;
  sendMessageWithUploadProgress: (
    url: string,
    body: FormData,
    timeoutMs: number,
    onProgress?: (progressValue: number) => void
  ) => Promise<PhpChatMessageRow>;
  setMessageReaction: (url: string, body: URLSearchParams) => Promise<PhpChatMessageRow>;
}

export interface MigrationCallApi {
  fetchAudioChunks: (url: string, init?: RequestInit) => Promise<PhpCallAudioChunk[]>;
  fetchVideoChunks: (url: string, init?: RequestInit) => Promise<PhpCallVideoChunk[]>;
  submitAction: (url: string, body: FormData, fallbackMessage: string) => Promise<PhpCurrentCall | null>;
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
