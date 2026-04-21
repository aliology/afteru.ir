import type { Dispatch, SetStateAction } from "react";
import type { PhpCurrentCall } from "@afteru/shared";
import { migrationCallApi } from "../lib/migrationGateway";
import { buildChatSendUrl } from "../migrationConfig";
import {
  callSupportsRequiredFeatures,
  mapCallErrorMessage,
  mapVideoCaptureError,
  videoCallSupportsRequiredFeatures
} from "../migrationRuntime";
import { setPreviewCryptoStatus } from "../preview/chatCrypto";
import type { MigrationRuntimeConfig } from "../migrationTypes";
import type { ChatCallActionsController } from "./chatPreviewControllerTypes";

interface UseCallRelayActionsParams {
  config: MigrationRuntimeConfig;
  currentCall: PhpCurrentCall | null;
  isAnsweringCall: boolean;
  isEndingCall: boolean;
  isStartingVideoCall: boolean;
  isStartingVoiceCall: boolean;
  resetCallPeerState: () => void;
  ensureCallLocalVideoStream: () => Promise<MediaStream>;
  setCallLiveStatus: Dispatch<SetStateAction<string>>;
  setCurrentCall: Dispatch<SetStateAction<PhpCurrentCall | null>>;
  setIsAnsweringCall: Dispatch<SetStateAction<boolean>>;
  setIsEndingCall: Dispatch<SetStateAction<boolean>>;
  setIsStartingVideoCall: Dispatch<SetStateAction<boolean>>;
  setIsStartingVoiceCall: Dispatch<SetStateAction<boolean>>;
}

