import type { MigrationRuntimeConfig } from "./migrationTypes";
import { RecentHomeControls } from "./recentPreview/RecentHomeControls";
import { RecentThreadsSection } from "./recentPreview/RecentThreadsSection";
import { useRecentPreviewScreen } from "./recentPreview/useRecentPreviewScreen";

export function RecentThreadsPreview({ config }: { config: MigrationRuntimeConfig }) {
  const { home, threads } = useRecentPreviewScreen(config);

  return (
    <>
      <RecentHomeControls config={config} controller={home} />

      <RecentThreadsSection
        config={config}
        threads={threads.threads}
        isLoading={threads.isLoading}
        errorMessage={threads.errorMessage}
      />
    </>
  );
}
