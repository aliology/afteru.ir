import { useEffect, useMemo, useState } from "react";
import { readMigrationPageConfig } from "../migrationConfig";
import { buildMigrationBrowserRuntime } from "./migrationRuntimeContext";
import { publishLegacyPreviewGlobals } from "./legacyPreviewCompatibility";
import type {
  MigrationPageConfig,
  MigrationRuntimeConfig
} from "../migrationTypes";
import { loadMigrationRuntimeConfig } from "./migrationBootstrapService";

function applyPreviewGlobals(config: MigrationRuntimeConfig) {
  const runtime = buildMigrationBrowserRuntime(config);

  window.AfteruMigrationRuntime = runtime;
  publishLegacyPreviewGlobals(config, runtime);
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

        const message = error instanceof Error ? error.message : "راه‌اندازی اولیه برنامه انجام نشد.";

        if (message === "UNAUTHENTICATED") {
          window.location.assign("/");
          return;
        }

        setBootstrapError(message);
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