export function useCallRelayActions({
  config,
  currentCall,
  isAnsweringCall,
  isEndingCall,
  isStartingVideoCall,
  isStartingVoiceCall,
  resetCallPeerState,
  ensureCallLocalVideoStream,
  setCallLiveStatus,
  setCurrentCall,
  setIsAnsweringCall,
  setIsEndingCall,
  setIsStartingVideoCall,
  setIsStartingVoiceCall
}: UseCallRelayActionsParams): ChatCallActionsController {
  async function startVoiceCall() {
    if (
      config.threadType !== "direct" ||
      isStartingVoiceCall ||
      isStartingVideoCall ||
      isAnsweringCall ||
      isEndingCall ||
      (currentCall && (currentCall.status === "ringing" || currentCall.status === "active"))
    ) {
      return;
    }

    if (!callSupportsRequiredFeatures()) {
      const nextMessage = "این مرورگر از جریان تماس صوتی رله PHP پشتیبانی نمی‌کند.";
      setCallLiveStatus(nextMessage);
      setPreviewCryptoStatus(nextMessage, true);
      return;
    }

    try {
      setIsStartingVoiceCall(true);
      setCallLiveStatus("");
      resetCallPeerState();

      const body = new FormData();
      body.set("action", "call_start");
      body.set("csrf_token", config.csrfToken);
      body.set("cid", config.cid);
      body.set("media_mode", "voice_relay");
      body.set("offer", JSON.stringify({
        type: "offer",
        sdp: "relay-call"
      }));

      setCurrentCall(await migrationCallApi.submitAction(buildChatSendUrl(config), body, "شروع تماس صوتی انجام نشد."));
    } catch (error) {
      const nextMessage = mapCallErrorMessage(
        error instanceof Error ? error.message : "",
        "شروع تماس صوتی انجام نشد."
      );
      setCallLiveStatus(nextMessage);
      setPreviewCryptoStatus(nextMessage, true);
    } finally {
      setIsStartingVoiceCall(false);
    }
  }

  async function startVideoCall() {
    if (
      config.threadType !== "direct" ||
      isStartingVoiceCall ||
      isStartingVideoCall ||
      isAnsweringCall ||
      isEndingCall ||
      (currentCall && (currentCall.status === "ringing" || currentCall.status === "active"))
    ) {
      return;
    }

    if (!videoCallSupportsRequiredFeatures()) {
      const nextMessage = "این مرورگر از جریان رله تصویری PHP پشتیبانی نمی‌کند.";
      setCallLiveStatus(nextMessage);
      setPreviewCryptoStatus(nextMessage, true);
      return;
    }

    try {
      setIsStartingVideoCall(true);
      setCallLiveStatus("");
      resetCallPeerState();
      await ensureCallLocalVideoStream();

      const body = new FormData();
      body.set("action", "call_start");
      body.set("csrf_token", config.csrfToken);
      body.set("cid", config.cid);
      body.set("media_mode", "video_relay");
      body.set("offer", JSON.stringify({
        type: "offer",
        sdp: "relay-video"
      }));

      setCurrentCall(await migrationCallApi.submitAction(buildChatSendUrl(config), body, "شروع تماس تصویری انجام نشد."));
    } catch (error) {
      resetCallPeerState();
      const nextMessage = mapVideoCaptureError(error, "شروع تماس تصویری انجام نشد.");
      setCallLiveStatus(nextMessage);
      setPreviewCryptoStatus(nextMessage, true);
    } finally {
      setIsStartingVideoCall(false);
    }
  }

  async function answerIncomingCall() {
    if (
      config.threadType !== "direct" ||
      !currentCall ||
      currentCall.status !== "ringing" ||
      currentCall.recipient.trim().toLowerCase() !== config.myEmail.trim().toLowerCase() ||
      currentCall.media_mode !== "voice_relay" ||
      isAnsweringCall ||
      isStartingVoiceCall ||
      isStartingVideoCall
    ) {
      return;
    }

    if (!callSupportsRequiredFeatures()) {
      const nextMessage = "این مرورگر از جریان تماس صوتی رله PHP پشتیبانی نمی‌کند.";
      setCallLiveStatus(nextMessage);
      setPreviewCryptoStatus(nextMessage, true);
      return;
    }

    try {
      setIsAnsweringCall(true);
      resetCallPeerState();

      const body = new FormData();
      body.set("action", "call_answer");
      body.set("csrf_token", config.csrfToken);
      body.set("cid", config.cid);
      body.set("session_id", currentCall.session_id);
      body.set("answer", JSON.stringify({
        type: "answer",
        sdp: "relay-call"
      }));

      setCurrentCall(await migrationCallApi.submitAction(buildChatSendUrl(config), body, "پاسخ به تماس صوتی انجام نشد."));
    } catch (error) {
      const nextMessage = mapCallErrorMessage(
        error instanceof Error ? error.message : "",
        "پاسخ به تماس صوتی انجام نشد."
      );
      setCallLiveStatus(nextMessage);
      setPreviewCryptoStatus(nextMessage, true);
    } finally {
      setIsAnsweringCall(false);
    }
  }

  async function answerIncomingVideoCall() {
    if (
      config.threadType !== "direct" ||
      !currentCall ||
      currentCall.status !== "ringing" ||
      currentCall.recipient.trim().toLowerCase() !== config.myEmail.trim().toLowerCase() ||
      currentCall.media_mode !== "video_relay" ||
      isAnsweringCall ||
      isStartingVoiceCall ||
      isStartingVideoCall
    ) {
      return;
    }

    if (!videoCallSupportsRequiredFeatures()) {
      const nextMessage = "این مرورگر از جریان رله تصویری PHP پشتیبانی نمی‌کند.";
      setCallLiveStatus(nextMessage);
      setPreviewCryptoStatus(nextMessage, true);
      return;
    }

    try {
      setIsAnsweringCall(true);
      await ensureCallLocalVideoStream();

      const body = new FormData();
      body.set("action", "call_answer");
      body.set("csrf_token", config.csrfToken);
      body.set("cid", config.cid);
      body.set("session_id", currentCall.session_id);
      body.set("answer", JSON.stringify({
        type: "answer",
        sdp: "relay-video"
      }));

      setCurrentCall(await migrationCallApi.submitAction(buildChatSendUrl(config), body, "پاسخ به تماس تصویری انجام نشد."));
    } catch (error) {
      resetCallPeerState();
      const nextMessage = mapVideoCaptureError(error, "پاسخ به تماس تصویری انجام نشد.");
      setCallLiveStatus(nextMessage);
      setPreviewCryptoStatus(nextMessage, true);
    } finally {
      setIsAnsweringCall(false);
    }
  }

  async function endCurrentCall(nextAction: "call_decline" | "call_end") {
    if (config.threadType !== "direct" || !currentCall || isEndingCall) {
      return;
    }

    try {
      setIsEndingCall(true);

      const body = new FormData();
      body.set("action", nextAction);
      body.set("csrf_token", config.csrfToken);
      body.set("cid", config.cid);
      body.set("session_id", currentCall.session_id);

      setCurrentCall(await migrationCallApi.submitAction(
        buildChatSendUrl(config),
        body,
        nextAction === "call_decline" ? "رد تماس انجام نشد." : "پایان تماس انجام نشد."
      ));
    } catch (error) {
      const nextMessage = mapCallErrorMessage(
        error instanceof Error ? error.message : "",
        nextAction === "call_decline" ? "رد تماس انجام نشد." : "پایان تماس انجام نشد."
      );
      setCallLiveStatus(nextMessage);
      setPreviewCryptoStatus(nextMessage, true);
    } finally {
      setIsEndingCall(false);
    }
  }

  return {
    answerIncomingCall,
    answerIncomingVideoCall,
    endCurrentCall,
    startVideoCall,
    startVoiceCall
  };
}
