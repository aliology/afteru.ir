import type { ChatPublicKeyJwk } from "./authTypes";
import type { RecentThreadItem } from "./chatTypes";
import type { ChatReactionSummaryItem, CurrentUserCryptoState, MessageVersion, ThreadType } from "./chatTypes";

export const migrationApiRoutes = {
  diagnostics: "/api/migration/diagnostics",
  health: "/api/migration/health",
  bootstrapChat: "/api/migration/bootstrap/chat",
  bootstrapRecent: "/api/migration/bootstrap/recent",
  accountAction: "/api/migration/account",
  siteNoticeAdminAvatar: "/api/migration/site-notice/admin-avatar",
  settingsBootstrap: "/api/migration/settings/bootstrap",
  settingsProfile: "/api/migration/settings/profile",
  settingsPassword: "/api/migration/settings/password",
  settingsDeleteAccount: "/api/migration/settings/delete-account",
  settingsSwitchAccount: "/api/migration/settings/switch-account",
  settingsFrontendMode: "/api/migration/settings/frontend-mode",
  settingsStorageMode: "/api/migration/settings/storage-mode",
  settingsCleanupOldMessages: "/api/migration/settings/cleanup-old-messages",
  settingsAdminDeleteUser: "/api/migration/settings/admin-delete-user",
  settingsUserDirectory: "/api/migration/settings/user-directory",
  settingsVideoUploadAllowlist: "/api/migration/settings/video-upload-allowlist",
  settingsVideoUploadAllowlistAction: "/api/migration/settings/video-upload-allowlist/action",
  settingsGlobalVideoUploads: "/api/migration/settings/global-video-uploads",
  authSession: "/api/migration/auth/session",
  authSubmit: "/api/migration/auth/submit",
  groupAvatar: "/api/migration/account/group-avatar",
  profileImage: "/api/migration/account/profile-image",
  notificationPushAck: "/api/migration/notification/push-ack",
  notificationPushPoll: "/api/migration/notification/push-poll",
  notificationPushPublicKey: "/api/migration/notification/push-public-key",
  notificationPushSubscribe: "/api/migration/notification/push-subscribe",
  notificationPushUnsubscribe: "/api/migration/notification/push-unsubscribe",
  notificationPushTest: "/api/migration/notification/push-test",
  recentIncomingCalls: "/api/migration/recent/incoming-calls",
  recentMessageNotifications: "/api/migration/recent/message-notifications",
  recentReadState: "/api/migration/recent/read-state",
  callAction: "/api/migration/call/action",
  callAudioFetch: "/api/migration/call/audio-fetch",
  callAudioStream: "/api/migration/call/audio-stream",
  callVideoFetch: "/api/migration/call/video-fetch",
  callVideoStream: "/api/migration/call/video-stream",
  chatClearForMe: "/api/migration/chat/clear-for-me",
  chatDeleteMessageForMe: "/api/migration/chat/delete-for-me",
  chatEditOwnMessage: "/api/migration/chat/edit-own-message",
  chatFetch: "/api/migration/chat/fetch",
  chatGroupAction: "/api/migration/chat/group-action",
  chatMarkVoicePlayed: "/api/migration/chat/mark-voice-played",
  chatMedia: "/api/migration/chat/media",
  chatReactMessage: "/api/migration/chat/react-message",
  chatSend: "/api/migration/chat/send",
  recentThreads: "/api/migration/recent-threads",
  recentHomeSearch: "/api/migration/home/search",
  recentHomeCreateGroup: "/api/migration/home/group",
  recentHomeLogout: "/api/migration/home/logout"
} as const;

export type MigrationApiRoutePath = (typeof migrationApiRoutes)[keyof typeof migrationApiRoutes];

export type MigrationQueryParamValue = string | number | null | undefined;
export type MigrationQueryParamsRecord = Record<string, MigrationQueryParamValue>;

