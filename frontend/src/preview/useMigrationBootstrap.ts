import { useEffect, useMemo, useState } from "react";
import { readMigrationPageConfig } from "../migrationConfig";
import { buildMigrationBrowserRuntime } from "./migrationRuntimeContext";
import type {
  MigrationPageConfig,
  MigrationRuntimeConfig
} from "../migrationTypes";
import { loadMigrationRuntimeConfig } from "./migrationBootstrapService";

function applyPreviewGlobals(config: MigrationRuntimeConfig) {
  window.AfteruMigrationRuntime = buildMigrationBrowserRuntime(config);
  Reflect.deleteProperty(window, "API_URL");
  Reflect.deleteProperty(window, "CSRF_TOKEN");
  Reflect.deleteProperty(window, "MY_EMAIL");
  Reflect.deleteProperty(window, "CURRENT_USER_CRYPTO");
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
        const nextConfig = await loadMigrationRuntimeConfig(currentPageConfig);

        if (isDisposed) {
          return;
        }

        document.title = nextConfig.pageTitle;
        applyPreviewGlobals(nextConfig);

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
