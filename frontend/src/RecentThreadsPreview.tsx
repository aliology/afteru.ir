import type { MigrationRuntimeConfig } from "./migrationTypes";
import { RecentHomeControls } from "./recentPreview/RecentHomeControls";
import { RecentIncomingCallOverlay } from "./recentPreview/RecentIncomingCallOverlay";
import { RecentThreadsSection } from "./recentPreview/RecentThreadsSection";
import { useRecentPreviewScreen } from "./recentPreview/useRecentPreviewScreen";

export function RecentThreadsPreview({ config }: { config: MigrationRuntimeConfig }) {
  const { home, incomingCall, threads } = useRecentPreviewScreen(config);

  return (
    <>
      <RecentHomeControls config={config} controller={home} />
      <RecentIncomingCallOverlay controller={incomingCall} />

      <RecentThreadsSection
        config={config}
        hasMore={threads.hasMore}
        isLoading={threads.isLoading}
        isLoadingMore={threads.isLoadingMore}
        onLoadMore={threads.handleLoadMore}
        onThreadOpen={threads.handleThreadOpen}
        threads={threads.threads}
        errorMessage={threads.errorMessage}
      />
    </>
  );
}