export const migrationLegacyPhpActions = {
  bootstrapChat: "react_chat_preview_bootstrap",
  bootstrapRecent: "react_recent_preview_bootstrap",
  callAudioFetch: "call_audio_fetch",
  callVideoFetch: "call_video_fetch",
  chatFetch: "fetch",
  notificationPushPoll: "push_poll",
  notificationPushPublicKey: "push_public_key",
  recentIncomingCalls: "incoming_calls",
  recentMessageNotifications: "message_notifications",
  recentReadState: "read_state"
} as const;

export type MigrationLegacyPhpAction = (typeof migrationLegacyPhpActions)[keyof typeof migrationLegacyPhpActions];

export interface MigrationLegacyActionRouteDefinition<Route extends MigrationApiRoutePath = MigrationApiRoutePath> {
  route: Route;
  legacyAction: MigrationLegacyPhpAction;
}

export interface MigrationLegacyJsonGetRouteDefinition<Route extends MigrationApiRoutePath = MigrationApiRoutePath>
  extends MigrationLegacyActionRouteDefinition<Route> {}

export interface MigrationLegacyPassthroughGetRouteDefinition<Route extends MigrationApiRoutePath = MigrationApiRoutePath>
  extends MigrationLegacyActionRouteDefinition<Route> {}

export interface MigrationBootstrapChatQuery {
  cid?: string;
  gid?: string;
}

export interface MigrationRecentVersionedQuery {
  since?: string;
}

export interface MigrationRecentReadStateQuery {
  cid?: string;
}

export interface MigrationNotificationPushPollQuery {
  endpoint_hash?: string;
  _?: string;
}

export interface MigrationChatFetchQuery {
  cid?: string;
  gid?: string;
  last?: string;
  before?: string;
  limit?: string;
}

export interface MigrationCallMediaFetchQuery {
  cid?: string;
  session_id?: string;
  after_seq?: string;
}

export interface MigrationRecentHomeSearchBody {
  action: "react_home_search_user";
  csrf_token: string;
  search: string;
}

export interface MigrationRecentHomeCreateGroupBody {
  action: "react_home_create_group";
  csrf_token: string;
  group_name: string;
  group_members_json: string;
}

export interface MigrationRecentHomeLogoutBody {
  action: "react_logout";
  csrf_token: string;
}

export interface MigrationNotificationPushSubscribeBody {
  action: "push_subscribe";
  csrf_token: string;
  subscription: string;
}

export interface MigrationNotificationPushUnsubscribeBody {
  action: "push_unsubscribe";
  csrf_token: string;
  subscription: string;
}

export interface MigrationNotificationPushTestBody {
  action: "push_test_notification";
  csrf_token: string;
}

export function buildMigrationQueryParams(payload: MigrationQueryParamsRecord) {
  const searchParams = new URLSearchParams();

  Object.entries(payload).forEach(([key, value]) => {
    if (value === null || value === undefined) {
      return;
    }

    const normalizedValue = String(value).trim();
    if (normalizedValue !== "") {
      searchParams.set(key, normalizedValue);
    }
  });

  return searchParams;
}

export interface MigrationApiErrorResponse {
  ok: false;
  error: string;
}

export interface MigrationOkResponse {
  ok: true;
}

export interface MigrationAuthSessionResponse {
  ok: true;
  authenticated: boolean;
  csrfToken: string;
  email: string;
  redirectUrl: string;
}

export interface MigrationAuthSubmitBody {
  authMode: "login" | "register";
  csrfToken: string;
  email: string;
  password?: string;
  authHash?: string;
  name?: string;
  stayLoggedIn?: boolean;
}

export interface MigrationAuthSubmitResponse extends MigrationOkResponse {
  csrfToken: string;
  email: string;
  redirectUrl: string;
}

