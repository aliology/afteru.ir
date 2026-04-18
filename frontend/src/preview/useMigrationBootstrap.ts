import { useEffect, useMemo, useState } from "react";
import {
  fetchPhpChatPreviewBootstrap,
  fetchPhpRecentPreviewBootstrap
} from "../lib/phpApiClient";
import {
  buildPreviewBootstrapUrl,
  buildRuntimeConfigFromChatBootstrap,
  buildRuntimeConfigFromRecentBootstrap,
  readMigrationPageConfig
} from "../migrationConfig";
import type {
  MigrationPageConfig,
  MigrationRuntimeConfig
} from "../migrationTypes";

function applyChatPreviewGlobals(config: MigrationRuntimeConfig) {
  window.API_URL = new URL(config.apiUrl, window.location.origin).toString();
  window.CSRF_TOKEN = config.csrfToken;
  window.MY_EMAIL = config.myEmail;
  window.CURRENT_USER_CRYPTO = config.currentUserCrypto;
}

export function useMigrationBootstrap() {
  const pageConfig = useMemo<MigrationPageConfig | null>(() => {
    if (typeof window === "undefined") {
      return null;
    }

    return readMigrationPageConfig();
  }, []);
  const [config, setConfig] = useState<MigrationRuntimeConfig | null>(null);
  const [bootstrapError, setBootstrapError] = useState("");
  const [isBootstrapping, setIsBootstrapping] = useState(true);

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
          applyChatPreviewGlobals(nextConfig);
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

  return {
    bootstrapError,
    config,
    isBootstrapping,
    pageConfig
  };
}
