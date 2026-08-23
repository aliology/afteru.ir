import type {
  MigrationChatFetchResponse,
  MigrationChatMessageRow,
  MigrationIncomingCallPollResponse,
  MigrationIncomingCallSummary,
  MigrationMessageNotificationsResponse,
  MigrationCurrentCall,
  MigrationRecentReadStateResponse,
  MigrationRtcDescription,
  MigrationCallMediaChunk,
  MigrationCallMediaChunksResponse,
  MigrationChatBootstrapResponse,
  MigrationChatUploadLimits,
  MigrationRecentBootstrapResponse,
  MigrationSiteNotice
} from "./migrationApiTypes";
import type {
  NormalizedPhpChatFetchPayload,
  NormalizedPhpReadStateResponse,
  PhpChatPreviewBootstrapResponse,
  PhpChatUploadLimits,
  PhpChatFetchPayload,
  PhpChatMessageRow,
  PhpChatReactionSummaryItem,
  PhpCurrentCall,
  PhpIncomingCallSummary,
  PhpIncomingCallPollResponse,
  PhpMessageNotificationThread,
  PhpMessageNotificationsResponse,
  PhpPreviewAvatarEntry,
  PhpRecentPreviewBootstrapResponse,
  PhpReadStateResponse,
  PhpRtcDescription
} from "./phpApiTypes";
import type { ChatPublicKeyJwk } from "./authTypes";
import type { CurrentUserCryptoState, RecentThreadItem } from "./chatTypes";

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function emptyMigrationSiteNotice(adminChatUrl = "", appDownloadUrl = "", showDownload = false): MigrationSiteNotice {
  return {
    adminAvatarUrl: "",
    adminChatUrl,
    appDownloadUrl,
    items: [],
    latestAppUpdateAt: 0,
    primaryText: "",
    showDownload,
    telegramUrl: "https://t.me/afteruapp",
    updatedAt: 0
  };
}

function normalizeMigrationSiteNotice(
  value: unknown,
  fallback = emptyMigrationSiteNotice()
): MigrationSiteNotice {
  if (!isRecord(value)) {
    return fallback;
  }

  return {
    adminAvatarUrl: normalizeString(value.adminAvatarUrl),
    adminChatUrl: normalizeString(value.adminChatUrl) || fallback.adminChatUrl,
    appDownloadUrl: normalizeString(value.appDownloadUrl) || fallback.appDownloadUrl,
    items: Array.isArray(value.items) ? value.items.map(normalizeString).filter(Boolean) : [],
    latestAppUpdateAt: Math.max(0, normalizeNumber(value.latestAppUpdateAt)),
    primaryText: normalizeString(value.primaryText),
    showDownload: typeof value.showDownload === "boolean" ? value.showDownload : fallback.showDownload,
    telegramUrl: normalizeString(value.telegramUrl) || "https://t.me/afteruapp",
    updatedAt: Math.max(0, normalizeNumber(value.updatedAt))
  };
}

function normalizeString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function normalizeNumber(value: unknown): number {
  return Number.isFinite(Number(value)) ? Number(value) : 0;
}

function normalizeBoolean(value: unknown): boolean {
  return !!value;
}

function normalizeWrappedKeys(value: unknown): Record<string, string> | undefined {
  if (!isRecord(value)) {
    return undefined;
  }

  const normalizedKeys = Object.entries(value).reduce<Record<string, string>>((nextKeys, [email, wrappedKey]) => {
    if (typeof wrappedKey === "string" && wrappedKey) {
      nextKeys[email] = wrappedKey;
    }
    return nextKeys;
  }, {});

  return Object.keys(normalizedKeys).length > 0 ? normalizedKeys : undefined;
}

function normalizeStringMap(value: unknown): Record<string, string> {
  if (!isRecord(value)) {
    return {};
  }

  return Object.entries(value).reduce<Record<string, string>>((nextEntries, [key, entryValue]) => {
    const normalizedValue = normalizeString(entryValue);
    if (normalizedValue) {
      nextEntries[key] = normalizedValue;
    }
    return nextEntries;
  }, {});
}

