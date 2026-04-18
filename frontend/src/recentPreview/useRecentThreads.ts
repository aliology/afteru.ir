import { useEffect, useRef, useState } from "react";
import type { RecentThreadItem } from "@afteru/shared";
import { fetchPhpRecentThreads } from "../lib/phpApiClient";
import { buildRecentThreadsUrl } from "../migrationConfig";

export function useRecentThreads(apiUrl: string, pollIntervalMs: number) {
  const [threads, setThreads] = useState<RecentThreadItem[]>([]);
  const [errorMessage, setErrorMessage] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const versionRef = useRef(0);

  useEffect(() => {
    let isDisposed = false;
    let pollTimer = 0;

    async function loadThreads() {
      try {
        const response = await fetchPhpRecentThreads(buildRecentThreadsUrl(apiUrl, versionRef.current), {
          credentials: "same-origin",
          cache: "no-store"
        });

        if (isDisposed) {
          return;
        }

        if (!response.unchanged) {
          setThreads(response.threads);
        }

        versionRef.current = response.version > 0 ? response.version : versionRef.current;
        setErrorMessage("");
        setIsLoading(false);
      } catch (error) {
        if (isDisposed) {
          return;
        }

        setErrorMessage(error instanceof Error ? error.message : "بارگذاری گفتگوهای اخیر انجام نشد.");
        setIsLoading(false);
      } finally {
        if (!isDisposed) {
          pollTimer = window.setTimeout(loadThreads, pollIntervalMs);
        }
      }
    }

    loadThreads();

    return () => {
      isDisposed = true;
      window.clearTimeout(pollTimer);
    };
  }, [apiUrl, pollIntervalMs]);

  return {
    errorMessage,
    isLoading,
    threads
  };
}
