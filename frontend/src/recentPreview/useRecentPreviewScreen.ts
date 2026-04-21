import { useRecentHomeActions } from "./useRecentHomeActions";
import { useRecentThreads } from "./useRecentThreads";
import type { RecentPreviewScreenController } from "./recentHomeTypes";
import type { MigrationRuntimeConfig } from "../migrationTypes";

export function useRecentPreviewScreen(config: MigrationRuntimeConfig): RecentPreviewScreenController {
  return {
    home: useRecentHomeActions(config),
    threads: useRecentThreads(config.backendApiUrl, config.backendKind, config.recentThreadsApiUrl, config.pollIntervalMs)
  };
}