function normalizePreviewAvatarEntry(value: unknown): PhpPreviewAvatarEntry | null {
  if (!isRecord(value)) {
    return null;
  }

  return {
    url: normalizeString(value.url),
    initial: normalizeString(value.initial) || "؟"
  };
}

function normalizePreviewAvatarMap(value: unknown): Record<string, PhpPreviewAvatarEntry> {
  if (!isRecord(value)) {
    return {};
  }

  return Object.entries(value).reduce<Record<string, PhpPreviewAvatarEntry>>((nextEntries, [key, entryValue]) => {
    const normalizedEntry = normalizePreviewAvatarEntry(entryValue);
    if (normalizedEntry !== null) {
      nextEntries[key] = normalizedEntry;
    }
    return nextEntries;
  }, {});
}

function normalizePublicKeyJwk(value: unknown): ChatPublicKeyJwk | null {
  if (!isRecord(value)) {
    return null;
  }

  const kty = normalizeString(value.kty);
  const n = normalizeString(value.n);
  const e = normalizeString(value.e);
  if (kty !== "RSA" || !n || !e) {
    return null;
  }

  return {
    kty: "RSA",
    n,
    e,
    alg: normalizeString(value.alg) || undefined,
    ext: Object.prototype.hasOwnProperty.call(value, "ext") ? normalizeBoolean(value.ext) : undefined,
    key_ops: Array.isArray(value.key_ops)
      ? value.key_ops.map(normalizeString).filter((entry) => entry !== "")
      : undefined
  };
}

function normalizePreviewPublicKeyMap(value: unknown): Record<string, ChatPublicKeyJwk | null> {
  if (!isRecord(value)) {
    return {};
  }

  return Object.entries(value).reduce<Record<string, ChatPublicKeyJwk | null>>((nextEntries, [key, entryValue]) => {
    nextEntries[key] = normalizePublicKeyJwk(entryValue);
    return nextEntries;
  }, {});
}

function normalizePhpChatUploadLimits(value: unknown): PhpChatUploadLimits {
  if (!isRecord(value)) {
    return {
      image_max_bytes: 0,
      image_max_label: "",
      enable_video_uploads: false,
      video_max_bytes: 0,
      video_max_label: "",
      audio_max_bytes: 0,
      audio_max_label: "",
      pdf_max_bytes: 0,
      pdf_max_label: "",
      enable_voice_messages: false,
      voice_max_bytes: 0,
      voice_max_duration_seconds: 90,
      voice_recording_bits_per_second: 24000,
      call_audio_max_bytes: 0,
      call_audio_max_duration_seconds: 20,
      call_video_max_bytes: 0,
      call_video_max_duration_seconds: 4,
      media_retention_hours: 24
    };
  }

  return {
    image_max_bytes: Math.max(0, normalizeNumber(value.image_max_bytes)),
    image_max_label: normalizeString(value.image_max_label),
    enable_video_uploads: normalizeBoolean(value.enable_video_uploads),
    video_max_bytes: Math.max(0, normalizeNumber(value.video_max_bytes)),
    video_max_label: normalizeString(value.video_max_label),
    audio_max_bytes: Math.max(0, normalizeNumber(value.audio_max_bytes)),
    audio_max_label: normalizeString(value.audio_max_label),
    pdf_max_bytes: Math.max(0, normalizeNumber(value.pdf_max_bytes)),
    pdf_max_label: normalizeString(value.pdf_max_label),
    enable_voice_messages: normalizeBoolean(value.enable_voice_messages),
    voice_max_bytes: Math.max(0, normalizeNumber(value.voice_max_bytes)),
    voice_max_duration_seconds: Math.max(1, normalizeNumber(value.voice_max_duration_seconds) || 90),
    voice_recording_bits_per_second: Math.max(1, normalizeNumber(value.voice_recording_bits_per_second) || 24000),
    call_audio_max_bytes: Math.max(0, normalizeNumber(value.call_audio_max_bytes)),
    call_audio_max_duration_seconds: Math.max(1, normalizeNumber(value.call_audio_max_duration_seconds) || 20),
    call_video_max_bytes: Math.max(0, normalizeNumber(value.call_video_max_bytes)),
    call_video_max_duration_seconds: Math.max(1, normalizeNumber(value.call_video_max_duration_seconds) || 4),
    media_retention_hours: Math.max(1, normalizeNumber(value.media_retention_hours) || 24)
  };
}

