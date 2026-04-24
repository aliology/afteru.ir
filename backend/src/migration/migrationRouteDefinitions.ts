import {
  buildMigrationQueryParams,
  migrationApiRoutes,
  migrationLegacyPhpActions
} from "@afteru/shared";
import type {
  MigrationBootstrapChatQuery,
  MigrationLegacyJsonGetRouteDefinition,
  MigrationLegacyPassthroughGetRouteDefinition,
  MigrationQueryParamsRecord,
} from "@afteru/shared";
import type { FastifyRequest } from "fastify";
import {
  adaptCallActionPayload,
  adaptCallAudioFetchPayload,
  adaptCallVideoFetchPayload,
  adaptChatMessageMutationPayload,
  adaptChatBootstrapPayload,
  adaptChatFetchPayload,
  adaptHomeChatLinkPayload,
  adaptHomeRedirectPayload,
  adaptNotificationPushPollPayload,
  adaptNotificationPushPublicKeyPayload,
  adaptOkPayload,
  adaptRecentBootstrapPayload,
  adaptRecentIncomingCallsPayload,
  adaptRecentMessageNotificationsPayload,
  adaptRecentReadStatePayload,
  adaptRecentThreadsPayload,
  adaptVoicePlayedPayload
} from "./migrationResponseAdapters";

type QueryInput =
  | MigrationQueryParamsRecord
  | undefined;

interface BackendMigrationJsonGetRouteDefinition extends MigrationLegacyJsonGetRouteDefinition {
  buildPayload?: (request: FastifyRequest) => QueryInput;
  map: (payload: unknown) => unknown;
}

interface BackendMigrationPassthroughGetRouteDefinition extends MigrationLegacyPassthroughGetRouteDefinition {
  buildPayload?: (request: FastifyRequest) => QueryInput;
}

interface BackendMigrationJsonPostRouteDefinition {
  route: string;
  map: (payload: unknown) => unknown;
}

interface BackendMigrationMultipartJsonPostRouteDefinition {
  route: string;
  map: (payload: unknown) => unknown;
}

function buildQueryPayload(request: FastifyRequest): QueryInput {
  return Object.fromEntries(
    buildMigrationQueryParams(request.query as MigrationQueryParamsRecord).entries()
  ) as Exclude<QueryInput, undefined>;
}

function buildChatBootstrapPayload(request: FastifyRequest): QueryInput {
  const query = request.query as { cid?: string; gid?: string };

  return (
    typeof query.gid === "string" && query.gid.trim() !== ""
      ? { gid: query.gid }
      : { cid: query.cid }
  ) satisfies MigrationBootstrapChatQuery;
}

export const migrationJsonGetRouteDefinitions: readonly BackendMigrationJsonGetRouteDefinition[] = [
  {
    route: migrationApiRoutes.bootstrapRecent,
    legacyAction: migrationLegacyPhpActions.bootstrapRecent,
    map: adaptRecentBootstrapPayload
  },
  {
    route: migrationApiRoutes.bootstrapChat,
    legacyAction: migrationLegacyPhpActions.bootstrapChat,
    buildPayload: buildChatBootstrapPayload,
    map: adaptChatBootstrapPayload
  },
  {
    route: migrationApiRoutes.recentThreads,
    legacyAction: migrationLegacyPhpActions.recentMessageNotifications,
    buildPayload: buildQueryPayload,
    map: adaptRecentThreadsPayload
  },
  {
    route: migrationApiRoutes.recentIncomingCalls,
    legacyAction: migrationLegacyPhpActions.recentIncomingCalls,
    buildPayload: buildQueryPayload,
    map: adaptRecentIncomingCallsPayload
  },
  {
    route: migrationApiRoutes.recentMessageNotifications,
    legacyAction: migrationLegacyPhpActions.recentMessageNotifications,
    buildPayload: buildQueryPayload,
    map: adaptRecentMessageNotificationsPayload
  },
  {
    route: migrationApiRoutes.recentReadState,
    legacyAction: migrationLegacyPhpActions.recentReadState,
    buildPayload: buildQueryPayload,
    map: adaptRecentReadStatePayload
  },
  {
    route: migrationApiRoutes.chatFetch,
    legacyAction: migrationLegacyPhpActions.chatFetch,
    buildPayload: buildQueryPayload,
    map: adaptChatFetchPayload
  },
  {
    route: migrationApiRoutes.callAudioFetch,
    legacyAction: migrationLegacyPhpActions.callAudioFetch,
    buildPayload: buildQueryPayload,
    map: adaptCallAudioFetchPayload
  },
  {
    route: migrationApiRoutes.callVideoFetch,
    legacyAction: migrationLegacyPhpActions.callVideoFetch,
    buildPayload: buildQueryPayload,
    map: adaptCallVideoFetchPayload
  },
  {
    route: migrationApiRoutes.notificationPushPublicKey,
    legacyAction: migrationLegacyPhpActions.notificationPushPublicKey,
    map: adaptNotificationPushPublicKeyPayload
  },
  {
    route: migrationApiRoutes.notificationPushPoll,
    legacyAction: migrationLegacyPhpActions.notificationPushPoll,
    buildPayload: buildQueryPayload,
    map: adaptNotificationPushPollPayload
  }
] as const;
export const migrationPassthroughGetRouteDefinitions: readonly BackendMigrationPassthroughGetRouteDefinition[] = [] as const;

export const migrationMultipartJsonPostRouteDefinitions: readonly BackendMigrationMultipartJsonPostRouteDefinition[] = [
  {
    route: migrationApiRoutes.chatSend,
    map: adaptChatMessageMutationPayload
  },
  {
    route: migrationApiRoutes.callAction,
    map: adaptCallActionPayload
  }
] as const;

export const migrationJsonPostRouteDefinitions: readonly BackendMigrationJsonPostRouteDefinition[] = [
  {
    route: migrationApiRoutes.chatEditOwnMessage,
    map: adaptOkPayload
  },
  {
    route: migrationApiRoutes.chatDeleteMessageForMe,
    map: adaptOkPayload
  },
  {
    route: migrationApiRoutes.chatClearForMe,
    map: adaptOkPayload
  },
  {
    route: migrationApiRoutes.chatReactMessage,
    map: adaptChatMessageMutationPayload
  },
  {
    route: migrationApiRoutes.chatMarkVoicePlayed,
    map: adaptVoicePlayedPayload
  },
  {
    route: migrationApiRoutes.recentHomeSearch,
    map: adaptHomeChatLinkPayload
  },
  {
    route: migrationApiRoutes.recentHomeCreateGroup,
    map: adaptHomeChatLinkPayload
  },
  {
    route: migrationApiRoutes.recentHomeLogout,
    map: adaptHomeRedirectPayload
  },
  {
    route: migrationApiRoutes.notificationPushSubscribe,
    map: adaptOkPayload
  },
  {
    route: migrationApiRoutes.notificationPushAck,
    map: adaptOkPayload
  },
  {
    route: migrationApiRoutes.notificationPushTest,
    map: adaptOkPayload
  }
] as const;
