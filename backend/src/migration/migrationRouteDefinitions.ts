import {
  buildMigrationQueryParams,
  migrationApiRoutes,
  migrationLegacyPhpActions
} from "@afteru/shared";
import type {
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
  adaptHomeChatLinkPayload,
  adaptHomeRedirectPayload,
  adaptNotificationPushPollPayload,
  adaptNotificationPushPublicKeyPayload,
  adaptOkPayload,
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

export const migrationJsonGetRouteDefinitions: readonly BackendMigrationJsonGetRouteDefinition[] = [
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