function normalizeCurrentUserCryptoState(value: unknown): CurrentUserCryptoState | null {
  if (!isRecord(value)) {
    return null;
  }

  return {
    email: normalizeString(value.email),
    cryptoVersion: normalizeString(value.cryptoVersion) || null,
    publicKey: isRecord(value.publicKey) ? (value.publicKey as unknown as CurrentUserCryptoState["publicKey"]) : null,
    privateKeyBox: isRecord(value.privateKeyBox)
      ? (value.privateKeyBox as unknown as CurrentUserCryptoState["privateKeyBox"])
      : null
  };
}

function mapPhpChatUploadLimitsToMigrationChatUploadLimits(value: PhpChatUploadLimits): MigrationChatUploadLimits {
  return {
    imageMaxBytes: value.image_max_bytes,
    imageMaxLabel: value.image_max_label,
    enableVideoUploads: value.enable_video_uploads,
    videoMaxBytes: value.video_max_bytes,
    videoMaxLabel: value.video_max_label,
    audioMaxBytes: value.audio_max_bytes,
    audioMaxLabel: value.audio_max_label,
    pdfMaxBytes: value.pdf_max_bytes,
    pdfMaxLabel: value.pdf_max_label,
    enableVoiceMessages: value.enable_voice_messages,
    voiceMaxBytes: value.voice_max_bytes,
    voiceMaxDurationSeconds: value.voice_max_duration_seconds,
    voiceRecordingBitsPerSecond: value.voice_recording_bits_per_second,
    callAudioMaxBytes: value.call_audio_max_bytes,
    callAudioMaxDurationSeconds: value.call_audio_max_duration_seconds,
    callVideoMaxBytes: value.call_video_max_bytes,
    callVideoMaxDurationSeconds: value.call_video_max_duration_seconds,
    mediaRetentionHours: value.media_retention_hours
  };
}

export function normalizePhpRtcDescription(value: unknown): PhpRtcDescription | null {
  if (!isRecord(value)) {
    return null;
  }

  const type = normalizeString(value.type);
  if (type !== "offer" && type !== "answer") {
    return null;
  }

  const sdp = normalizeString(value.sdp);
  if (!sdp) {
    return null;
  }

  return {
    type,
    sdp
  };
}

export function mapPhpRtcDescriptionToMigrationRtcDescription(
  value: PhpRtcDescription | null
): MigrationRtcDescription | null {
  if (!value) {
    return null;
  }

  return {
    type: value.type,
    sdp: value.sdp
  };
}

export function normalizePhpCurrentCall(value: unknown): PhpCurrentCall | null {
  if (!isRecord(value)) {
    return null;
  }

  const sessionId = normalizeString(value.session_id);
  const status = normalizeString(value.status);
  if (!sessionId || !status) {
    return null;
  }

  return {
    session_id: sessionId,
    initiator: normalizeString(value.initiator),
    recipient: normalizeString(value.recipient),
    status,
    media_mode: normalizeString(value.media_mode) || "voice_relay",
    offer: normalizePhpRtcDescription(value.offer),
    answer: normalizePhpRtcDescription(value.answer),
    created_at: normalizeNumber(value.created_at),
    updated_at: normalizeNumber(value.updated_at),
    answered_at: normalizeNumber(value.answered_at),
    ended_at: normalizeNumber(value.ended_at),
    ended_by: normalizeString(value.ended_by),
    end_reason: normalizeString(value.end_reason)
  };
}

export function mapPhpCurrentCallToMigrationCurrentCall(value: PhpCurrentCall | null): MigrationCurrentCall | null {
  if (!value) {
    return null;
  }

  return {
    sessionId: value.session_id,
    initiator: value.initiator,
    recipient: value.recipient,
    status: value.status,
    mediaMode: value.media_mode,
    offer: mapPhpRtcDescriptionToMigrationRtcDescription(value.offer),
    answer: mapPhpRtcDescriptionToMigrationRtcDescription(value.answer),
    createdAt: value.created_at,
    updatedAt: value.updated_at,
    answeredAt: value.answered_at,
    endedAt: value.ended_at,
    endedBy: value.ended_by,
    endReason: value.end_reason
  };
}

