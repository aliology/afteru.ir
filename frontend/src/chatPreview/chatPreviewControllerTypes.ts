import type { Dispatch, MutableRefObject, SetStateAction } from "react";
import type { ChatMessage, MigrationCurrentCall } from "@afteru/shared";
import type { ChatComposerController } from "./chatComposerTypes";
import type { ReplyTargetMessage } from "../migrationTypes";

export interface ChatCallController {
  answerIncomingCall: () => Promise<void>;
  answerIncomingVideoCall: () => Promise<void>;
  callLiveStatus: string;
  callLocalVideoRef: MutableRefObject<HTMLVideoElement | null>;
  callRemoteAudioRef: MutableRefObject<HTMLAudioElement | null>;
  callRemoteVideoRef: MutableRefObject<HTMLVideoElement | null>;
  currentCall: MigrationCurrentCall | null;
  endCurrentCall: (nextAction: "call_decline" | "call_end") => Promise<void>;
  handleRemoteAudioEnded: () => void;
  handleRemoteAudioError: () => void;
  handleRemoteVideoEnded: () => void;
  handleRemoteVideoError: () => void;
  handleRemoteVideoPlaying: () => void;
  isAnsweringCall: boolean;
  isEndingCall: boolean;
  isRecordingCallAudio: boolean;
  isRecordingCallVideo: boolean;
  isSendingCallAudio: boolean;
  isSendingCallVideo: boolean;
  isStartingVideoCall: boolean;
  isStartingVoiceCall: boolean;
  setCurrentCall: Dispatch<SetStateAction<MigrationCurrentCall | null>>;
  startVideoCall: () => Promise<void>;
  startVoiceCall: () => Promise<void>;
  toggleCallTalkCapture: () => void;
}

export interface ChatCallActionsController {
  answerIncomingCall: () => Promise<void>;
  answerIncomingVideoCall: () => Promise<void>;
  endCurrentCall: (nextAction: "call_decline" | "call_end") => Promise<void>;
  startVideoCall: () => Promise<void>;
  startVoiceCall: () => Promise<void>;
}

export interface ChatThreadController {
  actionSheetMessage: ChatMessage | null;
  chatBoxRef: MutableRefObject<HTMLDivElement | null>;
  clearEditingState: () => void;
  clearReplyState: () => void;
  closeActionSheet: () => void;
  closeTopBarMenus: () => void;
  deleteConfirmMessage: ChatMessage | null;
  deletingMessageId: string;
  editingMessageId: string;
  errorMessage: string;
  handleClearChatForMe: () => Promise<void>;
  handleCopyMessage: (message: ChatMessage) => Promise<void>;
  handleDeleteMessage: (message: ChatMessage) => Promise<void>;
  handleEditMessage: (message: ChatMessage) => void;
  handleLoadOlderHistory: () => Promise<void>;
  handleReactMessage: (message: ChatMessage, emoji: string) => Promise<void>;
  handleReplyMessage: (message: ChatMessage) => void;
  handleVoicePlay: (message: ChatMessage) => Promise<void>;
  hasOlderHistory: boolean;
  highlightedMessageId: string;
  isActionSheetExpanded: boolean;
  isCallLauncherOpen: boolean;
  isChatActionsOpen: boolean;
  isClearingChat: boolean;
  isLoading: boolean;
  isLoadingOlderHistory: boolean;
  lastCursorTimeRef: MutableRefObject<number>;
  messageLookup: Map<string, ReplyTargetMessage>;
  messages: ChatMessage[];
  openActionSheet: (message: ChatMessage) => void;
  reactingMessageId: string;
  replyingToMessage: ReplyTargetMessage | null;
  scrollToMessage: (messageId: string) => void;
  setDeleteConfirmMessage: Dispatch<SetStateAction<ChatMessage | null>>;
  setIsActionSheetExpanded: Dispatch<SetStateAction<boolean>>;
  setMessages: Dispatch<SetStateAction<ChatMessage[]>>;
  shouldScrollToBottomRef: MutableRefObject<boolean>;
  toggleCallLauncher: () => void;
  toggleChatActions: () => void;
}

export interface ChatThreadFeedController {
  chatBoxRef: MutableRefObject<HTMLDivElement | null>;
  errorMessage: string;
  handleLoadOlderHistory: () => Promise<void>;
  hasOlderHistory: boolean;
  isLoading: boolean;
  isLoadingOlderHistory: boolean;
  lastCursorTimeRef: MutableRefObject<number>;
  messageLookup: Map<string, ReplyTargetMessage>;
  messages: ChatMessage[];
  setHasOlderHistory: Dispatch<SetStateAction<boolean>>;
  setMessages: Dispatch<SetStateAction<ChatMessage[]>>;
  shouldScrollToBottomRef: MutableRefObject<boolean>;
}

export interface ChatThreadChromeController {
  actionSheetMessage: ChatMessage | null;
  closeActionSheet: () => void;
  closeTopBarMenus: () => void;
  deleteConfirmMessage: ChatMessage | null;
  deletingMessageId: string;
  highlightedMessageId: string;
  isActionSheetExpanded: boolean;
  isCallLauncherOpen: boolean;
  isChatActionsOpen: boolean;
  isClearingChat: boolean;
  openActionSheet: (message: ChatMessage) => void;
  reactingMessageId: string;
  scrollToMessage: (messageId: string) => void;
  setDeleteConfirmMessage: Dispatch<SetStateAction<ChatMessage | null>>;
  setDeletingMessageId: Dispatch<SetStateAction<string>>;
  setIsActionSheetExpanded: Dispatch<SetStateAction<boolean>>;
  setIsClearingChat: Dispatch<SetStateAction<boolean>>;
  setReactingMessageId: Dispatch<SetStateAction<string>>;
  toggleCallLauncher: () => void;
  toggleChatActions: () => void;
}

export interface ChatThreadActionsController {
  clearEditingState: () => void;
  clearReplyState: () => void;
  editingMessageId: string;
  handleClearChatForMe: () => Promise<void>;
  handleCopyMessage: (message: ChatMessage) => Promise<void>;
  handleDeleteMessage: (message: ChatMessage) => Promise<void>;
  handleEditMessage: (message: ChatMessage) => void;
  handleReactMessage: (message: ChatMessage, emoji: string) => Promise<void>;
  handleReplyMessage: (message: ChatMessage) => void;
  handleVoicePlay: (message: ChatMessage) => Promise<void>;
  replyingToMessage: ReplyTargetMessage | null;
}

export interface ChatPreviewScreenController {
  call: ChatCallController;
  composer: ChatComposerController;
  isCallActionBusy: boolean;
  thread: ChatThreadController;
}
