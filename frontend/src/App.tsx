import { useEffect } from "react";
import { AuthScreen } from "./AuthScreen";
import { ChatPreviewSection } from "./ChatPreviewSection";
import { RecentThreadsPreview } from "./RecentThreadsPreview";
import { SettingsScreen } from "./SettingsScreen";
import { MigrationBootstrapState } from "./preview/MigrationBootstrapState";
import { bootstrapSiteNotifications } from "./preview/siteNotifications";
import { useChatPreviewPageClass } from "./preview/useChatPreviewPageClass";
import { useMigrationBootstrap } from "./preview/useMigrationBootstrap";

export function App() {
  const { bootstrapError, config, isBootstrapping, pageConfig } = useMigrationBootstrap();
  useChatPreviewPageClass(config);

  useEffect(() => {
    bootstrapSiteNotifications(config);
  }, [config]);

  const currentPath = window.location.pathname.replace(/\/+$/u, "") || "/";
  if (currentPath === "/settings" || currentPath === "/settings.php") {
    return <SettingsScreen />;
  }

  if (!pageConfig) {
    return <AuthScreen />;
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