export function normalizePhpReactionSummaryItems(value: unknown): PhpChatReactionSummaryItem[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .filter(isRecord)
    .map((item) => ({
      emoji: normalizeString(item.emoji),
      count: normalizeNumber(item.count),
      reacted: normalizeBoolean(item.reacted),
      users: Array.isArray(item.users)
        ? item.users.map(normalizeString).filter((entry) => entry !== "")
        : []
    }))
    .filter((item) => item.emoji !== "");
}

export function normalizePhpChatMessageRow(value: unknown): PhpChatMessageRow {
  if (!isRecord(value)) {
    return {
      id: "",
      from: "",
      time: 0
    };
  }

  return {
    id: normalizeString(value.id),
    from: normalizeString(value.from),
    time: normalizeNumber(value.time),
    cursor_time: normalizeNumber(value.cursor_time) || undefined,
    version: value.version === "server-v1" || value.version === "e2ee-v1" ? value.version : undefined,
    text: normalizeString(value.text) || undefined,
    ciphertext: normalizeString(value.ciphertext) || undefined,
    iv: normalizeString(value.iv) || undefined,
    keys: normalizeWrappedKeys(value.keys),
    can_delete: normalizeBoolean(value.can_delete),
    can_edit: normalizeBoolean(value.can_edit),
    seen_by_peer: normalizeBoolean(value.seen_by_peer),
    reply_to_id: normalizeString(value.reply_to_id) || undefined,
    reactions: normalizePhpReactionSummaryItems(value.reactions),
    own_reaction: normalizeString(value.own_reaction) || undefined,
    image_url: normalizeString(value.image_url) || undefined,
    image_download_url: normalizeString(value.image_download_url) || undefined,
    image_download_name: normalizeString(value.image_download_name) || undefined,
    image_expires_at: normalizeNumber(value.image_expires_at) || undefined,
    image_mime: normalizeString(value.image_mime) || undefined,
    image_expired: normalizeBoolean(value.image_expired),
    video_url: normalizeString(value.video_url) || undefined,
    video_download_url: normalizeString(value.video_download_url) || undefined,
    video_download_name: normalizeString(value.video_download_name) || undefined,
    video_expires_at: normalizeNumber(value.video_expires_at) || undefined,
    video_mime: normalizeString(value.video_mime) || undefined,
    video_expired: normalizeBoolean(value.video_expired),
    voice_url: normalizeString(value.voice_url) || undefined,
    voice_mime: normalizeString(value.voice_mime) || undefined,
    voice_duration_ms: normalizeNumber(value.voice_duration_ms) || undefined,
    voice_delete_after: normalizeNumber(value.voice_delete_after) || undefined,
    voice_needs_recipient_play_ack: normalizeBoolean(value.voice_needs_recipient_play_ack),
    voice_expired: normalizeBoolean(value.voice_expired),
    pdf_url: normalizeString(value.pdf_url) || undefined,
    pdf_download_url: normalizeString(value.pdf_download_url) || undefined,
    pdf_download_name: normalizeString(value.pdf_download_name) || undefined,
    pdf_expires_at: normalizeNumber(value.pdf_expires_at) || undefined,
    pdf_size: normalizeNumber(value.pdf_size) || undefined,
    pdf_expired: normalizeBoolean(value.pdf_expired),
    audio_url: normalizeString(value.audio_url) || undefined,
    audio_download_url: normalizeString(value.audio_download_url) || undefined,
    audio_download_name: normalizeString(value.audio_download_name) || undefined,
    audio_expires_at: normalizeNumber(value.audio_expires_at) || undefined,
    audio_size: normalizeNumber(value.audio_size) || undefined,
    audio_mime: normalizeString(value.audio_mime) || undefined,
    audio_expired: normalizeBoolean(value.audio_expired)
  };
}

