import { useEffect, useState } from "react";
import {
  fetchPhpChatPreviewBootstrap,
  fetchPhpRecentPreviewBootstrap
} from "./lib/phpApiClient";
import {
  buildPreviewBootstrapUrl,
  buildRuntimeConfigFromChatBootstrap,
  buildRuntimeConfigFromRecentBootstrap,
  readMigrationPageConfig
} from "./migrationConfig";
import { ChatPreviewSection } from "./ChatPreviewSection";
import { RecentThreadsPreview } from "./RecentThreadsPreview";
import type { MigrationRuntimeConfig } from "./migrationTypes";

const migrationPageConfig = typeof window !== "undefined" ? readMigrationPageConfig() : null;

export function App() {
  const pageConfig = migrationPageConfig;
  const [config, setConfig] = useState<MigrationRuntimeConfig | null>(null);
  const [bootstrapError, setBootstrapError] = useState("");
  const [isBootstrapping, setIsBootstrapping] = useState(true);

  useEffect(() => {
    const rootNodes = [document.documentElement, document.body];
    const chatVariantClassNames = ["chat-direct", "chat-group"];

    rootNodes.forEach((node) => {
      chatVariantClassNames.forEach((className) => node.classList.remove(className));
    });

    if (config?.pageKind === "chatPreview") {
      const threadTypeClassName = config.threadType === "group" ? "chat-group" : "chat-direct";
      rootNodes.forEach((node) => {
        node.classList.add(threadTypeClassName);
      });
    }

    return () => {
      rootNodes.forEach((node) => {
        chatVariantClassNames.forEach((className) => node.classList.remove(className));
      });
    };
  }, [config]);

  useEffect(() => {
    if (!pageConfig) {
      return;
    }

    const currentPageConfig = pageConfig;
    let isDisposed = false;

    async function loadBootstrap() {
      try {
        const bootstrapUrl = buildPreviewBootstrapUrl(currentPageConfig);
        let nextConfig: MigrationRuntimeConfig;

        if (currentPageConfig.pageKind === "chatPreview") {
          const bootstrap = await fetchPhpChatPreviewBootstrap(bootstrapUrl, {
            credentials: "same-origin",
            cache: "no-store"
          });
          if (!bootstrap.ok) {
            throw new Error("راه‌اندازی اولیه گفت‌وگو انجام نشد.");
          }
          nextConfig = buildRuntimeConfigFromChatBootstrap(currentPageConfig, bootstrap);
        } else {
          const bootstrap = await fetchPhpRecentPreviewBootstrap(bootstrapUrl, {
            credentials: "same-origin",
            cache: "no-store"
          });
          if (!bootstrap.ok) {
            throw new Error("راه‌اندازی اولیه صفحه گفتگوهای اخیر انجام نشد.");
          }
          nextConfig = buildRuntimeConfigFromRecentBootstrap(currentPageConfig, bootstrap);
        }

        if (isDisposed) {
          return;
        }

        document.title = nextConfig.pageTitle;
        if (currentPageConfig.pageKind === "chatPreview") {
          window.API_URL = new URL(nextConfig.apiUrl, window.location.origin).toString();
          window.CSRF_TOKEN = nextConfig.csrfToken;
          window.MY_EMAIL = nextConfig.myEmail;
          window.CURRENT_USER_CRYPTO = nextConfig.currentUserCrypto;
        }

        setConfig(nextConfig);
        setBootstrapError("");
      } catch (error) {
        if (isDisposed) {
          return;
        }

        setBootstrapError(error instanceof Error ? error.message : "راه‌اندازی اولیه برنامه انجام نشد.");
      } finally {
        if (!isDisposed) {
          setIsBootstrapping(false);
        }
      }
    }

    loadBootstrap();

    return () => {
      isDisposed = true;
    };
  }, [pageConfig]);

  if (!pageConfig) {
    return null;
  }

  if (isBootstrapping) {
    return (
      <main className="migrationAppShell">
        <section className="migrationThreadsSection">
          <div className="migrationInlineLoader" aria-live="polite">
            <div className="app-page-loader-spinner" aria-hidden="true"></div>
            <div className="app-page-loader-text">در حال آماده‌سازی برنامه...</div>
          </div>
        </section>
      </main>
    );
  }

  if (!config) {
    return (
      <main className="migrationAppShell">
        <section className="migrationThreadsSection">
          <div className="migrationStateCard migrationStateCardError">
            <h1 className="migrationStateTitle">برنامه شروع نشد</h1>
            <p className="migrationStateCopy">{bootstrapError || "داده قابل استفاده‌ای از راه‌اندازی اولیه دریافت نشد."}</p>
          </div>
        </section>
      </main>
    );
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
