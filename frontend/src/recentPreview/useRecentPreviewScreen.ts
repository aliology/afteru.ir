import { useRecentHomeActions } from "./useRecentHomeActions";
import { useRecentIncomingCall } from "./useRecentIncomingCall";
import { useRecentThreads } from "./useRecentThreads";
import type { RecentPreviewScreenController } from "./recentHomeTypes";
import type { MigrationRuntimeConfig } from "../migrationTypes";

export function useRecentPreviewScreen(config: MigrationRuntimeConfig): RecentPreviewScreenController {
  return {
    home: useRecentHomeActions(config),
    incomingCall: useRecentIncomingCall(config),
    threads: useRecentThreads(config)
  };
}