export function mapPhpChatMessageRowToMigrationChatMessageRow(row: PhpChatMessageRow): MigrationChatMessageRow {
  return {
    id: row.id,
    from: row.from,
    time: row.time,
    cursorTime: row.cursor_time,
    version: row.version,
    text: row.text,
    ciphertext: row.ciphertext,
    iv: row.iv,
    keys: row.keys,
    canDelete: row.can_delete,
    canEdit: row.can_edit,
    seenByPeer: row.seen_by_peer,
    replyToId: row.reply_to_id,
    reactions: row.reactions,
    ownReaction: row.own_reaction,
    imageUrl: row.image_url,
    imageDownloadUrl: row.image_download_url,
    imageDownloadName: row.image_download_name,
    imageExpiresAt: row.image_expires_at,
    imageMime: row.image_mime,
    imageExpired: row.image_expired,
    videoUrl: row.video_url,
    videoDownloadUrl: row.video_download_url,
    videoDownloadName: row.video_download_name,
    videoExpiresAt: row.video_expires_at,
    videoMime: row.video_mime,
    videoExpired: row.video_expired,
    voiceUrl: row.voice_url,
    voiceMime: row.voice_mime,
    voiceDurationMs: row.voice_duration_ms,
    voiceDeleteAfter: row.voice_delete_after,
    voiceNeedsRecipientPlayAck: row.voice_needs_recipient_play_ack,
    voiceExpired: row.voice_expired,
    pdfUrl: row.pdf_url,
    pdfDownloadUrl: row.pdf_download_url,
    pdfDownloadName: row.pdf_download_name,
    pdfExpiresAt: row.pdf_expires_at,
    pdfSize: row.pdf_size,
    pdfExpired: row.pdf_expired,
    audioUrl: row.audio_url,
    audioDownloadUrl: row.audio_download_url,
    audioDownloadName: row.audio_download_name,
    audioExpiresAt: row.audio_expires_at,
    audioSize: row.audio_size,
    audioMime: row.audio_mime,
    audioExpired: row.audio_expired
  };
}

export function normalizePhpChatFetchPayload(payload: unknown): NormalizedPhpChatFetchPayload {
  if (Array.isArray(payload)) {
    return {
      messages: payload.map(normalizePhpChatMessageRow),
      hasOlder: false,
      peerLastRead: null,
      currentCall: undefined
    };
  }

  if (!isRecord(payload)) {
    return {
      messages: [],
      hasOlder: false,
      peerLastRead: null,
      currentCall: undefined
    };
  }

  return {
    messages: Array.isArray(payload.messages) ? payload.messages.map(normalizePhpChatMessageRow) : [],
    hasOlder: normalizeBoolean(payload.has_older),
    peerLastRead: Object.prototype.hasOwnProperty.call(payload, "peer_last_read")
      ? Math.max(0, normalizeNumber(payload.peer_last_read))
      : null,
    currentCall: Object.prototype.hasOwnProperty.call(payload, "current_call")
      ? normalizePhpCurrentCall(payload.current_call)
      : undefined
  };
}

export function normalizePhpReadStateResponse(payload: unknown): NormalizedPhpReadStateResponse {
  if (!isRecord(payload)) {
    return {
      peerLastRead: 0,
      currentCall: null
    };
  }

  return {
    peerLastRead: Math.max(0, normalizeNumber(payload.peer_last_read)),
    currentCall: normalizePhpCurrentCall(payload.current_call)
  };
}

export function mapNormalizedPhpReadStateResponseToMigrationRecentReadStateResponse(
  payload: NormalizedPhpReadStateResponse
): MigrationRecentReadStateResponse {
  return {
    peerLastRead: payload.peerLastRead,
    currentCall: mapPhpCurrentCallToMigrationCurrentCall(payload.currentCall)
  };
}

export function mapNormalizedPhpChatFetchPayloadToMigrationChatFetchResponse(
  payload: NormalizedPhpChatFetchPayload
): MigrationChatFetchResponse {
  return {
    messages: payload.messages.map(mapPhpChatMessageRowToMigrationChatMessageRow),
    hasOlder: payload.hasOlder,
    peerLastRead: payload.peerLastRead,
    currentCall: payload.currentCall === undefined
      ? undefined
      : mapPhpCurrentCallToMigrationCurrentCall(payload.currentCall)
  };
}