export interface MigrationSettingsBootstrapResponse extends MigrationOkResponse {
  csrfToken: string;
  email: string;
  name: string;
  displayName: string;
  avatarUrl: string;
  avatarInitial: string;
  hasPrivateKeyBox: boolean;
  hasAuthHash: boolean;
  currentUserCrypto: CurrentUserCryptoState | null;
  canManageVideoUploads: boolean;
  canManageStorage: boolean;
  canManageFrontendMode: boolean;
  canSwitchAccount: boolean;
  canViewUserDirectory: boolean;
  canViewWebsiteStats: boolean;
  websiteUserCount: number;
  displayWebsiteUserCount: number;
  currentUserStorageMode: string;
  currentUserStorageModeLabel: string;
  productionFrontendMode: "react" | "php";
  chatCleanupStatus: MigrationSettingsChatCleanupStatus | null;
  globalVideoUploadsEnabled: boolean;
  recentUrl: string;
  siteNotice: MigrationSiteNotice;
  switchTargetEmail: string;
}

export interface MigrationSettingsProfileBody {
  csrf_token: string;
  name: string;
}

export interface MigrationSettingsProfileResponse extends MigrationOkResponse {
  name: string;
  displayName: string;
  avatarUrl: string;
  avatarInitial: string;
}

export interface MigrationSettingsPasswordBody {
  csrf_token: string;
  current_password?: string;
  current_auth_hash?: string;
  new_password: string;
  confirm_password: string;
  private_key_box?: unknown;
}

export interface MigrationSettingsDeleteAccountBody {
  csrf_token: string;
  password?: string;
  auth_hash?: string;
  confirm: "yes" | string;
}

export interface MigrationSettingsDeleteAccountResponse extends MigrationOkResponse {
  completed: boolean;
  redirectUrl: string;
  remaining: number;
  remainingBreakdown: MigrationSettingsAccountDeleteRemaining;
}

export interface MigrationSettingsSwitchAccountBody {
  csrf_token: string;
}

export interface MigrationSettingsSwitchAccountResponse extends MigrationOkResponse {
  csrfToken: string;
  email: string;
  redirectUrl: string;
}

export interface MigrationSettingsVideoUploadAllowlistEntry {
  email: string;
  note: string;
}

export interface MigrationSettingsPagination {
  page: number;
  per_page: number;
  total: number;
  total_pages: number;
  query: string;
}

export interface MigrationSettingsVideoUploadAllowlistResponse extends MigrationOkResponse {
  entries: MigrationSettingsVideoUploadAllowlistEntry[];
  pagination: MigrationSettingsPagination;
}

export interface MigrationSettingsUserDirectoryItem {
  email: string;
  name: string;
  avatarUrl: string;
  avatarInitial: string;
}

export interface MigrationSettingsUserDirectoryResponse extends MigrationOkResponse {
  users: MigrationSettingsUserDirectoryItem[];
  pagination: MigrationSettingsPagination;
}

export interface MigrationSettingsAdminDeleteUserBody {
  csrf_token: string;
  target_email: string;
}

export interface MigrationSettingsAccountDeleteRemaining {
  directChats: number;
  groups: number;
  profile: number;
  sessions: number;
  sideFiles: number;
  userRecord: number;
}

export interface MigrationSettingsAdminDeleteUserResponse extends MigrationOkResponse {
  completed: boolean;
  remaining: number;
  remainingBreakdown: MigrationSettingsAccountDeleteRemaining;
}

export interface MigrationSettingsGlobalVideoUploadsBody {
  csrf_token: string;
  enabled: boolean;
}

export interface MigrationSettingsGlobalVideoUploadsResponse extends MigrationOkResponse {
  enabled: boolean;
}

export interface MigrationSettingsStorageModeBody {
  csrf_token: string;
  user_storage_mode: "json" | "db" | "hybrid" | string;
}

export interface MigrationSettingsStorageModeResponse extends MigrationOkResponse {
  mode: string;
  label: string;
}

export interface MigrationSettingsFrontendModeBody {
  csrf_token: string;
  frontend_mode: "react" | "php" | string;
}

export interface MigrationSettingsFrontendModeResponse extends MigrationOkResponse {
  mode: "react" | "php";
  redirectUrl: string;
}

export interface MigrationSettingsChatCleanupSummary {
  trigger?: string;
  messages_removed: number;
  threads_changed: number;
  threads_deleted: number;
  processed_files: number;
  total_files: number;
  remaining_files: number;
  cutoff: number;
  run_at?: number;
}

