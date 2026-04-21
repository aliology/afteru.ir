import type { PhpCurrentCall } from "@afteru/shared";
import type { PhpCallAudioChunk, PhpCallVideoChunk } from "../lib/migrationGateway";
import {
  buildCallAudioFetchUrl,
  buildCallVideoFetchUrl,
  buildChatSendUrl
} from "../migrationConfig";
import { resolveMigrationCallApi } from "../lib/migrationBackendResolver";
import type { MigrationRuntimeConfig } from "../migrationTypes";

export function fetchCallAudioChunksPage(
  config: Pick<MigrationRuntimeConfig, "apiUrl" | "backendApiUrl" | "backendKind" | "cid">,
  sessionId: string,
  afterSeq: number
): Promise<PhpCallAudioChunk[]> {
  return resolveMigrationCallApi(config).fetchAudioChunks(
    buildCallAudioFetchUrl(config as MigrationRuntimeConfig, sessionId, afterSeq),
    {
      credentials: "same-origin",
      cache: "no-store"
    }
  );
}

export function fetchCallVideoChunksPage(
  config: Pick<MigrationRuntimeConfig, "apiUrl" | "backendApiUrl" | "backendKind" | "cid">,
  sessionId: string,
  afterSeq: number
): Promise<PhpCallVideoChunk[]> {
  return resolveMigrationCallApi(config).fetchVideoChunks(
    buildCallVideoFetchUrl(config as MigrationRuntimeConfig, sessionId, afterSeq),
    {
      credentials: "same-origin",
      cache: "no-store"
    }
  );
}

export function submitCallAction(
  config: Pick<MigrationRuntimeConfig, "apiUrl" | "backendApiUrl" | "backendKind">,
  body: FormData,
  fallbackMessage: string
): Promise<PhpCurrentCall | null> {
  return resolveMigrationCallApi(config).submitAction(
    buildChatSendUrl(config as MigrationRuntimeConfig),
    body,
    fallbackMessage
  );
}