export function normalizePhpMessageNotificationThread(value: unknown): PhpMessageNotificationThread | null {
  if (!isRecord(value)) {
    return null;
  }

  const type = normalizeString(value.type);

  return {
    thread_id: normalizeString(value.thread_id),
    type: type === "direct" || type === "group" ? type : "",
    label: normalizeString(value.label),
    url: normalizeString(value.url),
    avatar_url: normalizeString(value.avatar_url) || undefined,
    avatar_initial: normalizeString(value.avatar_initial) || undefined,
    unread: Math.max(0, normalizeNumber(value.unread)),
    updated_at: Math.max(0, normalizeNumber(value.updated_at)),
    latest_unread_at: Math.max(0, normalizeNumber(value.latest_unread_at)),
    latest_reaction_at: Math.max(0, normalizeNumber(value.latest_reaction_at)),
    has_unseen_reaction: normalizeBoolean(value.has_unseen_reaction),
    notification_sender_label: normalizeString(value.notification_sender_label),
    notification_preview: normalizeString(value.notification_preview)
  };
}

export function normalizePhpMessageNotificationsResponse(payload: unknown): PhpMessageNotificationsResponse {
  if (!isRecord(payload)) {
    return {
      ok: false,
      unchanged: false,
      version: 0,
      threads: []
    };
  }

  return {
    ok: normalizeBoolean(payload.ok),
    unchanged: normalizeBoolean(payload.unchanged),
    version: Math.max(0, normalizeNumber(payload.version)),
    threads: Array.isArray(payload.threads)
      ? payload.threads
          .map(normalizePhpMessageNotificationThread)
          .filter((thread): thread is PhpMessageNotificationThread => thread !== null)
      : []
  };
}

export function normalizePhpCallMediaChunksResponse(
  payload: unknown,
  fallbackMime: string
): MigrationCallMediaChunksResponse {
  if (!isRecord(payload)) {
    return {
      chunks: []
    };
  }

  return {
    chunks: (Array.isArray(payload.chunks) ? payload.chunks : [])
      .filter(isRecord)
      .map((chunk): MigrationCallMediaChunk => ({
        id: normalizeString(chunk.id),
        seq: Math.max(0, normalizeNumber(chunk.seq)),
        from: normalizeString(chunk.from),
        mime: normalizeString(chunk.mime) || fallbackMime,
        durationMs: Math.max(0, normalizeNumber(chunk.duration_ms)),
        streamUrl: normalizeString(chunk.stream_url)
      }))
      .filter((chunk) => chunk.id !== "" && chunk.streamUrl !== "")
  };
}

export function normalizePhpRecentPreviewBootstrapResponse(payload: unknown): PhpRecentPreviewBootstrapResponse {
  if (!isRecord(payload)) {
    return {
      ok: false,
      page_title: "",
      recent_threads_api_url: "",
      current_user_email: "",
      csrf_token: "",
      settings_url: "",
      legacy_home_url: "",
      logout_api_url: "",
      current_user_name: "",
      current_user_avatar_url: "",
      current_user_avatar_initial: "؟",
      show_app_download: false,
      app_download_url: "",
      notice_admin_chat_url: "",
      site_notice: emptyMigrationSiteNotice(),
      poll_interval_ms: 12000
    };
  }

  return {
    ok: normalizeBoolean(payload.ok),
    page_title: normalizeString(payload.page_title),
    recent_threads_api_url: normalizeString(payload.recent_threads_api_url),
    current_user_email: normalizeString(payload.current_user_email),
    csrf_token: normalizeString(payload.csrf_token),
    settings_url: normalizeString(payload.settings_url),
    legacy_home_url: normalizeString(payload.legacy_home_url),
    logout_api_url: normalizeString(payload.logout_api_url),
    current_user_name: normalizeString(payload.current_user_name),
    current_user_avatar_url: normalizeString(payload.current_user_avatar_url),
    current_user_avatar_initial: normalizeString(payload.current_user_avatar_initial) || "؟",
    show_app_download: normalizeBoolean(payload.show_app_download),
    app_download_url: normalizeString(payload.app_download_url),
    notice_admin_chat_url: normalizeString(payload.notice_admin_chat_url),
    site_notice: normalizeMigrationSiteNotice(
      payload.site_notice,
      emptyMigrationSiteNotice(
        normalizeString(payload.notice_admin_chat_url),
        normalizeString(payload.app_download_url),
        normalizeBoolean(payload.show_app_download)
      )
    ),
    poll_interval_ms: Math.max(3000, normalizeNumber(payload.poll_interval_ms) || 12000)
  };
}