export interface MigrationSettingsChatCleanupStatus {
  is_running: boolean;
  completed: boolean;
  trigger: string;
  cutoff: number;
  processed_files: number;
  total_files: number;
  remaining_files: number;
  messages_removed: number;
  threads_changed: number;
  threads_deleted: number;
  last_run: number;
  last_summary: Partial<MigrationSettingsChatCleanupSummary>;
}

export interface MigrationSettingsCleanupOldMessagesBody {
  csrf_token: string;
}

export interface MigrationSettingsCleanupOldMessagesResponse extends MigrationOkResponse {
  result: MigrationSettingsChatCleanupSummary & {
    ran: boolean;
    completed: boolean;
    skip_reason?: string;
    processed_this_batch?: number;
  };
  status: MigrationSettingsChatCleanupStatus;
}

export interface MigrationSettingsVideoUploadAllowlistActionBody {
  csrf_token: string;
  action: "add" | "remove" | "update_note";
  email: string;
  note?: string;
}

export interface MigrationHomeChatLinkResponse extends MigrationOkResponse {
  chatUrl: string;
}

export interface MigrationHomeRedirectResponse extends MigrationOkResponse {
  redirectUrl: string;
}

export interface MigrationIncomingCallSummary {
  sessionId: string;
  cid: string;
  chatUrl: string;
  peerEmail: string;
  peerName: string;
  updatedAt: number;
}

export interface MigrationIncomingCallPollResponse {
  ok: boolean;
  unchanged: boolean;
  version: number;
  call: MigrationIncomingCallSummary | null;
}

export interface MigrationChatMessageRow {
  id: string;
  from: string;
  time: number;
  cursorTime?: number;
  version?: MessageVersion;
  text?: string;
  ciphertext?: string;
  iv?: string;
  keys?: Record<string, string>;
  canDelete?: boolean;
  canEdit?: boolean;
  seenByPeer?: boolean;
  replyToId?: string;
  reactions?: ChatReactionSummaryItem[];
  ownReaction?: string;
  imageUrl?: string;
  imageDownloadUrl?: string;
  imageDownloadName?: string;
  imageExpiresAt?: number;
  imageMime?: string;
  imageExpired?: boolean;
  videoUrl?: string;
  videoDownloadUrl?: string;
  videoDownloadName?: string;
  videoExpiresAt?: number;
  videoMime?: string;
  videoExpired?: boolean;
  voiceUrl?: string;
  voiceMime?: string;
  voiceDurationMs?: number;
  voiceDeleteAfter?: number;
  voiceNeedsRecipientPlayAck?: boolean;
  voiceExpired?: boolean;
  pdfUrl?: string;
  pdfDownloadUrl?: string;
  pdfDownloadName?: string;
  pdfExpiresAt?: number;
  pdfSize?: number;
  pdfExpired?: boolean;
  audioUrl?: string;
  audioDownloadUrl?: string;
  audioDownloadName?: string;
  audioExpiresAt?: number;
  audioSize?: number;
  audioMime?: string;
  audioExpired?: boolean;
}

export interface MigrationChatMessageMutationResponse extends MigrationOkResponse {
  message: MigrationChatMessageRow;
}

export interface MigrationVoicePlayedResponse extends MigrationOkResponse {
  deleteAfter: number;
}

export interface MigrationRtcDescription {
  type: "offer" | "answer";
  sdp: string;
}

export interface MigrationCurrentCall {
  sessionId: string;
  initiator: string;
  recipient: string;
  status: string;
  mediaMode: string;
  offer: MigrationRtcDescription | null;
  answer: MigrationRtcDescription | null;
  createdAt: number;
  updatedAt: number;
  answeredAt: number;
  endedAt: number;
  endedBy: string;
  endReason: string;
}

export interface MigrationCallActionResponse extends MigrationOkResponse {
  call: MigrationCurrentCall | null;
}

export interface MigrationMessageNotificationsResponse {
  ok: boolean;
  unchanged: boolean;
  version: number;
  threads: RecentThreadItem[];
}

export type MigrationNotificationPushEventType = "message" | "call" | "test" | string;

