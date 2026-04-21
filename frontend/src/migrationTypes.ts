import type {
  ChatPublicKeyJwk,
  CurrentUserCryptoState,
  ThreadType
} from "@afteru/shared";

export type PageKind = "recentThreads" | "chatPreview";
export type MigrationBackendKind = "php" | "api";

export interface MigrationAvatarEntry {
  url: string;
  initial: string;
}

export interface MigrationUploadLimits {
  imageMaxBytes: number;
  imageMaxLabel: string;
  enableVideoUploads: boolean;
  videoMaxBytes: number;
  videoMaxLabel: string;
  audioMaxBytes: number;
  audioMaxLabel: string;
  pdfMaxBytes: number;
  pdfMaxLabel: string;
  enableVoiceMessages: boolean;
  voiceMaxBytes: number;
  voiceMaxDurationSeconds: number;
  voiceRecordingBitsPerSecond: number;
  callAudioMaxBytes: number;
  callAudioMaxDurationSeconds: number;
  callVideoMaxBytes: number;
  callVideoMaxDurationSeconds: number;
  mediaRetentionHours: number;
}

export interface MigrationPageConfig {
  backendKind: MigrationBackendKind;
  backendApiUrl: string;
  pageTitle: string;
  pageKind: PageKind;
  bootstrapApiUrl: string;
  reactChatPreviewUrl: string;
  reactRecentPreviewUrl: string;
  legacyChatUrl: string;
  legacyHomeUrl: string;
  pollIntervalMs: number;
  cid: string;
  gid: string;
  autoAnswerCallSessionId: string;
}

export interface MigrationRuntimeConfig extends MigrationPageConfig {
  recentThreadsApiUrl: string;
  chatFetchApiUrl: string;
  threadType: ThreadType;
  threadTitle: string;
  threadSubtitle: string;
  threadAvatarUrl: string;
  threadAvatarInitial: string;
  myEmail: string;
  apiUrl: string;
  csrfToken: string;
  emailNameMap: Record<string, string>;
  emailAvatarMap: Record<string, MigrationAvatarEntry>;
  otherEmail: string;
  otherPublicKey: ChatPublicKeyJwk | null;
  groupMemberKeys: Record<string, ChatPublicKeyJwk | null>;
  settingsUrl: string;
  logoutApiUrl: string;
  showAppDownload: boolean;
  appDownloadUrl: string;
  currentUserDisplayName: string;
  currentUserAvatarUrl: string;
  currentUserAvatarInitial: string;
  noticeAdminChatUrl: string;
  uploadLimits: MigrationUploadLimits;
  currentUserCrypto: CurrentUserCryptoState | null;
}

export interface ReplyTargetMessage {
  id: string;
  from: string;
  text: string;
  imageUrl: string;
  imageExpired: boolean;
  videoUrl: string;
  videoExpired: boolean;
  audioUrl: string;
  audioExpired: boolean;
  voiceUrl: string;
  voiceExpired: boolean;
  pdfUrl: string;
  pdfExpired: boolean;
}

declare global {
  interface Window {
    AfteruMigrationConfig?: Partial<MigrationPageConfig & MigrationRuntimeConfig>;
    API_URL?: string;
    CSRF_TOKEN?: string;
    ChatCrypto?: {
      cryptoUnavailableMessage: () => string;
      decryptMessage: (row: unknown) => Promise<string>;
      ensureCurrentUserReady: () => Promise<void>;
      encryptMessageFor: (otherEmail: string, otherPublicJwk: ChatPublicKeyJwk, plaintext: string) => Promise<unknown>;
      encryptMessageForMany: (publicKeyMap: Record<string, ChatPublicKeyJwk>, plaintext: string) => Promise<unknown>;
      hasAllPeerPublicKeys: (publicKeyMap: Record<string, ChatPublicKeyJwk | null | undefined>) => boolean;
      hasPeerPublicKey: (publicKey: ChatPublicKeyJwk | null | undefined) => boolean;
      setStatus: (message: string, isError?: boolean) => void;
      supportsRequiredCrypto: () => boolean;
    };
    CURRENT_USER_CRYPTO?: CurrentUserCryptoState | null;
    MY_EMAIL?: string;
  }
}
