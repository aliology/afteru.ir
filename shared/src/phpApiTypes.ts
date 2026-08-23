import type { ChatPublicKeyJwk } from "./authTypes";
import type { CurrentUserCryptoState, MessageVersion, ThreadType } from "./chatTypes";
import type { MigrationSiteNotice } from "./migrationApiTypes";

export interface PhpChatReactionSummaryItem {
  emoji: string;
  count: number;
  reacted: boolean;
  users: string[];
}

export interface PhpRtcDescription {
  type: "offer" | "answer";
  sdp: string;
}

export interface PhpCurrentCall {
  session_id: string;
  initiator: string;
  recipient: string;
  status: string;
  media_mode: string;
  offer: PhpRtcDescription | null;
  answer: PhpRtcDescription | null;
  created_at: number;
  updated_at: number;
  answered_at: number;
  ended_at: number;
  ended_by: string;
  end_reason: string;
}

export interface PhpChatMessageRow {
  id: string;
  from: string;
  time: number;
  cursor_time?: number;
  version?: MessageVersion;
  text?: string;
  ciphertext?: string;
  iv?: string;
  keys?: Record<string, string>;
  can_delete?: boolean;
  can_edit?: boolean;
  seen_by_peer?: boolean;
  reply_to_id?: string;
  reactions?: PhpChatReactionSummaryItem[];
  own_reaction?: string;
  image_url?: string;
  image_download_url?: string;
  image_download_name?: string;
  image_expires_at?: number;
  image_mime?: string;
  image_expired?: boolean;
  video_url?: string;
  video_download_url?: string;
  video_download_name?: string;
  video_expires_at?: number;
  video_mime?: string;
  video_expired?: boolean;
  voice_url?: string;
  voice_mime?: string;
  voice_duration_ms?: number;
  voice_delete_after?: number;
  voice_needs_recipient_play_ack?: boolean;
  voice_expired?: boolean;
  pdf_url?: string;
  pdf_download_url?: string;
  pdf_download_name?: string;
  pdf_expires_at?: number;
  pdf_size?: number;
  pdf_expired?: boolean;
  audio_url?: string;
  audio_download_url?: string;
  audio_download_name?: string;
  audio_expires_at?: number;
  audio_size?: number;
  audio_mime?: string;
  audio_expired?: boolean;
}

export interface PhpChatSendResponse {
  ok: true;
  message: PhpChatMessageRow;
}

export interface PhpChatFetchEnvelope {
  ok: true;
  messages: PhpChatMessageRow[];
  has_older?: boolean;
  peer_last_read?: number;
  current_call?: PhpCurrentCall | null;
}

export type PhpChatFetchPayload = PhpChatMessageRow[] | PhpChatFetchEnvelope;

export interface NormalizedPhpChatFetchPayload {
  messages: PhpChatMessageRow[];
  hasOlder: boolean;
  peerLastRead: number | null;
  currentCall: PhpCurrentCall | null | undefined;
}

export interface PhpReadStateResponse {
  peer_last_read: number;
  current_call: PhpCurrentCall | null;
}

export interface NormalizedPhpReadStateResponse {
  peerLastRead: number;
  currentCall: PhpCurrentCall | null;
}

export interface PhpIncomingCallSummary {
  session_id: string;
  cid: string;
  chat_url: string;
  peer_email: string;
  peer_name: string;
  updated_at: number;
}

export interface PhpIncomingCallPollResponse {
  ok: boolean;
  unchanged: boolean;
  version: number;
  call: PhpIncomingCallSummary | null;
}

export interface PhpMessageNotificationThread {
  thread_id: string;
  type: ThreadType | "";
  label: string;
  url: string;
  avatar_url?: string;
  avatar_initial?: string;
  unread: number;
  updated_at: number;
  latest_unread_at: number;
  latest_reaction_at: number;
  has_unseen_reaction: boolean;
  notification_sender_label: string;
  notification_preview: string;
}

export interface PhpMessageNotificationsResponse {
  ok: boolean;
  unchanged: boolean;
  version: number;
  threads: PhpMessageNotificationThread[];
}

export interface PhpPreviewAvatarEntry {
  url: string;
  initial: string;
}

export type PhpPreviewPublicKeyMap = Record<string, ChatPublicKeyJwk | null>;

export interface PhpChatUploadLimits {
  image_max_bytes: number;
  image_max_label: string;
  enable_video_uploads: boolean;
  video_max_bytes: number;
  video_max_label: string;
  audio_max_bytes: number;
  audio_max_label: string;
  pdf_max_bytes: number;
  pdf_max_label: string;
  enable_voice_messages: boolean;
  voice_max_bytes: number;
  voice_max_duration_seconds: number;
  voice_recording_bits_per_second: number;
  call_audio_max_bytes: number;
  call_audio_max_duration_seconds: number;
  call_video_max_bytes: number;
  call_video_max_duration_seconds: number;
  media_retention_hours: number;
}

export interface PhpRecentPreviewBootstrapResponse {
  ok: boolean;
  page_title: string;
  recent_threads_api_url: string;
  current_user_email: string;
  csrf_token: string;
  settings_url: string;
  legacy_home_url: string;
  logout_api_url: string;
  current_user_name: string;
  current_user_avatar_url: string;
  current_user_avatar_initial: string;
  show_app_download: boolean;
  app_download_url: string;
  notice_admin_chat_url: string;
  site_notice: MigrationSiteNotice;
  poll_interval_ms: number;
}

export interface PhpChatPreviewBootstrapResponse {
  ok: boolean;
  page_title: string;
  chat_fetch_api_url: string;
  poll_interval_ms: number;
  thread_type: ThreadType | "";
  thread_title: string;
  thread_subtitle: string;
  thread_avatar_url: string;
  thread_avatar_initial: string;
  cid: string;
  gid: string;
  my_email: string;
  api_url: string;
  csrf_token: string;
  email_name_map: Record<string, string>;
  email_avatar_map: Record<string, PhpPreviewAvatarEntry>;
  other_email: string;
  other_public_key: ChatPublicKeyJwk | null;
  group_member_keys: PhpPreviewPublicKeyMap;
  upload_limits: PhpChatUploadLimits;
  site_notice: MigrationSiteNotice;
  current_user_crypto: CurrentUserCryptoState | null;
}
