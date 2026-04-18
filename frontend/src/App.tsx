import { ChatPreviewSection } from "./ChatPreviewSection";
import { RecentThreadsPreview } from "./RecentThreadsPreview";
import { MigrationBootstrapState } from "./preview/MigrationBootstrapState";
import { useChatPreviewPageClass } from "./preview/useChatPreviewPageClass";
import { useMigrationBootstrap } from "./preview/useMigrationBootstrap";

export function App() {
  const { bootstrapError, config, isBootstrapping, pageConfig } = useMigrationBootstrap();
  useChatPreviewPageClass(config);

  if (!pageConfig) {
    return null;
  }

  if (isBootstrapping) {
    return <MigrationBootstrapState bootstrapError="" isBootstrapping={true} />;
  }

  if (!config) {
    return <MigrationBootstrapState bootstrapError={bootstrapError} isBootstrapping={false} />;
  }

  if (config.pageKind === "chatPreview") {
    return <ChatPreviewSection config={config} />;
  }

  return (
    <main className="migrationAppShell">
      <RecentThreadsPreview config={config} />
    </main>
  );
}
