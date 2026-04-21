export const migrationApiRoutes = {
  health: "/api/migration/health",
  bootstrapChat: "/api/migration/bootstrap/chat",
  bootstrapRecent: "/api/migration/bootstrap/recent",
  callAction: "/api/migration/call/action",
  callAudioFetch: "/api/migration/call/audio-fetch",
  callVideoFetch: "/api/migration/call/video-fetch",
  chatClearForMe: "/api/migration/chat/clear-for-me",
  chatDeleteMessageForMe: "/api/migration/chat/delete-for-me",
  chatEditOwnMessage: "/api/migration/chat/edit-own-message",
  chatFetch: "/api/migration/chat/fetch",
  chatMarkVoicePlayed: "/api/migration/chat/mark-voice-played",
  chatReactMessage: "/api/migration/chat/react-message",
  chatSend: "/api/migration/chat/send",
  recentThreads: "/api/migration/recent-threads",
  recentHomeSearch: "/api/migration/home/search",
  recentHomeCreateGroup: "/api/migration/home/group",
  recentHomeLogout: "/api/migration/home/logout"
} as const;

export interface MigrationApiErrorResponse {
  ok: false;
  error: string;
}
