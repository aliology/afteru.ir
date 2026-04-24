import { useEffect, useRef, useState } from "react";
import type { MigrationIncomingCallSummary } from "@afteru/shared";
import { submitCallAction } from "../chatPreview/callDataService";
import { setPreviewCryptoStatus } from "../preview/chatCrypto";
import { fetchRecentIncomingCallPoll } from "./recentDataService";
import type { RecentIncomingCallController } from "./recentHomeTypes";
import type { MigrationRuntimeConfig } from "../migrationTypes";

const INCOMING_CALL_POLL_MS = 2500;
const INCOMING_CALL_RETRY_MS = 4500;

export function useRecentIncomingCall(config: MigrationRuntimeConfig): RecentIncomingCallController {
  const [incomingCall, setIncomingCall] = useState<MigrationIncomingCallSummary | null>(null);
  const [isDeclining, setIsDeclining] = useState(false);
  const versionRef = useRef(0);

  useEffect(() => {
    let isDisposed = false;
    let pollTimer = 0;

    async function pollIncomingCall() {
      try {
        const payload = await fetchRecentIncomingCallPoll(config, versionRef.current);
        if (isDisposed) {
          return;
        }

        versionRef.current = Math.max(versionRef.current, payload.version);
        if (!payload.unchanged) {
          setIncomingCall(payload.call);
        }

        pollTimer = window.setTimeout(pollIncomingCall, INCOMING_CALL_POLL_MS);
      } catch (error) {
        if (isDisposed) {
          return;
        }

        setPreviewCryptoStatus(
          error instanceof Error ? error.message : "دریافت تماس ورودی انجام نشد.",
          true
        );
        pollTimer = window.setTimeout(pollIncomingCall, INCOMING_CALL_RETRY_MS);
      }
    }

    void pollIncomingCall();

    return () => {
      isDisposed = true;
      window.clearTimeout(pollTimer);
    };
  }, [config]);

  async function handleDecline() {
    if (!incomingCall || isDeclining) {
      return;
    }

    try {
      setIsDeclining(true);
      const body = new FormData();
      body.set("action", "call_decline");
      body.set("csrf_token", config.csrfToken);
      body.set("cid", incomingCall.cid);
      body.set("session_id", incomingCall.sessionId);
      await submitCallAction(config, body, "رد تماس انجام نشد.");
      setIncomingCall(null);
    } catch (error) {
      setPreviewCryptoStatus(error instanceof Error ? error.message : "رد تماس انجام نشد.", true);
    } finally {
      setIsDeclining(false);
    }
  }

  function handleAnswer() {
    if (!incomingCall || incomingCall.chatUrl.trim() === "") {
      return;
    }

    window.location.assign(incomingCall.chatUrl);
  }

  return {
    handleAnswer,
    handleDecline,
    incomingCall,
    isDeclining
  };
}
