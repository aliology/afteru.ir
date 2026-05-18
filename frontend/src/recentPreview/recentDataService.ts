import type {
  MigrationIncomingCallPollResponse,
  MigrationMessageNotificationsResponse,
  MigrationRecentReadStateResponse,
} from "@afteru/shared";
import { buildRecentTransportContext } from "../lib/migrationTransportContext";
import { resolveMigrationRecentApi } from "../lib/migrationBackendResolver";
import {
  buildRecentHomeCreateGroupUrl,
  buildRecentHomeLogoutUrl,
  buildRecentHomeSearchUrl,
  buildRecentIncomingCallPollUrl,
  buildRecentMessageNotificationsUrl,
  buildRecentReadStateUrl,
  buildRecentThreadsUrl
} from "../migrationConfig";
import type { MigrationRecentTransportContext, MigrationTransportContext } from "../migrationTypes";

export async function fetchRecentThreadsPage(
  config: MigrationRecentTransportContext,
  version: number,
  limit: number,
  offset: number
) {
  const transport = buildRecentTransportContext(config);

  return resolveMigrationRecentApi(transport).fetchRecentThreads(
    buildRecentThreadsUrl(transport, version, limit, offset),
    {
      credentials: "same-origin",
      cache: "no-store"
    }
  );
}

export async function fetchRecentIncomingCallPoll(
  config: MigrationRecentTransportContext,
  version: number
): Promise<MigrationIncomingCallPollResponse> {
  const transport = buildRecentTransportContext(config);

  return resolveMigrationRecentApi(transport).fetchIncomingCallPoll(
    buildRecentIncomingCallPollUrl(transport, version),
    {
      credentials: "same-origin",
      cache: "no-store"
    }
  );
}

export async function fetchRecentMessageNotifications(
  config: MigrationRecentTransportContext,
  version: number
): Promise<MigrationMessageNotificationsResponse> {
  const transport = buildRecentTransportContext(config);

  return resolveMigrationRecentApi(transport).fetchMessageNotifications(
    buildRecentMessageNotificationsUrl(transport, version),
    {
      credentials: "same-origin",
      cache: "no-store"
    }
  );
}

export async function fetchRecentReadState(
  config: MigrationRecentTransportContext,
  cid: string
): Promise<MigrationRecentReadStateResponse> {
  const transport = buildRecentTransportContext(config);

  return resolveMigrationRecentApi(transport).fetchReadState(
    buildRecentReadStateUrl(transport, cid),
    {
      credentials: "same-origin",
      cache: "no-store"
    }
  );
}

export async function searchRecentHomeUser(
  config: MigrationTransportContext,
  body: URLSearchParams
) {
  return resolveMigrationRecentApi(config).searchHomeUser(buildRecentHomeSearchUrl(config), body);
}

export async function createRecentHomeGroup(
  config: MigrationTransportContext,
  body: URLSearchParams
) {
  return resolveMigrationRecentApi(config).createHomeGroup(buildRecentHomeCreateGroupUrl(config), body);
}

export async function logoutRecentHome(
  config: MigrationRecentTransportContext,
  body: URLSearchParams
) {
  const transport = buildRecentTransportContext(config);

  return resolveMigrationRecentApi(transport).logoutHome(buildRecentHomeLogoutUrl(transport), body);
}