export function mapPhpRecentPreviewBootstrapToMigrationRecentBootstrapResponse(
  payload: PhpRecentPreviewBootstrapResponse
): MigrationRecentBootstrapResponse {
  return {
    ok: payload.ok,
    pageTitle: payload.page_title,
    recentThreadsApiUrl: payload.recent_threads_api_url,
    currentUserEmail: payload.current_user_email,
    csrfToken: payload.csrf_token,
    settingsUrl: payload.settings_url,
    legacyHomeUrl: payload.legacy_home_url,
    logoutApiUrl: payload.logout_api_url,
    currentUserName: payload.current_user_name,
    currentUserAvatarUrl: payload.current_user_avatar_url,
    currentUserAvatarInitial: payload.current_user_avatar_initial,
    showAppDownload: payload.show_app_download,
    appDownloadUrl: payload.app_download_url,
    noticeAdminChatUrl: payload.notice_admin_chat_url,
    siteNotice: payload.site_notice,
    pollIntervalMs: payload.poll_interval_ms
  };
}

export function normalizePhpChatPreviewBootstrapResponse(payload: unknown): PhpChatPreviewBootstrapResponse {
  if (!isRecord(payload)) {
    return {
      ok: false,
      page_title: "",
      chat_fetch_api_url: "",
      poll_interval_ms: 8000,
      thread_type: "",
      thread_title: "",
      thread_subtitle: "",
      thread_avatar_url: "",
      thread_avatar_initial: "؟",
      cid: "",
      gid: "",
      my_email: "",
      api_url: "",
      csrf_token: "",
      email_name_map: {},
      email_avatar_map: {},
      other_email: "",
      other_public_key: null,
      group_member_keys: {},
      upload_limits: normalizePhpChatUploadLimits(null),
      site_notice: emptyMigrationSiteNotice(),
      current_user_crypto: null
    };
  }

  const threadType = normalizeString(payload.thread_type);

  return {
    ok: normalizeBoolean(payload.ok),
    page_title: normalizeString(payload.page_title),
    chat_fetch_api_url: normalizeString(payload.chat_fetch_api_url),
    poll_interval_ms: Math.max(3000, normalizeNumber(payload.poll_interval_ms) || 8000),
    thread_type: threadType === "direct" || threadType === "group" ? threadType : "",
    thread_title: normalizeString(payload.thread_title),
    thread_subtitle: normalizeString(payload.thread_subtitle),
    thread_avatar_url: normalizeString(payload.thread_avatar_url),
    thread_avatar_initial: normalizeString(payload.thread_avatar_initial) || "؟",
    cid: normalizeString(payload.cid),
    gid: normalizeString(payload.gid),
    my_email: normalizeString(payload.my_email),
    api_url: normalizeString(payload.api_url),
    csrf_token: normalizeString(payload.csrf_token),
    email_name_map: normalizeStringMap(payload.email_name_map),
    email_avatar_map: normalizePreviewAvatarMap(payload.email_avatar_map),
    other_email: normalizeString(payload.other_email),
    other_public_key: normalizePublicKeyJwk(payload.other_public_key),
    group_member_keys: normalizePreviewPublicKeyMap(payload.group_member_keys),
    upload_limits: normalizePhpChatUploadLimits(payload.upload_limits),
    site_notice: normalizeMigrationSiteNotice(payload.site_notice),
    current_user_crypto: normalizeCurrentUserCryptoState(payload.current_user_crypto)
  };
}

