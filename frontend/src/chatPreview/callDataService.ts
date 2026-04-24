import type { PhpCurrentCall } from "@afteru/shared";
import type { MigrationCallMediaChunk } from "@afteru/shared";
import { resolveMigrationCallApi } from "../lib/migrationBackendResolver";
import { buildCallTransportContext } from "../lib/migrationTransportContext";
import {
  buildCallActionUrl,
  buildCallAudioFetchUrl,
  buildCallVideoFetchUrl
} from "../migrationConfig";
import type { MigrationCallTransportContext, MigrationTransportContext } from "../migrationTypes";

export function fetchCallAudioChunksPage(
  config: MigrationCallTransportContext,
  sessionId: string,
  afterSeq: number
): Promise<MigrationCallMediaChunk[]> {
  const transport = buildCallTransportContext(config);

  return resolveMigrationCallApi(transport).fetchAudioChunks(
    buildCallAudioFetchUrl(transport, sessionId, afterSeq),
    {
      credentials: "same-origin",
      cache: "no-store"
    }
  );
}

export function fetchCallVideoChunksPage(
  config: MigrationCallTransportContext,
  sessionId: string,
  afterSeq: number
): Promise<MigrationCallMediaChunk[]> {
  const transport = buildCallTransportContext(config);

  return resolveMigrationCallApi(transport).fetchVideoChunks(
    buildCallVideoFetchUrl(transport, sessionId, afterSeq),
    {
      credentials: "same-origin",
      cache: "no-store"
    }
  );
}

export function submitCallAction(
  config: MigrationTransportContext,
  body: FormData,
  fallbackMessage: string
): Promise<PhpCurrentCall | null> {
  return resolveMigrationCallApi(config).submitAction(buildCallActionUrl(config), body, fallbackMessage);
}