export interface MigrationNotificationPushEvent {
  id: string;
  type: MigrationNotificationPushEventType;
  title: string;
  body: string;
  url: string;
  tag: string;
}

export interface MigrationNotificationPushPayload {
  type: "afteru-push";
  events: MigrationNotificationPushEvent[];
}

export interface MigrationNotificationPushPollResponse {
  ok: true;
  events: MigrationNotificationPushEvent[];
}

export interface MigrationNotificationPushPublicKeyResponse {
  ok: true;
  publicKey: string;
}

export interface MigrationRecentThreadsResponse {
  ok: boolean;
  unchanged: boolean;
  version: number;
  threads: RecentThreadItem[];
  hasMore: boolean;
  limit: number;
  offset: number;
  total: number;
}

export interface MigrationRecentReadStateResponse {
  peerLastRead: number;
  currentCall: MigrationCurrentCall | null;
}

export interface MigrationChatFetchResponse {
  messages: MigrationChatMessageRow[];
  hasOlder: boolean;
  peerLastRead: number | null;
  currentCall: MigrationCurrentCall | null | undefined;
}

export interface MigrationPreviewAvatarEntry {
  url: string;
  initial: string;
}

export interface MigrationGroupMemberItem {
  avatarInitial: string;
  avatarUrl: string;
  chatUrl: string;
  email: string;
  isAdmin: boolean;
  isSelf: boolean;
  label: string;
}

export interface MigrationSiteNotice {
  adminAvatarUrl: string;
  adminChatUrl: string;
  appDownloadUrl: string;
  items: string[];
  latestAppUpdateAt: number;
  primaryText: string;
  showDownload: boolean;
  telegramUrl: string;
  updatedAt: number;
}

export interface MigrationChatUploadLimits {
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

export interface MigrationRecentBootstrapResponse {
  ok: boolean;
  pageTitle: string;
  recentThreadsApiUrl: string;
  currentUserEmail: string;
  csrfToken: string;
  settingsUrl: string;
  legacyHomeUrl: string;
  logoutApiUrl: string;
  currentUserName: string;
  currentUserAvatarUrl: string;
  currentUserAvatarInitial: string;
  showAppDownload: boolean;
  appDownloadUrl: string;
  noticeAdminChatUrl: string;
  siteNotice: MigrationSiteNotice;
  pollIntervalMs: number;
}

export interface MigrationChatBootstrapResponse {
  ok: boolean;
  pageTitle: string;
  chatFetchApiUrl: string;
  pollIntervalMs: number;
  threadType: ThreadType | "";
  threadTitle: string;
  threadSubtitle: string;
  threadAvatarUrl: string;
  threadAvatarInitial: string;
  cid: string;
  gid: string;
  myEmail: string;
  apiUrl: string;
  csrfToken: string;
  emailNameMap: Record<string, string>;
  emailAvatarMap: Record<string, MigrationPreviewAvatarEntry>;
  otherEmail: string;
  otherPublicKey: ChatPublicKeyJwk | null;
  groupMemberKeys: Record<string, ChatPublicKeyJwk | null>;
  groupMembers: MigrationGroupMemberItem[];
  groupMemberCount: number;
  canManageGroup: boolean;
  uploadLimits: MigrationChatUploadLimits;
  siteNotice: MigrationSiteNotice;
  currentUserCrypto: CurrentUserCryptoState | null;
}

export interface MigrationChatGroupActionBody {
  action: "rename_group" | "update_group_avatar" | "add_group_members" | "remove_group_member" | "leave_group" | "delete_group" | string;
  csrf_token: string;
  gid: string;
  group_name?: string;
  group_members?: string | string[];
  member_email?: string;
}

export interface MigrationChatGroupActionResponse extends MigrationOkResponse {
  redirectUrl: string;
}

export interface MigrationCallMediaChunk {
  id: string;
  seq: number;
  from: string;
  mime: string;
  durationMs: number;
  streamUrl: string;
}

export interface MigrationCallMediaChunksResponse {
  chunks: MigrationCallMediaChunk[];
}
