import type { ChatPrivateKeyBox, ChatPublicKeyJwk } from "./authTypes";

export type MessageVersion = "server-v1" | "e2ee-v1";

export type ThreadType = "direct" | "group";

export interface UserSummary {
  email: string;
  name: string;
  avatarUrl: string;
  avatarInitial: string;
}

export interface ChatReactionSummaryItem {
  emoji: string;
  count: number;
  reacted: boolean;
  users: string[];
}

export interface ChatMessage {
  id: string;
  from: string;
  time: number;
  cursorTime: number;
  version: MessageVersion | "";
  text: string;
  imageUrl: string;
  imageDownloadUrl: string;
  imageDownloadName: string;
  imageExpired: boolean;
  videoUrl: string;
  videoDownloadUrl: string;
  videoDownloadName: string;
  videoExpired: boolean;
  voiceUrl: string;
  voiceMime: string;
  voiceDurationMs: number;
  voiceExpired: boolean;
  voiceNeedsRecipientPlayAck: boolean;
  audioUrl: string;
  audioDownloadUrl: string;
  audioDownloadName: string;
  audioSize: number;
  audioMime: string;
  audioExpired: boolean;
  pdfUrl: string;
  pdfDownloadUrl: string;
  pdfDownloadName: string;
  pdfSize: number;
  pdfExpired: boolean;
  replyToId: string;
  reactions: ChatReactionSummaryItem[];
  ownReaction: string;
  canDelete: boolean;
  canEdit: boolean;
  seenByPeer: boolean;
}

export interface RecentThreadItem {
  threadId: string;
  type: ThreadType;
  label: string;
  url: string;
  avatarUrl: string;
  avatarInitial: string;
  unread: number;
  updatedAt: number;
  latestUnreadAt: number;
  latestReactionAt: number;
  hasUnseenReaction: boolean;
  notificationSenderLabel: string;
  notificationPreview: string;
}

export interface CurrentUserCryptoState {
  email: string;
  cryptoVersion: string | null;
  publicKey: ChatPublicKeyJwk | null;
  privateKeyBox: ChatPrivateKeyBox | null;
}

export interface ChatBootstrapPayload {
  threadType: ThreadType;
  currentUser: UserSummary;
  currentUserCrypto: CurrentUserCryptoState;
  threadLabel: string;
}
