import type {
  MigrationChatMessageRow,
  ChatPublicKeyJwk,
  CurrentUserCryptoState,
  MigrationGroupMemberItem,
  MigrationSiteNotice,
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
  groupMembers: MigrationGroupMemberItem[];
  groupMemberCount: number;
  canManageGroup: boolean;
  settingsUrl: string;
  logoutApiUrl: string;
  showAppDownload: boolean;
  appDownloadUrl: string;
  currentUserDisplayName: string;
  currentUserAvatarUrl: string;
  currentUserAvatarInitial: string;
  noticeAdminChatUrl: string;
  siteNotice: MigrationSiteNotice | null;
  uploadLimits: MigrationUploadLimits;
  currentUserCrypto: CurrentUserCryptoState | null;
}

export interface MigrationTransportContext {
  apiUrl: string;
  backendApiUrl: string;
  backendKind: MigrationBackendKind;
}

export interface MigrationRecentTransportContext extends MigrationTransportContext {
  logoutApiUrl: string;
  recentThreadsApiUrl: string;
}

export interface MigrationChatTransportContext extends MigrationTransportContext {
  chatFetchApiUrl: string;
  cid: string;
  gid: string;
}

export interface MigrationCallTransportContext extends MigrationTransportContext {
  cid: string;
}

export interface MigrationNotificationTransportContext extends MigrationTransportContext {
  csrfToken: string;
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

export interface MigrationBrowserRuntime {
  absoluteApiUrl: string;
  csrfToken: string;
  currentUserCrypto: CurrentUserCryptoState | null;
  myEmail: string;
  notificationTransport: {
    pushAckUrl: string;
    pushPollUrl: string;
    pushPublicKeyUrl: string;
    pushSubscribeUrl: string;
    pushTestUrl: string;
  };
}

export interface MigrationLegacyPreviewGlobals {
  apiUrl: string;
  csrfToken: string;
  currentUserCrypto: CurrentUserCryptoState | null;
  myEmail: string;
}

export interface MigrationLegacyPreviewTransport {
  accountApiUrl: string;
  callActionUrl: string;
  pushAckUrl: string;
  pushPollUrl: string;
  pushPublicKeyUrl: string;
  pushSubscribeUrl: string;
  pushTestUrl: string;
  recentIncomingCallsUrl: string;
  recentMessageNotificationsUrl: string;
}

export interface MigrationLegacyPreviewRuntime extends MigrationLegacyPreviewGlobals {
  transport: MigrationLegacyPreviewTransport;
}

export interface MigrationServiceWorkerPollConfig {
  messageNotificationsUrl: string;
  pushAckUrl: string;
  pushPollUrl: string;
}

export interface MigrationThreadAttentionSnapshotItem {
  hasUnseenReaction: boolean;
  latestReactionAt: number;
  latestUnreadAt: number;
  notificationPreview: string;
  notificationSenderLabel: string;
  threadId: string;
  threadType: ThreadType;
  unread: number;
  url: string;
}

export interface MigrationServiceWorkerRecentThreadNotification {
  hasUnseenReaction: boolean;
  latestReactionAt: number;
  latestUnreadAt: number;
  notificationPreview: string;
  notificationSenderLabel: string;
  threadId: string;
  threadType: ThreadType;
  unread: number;
  url: string;
  label: string;
}

export interface MigrationServiceWorkerPollStartMessage {
  type: "notification-poll-start";
  pollConfig: MigrationServiceWorkerPollConfig;
  snapshot: Record<string, MigrationThreadAttentionSnapshotItem>;
  version: number;
}

export interface MigrationServiceWorkerPollStopMessage {
  type: "notification-poll-stop";
}

export interface MigrationServiceWorkerNavigateMessage {
  type: "site-notification-navigate";
  url: string;
}

export type MigrationServiceWorkerMessage =
  | MigrationServiceWorkerPollStartMessage
  | MigrationServiceWorkerPollStopMessage;

export interface MigrationPreviewChatCryptoRuntime {
  cryptoUnavailableMessage: () => string;
  decryptMessage: (row: MigrationChatMessageRow) => Promise<string>;
  deriveAccountAuthHash?: (password: string, email: string) => Promise<string>;
  ensureCurrentUserReady: () => Promise<void>;
  encryptMessageFor: (otherEmail: string, otherPublicJwk: ChatPublicKeyJwk, plaintext: string) => Promise<unknown>;
  encryptMessageForMany: (publicKeyMap: Record<string, ChatPublicKeyJwk>, plaintext: string) => Promise<unknown>;
  hasAllPeerPublicKeys: (publicKeyMap: Record<string, ChatPublicKeyJwk | null | undefined>) => boolean;
  hasPeerPublicKey: (publicKey: ChatPublicKeyJwk | null | undefined) => boolean;
  preparePrivateKeyBoxForPassword?: (newPassword: string, currentPassword?: string) => Promise<unknown>;
  savePendingPassword?: (email: string, password: string) => void;
  savePrivateKeyBoxLocally?: (email: string, privateKeyBox: unknown) => void;
  setStatus: (message: string, isError?: boolean) => void;
  supportsRequiredCrypto: () => boolean;
}

declare global {
  interface Window {
    AfteruAndroid?: {
      configureBackgroundNotifications?: (apiUrl: string, enabled: boolean) => void;
      notificationPermission?: () => string;
      openNotificationSettings?: () => void;
      requestNotificationPermission?: () => void;
      showNotification?: (title: string, body: string, url: string, tag: string) => boolean;
      updateBackgroundNotificationSnapshot?: (snapshotJson: string) => void;
    };
    AfteruMigrationConfig?: Partial<MigrationPageConfig & MigrationRuntimeConfig>;
    AfteruLegacyPreviewRuntime?: MigrationLegacyPreviewRuntime;
    AfteruMigrationRuntime?: MigrationBrowserRuntime;
    API_URL?: string;
    CHAT_CRYPTO_AUTO_INIT?: boolean;
    CSRF_TOKEN?: string;
    ChatCrypto?: MigrationPreviewChatCryptoRuntime;
    CURRENT_USER_CRYPTO?: CurrentUserCryptoState | null;
    MY_EMAIL?: string;
    SiteNotifications?: {
      disableNotifications?: (config: MigrationNotificationTransportContext) => Promise<boolean>;
      enableNotifications?: (config: MigrationNotificationTransportContext) => Promise<boolean>;
      ensurePushSubscription?: (
        config: MigrationNotificationTransportContext
      ) => Promise<boolean>;
      ensureServiceWorkerRegistration?: () => Promise<ServiceWorkerRegistration | null>;
      isSupported?: () => boolean;
      notificationsEnabled?: () => boolean;
      openPermissionSettings?: () => boolean;
      permission: () => string;
      requestPermission?: () => Promise<string>;
      sendTestPush?: (
        config: MigrationNotificationTransportContext
      ) => Promise<boolean>;
      showNotification: (
        title: string,
        options?: {
          body?: string;
          icon?: string;
          tag?: string;
          url?: string;
        }
      ) => Promise<boolean>;
      supportsRemotePush?: () => boolean;
    };
    SiteTabAttention?: {
      markThreadRead: (threadId: string) => boolean;
      refreshNow: () => void;
    };
    refreshRecentChatsNow?: () => void;
  }
}
