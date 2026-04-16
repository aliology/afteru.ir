export type MessageVersion = "server-v1" | "e2ee-v1";

export type ThreadType = "direct" | "group";

export interface UserSummary {
  email: string;
  name: string;
  avatarUrl: string;
  avatarInitial: string;
}

export interface AttachmentState {
  url: string;
  downloadUrl: string;
  downloadName: string;
  expired: boolean;
}

export interface VoiceAttachmentState {
  url: string;
  mime: string;
  durationMs: number;
  expired: boolean;
  needsRecipientPlayAcknowledgement: boolean;
}

export interface ChatMessage {
  id: string;
  from: string;
  time: number;
  cursorTime: number;
  version: MessageVersion;
  text: string;
  image: AttachmentState | null;
  video: AttachmentState | null;
  audio: AttachmentState | null;
  pdf: AttachmentState | null;
  voice: VoiceAttachmentState | null;
  replyToId: string;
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
  lastMessagePreview: string;
  lastActivityTime: number;
  unreadCount: number;
}

export interface CurrentUserCryptoState {
  email: string;
  cryptoVersion: string | null;
  publicKey: Record<string, unknown> | null;
  privateKeyBox: Record<string, unknown> | null;
}

export interface ChatBootstrapPayload {
  threadType: ThreadType;
  currentUser: UserSummary;
  currentUserCrypto: CurrentUserCryptoState;
  threadLabel: string;
}