export function mapPhpChatPreviewBootstrapToMigrationChatBootstrapResponse(
  payload: PhpChatPreviewBootstrapResponse
): MigrationChatBootstrapResponse {
  return {
    ok: payload.ok,
    pageTitle: payload.page_title,
    chatFetchApiUrl: payload.chat_fetch_api_url,
    pollIntervalMs: payload.poll_interval_ms,
    threadType: payload.thread_type,
    threadTitle: payload.thread_title,
    threadSubtitle: payload.thread_subtitle,
    threadAvatarUrl: payload.thread_avatar_url,
    threadAvatarInitial: payload.thread_avatar_initial,
    cid: payload.cid,
    gid: payload.gid,
    myEmail: payload.my_email,
    apiUrl: payload.api_url,
    csrfToken: payload.csrf_token,
    emailNameMap: payload.email_name_map,
    emailAvatarMap: payload.email_avatar_map,
    otherEmail: payload.other_email,
    otherPublicKey: payload.other_public_key,
    groupMemberKeys: payload.group_member_keys,
    groupMembers: [],
    groupMemberCount: 0,
    canManageGroup: false,
    uploadLimits: mapPhpChatUploadLimitsToMigrationChatUploadLimits(payload.upload_limits),
    siteNotice: payload.site_notice,
    currentUserCrypto: payload.current_user_crypto
  };
}

export function normalizePhpIncomingCallPollResponse(payload: unknown): PhpIncomingCallPollResponse {
  if (!isRecord(payload)) {
    return {
      ok: false,
      unchanged: false,
      version: 0,
      call: null
    };
  }

  return {
    ok: normalizeBoolean(payload.ok),
    unchanged: normalizeBoolean(payload.unchanged),
    version: Math.max(0, normalizeNumber(payload.version)),
    call: normalizePhpIncomingCallSummary(payload.call)
  };
}

function normalizePhpIncomingCallSummary(value: unknown): PhpIncomingCallSummary | null {
  if (!isRecord(value)) {
    return null;
  }

  return {
    session_id: normalizeString(value.session_id),
    cid: normalizeString(value.cid),
    chat_url: normalizeString(value.chat_url),
    peer_email: normalizeString(value.peer_email),
    peer_name: normalizeString(value.peer_name),
    updated_at: Math.max(0, normalizeNumber(value.updated_at))
  };
}

export function mapPhpIncomingCallSummaryToMigrationIncomingCallSummary(
  value: PhpIncomingCallSummary | null
): MigrationIncomingCallSummary | null {
  if (!value) {
    return null;
  }

  return {
    sessionId: value.session_id,
    cid: value.cid,
    chatUrl: value.chat_url,
    peerEmail: value.peer_email,
    peerName: value.peer_name,
    updatedAt: value.updated_at
  };
}

export function mapPhpIncomingCallPollToMigrationIncomingCallPollResponse(
  payload: PhpIncomingCallPollResponse
): MigrationIncomingCallPollResponse {
  return {
    ok: payload.ok,
    unchanged: payload.unchanged,
    version: payload.version,
    call: mapPhpIncomingCallSummaryToMigrationIncomingCallSummary(payload.call)
  };
}

export function mapPhpNotificationThreadToRecentThreadItem(thread: PhpMessageNotificationThread): RecentThreadItem | null {
  if (!thread.thread_id || (thread.type !== "direct" && thread.type !== "group")) {
    return null;
  }

  return {
    threadId: thread.thread_id,
    type: thread.type,
    label: thread.label,
    url: thread.url,
    avatarUrl: thread.avatar_url || "",
    avatarInitial: thread.avatar_initial || "؟",
    unread: thread.unread,
    updatedAt: thread.updated_at,
    latestUnreadAt: thread.latest_unread_at,
    latestReactionAt: thread.latest_reaction_at,
    hasUnseenReaction: thread.has_unseen_reaction,
    notificationSenderLabel: thread.notification_sender_label,
    notificationPreview: thread.notification_preview
  };
}

export function mapPhpMessageNotificationsToMigrationMessageNotificationsResponse(
  payload: PhpMessageNotificationsResponse
): MigrationMessageNotificationsResponse {
  return {
    ok: payload.ok,
    unchanged: payload.unchanged,
    version: payload.version,
    threads: payload.threads
      .map(mapPhpNotificationThreadToRecentThreadItem)
      .filter((thread): thread is RecentThreadItem => thread !== null)
  };
}

export function isPhpChatFetchEnvelope(payload: unknown): payload is Exclude<PhpChatFetchPayload, PhpChatMessageRow[]> {
  return isRecord(payload) && Array.isArray(payload.messages);
}

export function isPhpReadStateResponse(payload: unknown): payload is PhpReadStateResponse {
  return isRecord(payload) && Object.prototype.hasOwnProperty.call(payload, "peer_last_read");
}
