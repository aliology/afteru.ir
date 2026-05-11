import type { ChatPublicKeyJwk } from "./authTypes";
import type { RecentThreadItem } from "./chatTypes";
import type { ChatReactionSummaryItem, CurrentUserCryptoState, MessageVersion, ThreadType } from "./chatTypes";

export const migrationApiRoutes = {
  diagnostics: "/api/migration/diagnostics",
  health: "/api/migration/health",
  bootstrapChat: "/api/migration/bootstrap/chat",
  bootstrapRecent: "/api/migration/bootstrap/recent",
  accountAction: "/api/migration/account",
  authSession: "/api/migration/auth/session",
  authSubmit: "/api/migration/auth/submit",
  groupAvatar: "/api/migration/account/group-avatar",
  profileImage: "/api/migration/account/profile-image",
  notificationPushAck: "/api/migration/notification/push-ack",
  notificationPushPoll: "/api/migration/notification/push-poll",
  notificationPushPublicKey: "/api/migration/notification/push-public-key",
  notificationPushSubscribe: "/api/migration/notification/push-subscribe",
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
  uploadLimits: MigrationChatUploadLimits;
  currentUserCrypto: CurrentUserCryptoState | null;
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
