import { useEffect, useRef, useState } from "react";
import type { PhpCurrentCall } from "@afteru/shared";
import {
  fetchPhpCallAudioChunks,
  fetchPhpCallVideoChunks,
  submitPhpCallAction
} from "../lib/phpApiClient";
import type { PhpCallAudioChunk, PhpCallVideoChunk } from "../lib/phpApiClient";
import {
  buildCallAudioFetchUrl,
  buildCallVideoFetchUrl,
  buildChatSendUrl
} from "../migrationConfig";
import {
  callSupportsRequiredFeatures,
  callVideoFileExtension,
  createCallVideoMediaRecorder,
  createVoiceMediaRecorder,
  mapCallErrorMessage,
  mapVideoCaptureError,
  videoCallSupportsRequiredFeatures,
  voiceFileExtension
} from "../migrationRuntime";
import type { MigrationRuntimeConfig } from "../migrationTypes";

const CALL_AUDIO_SEGMENT_MS = 1200;
const CALL_VIDEO_SEGMENT_MS = 1300;

export function useCallRelay(config: MigrationRuntimeConfig) {
  const [currentCall, setCurrentCall] = useState<PhpCurrentCall | null>(null);
  const [callLiveStatus, setCallLiveStatus] = useState("");
  const [isStartingVoiceCall, setIsStartingVoiceCall] = useState(false);
  const [isStartingVideoCall, setIsStartingVideoCall] = useState(false);
  const [isAnsweringCall, setIsAnsweringCall] = useState(false);
  const [isEndingCall, setIsEndingCall] = useState(false);
  const [isRecordingCallAudio, setIsRecordingCallAudio] = useState(false);
  const [isSendingCallAudio, setIsSendingCallAudio] = useState(false);
  const [isRecordingCallVideo, setIsRecordingCallVideo] = useState(false);
  const [isSendingCallVideo, setIsSendingCallVideo] = useState(false);

  const callRemoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const callRemoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const callLocalVideoRef = useRef<HTMLVideoElement | null>(null);
  const callLocalStreamRef = useRef<MediaStream | null>(null);
  const callLocalVideoStreamRef = useRef<MediaStream | null>(null);
  const callRecorderRef = useRef<MediaRecorder | null>(null);
  const callVideoRecorderRef = useRef<MediaRecorder | null>(null);
  const callTalkPressActiveRef = useRef(false);
  const callRecordingChunkStartedAtRef = useRef(0);
  const callVideoRecordingChunkStartedAtRef = useRef(0);
  const callTalkTimerRef = useRef(0);
  const callOutgoingAudioQueueRef = useRef<Array<{ blob: Blob; durationMs: number }>>([]);
  const callOutgoingAudioDrainInFlightRef = useRef(false);
  const callOutgoingVideoQueueRef = useRef<Array<{ blob: Blob; durationMs: number }>>([]);
  const callOutgoingVideoDrainInFlightRef = useRef(false);
  const callAudioPollTimerRef = useRef(0);
  const callAudioPollInFlightRef = useRef(false);
  const callVideoPollTimerRef = useRef(0);
  const callVideoPollInFlightRef = useRef(false);
  const callPlaybackQueueRef = useRef<PhpCallAudioChunk[]>([]);
  const playedCallChunkIdsRef = useRef(new Set<string>());
  const isCallChunkPlayingRef = useRef(false);
  const lastCallAudioSeqRef = useRef(0);
  const currentCallAudioSessionIdRef = useRef("");
  const callVideoPlaybackQueueRef = useRef<PhpCallVideoChunk[]>([]);
  const playedCallVideoChunkIdsRef = useRef(new Set<string>());
  const isCallVideoChunkPlayingRef = useRef(false);
  const lastCallVideoSeqRef = useRef(0);
  const currentCallVideoSessionIdRef = useRef("");
  const pendingAutoAnswerCallSessionIdRef = useRef(config.autoAnswerCallSessionId);

  function setCryptoStatus(message: string, isError = false) {
    if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === "function") {
      window.ChatCrypto.setStatus(message, isError);
    }
  }

  function stopCallTalkTimer() {
    window.clearTimeout(callTalkTimerRef.current);
    callTalkTimerRef.current = 0;
  }

  function stopCallAudioPolling() {
    window.clearTimeout(callAudioPollTimerRef.current);
    callAudioPollTimerRef.current = 0;
  }

  function stopCallVideoPolling() {
    window.clearTimeout(callVideoPollTimerRef.current);
    callVideoPollTimerRef.current = 0;
  }

  function stopCallLocalStream() {
    if (!callLocalStreamRef.current) {
      return;
    }

    callLocalStreamRef.current.getTracks().forEach((track) => {
      track.stop();
    });
    callLocalStreamRef.current = null;
  }

  function stopCallLocalVideoStream() {
    if (!callLocalVideoStreamRef.current) {
      return;
    }

    callLocalVideoStreamRef.current.getTracks().forEach((track) => {
      track.stop();
    });
    callLocalVideoStreamRef.current = null;
    if (callLocalVideoRef.current) {
      callLocalVideoRef.current.srcObject = null;
    }
  }

  function resetCallAudioPlayback() {
    stopCallAudioPolling();
    callPlaybackQueueRef.current = [];
    playedCallChunkIdsRef.current = new Set<string>();
    isCallChunkPlayingRef.current = false;
    lastCallAudioSeqRef.current = 0;
    currentCallAudioSessionIdRef.current = "";
    if (callRemoteAudioRef.current) {
      try {
        callRemoteAudioRef.current.pause();
      } catch {
      }
      callRemoteAudioRef.current.removeAttribute("src");
      callRemoteAudioRef.current.load();
    }
  }

  function resetCallVideoPlayback() {
    stopCallVideoPolling();
    callVideoPlaybackQueueRef.current = [];
    playedCallVideoChunkIdsRef.current = new Set<string>();
    isCallVideoChunkPlayingRef.current = false;
    lastCallVideoSeqRef.current = 0;
    currentCallVideoSessionIdRef.current = "";
    if (callRemoteVideoRef.current) {
      try {
        callRemoteVideoRef.current.pause();
      } catch {
      }
      callRemoteVideoRef.current.srcObject = null;
      callRemoteVideoRef.current.removeAttribute("src");
      callRemoteVideoRef.current.load();
    }
  }

  function resetCallPeerState() {
    stopCallTalkTimer();
    if (callRecorderRef.current && callRecorderRef.current.state !== "inactive") {
      try {
        callRecorderRef.current.stop();
      } catch {
      }
    }
    if (callVideoRecorderRef.current && callVideoRecorderRef.current.state !== "inactive") {
      try {
        callVideoRecorderRef.current.stop();
      } catch {
      }
    }
    callRecorderRef.current = null;
    callVideoRecorderRef.current = null;
    callTalkPressActiveRef.current = false;
    callRecordingChunkStartedAtRef.current = 0;
    callVideoRecordingChunkStartedAtRef.current = 0;
    callOutgoingAudioQueueRef.current = [];
    callOutgoingAudioDrainInFlightRef.current = false;
    callOutgoingVideoQueueRef.current = [];
    callOutgoingVideoDrainInFlightRef.current = false;
    setIsRecordingCallAudio(false);
    setIsSendingCallAudio(false);
    setIsRecordingCallVideo(false);
    setIsSendingCallVideo(false);
    stopCallLocalStream();
    stopCallLocalVideoStream();
    resetCallAudioPlayback();
    resetCallVideoPlayback();
  }

  async function ensureCallLocalStream() {
    if (callLocalStreamRef.current) {
      return callLocalStreamRef.current;
    }

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true
      }
    });
    callLocalStreamRef.current = stream;
    return stream;
  }

  async function ensureCallLocalVideoStream() {
    if (callLocalVideoStreamRef.current) {
      return callLocalVideoStreamRef.current;
    }

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true
      },
      video: {
        facingMode: "user",
        width: { ideal: 480, max: 640 },
        height: { ideal: 360, max: 480 },
        frameRate: { ideal: 10, max: 12 }
      }
    });
    callLocalVideoStreamRef.current = stream;

    if (callLocalVideoRef.current) {
      callLocalVideoRef.current.srcObject = stream;
      callLocalVideoRef.current.muted = true;
      void callLocalVideoRef.current.play().catch(() => {});
    }

    return stream;
  }

  function scheduleCallAudioPoll(delayMs: number) {
    stopCallAudioPolling();
    callAudioPollTimerRef.current = window.setTimeout(() => {
      void runCallAudioPollCycle();
    }, Math.max(300, delayMs));
  }

  function scheduleCallVideoPoll(delayMs: number) {
    stopCallVideoPolling();
    callVideoPollTimerRef.current = window.setTimeout(() => {
      void runCallVideoPollCycle();
    }, Math.max(300, delayMs));
  }

  function playNextCallChunk() {
    if (isCallChunkPlayingRef.current || !callRemoteAudioRef.current || callPlaybackQueueRef.current.length === 0) {
      return;
    }

    const nextChunk = callPlaybackQueueRef.current.shift();
    if (!nextChunk || nextChunk.streamUrl === "") {
      playNextCallChunk();
      return;
    }

    isCallChunkPlayingRef.current = true;
    setCallLiveStatus("در حال پخش صدای طرف مقابل...");
    callRemoteAudioRef.current.src = nextChunk.streamUrl;
    callRemoteAudioRef.current.play().catch(() => {
      isCallChunkPlayingRef.current = false;
      setCallLiveStatus("پخش خودکار صدای تماس ورودی مسدود شد.");
      playNextCallChunk();
    });
  }

  function playNextCallVideoChunk() {
    if (isCallVideoChunkPlayingRef.current || !callRemoteVideoRef.current || callVideoPlaybackQueueRef.current.length === 0) {
      return;
    }

    const nextChunk = callVideoPlaybackQueueRef.current.shift();
    if (!nextChunk || nextChunk.streamUrl === "") {
      playNextCallVideoChunk();
      return;
    }

    isCallVideoChunkPlayingRef.current = true;
    setCallLiveStatus("در حال پخش ویدیوی طرف مقابل...");
    callRemoteVideoRef.current.srcObject = null;
    callRemoteVideoRef.current.src = nextChunk.streamUrl;
    void callRemoteVideoRef.current.play().catch(() => {
      isCallVideoChunkPlayingRef.current = false;
      setCallLiveStatus("پخش خودکار ویدیوی تماس ورودی مسدود شد.");
      playNextCallVideoChunk();
    });
  }

  async function runCallAudioPollCycle() {
    if (
      !currentCall ||
      currentCall.status !== "active" ||
      currentCall.media_mode !== "voice_relay" ||
      currentCall.session_id === ""
    ) {
      stopCallAudioPolling();
      return;
    }

    if (callAudioPollInFlightRef.current) {
      scheduleCallAudioPoll(700);
      return;
    }

    callAudioPollInFlightRef.current = true;

    try {
      const chunks = await fetchPhpCallAudioChunks(
        buildCallAudioFetchUrl(config, currentCall.session_id, lastCallAudioSeqRef.current),
        {
          credentials: "same-origin",
          cache: "no-store"
        }
      );

      chunks.forEach((chunk) => {
        if (playedCallChunkIdsRef.current.has(chunk.id)) {
          return;
        }

        playedCallChunkIdsRef.current.add(chunk.id);
        lastCallAudioSeqRef.current = Math.max(lastCallAudioSeqRef.current, chunk.seq);
        callPlaybackQueueRef.current.push(chunk);
      });

      playNextCallChunk();
      scheduleCallAudioPoll(450);
    } catch {
      setCallLiveStatus("دریافت صدای تماس ورودی انجام نشد. تلاش دوباره...");
      scheduleCallAudioPoll(1200);
    } finally {
      callAudioPollInFlightRef.current = false;
    }
  }

  async function runCallVideoPollCycle() {
    if (
      !currentCall ||
      currentCall.status !== "active" ||
      currentCall.media_mode !== "video_relay" ||
      currentCall.session_id === ""
    ) {
      stopCallVideoPolling();
      return;
    }

    if (callVideoPollInFlightRef.current) {
      scheduleCallVideoPoll(700);
      return;
    }

    callVideoPollInFlightRef.current = true;

    try {
      const chunks = await fetchPhpCallVideoChunks(
        buildCallVideoFetchUrl(config, currentCall.session_id, lastCallVideoSeqRef.current),
        {
          credentials: "same-origin",
          cache: "no-store"
        }
      );

      chunks.forEach((chunk) => {
        if (playedCallVideoChunkIdsRef.current.has(chunk.id)) {
          return;
        }

        playedCallVideoChunkIdsRef.current.add(chunk.id);
        lastCallVideoSeqRef.current = Math.max(lastCallVideoSeqRef.current, chunk.seq);
        callVideoPlaybackQueueRef.current.push(chunk);
      });

      playNextCallVideoChunk();
      scheduleCallVideoPoll(450);
    } catch {
      setCallLiveStatus("دریافت ویدیوی تماس ورودی انجام نشد. تلاش دوباره...");
      scheduleCallVideoPoll(1200);
    } finally {
      callVideoPollInFlightRef.current = false;
    }
  }

  async function sendCallAudioChunk(blob: Blob, durationMs: number) {
    if (!currentCall || currentCall.status !== "active" || currentCall.session_id === "") {
      return;
    }

    if (blob.size <= 0) {
      return;
    }

    if (config.uploadLimits.callAudioMaxBytes > 0 && blob.size > config.uploadLimits.callAudioMaxBytes) {
      throw new Error("حجم صدای تماس از محدودیت فعلی PHP بیشتر است.");
    }

    const mimeType = blob.type || "audio/webm";
    const voiceFile = new File([blob], `call-${Date.now()}.${voiceFileExtension(mimeType)}`, {
      type: mimeType,
      lastModified: Date.now()
    });
    const body = new FormData();
    body.set("action", "call_audio_push");
    body.set("csrf_token", config.csrfToken);
    body.set("cid", config.cid);
    body.set("session_id", currentCall.session_id);
    body.set("voice", voiceFile);
    body.set("voice_duration_ms", String(durationMs));

    setIsSendingCallAudio(true);
    setCallLiveStatus("در حال ارسال صدای زنده شما...");

    try {
      await submitPhpCallAction(buildChatSendUrl(config), body, "ارسال صدای تماس انجام نشد.");
      if (!isRecordingCallAudio) {
        setCallLiveStatus("آخرین قطعه صدای تماس ارسال شد. در انتظار طرف مقابل...");
      }
    } finally {
      setIsSendingCallAudio(false);
    }
  }

  async function sendCallVideoChunk(blob: Blob, durationMs: number) {
    if (
      !currentCall ||
      currentCall.status !== "active" ||
      currentCall.session_id === "" ||
      currentCall.media_mode !== "video_relay"
    ) {
      return;
    }

    if (blob.size <= 0) {
      return;
    }

    if (config.uploadLimits.callVideoMaxBytes > 0 && blob.size > config.uploadLimits.callVideoMaxBytes) {
      throw new Error("حجم ویدیوی تماس از محدودیت فعلی PHP بیشتر است.");
    }

    const mimeType = blob.type || "video/webm";
    const videoFile = new File([blob], `call-video-${Date.now()}.${callVideoFileExtension(mimeType)}`, {
      type: mimeType,
      lastModified: Date.now()
    });
    const body = new FormData();
    body.set("action", "call_video_push");
    body.set("csrf_token", config.csrfToken);
    body.set("cid", config.cid);
    body.set("session_id", currentCall.session_id);
    body.set("video", videoFile);
    body.set("video_duration_ms", String(durationMs));

    setIsSendingCallVideo(true);
    setCallLiveStatus("در حال ارسال ویدیوی زنده شما...");

    try {
      await submitPhpCallAction(buildChatSendUrl(config), body, "ارسال ویدیوی تماس انجام نشد.");
      if (!isRecordingCallVideo) {
        setCallLiveStatus("آخرین قطعه ویدیو ارسال شد. در انتظار طرف مقابل...");
      }
    } finally {
      setIsSendingCallVideo(false);
    }
  }

  async function drainCallAudioChunkQueue() {
    if (callOutgoingAudioDrainInFlightRef.current) {
      return;
    }

    callOutgoingAudioDrainInFlightRef.current = true;

    try {
      while (callOutgoingAudioQueueRef.current.length > 0) {
        const nextChunk = callOutgoingAudioQueueRef.current.shift();
        if (!nextChunk || nextChunk.blob.size <= 0) {
          continue;
        }

        await sendCallAudioChunk(nextChunk.blob, nextChunk.durationMs);
      }
    } finally {
      callOutgoingAudioDrainInFlightRef.current = false;
    }
  }

  async function drainCallVideoChunkQueue() {
    if (callOutgoingVideoDrainInFlightRef.current) {
      return;
    }

    callOutgoingVideoDrainInFlightRef.current = true;

    try {
      while (callOutgoingVideoQueueRef.current.length > 0) {
        const nextChunk = callOutgoingVideoQueueRef.current.shift();
        if (!nextChunk || nextChunk.blob.size <= 0) {
          continue;
        }

        await sendCallVideoChunk(nextChunk.blob, nextChunk.durationMs);
      }
    } finally {
      callOutgoingVideoDrainInFlightRef.current = false;
    }
  }

  function queueCallAudioChunk(blob: Blob, durationMs: number) {
    if (blob.size <= 0) {
      return;
    }

    callOutgoingAudioQueueRef.current.push({
      blob,
      durationMs: Math.max(1, durationMs)
    });

    void drainCallAudioChunkQueue().catch((error) => {
      const nextMessage = error instanceof Error ? error.message : "ارسال صدای تماس انجام نشد.";
      setCallLiveStatus(nextMessage);
      setCryptoStatus(nextMessage, true);
    });
  }

  function queueCallVideoChunk(blob: Blob, durationMs: number) {
    if (blob.size <= 0) {
      return;
    }

    if (callOutgoingVideoQueueRef.current.length >= 2) {
      callOutgoingVideoQueueRef.current.shift();
    }

    callOutgoingVideoQueueRef.current.push({
      blob,
      durationMs: Math.max(1, durationMs)
    });

    void drainCallVideoChunkQueue().catch((error) => {
      const nextMessage = error instanceof Error ? error.message : "ارسال ویدیوی تماس انجام نشد.";
      setCallLiveStatus(nextMessage);
      setCryptoStatus(nextMessage, true);
    });
  }

  async function startCallAudioSegment(stream: MediaStream) {
    if (!callTalkPressActiveRef.current || !currentCall || currentCall.status !== "active") {
      return;
    }

    const recorder = createVoiceMediaRecorder(stream, config.uploadLimits.voiceRecordingBitsPerSecond);
    callRecorderRef.current = recorder;
    callRecordingChunkStartedAtRef.current = Date.now();
    let segmentFinalized = false;

    recorder.addEventListener("dataavailable", (event) => {
      if (segmentFinalized || !event.data || event.data.size <= 0) {
        return;
      }

      segmentFinalized = true;
      queueCallAudioChunk(event.data, Date.now() - callRecordingChunkStartedAtRef.current);
    });

    recorder.addEventListener("stop", () => {
      if (callRecorderRef.current === recorder) {
        callRecorderRef.current = null;
      }
      callRecordingChunkStartedAtRef.current = 0;

      if (callTalkPressActiveRef.current && currentCall && currentCall.status === "active") {
        void startCallAudioSegment(stream);
        return;
      }

      setIsRecordingCallAudio(false);
      if (!isSendingCallAudio) {
        setCallLiveStatus("در انتظار طرف مقابل...");
      }
    }, { once: true });

    recorder.start();
    window.setTimeout(() => {
      if (callRecorderRef.current !== recorder || recorder.state === "inactive") {
        return;
      }

      try {
        recorder.stop();
      } catch {
      }
    }, CALL_AUDIO_SEGMENT_MS);
  }

  async function startCallVideoSegment(stream: MediaStream) {
    if (!currentCall || currentCall.status !== "active" || currentCall.media_mode !== "video_relay") {
      return;
    }

    const recorder = createCallVideoMediaRecorder(stream);
    callVideoRecorderRef.current = recorder;
    callVideoRecordingChunkStartedAtRef.current = Date.now();
    let segmentFinalized = false;

    recorder.addEventListener("dataavailable", (event) => {
      if (segmentFinalized || !event.data || event.data.size <= 0) {
        return;
      }

      segmentFinalized = true;
      queueCallVideoChunk(event.data, Date.now() - callVideoRecordingChunkStartedAtRef.current);
    });

    recorder.addEventListener("stop", () => {
      if (callVideoRecorderRef.current === recorder) {
        callVideoRecorderRef.current = null;
      }
      callVideoRecordingChunkStartedAtRef.current = 0;

      if (currentCall && currentCall.status === "active" && currentCall.media_mode === "video_relay") {
        void startCallVideoSegment(stream).catch((error) => {
          setIsRecordingCallVideo(false);
          const nextMessage = error instanceof Error ? error.message : "ادامه ضبط ویدیوی زنده انجام نشد.";
          setCallLiveStatus(nextMessage);
        });
        return;
      }

      setIsRecordingCallVideo(false);
      void drainCallVideoChunkQueue().catch((error) => {
        const nextMessage = error instanceof Error ? error.message : "ارسال ویدیوی تماس انجام نشد.";
        setCallLiveStatus(nextMessage);
      });
    }, { once: true });

    recorder.start();
    setIsRecordingCallVideo(true);
    window.setTimeout(() => {
      if (callVideoRecorderRef.current !== recorder || recorder.state === "inactive") {
        return;
      }

      try {
        recorder.stop();
      } catch {
      }
    }, Math.min(CALL_VIDEO_SEGMENT_MS, Math.max(900, config.uploadLimits.callVideoMaxDurationSeconds * 1000)));
  }

  async function startCallVideoCapture() {
    if (
      isRecordingCallVideo ||
      callVideoRecorderRef.current ||
      !currentCall ||
      currentCall.status !== "active" ||
      currentCall.media_mode !== "video_relay"
    ) {
      return;
    }

    if (!videoCallSupportsRequiredFeatures()) {
      throw new Error("این مرورگر از رله زنده ویدیو پشتیبانی نمی‌کند.");
    }

    const stream = await ensureCallLocalVideoStream();
    if (!currentCall || currentCall.status !== "active" || currentCall.media_mode !== "video_relay") {
      return;
    }

    setCallLiveStatus("در حال همگام‌سازی ویدیوی زنده...");
    await startCallVideoSegment(stream);
  }

  async function beginCallTalkCapture() {
    if (!currentCall || currentCall.status !== "active" || isRecordingCallAudio) {
      return;
    }

    if (!callSupportsRequiredFeatures()) {
      const nextMessage = "این مرورگر از رله زنده صدا پشتیبانی نمی‌کند.";
      setCallLiveStatus(nextMessage);
      setCryptoStatus(nextMessage, true);
      return;
    }

    try {
      const stream = await ensureCallLocalStream();
      if (!callTalkPressActiveRef.current) {
        return;
      }

      setIsRecordingCallAudio(true);
      setCallLiveStatus("در حال صحبت زنده...");
      await startCallAudioSegment(stream);
      stopCallTalkTimer();
      callTalkTimerRef.current = window.setTimeout(() => {
        callTalkPressActiveRef.current = false;
        stopCallTalkCapture();
      }, config.uploadLimits.callAudioMaxDurationSeconds * 1000);
    } catch {
      callTalkPressActiveRef.current = false;
      setIsRecordingCallAudio(false);
      setCallLiveStatus("شروع ضبط میکروفون تماس انجام نشد.");
    }
  }

  function stopCallTalkCapture() {
    stopCallTalkTimer();

    if (!callRecorderRef.current || callRecorderRef.current.state === "inactive") {
      callTalkPressActiveRef.current = false;
      setIsRecordingCallAudio(false);
      return;
    }

    try {
      callRecorderRef.current.stop();
    } catch {
      callTalkPressActiveRef.current = false;
      setIsRecordingCallAudio(false);
      callRecorderRef.current = null;
    }
  }

  function toggleCallTalkCapture() {
    if (!currentCall || currentCall.status !== "active" || currentCall.media_mode !== "voice_relay") {
      return;
    }

    if (isRecordingCallAudio || callTalkPressActiveRef.current) {
      callTalkPressActiveRef.current = false;
      stopCallTalkCapture();
      return;
    }

    callTalkPressActiveRef.current = true;
    void beginCallTalkCapture();
  }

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
      setCryptoStatus(nextMessage, true);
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

      setCurrentCall(await submitPhpCallAction(buildChatSendUrl(config), body, "شروع تماس صوتی انجام نشد."));
    } catch (error) {
      const nextMessage = mapCallErrorMessage(
        error instanceof Error ? error.message : "",
        "شروع تماس صوتی انجام نشد."
      );
      setCallLiveStatus(nextMessage);
      setCryptoStatus(nextMessage, true);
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
      setCryptoStatus(nextMessage, true);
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

      setCurrentCall(await submitPhpCallAction(buildChatSendUrl(config), body, "شروع تماس تصویری انجام نشد."));
    } catch (error) {
      resetCallPeerState();
      const nextMessage = mapVideoCaptureError(error, "شروع تماس تصویری انجام نشد.");
      setCallLiveStatus(nextMessage);
      setCryptoStatus(nextMessage, true);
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
      setCryptoStatus(nextMessage, true);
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

      setCurrentCall(await submitPhpCallAction(buildChatSendUrl(config), body, "پاسخ به تماس صوتی انجام نشد."));
    } catch (error) {
      const nextMessage = mapCallErrorMessage(
        error instanceof Error ? error.message : "",
        "پاسخ به تماس صوتی انجام نشد."
      );
      setCallLiveStatus(nextMessage);
      setCryptoStatus(nextMessage, true);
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
      setCryptoStatus(nextMessage, true);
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

      setCurrentCall(await submitPhpCallAction(buildChatSendUrl(config), body, "پاسخ به تماس تصویری انجام نشد."));
    } catch (error) {
      resetCallPeerState();
      const nextMessage = mapVideoCaptureError(error, "پاسخ به تماس تصویری انجام نشد.");
      setCallLiveStatus(nextMessage);
      setCryptoStatus(nextMessage, true);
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

      setCurrentCall(await submitPhpCallAction(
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
      setCryptoStatus(nextMessage, true);
    } finally {
      setIsEndingCall(false);
    }
  }

  function handleRemoteAudioEnded() {
    isCallChunkPlayingRef.current = false;
    if (!isRecordingCallAudio && !isSendingCallAudio) {
      setCallLiveStatus("در انتظار طرف مقابل...");
    }
    playNextCallChunk();
  }

  function handleRemoteAudioError() {
    isCallChunkPlayingRef.current = false;
    setCallLiveStatus("پخش صدای تماس ورودی انجام نشد.");
    playNextCallChunk();
  }

  function handleRemoteVideoEnded() {
    isCallVideoChunkPlayingRef.current = false;
    if (!isRecordingCallVideo && !isSendingCallVideo) {
      setCallLiveStatus("در انتظار ویدیوی طرف مقابل...");
    }
    playNextCallVideoChunk();
  }

  function handleRemoteVideoError() {
    isCallVideoChunkPlayingRef.current = false;
    setCallLiveStatus("پخش ویدیوی تماس ورودی انجام نشد.");
    playNextCallVideoChunk();
  }

  function handleRemoteVideoPlaying() {
    isCallVideoChunkPlayingRef.current = true;
    if (!isSendingCallVideo) {
      setCallLiveStatus("در حال دریافت ویدیوی طرف مقابل...");
    }
  }

  useEffect(() => {
    pendingAutoAnswerCallSessionIdRef.current = config.autoAnswerCallSessionId;
  }, [config.autoAnswerCallSessionId]);

  useEffect(() => {
    return () => {
      resetCallPeerState();
    };
  }, []);

  useEffect(() => {
    if (!currentCall) {
      setCallLiveStatus("");
      resetCallPeerState();
      return;
    }

    if (currentCall.status === "active" && currentCall.media_mode === "voice_relay") {
      if (currentCallAudioSessionIdRef.current !== currentCall.session_id) {
        resetCallAudioPlayback();
        currentCallAudioSessionIdRef.current = currentCall.session_id;
      }
      if (!isRecordingCallAudio && !isSendingCallAudio) {
        setCallLiveStatus("در انتظار طرف مقابل...");
      }
      scheduleCallAudioPoll(250);
      return;
    }

    if (currentCall.status === "active" && currentCall.media_mode === "video_relay") {
      if (currentCallVideoSessionIdRef.current !== currentCall.session_id) {
        resetCallVideoPlayback();
        currentCallVideoSessionIdRef.current = currentCall.session_id;
      }
      if (!isRecordingCallVideo && !isSendingCallVideo) {
        setCallLiveStatus("در انتظار ویدیوی طرف مقابل...");
      }
      scheduleCallVideoPoll(250);
      void startCallVideoCapture().catch((error) => {
        const nextMessage = mapVideoCaptureError(error, "شروع ضبط رله ویدیو انجام نشد.");
        setCallLiveStatus(nextMessage);
        setCryptoStatus(nextMessage, true);
      });
      return;
    }

    if (currentCall.status === "ringing" && currentCall.media_mode === "video_relay") {
      setCallLiveStatus("");
      return;
    }

    if (currentCall.status === "ringing") {
      setCallLiveStatus("");
      resetCallPeerState();
      return;
    }

    if (currentCall.status === "declined" || currentCall.status === "ended") {
      setCallLiveStatus("");
      resetCallPeerState();
    }
  }, [currentCall, isRecordingCallAudio, isSendingCallAudio, isRecordingCallVideo, isSendingCallVideo]);

  useEffect(() => {
    if (!callLocalVideoRef.current || !callLocalVideoStreamRef.current) {
      return;
    }

    if (callLocalVideoRef.current.srcObject !== callLocalVideoStreamRef.current) {
      callLocalVideoRef.current.srcObject = callLocalVideoStreamRef.current;
    }
    callLocalVideoRef.current.muted = true;
    void callLocalVideoRef.current.play().catch(() => {});
  }, [currentCall]);

  useEffect(() => {
    const pendingSessionId = pendingAutoAnswerCallSessionIdRef.current;
    if (
      pendingSessionId === "" ||
      !currentCall ||
      currentCall.session_id !== pendingSessionId ||
      currentCall.status !== "ringing" ||
      currentCall.recipient.trim().toLowerCase() !== config.myEmail.trim().toLowerCase() ||
      isAnsweringCall ||
      isStartingVoiceCall ||
      isStartingVideoCall
    ) {
      return;
    }

    pendingAutoAnswerCallSessionIdRef.current = "";
    if (currentCall.media_mode === "video_relay") {
      void answerIncomingVideoCall();
      return;
    }
    if (currentCall.media_mode === "voice_relay") {
      void answerIncomingCall();
    }
  }, [currentCall, config.myEmail, isAnsweringCall, isStartingVideoCall, isStartingVoiceCall]);

  return {
    answerIncomingCall,
    answerIncomingVideoCall,
    callLiveStatus,
    callLocalVideoRef,
    callRemoteAudioRef,
    callRemoteVideoRef,
    currentCall,
    endCurrentCall,
    handleRemoteAudioEnded,
    handleRemoteAudioError,
    handleRemoteVideoEnded,
    handleRemoteVideoError,
    handleRemoteVideoPlaying,
    isAnsweringCall,
    isEndingCall,
    isRecordingCallAudio,
    isRecordingCallVideo,
    isSendingCallAudio,
    isSendingCallVideo,
    isStartingVideoCall,
    isStartingVoiceCall,
    setCurrentCall,
    startVideoCall,
    startVoiceCall,
    toggleCallTalkCapture
  };
}
