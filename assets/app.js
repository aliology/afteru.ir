document.addEventListener('DOMContentLoaded', function() {
    const chatBox = document.getElementById('chat-box');
    const form = document.getElementById('chat-form');
    const msgInput = document.getElementById('msg');
    const sendButton = document.getElementById('send-btn');
    const imageInput = document.getElementById('image-input');
    const attachImageButton = document.getElementById('attach-image-button');
    const stickerButton = document.getElementById('chat-sticker-button');
    const stickerBackdrop = document.getElementById('chat-sticker-backdrop');
    const stickerPicker = document.getElementById('chat-sticker-picker');
    const stickerGrid = document.getElementById('chat-sticker-grid');
    const stickerCloseButton = document.getElementById('chat-sticker-close');
    const attachmentPreview = document.getElementById('chat-attachment-preview');
    const attachmentThumb = document.getElementById('chat-attachment-thumb');
    const attachmentVideo = document.getElementById('chat-attachment-video');
    const attachmentName = document.getElementById('chat-attachment-name');
    const attachmentNote = document.getElementById('chat-attachment-note');
    const attachmentRemoveButton = document.getElementById('chat-attachment-remove');
    const editBar = document.getElementById('chat-edit-bar');
    const editLabel = document.getElementById('chat-edit-label');
    const pageToast = document.getElementById('chat-page-toast');
    const imageModal = document.getElementById('chat-image-modal');
    const imageModalBackdrop = document.getElementById('chat-image-modal-backdrop');
    const imageModalImage = document.getElementById('chat-image-modal-image');
    const imageModalClose = document.getElementById('chat-image-modal-close');
    const imageModalSave = document.getElementById('chat-image-modal-save');
    const imageModalDialog = imageModal ? imageModal.querySelector('.chat-image-modal-dialog') : null;
    const videoModal = document.getElementById('chat-video-modal');
    const videoModalBackdrop = document.getElementById('chat-video-modal-backdrop');
    const videoModalVideo = document.getElementById('chat-video-modal-video');
    const videoModalClose = document.getElementById('chat-video-modal-close');
    const videoModalSave = document.getElementById('chat-video-modal-save');
    const videoModalProgress = document.getElementById('chat-video-modal-progress');
    const videoModalPlayBtn = document.getElementById('chat-video-modal-play');
    const videoModalTimeEl = document.getElementById('chat-video-modal-time');
    const videoModalSeekBack = document.getElementById('chat-video-modal-seek-back');
    const videoModalSeekFwd = document.getElementById('chat-video-modal-seek-fwd');
    const profileModal = document.getElementById('chat-profile-modal');
    const profileModalBackdrop = document.getElementById('chat-profile-modal-backdrop');
    const profileModalClose = document.getElementById('chat-profile-modal-close');
    const profileTrigger = document.getElementById('chat-profile-trigger');
    const profileNameButton = document.getElementById('chat-profile-name-button');
    const sendIcon = document.getElementById('send-icon');
    const micIcon = document.getElementById('mic-icon');
    const replyBar = document.getElementById('chat-reply-bar');
    const replyAuthor = document.getElementById('chat-reply-author');
    const replyText = document.getElementById('chat-reply-text');
    const replyCancelButton = document.getElementById('chat-reply-cancel');
    const voiceModal = document.getElementById('chat-voice-modal');
    const voiceModalStatus = document.getElementById('chat-voice-modal-status');
    const voiceModalTimer = document.getElementById('chat-voice-modal-timer');
    const voiceModalSendButton = document.getElementById('chat-voice-modal-send');
    const voiceModalCancelButton = document.getElementById('chat-voice-modal-cancel');
    const callToggleButton = document.getElementById('chat-call-toggle');
    const callPanel = document.getElementById('chat-call-panel');
    const videoCallButton = document.getElementById('chat-video-call-button');
    const specialVideoCallButton = document.getElementById('chat-special-video-call-button');
    const videoOverlay = document.getElementById('chat-video-overlay');
    const videoTitle = document.getElementById('chat-video-title');
    const videoStatus = document.getElementById('chat-video-status');
    const videoNote = document.getElementById('chat-video-note');
    const videoStage = videoOverlay ? videoOverlay.querySelector('.chat-video-stage') : null;
    const videoRemote = document.getElementById('chat-video-remote');
    const videoRemoteFreeze = document.getElementById('chat-video-remote-freeze');
    const videoRemotePlaceholder = document.getElementById('chat-video-remote-placeholder');
    const videoLocal = document.getElementById('chat-video-local');
    const videoAnswerButton = document.getElementById('chat-video-answer');
    const videoDeclineButton = document.getElementById('chat-video-decline');
    const videoHangupButton = document.getElementById('chat-video-hangup');
    const callButton = document.getElementById('chat-call-button');
    const callOverlay = document.getElementById('chat-call-overlay');
    const callTitle = document.getElementById('chat-call-title');
    const callStatus = document.getElementById('chat-call-status');
    const callAnswerButton = document.getElementById('chat-call-answer');
    const callDeclineButton = document.getElementById('chat-call-decline');
    const callHangupButton = document.getElementById('chat-call-hangup');
    const callLivePanel = document.getElementById('chat-call-live');
    const callPttButton = document.getElementById('chat-call-ptt-button');
    const callLiveStatus = document.getElementById('chat-call-live-status');
    const callRemoteAudio = document.getElementById('chat-call-remote-audio');

    if (!chatBox || !form || !msgInput || !sendButton) {
        return;
    }

    const dateFloatNode = document.getElementById('chat-date-float');
    let dateFloatHideTimer = null;

    function playNotificationChime() {
        if (localStorage.getItem('notif_pref_sound') !== '1') return;
        try {
            const ctx = new (window.AudioContext || window.webkitAudioContext)();
            [[880, 0], [1174.66, 0.13], [1760, 0.26]].forEach(function(note) {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.type = 'sine';
                osc.frequency.value = note[0];
                const t = ctx.currentTime + note[1];
                gain.gain.setValueAtTime(0, t);
                gain.gain.linearRampToValueAtTime(0.32, t + 0.015);
                gain.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
                osc.start(t);
                osc.stop(t + 0.42);
            });
        } catch (e) {}
    }

    function triggerNotificationVibration() {
        if (localStorage.getItem('notif_pref_vibrate') !== '1') return;
        try {
            if (typeof navigator.vibrate === 'function') {
                navigator.vibrate([200, 80, 200]);
            }
        } catch (e) {}
    }

    let chatWindowFocused = true;
    let lastMsgTime = 0;
    let oldestLoadedCursorTime = 0;
    let hasOlderHistory = false;
    let isLoadingOlderHistory = false;
    let keepAutoScroll = true;
    let chatReady = false;
    const isGroupChat = window.CHAT_TYPE === 'group';
    let editingMessageId = '';
    let replyingToMessage = null;
    let longPressTimer = null;
    let selectedImageFile = null;
    let selectedVideoFile = null;
    let selectedAudioFile = null;
    let selectedPdfFile = null;
    let selectedImagePreviewUrl = '';
    let peerLastReadTime = 0;
    const initialThreadLastRead = Math.max(0, Number(window.THREAD_LAST_READ_BEFORE_OPEN || 0));
    let hasAppliedInitialScrollPosition = false;
    let isUploadingImage = false;
    let isUploadingVoice = false;
    let isPreparingImage = false;
    let isSubmittingMessage = false;
    let isRecordingVoice = false;
    let isVoiceCapturePending = false;
    let toastTimer = null;
    let imageModalDragState = null;
    let pendingUploadNode = null;
    let renderedMessageIds = new Set();
    let messageLookup = new Map();
    let activeRecorder = null;
    let activeRecorderStream = null;
    let activeRecordingMimeType = '';
    let activeRecordingChunks = [];
    let recordingStartedAt = 0;
    let recordingTicker = null;
    let voiceStartPressTimer = null;
    let suppressNextVoiceClick = false;
    let markedVoicePlaybackIds = new Set();
    const lowBandwidth = !!(window.SitePerformance && window.SitePerformance.isLowBandwidthConnection());
    const canUploadVideo = !!window.CHAT_ENABLE_VIDEO_UPLOADS;
    const canUseVoiceMessages = !!window.CHAT_ENABLE_VOICE_MESSAGES;
    const canUseVoiceCalls = !isGroupChat && !!window.CHAT_ENABLE_VOICE_CALLS;
    const canUseVideoCalls = !isGroupChat && !!window.CHAT_ENABLE_VIDEO_CALLS;
    const canUseSpecialVideoCalls = !isGroupChat && !!window.CHAT_ENABLE_SPECIAL_VIDEO_CALLS;
    const CHAT_POLL_ACTIVE_MS = lowBandwidth ? 10000 : 6500;
    const CHAT_POLL_HIDDEN_MS = lowBandwidth ? 45000 : 30000;
    const CHAT_POLL_ERROR_MS = lowBandwidth ? 60000 : 40000;
    const CALL_AUDIO_SEGMENT_MS = 1200;
    const CALL_VIDEO_SEGMENT_MS = lowBandwidth ? 1600 : 1300;
    let chatPollTimer = null;
    let chatPollInFlight = false;
    let currentCall = null;
    let pendingCallMediaMode = '';
    let callLocalStream = null;
    let videoPeerConnection = null;
    let videoLocalStream = null;
    let videoRemoteStream = null;
    let videoRemoteDescriptionSessionId = '';
    let isStartingCall = false;
    let isAnsweringCall = false;
    let isEndingCall = false;
    let callOverlayTimer = null;
    let lastIncomingCallNotificationId = '';
    let dismissedTerminalCallSessionIds = new Set();
    let callAudioPollTimer = null;
    let callAudioPollInFlight = false;
    let lastCallAudioSeq = 0;
    let encryptedMessageUnlockAttempted = false;

    function currentNotificationThreadId() {
        if (isGroupChat) {
            const groupId = String(window.GROUP_ID || '').trim();
            return groupId ? 'group:' + groupId : '';
        }

        const otherEmail = String(window.OTHER_EMAIL || '').trim().toLowerCase();
        return otherEmail ? 'direct:' + otherEmail : '';
    }

    function clearCurrentThreadTabAttention() {
        if (!window.SiteTabAttention || typeof window.SiteTabAttention.markThreadRead !== 'function') {
            return;
        }

        const threadId = currentNotificationThreadId();
        if (!threadId) {
            return;
        }

        window.SiteTabAttention.markThreadRead(threadId);
    }

    function messageLoaderNode() {
        let loader = document.getElementById('chat-message-loader');
        if (loader || !chatBox || !chatBox.parentNode) {
            return loader;
        }

        loader = document.createElement('div');
        loader.id = 'chat-message-loader';
        loader.className = 'chat-message-loader';
        loader.hidden = true;
        loader.setAttribute('aria-live', 'polite');
        loader.innerHTML = [
            '<div class="app-page-loader-spinner" aria-hidden="true"></div>',
            '<div class="app-page-loader-text">در حال بارگذاری پیام‌ها...</div>'
        ].join('');
        chatBox.parentNode.insertBefore(loader, chatBox);
        return loader;
    }

    function showMessageLoader(message) {
        const loader = messageLoaderNode();
        if (!loader) {
            return;
        }

        const textNode = loader.querySelector('.app-page-loader-text');
        if (textNode && message) {
            textNode.textContent = String(message);
        }

        loader.hidden = false;
        loader.classList.remove('is-hidden');
        messageLoaderVisible = true;
    }

    function hideMessageLoader() {
        if (messageLoaderTimer) {
            window.clearTimeout(messageLoaderTimer);
            messageLoaderTimer = null;
        }

        const loader = document.getElementById('chat-message-loader');
        if (!loader) {
            messageLoaderVisible = false;
            return;
        }

        loader.classList.add('is-hidden');
        messageLoaderVisible = false;
        window.setTimeout(function() {
            if (!messageLoaderVisible) {
                loader.hidden = true;
            }
        }, 220);
    }

    function queueMessageLoader(message, delayMs) {
        if (messageLoaderTimer) {
            window.clearTimeout(messageLoaderTimer);
        }

        messageLoaderTimer = window.setTimeout(function() {
            messageLoaderTimer = null;
            showMessageLoader(message);
        }, Math.max(0, Number(delayMs || 0)));
    }

    let currentCallAudioSessionId = '';
    let callPlaybackQueue = [];
    let playedCallChunkIds = new Set();
    let isCallChunkPlaying = false;
    let pendingAutoAnswerSessionId = String(window.CHAT_AUTO_ANSWER_SESSION_ID || '').trim();
    let callRecorder = null;
    let callRecordingChunks = [];
    let callRecordingStartedAt = 0;
    let callRecordingChunkStartedAt = 0;
    let callTalkPressActive = false;
    let callTalkTimer = null;
    let isRecordingCallAudio = false;
    let isSendingCallAudio = false;
    let callOutgoingChunkQueue = [];
    let callOutgoingChunkDrainInFlight = false;
    let callVideoPollTimer = null;
    let callVideoPollInFlight = false;
    let lastCallVideoSeq = 0;
    let currentCallVideoSessionId = '';
    let callVideoPlaybackQueue = [];
    let playedCallVideoChunkIds = new Set();
    let isCallVideoChunkPlaying = false;
    let specialVideoSessionId = '';
    let specialVideoRoom = '';
    let specialVideoRole = '';
    let specialVideoActive = false;
    let specialVideoLocalStream = null;
    let specialVideoRemoteImage = null;
    let specialVideoCanvas = null;
    let specialVideoCanvasContext = null;
    let specialVideoAudioMime = '';
    let specialVideoRemoteAudioSeq = 0;
    let specialVideoAudioQueue = [];
    let specialVideoAudioPlaying = false;
    let specialVideoAudioInFlight = new Set();
    let videoRecorder = null;
    let videoRecordingChunkStartedAt = 0;
    let isRecordingCallVideo = false;
    let isSendingCallVideo = false;
    let isStartingCallVideoCapture = false;
    let callOutgoingVideoQueue = [];
    let callOutgoingVideoDrainInFlight = false;
    let hasFrozenRemoteFrame = false;
    let localVideoDragState = null;
    let stickerPickerCloseTimer = null;
    let messageLoaderTimer = null;
    let messageLoaderVisible = false;
    const quickReactionEmojis = ['❤️', '👍', '😂', '🔥', '😮', '😢'];
    const stickerPack = [
        { emoji: '😀', label: 'خنده' },
        { emoji: '😁', label: 'شاد' },
        { emoji: '😂', label: 'خنده شدید' },
        { emoji: '🤣', label: 'از خنده' },
        { emoji: '😊', label: 'لبخند' },
        { emoji: '😍', label: 'عاشق' },
        { emoji: '😘', label: 'بوس' },
        { emoji: '😎', label: 'خفن' },
        { emoji: '🥳', label: 'جشن' },
        { emoji: '🤩', label: 'هیجان' },
        { emoji: '😇', label: 'معصوم' },
        { emoji: '🙂', label: 'آرام' },
        { emoji: '😉', label: 'چشمک' },
        { emoji: '🤔', label: 'فکر' },
        { emoji: '😴', label: 'خواب' },
        { emoji: '😢', label: 'ناراحت' },
        { emoji: '😭', label: 'گریه' },
        { emoji: '😡', label: 'عصبانی' },
        { emoji: '🥺', label: 'ملتمس' },
        { emoji: '😱', label: 'شوکه' },
        { emoji: '👍', label: 'اوکی' },
        { emoji: '👏', label: 'تشویق' },
        { emoji: '🙏', label: 'ممنون' },
        { emoji: '❤️', label: 'قلب' },
        { emoji: '🔥', label: 'آتش' },
        { emoji: '🎉', label: 'تبریک' },
        { emoji: '🌹', label: 'گل' },
        { emoji: '🤝', label: 'همراهی' },
        { emoji: '💯', label: 'عالی' },
        { emoji: '✨', label: 'درخشش' },
        { emoji: '😄', label: 'خوشحال' },
        { emoji: '😅', label: 'خنده با عرق' },
        { emoji: '😆', label: 'خنده چشم بسته' },
        { emoji: '😋', label: 'خوشمزه' },
        { emoji: '😌', label: 'راحت' },
        { emoji: '🥰', label: 'با محبت' },
        { emoji: '😜', label: 'شیطون' },
        { emoji: '🤗', label: 'بغل' },
        { emoji: '🫡', label: 'احترام' },
        { emoji: '🤭', label: 'خجالتی' },
        { emoji: '🫠', label: 'آب شدن' },
        { emoji: '🙃', label: 'وارونه' },
        { emoji: '😐', label: 'معمولی' },
        { emoji: '😶', label: 'بی‌حرف' },
        { emoji: '🙄', label: 'چشم غره' },
        { emoji: '😏', label: 'با نیشخند' },
        { emoji: '🤤', label: 'هوس' },
        { emoji: '😬', label: 'معذب' },
        { emoji: '🤯', label: 'ذهن منفجر' },
        { emoji: '😮', label: 'تعجب' },
        { emoji: '🥲', label: 'اشک شوق' },
        { emoji: '😤', label: 'پافشاری' },
        { emoji: '🤨', label: 'مشکوک' },
        { emoji: '🫢', label: 'دهان بسته' },
        { emoji: '👌', label: 'عالیه' },
        { emoji: '✌️', label: 'پیروزی' },
        { emoji: '🤟', label: 'عشق' },
        { emoji: '💪', label: 'قدرت' },
        { emoji: '🙌', label: 'هورا' },
        { emoji: '🫶', label: 'قلب با دست' },
        { emoji: '💖', label: 'قلب درخشان' },
        { emoji: '💔', label: 'قلب شکسته' },
        { emoji: '💐', label: 'دسته گل' },
        { emoji: '🎁', label: 'هدیه' },
        { emoji: '🎈', label: 'بادکنک' },
        { emoji: '⭐', label: 'ستاره' },
        { emoji: '🌟', label: 'ستاره روشن' },
        { emoji: '⚡', label: 'انرژی' },
        { emoji: '☀️', label: 'آفتاب' }
    ];

    function directChatRequiresKeyReview() {
        return !isGroupChat && window.CHAT_DIRECT_KEY_TRUST_REQUIRED === true;
    }

    function ensureDirectChatKeyTrustedForSend() {
        if (!directChatRequiresKeyReview()) {
            return true;
        }

        const fingerprint = String(window.CHAT_DIRECT_KEY_TRUST_FINGERPRINT || '').trim();
        const fingerprintText = fingerprint ? (' اثر انگشت فعلی: ' + fingerprint) : '';
        const warningMessage = 'کلید رمزنگاری این مخاطب تغییر کرده است. قبل از ارسال، هویت او را بررسی کنید و سپس روی دکمه اعتماد به کلید جدید بزنید.' + fingerprintText;
        const bannerNode = document.getElementById('chat-security-banner');
        const bannerAction = document.getElementById('chat-security-banner-action');

        if (bannerNode) {
            bannerNode.hidden = false;
        }
        if (bannerAction && typeof bannerAction.focus === 'function') {
            bannerAction.focus();
        }

        showPageToast(warningMessage, 7000);
        if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === 'function') {
            window.ChatCrypto.setStatus(warningMessage, true);
        }
        return false;
    }

    function buildFetchUrl(lastTime, beforeTime, limit) {
        const params = new URLSearchParams({
            action: 'fetch',
            include_meta: '1',
            _: String(Date.now())
        });
        if (isGroupChat) {
            params.set('gid', window.GROUP_ID || '');
        } else {
            params.set('cid', window.CHAT_CID || '');
        }
        if (lastTime > 0) {
            params.set('last', String(lastTime));
        }
        if (beforeTime > 0) {
            params.set('before', String(beforeTime));
        }
        if (limit > 0) {
            params.set('limit', String(limit));
        }
        return 'api?' + params.toString();
    }

    function buildReadStateUrl() {
        const params = new URLSearchParams({
            action: 'read_state',
            cid: window.CHAT_CID || '',
            _: String(Date.now())
        });
        return 'api?' + params.toString();
    }

    function normalizeFetchPayload(payload) {
        if (Array.isArray(payload)) {
            return {
                messages: payload,
                peerLastRead: null,
                currentCall: undefined
            };
        }

        if (!payload || typeof payload !== 'object') {
            return {
                messages: [],
                peerLastRead: null,
                currentCall: undefined
            };
        }

        return {
            messages: Array.isArray(payload.messages) ? payload.messages : [],
            hasOlder: !!payload.has_older,
            peerLastRead: Object.prototype.hasOwnProperty.call(payload, 'peer_last_read')
                ? Math.max(0, Number(payload.peer_last_read || 0))
                : null,
            currentCall: Object.prototype.hasOwnProperty.call(payload, 'current_call')
                ? (payload.current_call || null)
                : undefined
        };
    }

    async function applyFetchMeta(fetchPayload) {
        if (isGroupChat || !fetchPayload || typeof fetchPayload !== 'object') {
            return;
        }

        if (fetchPayload.peerLastRead !== null) {
            updateSeenReceipts(fetchPayload.peerLastRead);
        }

        if (fetchPayload.currentCall !== undefined) {
            await syncCallState(fetchPayload.currentCall);
        }
    }

    function shouldSuppressCurrentChatSystemNotification() {
        return isAndroidWrapperApp() && document.hidden;
    }

    function normalizeCallPayload(call) {
        if (!call || typeof call !== 'object') {
            return null;
        }

        const sessionId = String(call.session_id || '').trim();
        const status = String(call.status || '').trim();
        if (!sessionId || !status) {
            return null;
        }

        return {
            sessionId: sessionId,
            initiator: String(call.initiator || '').trim(),
            recipient: String(call.recipient || '').trim(),
            status: status,
            mediaMode: String(call.media_mode || 'voice_relay').trim() || 'voice_relay',
            offer: normalizeRtcDescription(call.offer || null),
            answer: normalizeRtcDescription(call.answer || null),
            createdAt: Number(call.created_at || 0),
            updatedAt: Number(call.updated_at || 0),
            answeredAt: Number(call.answered_at || 0),
            endedAt: Number(call.ended_at || 0),
            endedBy: String(call.ended_by || '').trim(),
            endReason: String(call.end_reason || '').trim()
        };
    }

    function normalizeRtcDescription(description) {
        if (!description || typeof description !== 'object') {
            return null;
        }

        const type = String(description.type || '').trim();
        let sdp = String(description.sdp || '');
        if (!type || !sdp) {
            return null;
        }

        sdp = sdp
            .replace(/\r\n/g, '\n')
            .replace(/\r/g, '\n')
            .split('\n')
            .map(function(line) {
                return line.replace(/\s+$/g, '');
            })
            .filter(function(line) {
                return line !== '';
            })
            .join('\r\n');

        if (sdp !== '' && !sdp.endsWith('\r\n')) {
            sdp += '\r\n';
        }

        return {
            type: type,
            sdp: sdp
        };
    }

    function buildRtcSessionDescription(description) {
        const normalized = normalizeRtcDescription(description);
        if (!normalized) {
            return null;
        }

        if (typeof window.RTCSessionDescription === 'function') {
            try {
                return new window.RTCSessionDescription(normalized);
            } catch (error) {
            }
        }

        return normalized;
    }

    function callPeerLabel() {
        const peerEmail = String(window.OTHER_EMAIL || '');
        if (!peerEmail) {
            return 'مخاطب';
        }
        if (window.EMAIL_NAME_MAP && Object.prototype.hasOwnProperty.call(window.EMAIL_NAME_MAP, peerEmail)) {
            return window.EMAIL_NAME_MAP[peerEmail] || peerEmail;
        }
        return peerEmail;
    }

    function callSupportsRequiredFeatures() {
        return !!(
            canUseVoiceCalls
            && window.isSecureContext !== false
            && navigator.mediaDevices
            && typeof navigator.mediaDevices.getUserMedia === 'function'
            && typeof MediaRecorder !== 'undefined'
        );
    }

    function callUsesVideoMode(call) {
        return !!(call && (call.mediaMode === 'video_webrtc' || call.mediaMode === 'video_relay' || call.mediaMode === 'special_video'));
    }

    function callUsesVideoRelayMode(call) {
        return !!(call && call.mediaMode === 'video_relay');
    }

    function callUsesSpecialVideoMode(call) {
        return !!(call && call.mediaMode === 'special_video');
    }

    function currentOrPendingCallUsesVideoMode() {
        return callUsesVideoMode(currentCall) || pendingCallMediaMode === 'video_webrtc' || pendingCallMediaMode === 'video_relay' || pendingCallMediaMode === 'special_video';
    }

    function shouldUseVideoRelayMode() {
        return !webrtcHasTurnRelay();
    }

    function videoRelaySupportsRequiredFeatures() {
        return !!(
            canUseVideoCalls
            && window.isSecureContext !== false
            && navigator.mediaDevices
            && typeof navigator.mediaDevices.getUserMedia === 'function'
            && typeof MediaRecorder !== 'undefined'
        );
    }

    function videoCallSupportsRequiredFeatures() {
        if (shouldUseVideoRelayMode()) {
            return videoRelaySupportsRequiredFeatures();
        }

        return !!(
            canUseVideoCalls
            && window.isSecureContext !== false
            && navigator.mediaDevices
            && typeof navigator.mediaDevices.getUserMedia === 'function'
            && typeof window.RTCPeerConnection === 'function'
        );
    }

    function webrtcIceServers() {
        const configuredServers = Array.isArray(window.CHAT_WEBRTC_ICE_SERVERS)
            ? window.CHAT_WEBRTC_ICE_SERVERS
            : [];
        if (configuredServers.length > 0) {
            return configuredServers;
        }

        return [
            { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }
        ];
    }

    function webrtcHasTurnRelay() {
        if (window.CHAT_WEBRTC_HAS_TURN === true) {
            return true;
        }

        return webrtcIceServers().some(function(server) {
            const urls = Array.isArray(server && server.urls)
                ? server.urls
                : (typeof (server && server.urls) === 'string' ? [server.urls] : []);

            return urls.some(function(url) {
                const normalizedUrl = String(url || '').trim().toLowerCase();
                return normalizedUrl.indexOf('turn:') === 0 || normalizedUrl.indexOf('turns:') === 0;
            });
        });
    }

    function selectSupportedCallVideoMimeType() {
        if (typeof MediaRecorder === 'undefined') {
            return '';
        }

        const candidates = [
            'video/webm;codecs=vp8,opus',
            'video/webm;codecs=vp9,opus',
            'video/webm',
            'video/mp4'
        ];

        if (typeof MediaRecorder.isTypeSupported !== 'function') {
            return candidates[0];
        }

        for (const candidate of candidates) {
            if (MediaRecorder.isTypeSupported(candidate)) {
                return candidate;
            }
        }

        return '';
    }

    function createVideoRelayRecorderForStream(stream) {
        const videoBitsPerSecond = lowBandwidth ? 280000 : 420000;
        const audioBitsPerSecond = lowBandwidth ? 24000 : 32000;
        const candidates = [];
        const preferredMimeType = selectSupportedCallVideoMimeType();
        if (preferredMimeType) {
            candidates.push({
                mimeType: preferredMimeType,
                videoBitsPerSecond: videoBitsPerSecond,
                audioBitsPerSecond: audioBitsPerSecond
            });
        }
        candidates.push({
            videoBitsPerSecond: videoBitsPerSecond,
            audioBitsPerSecond: audioBitsPerSecond
        });
        candidates.push({});

        let lastError = null;
        for (const options of candidates) {
            try {
                return new MediaRecorder(stream, options);
            } catch (error) {
                lastError = error;
            }
        }

        throw lastError || new Error('MediaRecorder unavailable');
    }

    function buildVideoRelayDescription(type) {
        return {
            type: String(type || 'offer'),
            sdp: 'relay-video'
        };
    }

    function mapVideoCaptureError(error) {
        if (error && (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError')) {
            return 'دسترسی دوربین یا میکروفون رد شد. برای این سایت، Camera و Microphone را در تنظیمات مرورگر روی Allow بگذارید.';
        }
        if (error && error.name === 'NotFoundError') {
            return 'دوربین یا میکروفون روی این دستگاه پیدا نشد.';
        }
        if (error && error.name === 'NotReadableError') {
            return 'دوربین یا میکروفون در دسترس نیست یا توسط برنامه دیگری استفاده می‌شود.';
        }
        if (error && error.name === 'OverconstrainedError') {
            return 'تنظیمات انتخاب‌شده برای دوربین پشتیبانی نمی‌شود.';
        }
        return (error && error.message) ? error.message : 'آماده‌سازی تماس تصویری انجام نشد.';
    }

    function mapCallErrorMessage(code, fallbackMessage) {
        const normalized = String(code || '').trim().toUpperCase();
        if (normalized === 'BUSY') {
            return 'در این گفتگو هم‌اکنون یک تماس دیگر در جریان است.';
        }
        if (normalized === 'STATE') {
            return 'وضعیت تماس تغییر کرده است. دوباره تلاش کنید.';
        }
        if (normalized === 'CALL') {
            return 'این تماس دیگر در دسترس نیست.';
        }
        if (normalized === 'REQUEST') {
            return 'درخواست تماس معتبر نبود.';
        }
        if (normalized === 'CHAT') {
            return 'گفتگو برای تماس یافت نشد.';
        }
        if (normalized === 'LOCAL_DESCRIPTION') {
            return 'ساخت اطلاعات فنی تماس انجام نشد.';
        }
        if (normalized === 'VOICE') {
            return 'ارسال صدای تماس انجام نشد.';
        }

        return fallbackMessage;
    }

    async function parseApiJsonPayload(response, fallbackMessage) {
        const rawText = String(await response.text()).trim();
        let payload = {};
        if (rawText !== '') {
            try {
                payload = JSON.parse(rawText);
            } catch (error) {
                throw new Error(fallbackMessage);
            }
        }

        if (!response.ok || payload.ok === false) {
            throw new Error(mapCallErrorMessage(payload.error || rawText, fallbackMessage));
        }

        return payload;
    }

    async function postCallAction(action, extraFields, fallbackMessage) {
        const body = new FormData();
        body.set('action', action);
        body.set('csrf_token', window.CSRF_TOKEN || '');
        body.set('cid', window.CHAT_CID || '');

        Object.keys(extraFields || {}).forEach(function(key) {
            if (extraFields[key] !== undefined && extraFields[key] !== null) {
                body.set(key, String(extraFields[key]));
            }
        });

        const response = await fetch('api', {
            method: 'POST',
            body: body
        });

        return parseApiJsonPayload(response, fallbackMessage);
    }

    function setCallActionVisibility(answerVisible, declineVisible, hangupVisible) {
        if (callAnswerButton) {
            callAnswerButton.hidden = !answerVisible;
        }
        if (callDeclineButton) {
            callDeclineButton.hidden = !declineVisible;
        }
        if (callHangupButton) {
            callHangupButton.hidden = !hangupVisible;
        }
    }

    function scheduleCallOverlayHide(delay) {
        if (callOverlayTimer) {
            window.clearTimeout(callOverlayTimer);
        }
        callOverlayTimer = window.setTimeout(function() {
            if (currentCall && (currentCall.status === 'ended' || currentCall.status === 'declined')) {
                dismissedTerminalCallSessionIds.add(String(currentCall.sessionId || ''));
                currentCall = null;
                pendingCallMediaMode = '';
                updateCallUi();
            }
            callOverlayTimer = null;
        }, Math.max(0, Number(delay || 0)));
    }

    function setCallLiveStatus(message) {
        if (callLiveStatus) {
            callLiveStatus.textContent = String(message || '');
        }
    }

    function setVideoCallStatus(message) {
        if (videoStatus) {
            videoStatus.textContent = String(message || '');
        }
    }

    function setVideoCallTitle(peerName) {
        if (!videoTitle) {
            return;
        }

        const normalizedPeerName = String(peerName || '').trim() || callPeerLabel();
        videoTitle.textContent = 'تماس تصویری با ' + normalizedPeerName;
    }

    function setVideoCallActionVisibility(answerVisible, declineVisible, hangupVisible) {
        if (videoAnswerButton) {
            videoAnswerButton.hidden = !answerVisible;
        }
        if (videoDeclineButton) {
            videoDeclineButton.hidden = !declineVisible;
        }
        if (videoHangupButton) {
            videoHangupButton.hidden = !hangupVisible;
        }
    }

    function syncVideoRemotePlaceholder() {
        if (!videoRemotePlaceholder) {
            return;
        }
        videoRemotePlaceholder.hidden = true;
    }

    function clearFrozenRemoteFrame() {
        hasFrozenRemoteFrame = false;
        if (!videoRemoteFreeze) {
            syncVideoRemotePlaceholder();
            return;
        }

        videoRemoteFreeze.hidden = true;
        const context = videoRemoteFreeze.getContext('2d');
        if (context) {
            context.clearRect(0, 0, videoRemoteFreeze.width || 0, videoRemoteFreeze.height || 0);
        }
        syncVideoRemotePlaceholder();
    }

    function captureFrozenRemoteFrame() {
        if (!videoRemote || !videoRemoteFreeze) {
            return false;
        }

        const width = Math.max(0, Number(videoRemote.videoWidth || 0));
        const height = Math.max(0, Number(videoRemote.videoHeight || 0));
        if (width <= 0 || height <= 0) {
            return false;
        }

        const context = videoRemoteFreeze.getContext('2d');
        if (!context) {
            return false;
        }

        if (videoRemoteFreeze.width !== width) {
            videoRemoteFreeze.width = width;
        }
        if (videoRemoteFreeze.height !== height) {
            videoRemoteFreeze.height = height;
        }

        try {
            context.drawImage(videoRemote, 0, 0, width, height);
            hasFrozenRemoteFrame = true;
            videoRemoteFreeze.hidden = false;
            syncVideoRemotePlaceholder();
            return true;
        } catch (error) {
            return false;
        }
    }

    function hideFrozenRemoteFrameForPlayback() {
        if (!videoRemoteFreeze) {
            return;
        }

        videoRemoteFreeze.hidden = true;
        syncVideoRemotePlaceholder();
    }

    function clampVideoLocalPosition(left, top) {
        if (!videoStage || !videoLocal) {
            return {
                left: Math.max(0, Number(left || 0)),
                top: Math.max(0, Number(top || 0))
            };
        }

        const stageRect = videoStage.getBoundingClientRect();
        const localRect = videoLocal.getBoundingClientRect();
        const maxLeft = Math.max(0, stageRect.width - localRect.width);
        const maxTop = Math.max(0, stageRect.height - localRect.height);

        return {
            left: Math.min(Math.max(0, Number(left || 0)), maxLeft),
            top: Math.min(Math.max(0, Number(top || 0)), maxTop)
        };
    }

    function applyVideoLocalPosition(left, top) {
        if (!videoLocal) {
            return;
        }

        const nextPosition = clampVideoLocalPosition(left, top);
        videoLocal.style.left = String(Math.round(nextPosition.left)) + 'px';
        videoLocal.style.top = String(Math.round(nextPosition.top)) + 'px';
        videoLocal.style.right = 'auto';
        videoLocal.style.bottom = 'auto';
    }

    function handleVideoLocalDragStart(event) {
        if (!videoLocal || !videoStage) {
            return;
        }
        if (event.pointerType === 'mouse' && event.button !== 0) {
            return;
        }

        const stageRect = videoStage.getBoundingClientRect();
        const localRect = videoLocal.getBoundingClientRect();
        localVideoDragState = {
            pointerId: event.pointerId,
            offsetX: event.clientX - localRect.left,
            offsetY: event.clientY - localRect.top,
            stageLeft: stageRect.left,
            stageTop: stageRect.top
        };

        videoLocal.classList.add('is-dragging');
        if (typeof videoLocal.setPointerCapture === 'function') {
            try {
                videoLocal.setPointerCapture(event.pointerId);
            } catch (error) {
            }
        }
        event.preventDefault();
    }

    function handleVideoLocalDragMove(event) {
        if (!videoLocal || !localVideoDragState || localVideoDragState.pointerId !== event.pointerId) {
            return;
        }

        applyVideoLocalPosition(
            event.clientX - localVideoDragState.stageLeft - localVideoDragState.offsetX,
            event.clientY - localVideoDragState.stageTop - localVideoDragState.offsetY
        );
    }

    function handleVideoLocalDragEnd(event) {
        if (!videoLocal || !localVideoDragState || localVideoDragState.pointerId !== event.pointerId) {
            return;
        }

        if (typeof videoLocal.releasePointerCapture === 'function') {
            try {
                videoLocal.releasePointerCapture(event.pointerId);
            } catch (error) {
            }
        }

        videoLocal.classList.remove('is-dragging');
        localVideoDragState = null;
    }

    function clearVideoElementSource(videoNode) {
        if (!videoNode) {
            return;
        }

        try {
            videoNode.pause();
        } catch (error) {
        }
        videoNode.srcObject = null;
        videoNode.removeAttribute('src');
        videoNode.load();
    }

    function stopVideoLocalStream() {
        if (!videoLocalStream) {
            return;
        }

        videoLocalStream.getTracks().forEach(function(track) {
            track.stop();
        });
        videoLocalStream = null;
    }

    function resetVideoCallPeerState() {
        if (videoPeerConnection) {
            try {
                videoPeerConnection.ontrack = null;
                videoPeerConnection.onconnectionstatechange = null;
                videoPeerConnection.oniceconnectionstatechange = null;
                videoPeerConnection.close();
            } catch (error) {
            }
            videoPeerConnection = null;
        }

        stopVideoLocalStream();
        videoRemoteStream = null;
        videoRemoteDescriptionSessionId = '';
        clearVideoElementSource(videoLocal);
        clearVideoElementSource(videoRemote);
        syncVideoRemotePlaceholder();
    }

    async function ensureVideoLocalStream(options) {
        if (videoLocalStream) {
            return videoLocalStream;
        }

        const relayMode = !!(options && options.relayMode);
        videoLocalStream = await navigator.mediaDevices.getUserMedia({
            audio: true,
            video: relayMode
                ? {
                    facingMode: 'user',
                    width: { ideal: lowBandwidth ? 352 : 480, max: 640 },
                    height: { ideal: lowBandwidth ? 264 : 360, max: 480 },
                    frameRate: { ideal: lowBandwidth ? 8 : 10, max: 12 }
                }
                : {
                    facingMode: 'user',
                    width: { ideal: 1280 },
                    height: { ideal: 720 }
                }
        });

        if (videoLocal) {
            videoLocal.srcObject = videoLocalStream;
            videoLocal.muted = true;
            videoLocal.play().catch(function() {
            });
        }

        return videoLocalStream;
    }

    function waitForIceGatheringComplete(peerConnection, timeoutMs) {
        return new Promise(function(resolve) {
            if (!peerConnection || peerConnection.iceGatheringState === 'complete') {
                resolve();
                return;
            }

            let timeoutId = null;
            function finish() {
                if (timeoutId) {
                    window.clearTimeout(timeoutId);
                    timeoutId = null;
                }
                peerConnection.removeEventListener('icegatheringstatechange', onGatheringStateChange);
                resolve();
            }

            function onGatheringStateChange() {
                if (peerConnection.iceGatheringState === 'complete') {
                    finish();
                }
            }

            peerConnection.addEventListener('icegatheringstatechange', onGatheringStateChange);
            timeoutId = window.setTimeout(finish, Math.max(1200, Number(timeoutMs || 6000)));
        });
    }

    function createVideoPeerConnection() {
        const peerConnection = new window.RTCPeerConnection({
            iceServers: webrtcIceServers(),
            bundlePolicy: 'max-bundle',
            rtcpMuxPolicy: 'require'
        });

        peerConnection.addEventListener('track', function(event) {
            if (!videoRemoteStream) {
                videoRemoteStream = new MediaStream();
                if (videoRemote) {
                    videoRemote.srcObject = videoRemoteStream;
                    videoRemote.play().catch(function() {
                    });
                }
            }

            event.streams.forEach(function(stream) {
                stream.getTracks().forEach(function(track) {
                    if (!videoRemoteStream.getTracks().some(function(existingTrack) {
                        return existingTrack.id === track.id;
                    })) {
                        videoRemoteStream.addTrack(track);
                    }
                });
            });

            if (event.track && !videoRemoteStream.getTracks().some(function(existingTrack) {
                return existingTrack.id === event.track.id;
            })) {
                videoRemoteStream.addTrack(event.track);
            }
            syncVideoRemotePlaceholder();
        });

        peerConnection.addEventListener('connectionstatechange', function() {
            if (!currentCall || !callUsesVideoMode(currentCall)) {
                return;
            }

            const state = String(peerConnection.connectionState || '');
            if (state === 'connected') {
                setVideoCallStatus('تماس تصویری برقرار شد.');
            } else if (state === 'connecting') {
                setVideoCallStatus('در حال برقراری ارتباط تصویری...');
            } else if (state === 'failed' || state === 'disconnected') {
                setVideoCallStatus(
                    webrtcHasTurnRelay()
                        ? 'اتصال تماس تصویری برقرار نشد. تنظیمات شبکه یا TURN را بررسی کنید.'
                        : 'اتصال مستقیم ویدیویی برقرار نشد. این سایت هنوز TURN ندارد و بعضی شبکه‌ها بدون آن وصل نمی‌شوند.'
                );
            } else if (state === 'closed') {
                setVideoCallStatus('تماس تصویری بسته شد.');
            }
        });

        peerConnection.addEventListener('iceconnectionstatechange', function() {
            if (!currentCall || !callUsesVideoMode(currentCall)) {
                return;
            }

            const state = String(peerConnection.iceConnectionState || '');
            if (state === 'checking') {
                setVideoCallStatus('در حال بررسی مسیر ارتباط مستقیم...');
            } else if (state === 'failed') {
                setVideoCallStatus(
                    webrtcHasTurnRelay()
                        ? 'مسیر تماس پیدا نشد. تنظیمات TURN یا محدودیت شبکه را بررسی کنید.'
                        : 'مسیر مستقیم پیدا نشد. برای این شبکه به TURN نیاز است.'
                );
            }
        });

        return peerConnection;
    }

    function updateCallPttButtonState() {
        if (!callPttButton) {
            return;
        }

        callPttButton.classList.toggle('is-recording', isRecordingCallAudio);
        callPttButton.disabled = !currentCall || currentCall.status !== 'active' || callUsesVideoMode(currentCall);
        callPttButton.textContent = isRecordingCallAudio ? 'برای پایان صحبت، دوباره لمس کنید' : 'برای شروع صحبت لمس کنید';
    }

    function updateCallUi() {
        if (!canUseVoiceCalls && !canUseVideoCalls && !canUseSpecialVideoCalls) {
            if (callOverlay) {
                callOverlay.hidden = true;
            }
            if (videoOverlay) {
                videoOverlay.hidden = true;
            }
            if (callToggleButton) {
                callToggleButton.hidden = true;
            }
            if (callPanel) {
                callPanel.hidden = true;
            }
            return;
        }

        const peerName = callPeerLabel();
        const hasLiveCall = !!(currentCall && (currentCall.status === 'ringing' || currentCall.status === 'active'));
        if (callToggleButton) {
            callToggleButton.hidden = false;
            callToggleButton.disabled = isStartingCall || isAnsweringCall || isEndingCall || hasLiveCall;
        }
        if (callButton) {
            callButton.hidden = !canUseVoiceCalls;
            callButton.disabled = isStartingCall || isAnsweringCall || isEndingCall || hasLiveCall;
        }
        if (videoCallButton) {
            videoCallButton.hidden = !canUseVideoCalls;
            videoCallButton.disabled = isStartingCall || isAnsweringCall || isEndingCall || hasLiveCall;
        }
        if (specialVideoCallButton) {
            specialVideoCallButton.hidden = !canUseSpecialVideoCalls;
            specialVideoCallButton.disabled = isStartingCall || isAnsweringCall || isEndingCall || hasLiveCall;
        }

        if (currentOrPendingCallUsesVideoMode()) {
            const pendingUsesVideoRelay = pendingCallMediaMode === 'video_relay';
            const activeVideoUsesRelay = callUsesVideoRelayMode(currentCall);
            if (callOverlay) {
                callOverlay.hidden = true;
            }

            if (!videoOverlay) {
                return;
            }

            if (callOverlayTimer && (!currentCall || (currentCall.status !== 'ended' && currentCall.status !== 'declined'))) {
                window.clearTimeout(callOverlayTimer);
                callOverlayTimer = null;
            }

            if (videoRemote) {
                videoRemote.controls = false;
                videoRemote.removeAttribute('controls');
            }

            if (isStartingCall && pendingCallMediaMode === 'video_webrtc') {
                videoOverlay.hidden = false;
                setVideoCallTitle(peerName);
                setVideoCallStatus('در حال آماده‌سازی تماس تصویری...');
                if (videoNote) {
                    videoNote.textContent = 'در حال ساخت ارتباط مستقیم ویدیویی و جمع‌آوری اطلاعات شبکه...';
                }
                setVideoCallActionVisibility(false, false, true);
                syncVideoRemotePlaceholder();
                return;
            }

            if (isStartingCall && pendingUsesVideoRelay) {
                videoOverlay.hidden = false;
                setVideoCallTitle(peerName);
                setVideoCallStatus('در حال آماده‌سازی تماس تصویری...');
                if (videoNote) {
                    videoNote.textContent = 'در حال آماده‌سازی دوربین و میکروفون برای تماس تصویری اشتراکی. تصویر به صورت کلیپ‌های کوتاه از سرور عبور می‌کند و کمی تاخیر طبیعی است.';
                }
                setVideoCallActionVisibility(false, false, true);
                syncVideoRemotePlaceholder();
                return;
            }

            if (isStartingCall && pendingCallMediaMode === 'special_video') {
                videoOverlay.hidden = false;
                setVideoCallTitle(peerName);
                setVideoCallStatus('در حال آماده‌سازی تماس ویژه...');
                if (videoNote) {
                    videoNote.textContent = 'تماس ویژه با روش جدید از طریق سرور افتریو راه‌اندازی می‌شود.';
                }
                setVideoCallActionVisibility(false, false, true);
                syncVideoRemotePlaceholder();
                return;
            }

            if (!currentCall) {
                videoOverlay.hidden = true;
                setVideoCallActionVisibility(false, false, false);
                syncVideoRemotePlaceholder();
                return;
            }

            videoOverlay.hidden = false;
            setVideoCallTitle(peerName);

            if (isStartingCall) {
                setVideoCallStatus('در حال آماده‌سازی تماس تصویری...');
                if (videoNote) {
                    videoNote.textContent = pendingUsesVideoRelay
                        ? 'در حال آماده‌سازی تماس تصویری اشتراکی با کلیپ‌های کوتاه کم‌حجم...'
                        : 'در حال ساخت ارتباط مستقیم ویدیویی و جمع‌آوری اطلاعات شبکه...';
                }
                setVideoCallActionVisibility(false, false, true);
                syncVideoRemotePlaceholder();
                return;
            }

            if (isAnsweringCall) {
                setVideoCallStatus('در حال پاسخ به تماس تصویری...');
                if (videoNote) {
                    videoNote.textContent = activeVideoUsesRelay || pendingUsesVideoRelay
                        ? 'در حال آماده‌سازی دوربین و میکروفون برای تماس تصویری اشتراکی...'
                        : 'در حال آماده‌سازی دوربین و میکروفون و پاسخ به مخاطب...';
                }
                setVideoCallActionVisibility(false, false, true);
                syncVideoRemotePlaceholder();
                return;
            }

            if (currentCall.status === 'ringing') {
                if (currentCall.recipient === window.MY_EMAIL) {
                    setVideoCallStatus((callUsesSpecialVideoMode(currentCall) ? 'تماس ویژه ورودی از ' : 'تماس تصویری ورودی از ') + peerName);
                    if (videoNote) {
                        videoNote.textContent = callUsesSpecialVideoMode(currentCall)
                            ? 'با پاسخ دادن، صفحه تماس ویژه باز می‌شود و دوربین و میکروفون فعال خواهد شد.'
                            : activeVideoUsesRelay
                            ? 'برای پاسخ، دوربین و میکروفون فعال می‌شود. این تماس روی هاست اشتراکی به صورت کلیپ‌های کوتاه رفت‌وبرگشتی کار می‌کند و کمی تاخیر طبیعی است.'
                            : 'برای پاسخ، دوربین و میکروفون فعال می‌شود و تماس به صورت مستقیم بین دو مرورگر برقرار خواهد شد.';
                    }
                    setVideoCallActionVisibility(true, true, false);
                } else {
                    setVideoCallStatus((callUsesSpecialVideoMode(currentCall) ? 'در حال تماس ویژه با ' : 'در حال تماس تصویری با ') + peerName + '...');
                    if (videoNote) {
                        videoNote.textContent = callUsesSpecialVideoMode(currentCall)
                            ? 'در انتظار پاسخ مخاطب. پس از پاسخ، صفحه تماس ویژه برای هر دو طرف باز می‌شود.'
                            : activeVideoUsesRelay
                            ? 'در انتظار پاسخ مخاطب. پس از پاسخ، تصویر به صورت کلیپ‌های کوتاه از طریق سرور بین دو طرف جابه‌جا می‌شود.'
                            : 'در انتظار پاسخ مخاطب و تکمیل ارتباط مستقیم...';
                    }
                    setVideoCallActionVisibility(false, false, true);
                }
                syncVideoRemotePlaceholder();
                return;
            }

            if (currentCall.status === 'active') {
                if (callUsesSpecialVideoMode(currentCall)) {
                    if (videoNote) {
                        videoNote.textContent = 'تماس ویژه فعال است.';
                    }
                    setVideoCallStatus(specialVideoActive ? 'تماس ویژه برقرار است.' : 'در حال راه‌اندازی تماس ویژه...');
                } else if (activeVideoUsesRelay) {
                    if (videoNote) {
                        videoNote.textContent = 'تماس تصویری اشتراکی فعال است. تصویر و صدا به صورت کلیپ‌های کوتاه کم‌حجم از سرور عبور می‌کند، بنابراین چند لحظه تاخیر طبیعی است.';
                    }
                    setVideoCallStatus('');
                } else {
                    if (videoNote) {
                        videoNote.textContent = webrtcHasTurnRelay()
                            ? 'اگر تصویر برقرار نشد، تنظیمات TURN یا محدودیت شبکه را بررسی کنید.'
                            : 'این تماس فعلاً فقط با مسیر مستقیم کار می‌کند. بعضی شبکه‌ها برای وصل شدن به TURN نیاز دارند.';
                    }
                    if (videoPeerConnection && videoPeerConnection.connectionState === 'connected') {
                        setVideoCallStatus('تماس تصویری برقرار شد.');
                    } else {
                        setVideoCallStatus('در حال برقراری ارتباط تصویری...');
                    }
                }
                setVideoCallActionVisibility(false, false, true);
                syncVideoRemotePlaceholder();
                return;
            }

            if (currentCall.status === 'declined') {
                setVideoCallStatus('تماس تصویری رد شد.');
            } else if (currentCall.endReason === 'missed') {
                setVideoCallStatus('تماس تصویری بی‌پاسخ ماند.');
            } else {
                setVideoCallStatus('تماس تصویری پایان یافت.');
            }
            setVideoCallActionVisibility(false, false, false);
            syncVideoRemotePlaceholder();
            scheduleCallOverlayHide(1600);
            return;
        }

        if (videoOverlay) {
            videoOverlay.hidden = true;
        }

        if (!callOverlay) {
            return;
        }

        if (callLivePanel) {
            callLivePanel.hidden = !currentCall || currentCall.status !== 'active';
        }

        if (callOverlayTimer && (!currentCall || (currentCall.status !== 'ended' && currentCall.status !== 'declined'))) {
            window.clearTimeout(callOverlayTimer);
            callOverlayTimer = null;
        }

        if (isStartingCall) {
            callOverlay.hidden = false;
            if (callTitle) {
                callTitle.textContent = peerName;
            }
            if (callStatus) {
                callStatus.textContent = 'در حال شروع تماس...';
            }
            setCallLiveStatus('در انتظار پاسخ مخاطب...');
            setCallActionVisibility(false, false, true);
            updateCallPttButtonState();
            return;
        }

        if (isAnsweringCall) {
            callOverlay.hidden = false;
            if (callTitle) {
                callTitle.textContent = peerName;
            }
            if (callStatus) {
                callStatus.textContent = 'در حال پاسخ به تماس...';
            }
            setCallLiveStatus('پس از اتصال می‌توانید با یک لمس شروع به صحبت کنید.');
            setCallActionVisibility(false, false, true);
            updateCallPttButtonState();
            return;
        }

        if (!currentCall) {
            callOverlay.hidden = true;
            setCallActionVisibility(false, false, false);
            updateCallPttButtonState();
            return;
        }

        callOverlay.hidden = false;
        if (callTitle) {
            callTitle.textContent = peerName;
        }

        if (currentCall.status === 'ringing') {
            if (currentCall.recipient === window.MY_EMAIL) {
                if (callStatus) {
                    callStatus.textContent = 'تماس ورودی از ' + peerName;
                }
                setCallLiveStatus('با پاسخ دادن، کانال واکی تاکی فعال می‌شود.');
                setCallActionVisibility(true, true, false);
            } else {
                if (callStatus) {
                    callStatus.textContent = 'در حال تماس با ' + peerName + '...';
                }
                setCallLiveStatus('در انتظار پاسخ مخاطب...');
                setCallActionVisibility(false, false, true);
            }
            updateCallPttButtonState();
            return;
        }

        if (currentCall.status === 'active') {
            if (callStatus) {
                callStatus.textContent = 'تماس واکی تاکی فعال است.';
            }
            if (!isRecordingCallAudio && !isSendingCallAudio) {
                setCallLiveStatus('برای شروع صحبت یک بار لمس کنید. صدا با کمی تاخیر برای مخاطب پخش می‌شود.');
            }
            setCallActionVisibility(false, false, true);
            updateCallPttButtonState();
            return;
        }

        if (callStatus) {
            if (currentCall.status === 'declined') {
                callStatus.textContent = 'تماس رد شد.';
            } else if (currentCall.endReason === 'missed') {
                callStatus.textContent = 'تماس بی‌پاسخ ماند.';
            } else {
                callStatus.textContent = 'تماس پایان یافت.';
            }
        }
        setCallLiveStatus('تماس بسته شد.');
        setCallActionVisibility(false, false, false);
        updateCallPttButtonState();
        scheduleCallOverlayHide(1600);
    }

    function stopCallLocalStream() {
        if (!callLocalStream) {
            return;
        }

        callLocalStream.getTracks().forEach(function(track) {
            track.stop();
        });
        callLocalStream = null;
    }

    function stopCallTalkTimer() {
        if (callTalkTimer) {
            window.clearTimeout(callTalkTimer);
            callTalkTimer = null;
        }
    }

    function stopCallAudioPolling() {
        if (callAudioPollTimer) {
            window.clearTimeout(callAudioPollTimer);
            callAudioPollTimer = null;
        }
        callAudioPollInFlight = false;
    }

    function scheduleCallAudioPoll(delay) {
        stopCallAudioPolling();
        if (!currentCall || currentCall.status !== 'active') {
            return;
        }
        callAudioPollTimer = window.setTimeout(runCallAudioPollCycle, Math.max(300, Number(delay || 0)));
    }

    function stopCallVideoPolling() {
        if (callVideoPollTimer) {
            window.clearTimeout(callVideoPollTimer);
            callVideoPollTimer = null;
        }
        callVideoPollInFlight = false;
    }

    function scheduleCallVideoPoll(delay) {
        stopCallVideoPolling();
        if (!currentCall || currentCall.status !== 'active' || !callUsesVideoRelayMode(currentCall)) {
            return;
        }
        callVideoPollTimer = window.setTimeout(runCallVideoPollCycle, Math.max(300, Number(delay || 0)));
    }

    function resetCallAudioPlayback() {
        stopCallAudioPolling();
        callPlaybackQueue = [];
        playedCallChunkIds = new Set();
        isCallChunkPlaying = false;
        lastCallAudioSeq = 0;
        currentCallAudioSessionId = '';
        if (callRemoteAudio) {
            callRemoteAudio.pause();
            callRemoteAudio.removeAttribute('src');
            callRemoteAudio.load();
        }
    }

    function resetCallVideoPlayback() {
        stopCallVideoPolling();
        callVideoPlaybackQueue = [];
        playedCallVideoChunkIds = new Set();
        isCallVideoChunkPlaying = false;
        lastCallVideoSeq = 0;
        currentCallVideoSessionId = '';
        clearFrozenRemoteFrame();
        if (videoRemote) {
            try {
                videoRemote.pause();
            } catch (error) {
            }
            videoRemote.removeAttribute('src');
            videoRemote.load();
        }
        syncVideoRemotePlaceholder();
    }

    function stopSpecialVideoTransport(options) {
        const keepCurrentMedia = !!(options && options.keepCurrentMedia);
        specialVideoActive = false;
        specialVideoSessionId = '';
        specialVideoRoom = '';
        specialVideoRole = '';
        specialVideoAudioMime = '';
        specialVideoRemoteAudioSeq = 0;
        specialVideoAudioQueue = [];
        specialVideoAudioPlaying = false;
        specialVideoAudioInFlight = new Set();

        if (specialVideoRemoteImage) {
            const currentSrc = specialVideoRemoteImage.src || '';
            if (currentSrc.indexOf('blob:') === 0) {
                URL.revokeObjectURL(currentSrc);
            }
            specialVideoRemoteImage.removeAttribute('src');
            specialVideoRemoteImage.hidden = true;
        }

        if (videoRemote) {
            videoRemote.hidden = false;
        }

        if (!keepCurrentMedia && specialVideoLocalStream) {
            specialVideoLocalStream.getTracks().forEach(function(track) {
                track.stop();
            });
            specialVideoLocalStream = null;
            if (videoLocal && videoLocal.srcObject) {
                clearVideoElementSource(videoLocal);
            }
        }
    }

    function resetCallPeerState() {
        stopCallTalkTimer();
        if (callRecorder && callRecorder.state !== 'inactive') {
            try {
                callRecorder.stop();
            } catch (error) {
            }
        }
        if (videoRecorder && videoRecorder.state !== 'inactive') {
            try {
                videoRecorder.stop();
            } catch (error) {
            }
        }
        callRecorder = null;
        callRecordingChunks = [];
        callRecordingStartedAt = 0;
        callRecordingChunkStartedAt = 0;
        callTalkPressActive = false;
        isRecordingCallAudio = false;
        isSendingCallAudio = false;
        callOutgoingChunkQueue = [];
        callOutgoingChunkDrainInFlight = false;
        videoRecorder = null;
        videoRecordingChunkStartedAt = 0;
        isRecordingCallVideo = false;
        isSendingCallVideo = false;
        isStartingCallVideoCapture = false;
        callOutgoingVideoQueue = [];
        callOutgoingVideoDrainInFlight = false;
        stopCallLocalStream();
        resetCallAudioPlayback();
        resetCallVideoPlayback();
        stopSpecialVideoTransport();
        resetVideoCallPeerState();
        updateCallPttButtonState();
    }

    async function ensureCallLocalStream() {
        if (callLocalStream) {
            return callLocalStream;
        }

        callLocalStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        return callLocalStream;
    }

    async function buildVideoOfferDescription() {
        resetVideoCallPeerState();
        const refreshedLocalStream = await ensureVideoLocalStream({ relayMode: false });
        const peerConnection = createVideoPeerConnection();
        videoPeerConnection = peerConnection;
        refreshedLocalStream.getTracks().forEach(function(track) {
            peerConnection.addTrack(track, refreshedLocalStream);
        });

        const offer = await peerConnection.createOffer({
            offerToReceiveAudio: true,
            offerToReceiveVideo: true
        });
        await peerConnection.setLocalDescription(offer);
        await waitForIceGatheringComplete(peerConnection, 6500);
        return normalizeRtcDescription(peerConnection.localDescription);
    }

    async function buildVideoAnswerDescription(remoteOffer) {
        resetVideoCallPeerState();
        const localStream = await ensureVideoLocalStream({ relayMode: false });
        const peerConnection = createVideoPeerConnection();
        videoPeerConnection = peerConnection;

        localStream.getTracks().forEach(function(track) {
            peerConnection.addTrack(track, localStream);
        });

        const rtcOffer = buildRtcSessionDescription(remoteOffer);
        if (!rtcOffer) {
            throw new Error('اطلاعات تماس تصویری معتبر نبود.');
        }

        await peerConnection.setRemoteDescription(rtcOffer);
        const answer = await peerConnection.createAnswer();
        await peerConnection.setLocalDescription(answer);
        await waitForIceGatheringComplete(peerConnection, 6500);
        return normalizeRtcDescription(peerConnection.localDescription);
    }

    async function applyVideoRemoteAnswerIfNeeded() {
        if (
            !currentCall
            || !callUsesVideoMode(currentCall)
            || currentCall.status !== 'active'
            || currentCall.initiator !== window.MY_EMAIL
            || !currentCall.answer
            || !videoPeerConnection
            || videoRemoteDescriptionSessionId === currentCall.sessionId
        ) {
            return;
        }

        const rtcAnswer = buildRtcSessionDescription(currentCall.answer);
        if (!rtcAnswer) {
            throw new Error('پاسخ تماس تصویری معتبر نبود.');
        }

        await videoPeerConnection.setRemoteDescription(rtcAnswer);
        videoRemoteDescriptionSessionId = currentCall.sessionId;
    }

    async function fetchCallAudioChunks(afterSeq) {
        if (!currentCall || !currentCall.sessionId) {
            return [];
        }

        const params = new URLSearchParams({
            action: 'call_audio_fetch',
            cid: window.CHAT_CID || '',
            session_id: currentCall.sessionId,
            after_seq: String(Math.max(0, Number(afterSeq || 0))),
            _: String(Date.now())
        });

        const response = await fetch('api?' + params.toString(), {
            cache: 'no-store'
        });
        const payload = await parseApiJsonPayload(response, 'دریافت صدای تماس انجام نشد.');
        return Array.isArray(payload.chunks) ? payload.chunks : [];
    }

    async function fetchCallVideoChunks(afterSeq) {
        if (!currentCall || !currentCall.sessionId) {
            return [];
        }

        const params = new URLSearchParams({
            action: 'call_video_fetch',
            cid: window.CHAT_CID || '',
            session_id: currentCall.sessionId,
            after_seq: String(Math.max(0, Number(afterSeq || 0))),
            _: String(Date.now())
        });

        const response = await fetch('api?' + params.toString(), {
            cache: 'no-store'
        });
        const payload = await parseApiJsonPayload(response, 'دریافت تصویر تماس انجام نشد.');
        return Array.isArray(payload.chunks) ? payload.chunks : [];
    }

    function playNextCallChunk() {
        if (isCallChunkPlaying || !callRemoteAudio || callPlaybackQueue.length === 0) {
            return;
        }

        const nextChunk = callPlaybackQueue.shift();
        if (!nextChunk || !nextChunk.stream_url) {
            playNextCallChunk();
            return;
        }

        isCallChunkPlaying = true;
        setCallLiveStatus('در حال پخش صدای مخاطب...');
        callRemoteAudio.src = nextChunk.stream_url;
        callRemoteAudio.play().catch(function() {
            isCallChunkPlaying = false;
            setCallLiveStatus('پخش خودکار صدای مخاطب انجام نشد.');
            playNextCallChunk();
        });
    }

    function playNextCallVideoChunk() {
        if (isCallVideoChunkPlaying || !videoRemote || callVideoPlaybackQueue.length === 0) {
            syncVideoRemotePlaceholder();
            return;
        }

        const nextChunk = callVideoPlaybackQueue.shift();
        if (!nextChunk || !nextChunk.stream_url) {
            playNextCallVideoChunk();
            return;
        }

        isCallVideoChunkPlaying = true;
        if (videoRemote) {
            videoRemote.controls = false;
            videoRemote.removeAttribute('controls');
            videoRemote.srcObject = null;
            videoRemote.src = nextChunk.stream_url;
            videoRemote.playsInline = true;
        }
        syncVideoRemotePlaceholder();
        videoRemote.play().catch(function() {
            isCallVideoChunkPlaying = false;
            setVideoCallStatus('پخش خودکار تصویر مخاطب انجام نشد. برای ادامه، روی ویدیو بزنید.');
            syncVideoRemotePlaceholder();
        });
    }

    async function runCallAudioPollCycle() {
        if (!currentCall || currentCall.status !== 'active') {
            stopCallAudioPolling();
            return;
        }
        if (callAudioPollInFlight) {
            scheduleCallAudioPoll(700);
            return;
        }

        callAudioPollInFlight = true;
        try {
            const chunks = await fetchCallAudioChunks(lastCallAudioSeq);
            chunks.forEach(function(chunk) {
                const seq = Math.max(0, Number(chunk.seq || 0));
                const chunkId = String(chunk.id || '');
                if (!chunkId || playedCallChunkIds.has(chunkId)) {
                    return;
                }
                playedCallChunkIds.add(chunkId);
                lastCallAudioSeq = Math.max(lastCallAudioSeq, seq);
                callPlaybackQueue.push(chunk);
            });
            playNextCallChunk();
            scheduleCallAudioPoll(450);
        } catch (error) {
            setCallLiveStatus('دریافت صدای مخاطب انجام نشد. دوباره تلاش می‌شود...');
            scheduleCallAudioPoll(1200);
        } finally {
            callAudioPollInFlight = false;
        }
    }

    async function runCallVideoPollCycle() {
        if (!currentCall || currentCall.status !== 'active' || !callUsesVideoRelayMode(currentCall)) {
            stopCallVideoPolling();
            return;
        }
        if (callVideoPollInFlight) {
            scheduleCallVideoPoll(700);
            return;
        }

        callVideoPollInFlight = true;
        try {
            const chunks = await fetchCallVideoChunks(lastCallVideoSeq);
            chunks.forEach(function(chunk) {
                const seq = Math.max(0, Number(chunk.seq || 0));
                const chunkId = String(chunk.id || '');
                if (!chunkId || playedCallVideoChunkIds.has(chunkId)) {
                    return;
                }
                playedCallVideoChunkIds.add(chunkId);
                lastCallVideoSeq = Math.max(lastCallVideoSeq, seq);
                callVideoPlaybackQueue.push(chunk);
            });
            playNextCallVideoChunk();
            scheduleCallVideoPoll(450);
        } catch (error) {
            setVideoCallStatus('دریافت تصویر مخاطب انجام نشد. دوباره تلاش می‌شود...');
            scheduleCallVideoPoll(1200);
        } finally {
            callVideoPollInFlight = false;
        }
    }

    function maybeNotifyIncomingCall(call) {
        if (!call || call.status !== 'ringing' || call.recipient !== window.MY_EMAIL) {
            return;
        }
        if (lastIncomingCallNotificationId === call.sessionId) {
            return;
        }

        lastIncomingCallNotificationId = call.sessionId;
        const callLabel = callUsesSpecialVideoMode(call) ? 'تماس ویژه' : (callUsesVideoMode(call) ? 'تماس تصویری' : 'تماس ورودی');
        showPageToast(callLabel + ' از ' + callPeerLabel(), 5000);
        if (!chatWindowFocused && window.SiteNotifications && window.SiteNotifications.permission() === 'granted') {
            window.SiteNotifications.showNotification(callUsesSpecialVideoMode(call) ? 'تماس ویژه' : (callUsesVideoMode(call) ? 'تماس تصویری' : 'تماس ورودی'), {
                body: callPeerLabel() + ' در حال تماس است.',
                icon: 'icon.png',
                url: window.location.href
            });
        }
    }

    function maybeAutoAnswerIncomingCall() {
        if (
            pendingAutoAnswerSessionId === ''
            || !currentCall
            || currentCall.sessionId !== pendingAutoAnswerSessionId
            || currentCall.status !== 'ringing'
            || currentCall.recipient !== window.MY_EMAIL
            || isAnsweringCall
            || isStartingCall
        ) {
            return;
        }

        pendingAutoAnswerSessionId = '';
        answerIncomingCall();
    }

    async function syncCallState(callPayload) {
        const nextCall = normalizeCallPayload(callPayload);
        const previousSessionId = currentCall ? currentCall.sessionId : '';
        const nextSessionId = nextCall ? nextCall.sessionId : '';

        if (
            nextCall
            && (nextCall.status === 'ended' || nextCall.status === 'declined')
            && dismissedTerminalCallSessionIds.has(nextSessionId)
        ) {
            currentCall = null;
            pendingCallMediaMode = '';
            updateCallUi();
            return;
        }

        if (previousSessionId !== '' && previousSessionId !== nextSessionId) {
            resetCallPeerState();
        }

        currentCall = nextCall;
        if (!currentCall) {
            pendingCallMediaMode = '';
            resetCallPeerState();
            updateCallUi();
            return;
        }

        pendingCallMediaMode = currentCall.mediaMode || '';

        if (currentCall.mediaMode === 'voice_relay' && currentCall.status === 'active' && currentCallAudioSessionId !== currentCall.sessionId) {
            resetCallAudioPlayback();
            currentCallAudioSessionId = currentCall.sessionId;
            scheduleCallAudioPoll(250);
        } else if (currentCall.status !== 'active' || currentCall.mediaMode !== 'voice_relay') {
            stopCallAudioPolling();
        }

        if (currentCall.mediaMode === 'video_relay' && currentCall.status === 'active') {
            if (currentCallVideoSessionId !== currentCall.sessionId) {
                resetCallVideoPlayback();
                currentCallVideoSessionId = currentCall.sessionId;
            }
            scheduleCallVideoPoll(250);
            try {
                await startVideoRelayCapture();
            } catch (error) {
                setVideoCallStatus(error.message || 'راه‌اندازی تماس تصویری اشتراکی انجام نشد.');
            }
        } else {
            stopCallVideoPolling();
        }

        if (currentCall.mediaMode === 'video_webrtc' && currentCall.status === 'active') {
            try {
                await applyVideoRemoteAnswerIfNeeded();
            } catch (error) {
                setVideoCallStatus(error.message || 'راه‌اندازی تماس تصویری انجام نشد.');
            }
        }

        if (startSpecialVideoTransportIfReady(currentCall)) {
            return;
        }

        maybeNotifyIncomingCall(currentCall);

        if (currentCall.status === 'declined' || currentCall.status === 'ended') {
            resetCallPeerState();
        }

        updateCallUi();
        maybeAutoAnswerIncomingCall();
    }

    function groupPeerKeys() {
        const keys = {};
        Object.keys(window.GROUP_MEMBER_KEYS || {}).forEach(function(email) {
            if (email !== window.MY_EMAIL) {
                keys[email] = window.GROUP_MEMBER_KEYS[email];
            }
        });
        return keys;
    }

    function groupMessageAvatarInfo(email) {
        const avatarMap = (window.EMAIL_AVATAR_MAP && typeof window.EMAIL_AVATAR_MAP === 'object')
            ? window.EMAIL_AVATAR_MAP
            : {};
        const avatarInfo = avatarMap[email];
        if (avatarInfo && typeof avatarInfo === 'object') {
            return {
                url: String(avatarInfo.url || ''),
                initial: String(avatarInfo.initial || '')
            };
        }

        const label = (window.EMAIL_NAME_MAP && Object.prototype.hasOwnProperty.call(window.EMAIL_NAME_MAP, email))
            ? window.EMAIL_NAME_MAP[email]
            : email;
        const normalizedLabel = String(label || '').trim();

        return {
            url: '',
            initial: normalizedLabel !== '' ? Array.from(normalizedLabel)[0] : '؟'
        };
    }

    function createGroupMessageAvatarNode(email) {
        if (!isGroupChat) {
            return null;
        }

        const avatarInfo = groupMessageAvatarInfo(String(email || ''));
        const avatarNode = document.createElement('span');
        avatarNode.className = 'app-avatar chat-message-avatar';
        avatarNode.setAttribute('aria-hidden', 'true');

        if (avatarInfo.url !== '') {
            const imageNode = document.createElement('img');
            imageNode.className = 'app-avatar-image chat-message-avatar-image';
            imageNode.src = avatarInfo.url;
            imageNode.alt = '';
            avatarNode.appendChild(imageNode);
            return avatarNode;
        }

        const placeholderNode = document.createElement('span');
        placeholderNode.className = 'app-avatar-placeholder chat-message-avatar-placeholder';
        placeholderNode.textContent = avatarInfo.initial || '؟';
        avatarNode.appendChild(placeholderNode);
        return avatarNode;
    }

    function groupMessageTone(email) {
        const palette = [
            { background: 'rgba(219, 234, 254, 0.98)', border: 'rgba(37, 99, 235, 0.52)', label: '#1d4ed8' },
            { background: 'rgba(209, 250, 229, 0.98)', border: 'rgba(5, 150, 105, 0.52)', label: '#047857' },
            { background: 'rgba(254, 226, 226, 0.98)', border: 'rgba(220, 38, 38, 0.50)', label: '#b91c1c' },
            { background: 'rgba(237, 233, 254, 0.98)', border: 'rgba(124, 58, 237, 0.52)', label: '#6d28d9' },
            { background: 'rgba(254, 249, 195, 0.98)', border: 'rgba(217, 119, 6, 0.54)', label: '#92400e' },
            { background: 'rgba(252, 231, 243, 0.98)', border: 'rgba(219, 39, 119, 0.50)', label: '#be185d' },
            { background: 'rgba(204, 251, 241, 0.98)', border: 'rgba(13, 148, 136, 0.52)', label: '#0f766e' },
            { background: 'rgba(255, 237, 213, 0.98)', border: 'rgba(234, 88, 12, 0.52)', label: '#c2410c' },
            { background: 'rgba(236, 252, 203, 0.98)', border: 'rgba(101, 163, 13, 0.52)', label: '#4d7c0f' },
            { background: 'rgba(207, 250, 254, 0.98)', border: 'rgba(8, 145, 178, 0.52)', label: '#0e7490' },
            { background: 'rgba(224, 231, 255, 0.98)', border: 'rgba(79, 70, 229, 0.52)', label: '#4338ca' },
            { background: 'rgba(243, 232, 255, 0.98)', border: 'rgba(168, 85, 247, 0.52)', label: '#7e22ce' },
            { background: 'rgba(255, 228, 230, 0.98)', border: 'rgba(225, 29, 72, 0.50)', label: '#be123c' },
            { background: 'rgba(220, 252, 231, 0.98)', border: 'rgba(22, 163, 74, 0.52)', label: '#15803d' },
            { background: 'rgba(224, 242, 254, 0.98)', border: 'rgba(2, 132, 199, 0.52)', label: '#0369a1' },
            { background: 'rgba(254, 243, 199, 0.98)', border: 'rgba(180, 83, 9, 0.54)', label: '#92400e' }
        ];
        const normalizedEmail = String(email || '').trim().toLowerCase();
        if (normalizedEmail === '') {
            return palette[0];
        }

        let hash = 0;
        for (let index = 0; index < normalizedEmail.length; index += 1) {
            hash = ((hash * 31) + normalizedEmail.charCodeAt(index)) >>> 0;
        }

        return palette[hash % palette.length];
    }

    function applyGroupMessageTone(bubble, email, mine) {
        if (!bubble) {
            return;
        }

        bubble.style.removeProperty('--group-bubble-bg');
        bubble.style.removeProperty('--group-bubble-border');
        bubble.style.removeProperty('--group-message-label-color');
        bubble.style.removeProperty('background-color');
        bubble.style.removeProperty('border-color');

        if (!isGroupChat || mine) {
            return;
        }

        const tone = groupMessageTone(email);
        bubble.style.setProperty('--group-bubble-bg', tone.background);
        bubble.style.setProperty('--group-bubble-border', tone.border);
        bubble.style.setProperty('--group-message-label-color', tone.label);
        bubble.style.backgroundColor = tone.background;
        bubble.style.borderColor = tone.border;
    }

    function applyVisualMediaBubbleState(bubble, hasVisualMedia, mediaOnly) {
        if (!bubble) {
            return;
        }

        bubble.classList.toggle('has-visual-media', !!hasVisualMedia);
        bubble.classList.toggle('is-media-only', !!mediaOnly);

        if (hasVisualMedia) {
            bubble.style.removeProperty('background-color');
            bubble.style.removeProperty('border-color');
            return;
        }

        if (isGroupChat && !bubble.closest('.chat-message.mine')) {
            const toneBackground = bubble.style.getPropertyValue('--group-bubble-bg');
            const toneBorder = bubble.style.getPropertyValue('--group-bubble-border');
            if (toneBackground) {
                bubble.style.backgroundColor = toneBackground;
            }
            if (toneBorder) {
                bubble.style.borderColor = toneBorder;
            }
        }
    }

    function appendMessageRowContent(wrapper, bubble, senderEmail, mine) {
        if (!wrapper || !bubble) {
            return;
        }

        if (!isGroupChat) {
            wrapper.appendChild(bubble);
            return;
        }

        const avatarNode = createGroupMessageAvatarNode(senderEmail);
        if (mine) {
            wrapper.appendChild(bubble);
            if (avatarNode) {
                wrapper.appendChild(avatarNode);
            }
            return;
        }

        if (avatarNode) {
            wrapper.appendChild(avatarNode);
        }
        wrapper.appendChild(bubble);
    }

    window.addEventListener('focus', function() {
        chatWindowFocused = true;
    });
    window.addEventListener('blur', function() {
        chatWindowFocused = false;
    });

    function isAtBottom() {
        return chatBox.scrollHeight - chatBox.scrollTop - chatBox.clientHeight < 10;
    }

    function selectedMessageText() {
        return String(msgInput.value || '').trim();
    }

    function selectedAttachmentFile() {
        return selectedImageFile || selectedVideoFile || selectedAudioFile || selectedPdfFile || null;
    }

    function isAndroidWrapperApp() {
        if (typeof window !== 'undefined' && window.AfteruAndroid) {
            return true;
        }

        return /Android/i.test(navigator.userAgent || '') && /AfteruAppWebView/i.test(navigator.userAgent || '');
    }

    function hasSelectedAttachment() {
        return !!selectedAttachmentFile();
    }

    function looksLikeVideoFile(file) {
        if (!file) {
            return false;
        }

        const mimeType = String(file.type || '').toLowerCase();
        const fileName = String(file.name || '').toLowerCase();
        return mimeType.indexOf('video/') === 0
            || mimeType === 'application/ogg'
            || /\.(mp4|m4v|webm|ogv|ogg|mov|3gp|3g2|mkv|avi|wmv|mpeg|mpg|ts|m2ts)$/i.test(fileName);
    }

    function looksLikePdfFile(file) {
        if (!file) {
            return false;
        }

        const mimeType = String(file.type || '').toLowerCase();
        const fileName = String(file.name || '').toLowerCase();
        return mimeType === 'application/pdf' || /\.pdf$/i.test(fileName);
    }

    function looksLikeAudioAttachmentFile(file) {
        if (!file) {
            return false;
        }

        const mimeType = String(file.type || '').toLowerCase();
        const fileName = String(file.name || '').toLowerCase();
        return mimeType === 'audio/mpeg'
            || mimeType === 'audio/mp3'
            || mimeType === 'audio/mp4'
            || mimeType === 'audio/x-m4a'
            || /\.mp3$/i.test(fileName)
            || /\.m4a$/i.test(fileName);
    }

    function looksLikeHeicImageFile(file) {
        if (!file) {
            return false;
        }

        const mimeType = String(file.type || '').toLowerCase();
        const fileName = String(file.name || '').toLowerCase();
        return mimeType === 'image/heic'
            || mimeType === 'image/heif'
            || /\.(heic|heif)$/i.test(fileName);
    }

    function audioAttachmentTypeLabel(fileName, mimeType) {
        const normalizedMimeType = String(mimeType || '').toLowerCase();
        const normalizedFileName = String(fileName || '').toLowerCase();
        if (normalizedMimeType.indexOf('m4a') !== -1 || normalizedMimeType.indexOf('mp4') !== -1 || /\.m4a$/i.test(normalizedFileName)) {
            return 'M4A';
        }
        if (normalizedMimeType.indexOf('mpeg') !== -1 || normalizedMimeType.indexOf('mp3') !== -1 || /\.mp3$/i.test(normalizedFileName)) {
            return 'MP3';
        }
        return 'AUDIO';
    }

    function formatUploadLimit(bytes) {
        const megabytes = Math.max(0, Number(bytes || 0)) / (1024 * 1024);
        if (megabytes <= 0) {
            return 'نامشخص';
        }
        if (Math.round(megabytes) === megabytes) {
            return String(Math.round(megabytes)) + 'MB';
        }
        return megabytes.toFixed(1) + 'MB';
    }

    function uploadLimitLabel(label, bytes) {
        const normalizedLabel = String(label || '').trim();
        return normalizedLabel !== '' ? normalizedLabel : formatUploadLimit(bytes);
    }

    function attachmentLimitNoteText() {
        const parts = [
            'حداکثر تصویر: ' + uploadLimitLabel(window.CHAT_IMAGE_MAX_LABEL || '', window.CHAT_IMAGE_MAX_BYTES || 0)
        ];

        if (canUploadVideo) {
            parts.push('حداکثر ویدیو: ' + uploadLimitLabel(window.CHAT_VIDEO_MAX_LABEL || '', window.CHAT_VIDEO_MAX_BYTES || 0));
        }

        parts.push('حداکثر فایل صوتی: ' + uploadLimitLabel(window.CHAT_AUDIO_MAX_LABEL || '', window.CHAT_AUDIO_MAX_BYTES || 0));
        parts.push('حداکثر PDF: ' + uploadLimitLabel(window.CHAT_PDF_MAX_LABEL || '', window.CHAT_PDF_MAX_BYTES || 0));
        parts.push('فایل شما پس از ' + String(window.CHAT_MEDIA_RETENTION_HOURS || 24) + ' ساعت از سرور حذف می‌شود.');
        return parts.join(' | ');
    }

    function canUseStickers() {
        return chatReady
            && !editingMessageId
            && !hasSelectedAttachment()
            && !isPreparingImage
            && !isSubmittingMessage
            && !isUploadingImage
            && !isUploadingVoice
            && !isRecordingVoice
            && !isVoiceCapturePending;
    }

    function hasComposerOverlay() {
        return (!!editBar && !editBar.hidden)
            || (!!replyBar && !replyBar.hidden)
            || (!!attachmentPreview && !attachmentPreview.hidden);
    }

    function syncComposerStateClasses() {
        form.classList.toggle('has-composer-overlay', hasComposerOverlay());
        form.classList.toggle('has-sticker-picker-open', !!stickerPicker && !stickerPicker.hidden);
        if (stickerButton) {
            stickerButton.classList.toggle('is-active', !!stickerPicker && !stickerPicker.hidden);
        }
    }

    function shouldShowMicMode() {
        return canUseVoiceMessages
            && chatReady
            && !editingMessageId
            && !hasSelectedAttachment()
            && selectedMessageText() === ''
            && !isPreparingImage
            && !isSubmittingMessage
            && !isUploadingImage
            && !isUploadingVoice
            && !isVoiceCapturePending;
    }

    function formatVoiceDuration(durationMs) {
        const totalSeconds = Math.max(1, Math.round(Number(durationMs || 0) / 1000));
        const minutes = Math.floor(totalSeconds / 60);
        const seconds = totalSeconds % 60;
        return String(minutes).padStart(2, '0') + ':' + String(seconds).padStart(2, '0');
    }

    function updateSendButtonMode() {
        const micMode = shouldShowMicMode();
        sendButton.classList.toggle('is-mic-mode', micMode);
        sendButton.classList.toggle('is-recording', isRecordingVoice);
        if (sendIcon) {
            sendIcon.setAttribute('aria-hidden', micMode ? 'true' : 'false');
        }
        if (micIcon) {
            micIcon.setAttribute('aria-hidden', micMode ? 'false' : 'true');
        }
        sendButton.title = micMode ? 'شروع ضبط پیام صوتی' : 'ارسال پیام';
        sendButton.setAttribute('aria-label', micMode ? 'شروع ضبط پیام صوتی' : 'ارسال پیام');
    }

    function setComposerEnabled(enabled, placeholder) {
        const sendEnabled = enabled && !isUploadingImage && !isUploadingVoice && !isPreparingImage && !isSubmittingMessage && !isRecordingVoice && !isVoiceCapturePending;
        const inputEnabled = sendEnabled && !isRecordingVoice && !isVoiceCapturePending;
        msgInput.disabled = !inputEnabled;
        sendButton.disabled = !sendEnabled;
        if (imageInput) {
            imageInput.disabled = !inputEnabled || editingMessageId !== '';
        }
        if (attachImageButton) {
            attachImageButton.disabled = !inputEnabled || editingMessageId !== '';
        }
        if (stickerButton) {
            stickerButton.disabled = !canUseStickers();
        }
        if (placeholder) {
            msgInput.placeholder = placeholder;
        }
        updateSendButtonMode();
        syncComposerStateClasses();
    }

    function showPageToast(message, duration) {
        if (!pageToast) {
            return;
        }

        pageToast.textContent = String(message || '');
        pageToast.hidden = !message;
        if (toastTimer) {
            window.clearTimeout(toastTimer);
            toastTimer = null;
        }
        if (message && duration > 0) {
            toastTimer = window.setTimeout(function() {
                pageToast.hidden = true;
                toastTimer = null;
            }, duration);
        }
    }

    function configureVideoPlaybackNode(videoNode) {
        if (!videoNode) {
            return videoNode;
        }

        videoNode.setAttribute('controlsList', 'noplaybackrate noremoteplayback');
        videoNode.setAttribute('disablePictureInPicture', '');
        videoNode.disablePictureInPicture = true;
        if ('disableRemotePlayback' in videoNode) {
            videoNode.disableRemotePlayback = true;
        }
        return videoNode;
    }

    function revokeAttachmentPreviewUrl() {
        if (selectedImagePreviewUrl) {
            URL.revokeObjectURL(selectedImagePreviewUrl);
            selectedImagePreviewUrl = '';
        }
    }

    function buildOptimizedImageName(originalName, mimeType) {
        const sourceName = String(originalName || 'image');
        const dotIndex = sourceName.lastIndexOf('.');
        const baseName = dotIndex > 0 ? sourceName.slice(0, dotIndex) : sourceName;

        if (mimeType === 'image/webp') {
            return baseName + '.webp';
        }
        if (mimeType === 'image/png') {
            return baseName + '.png';
        }
        return baseName + '.jpg';
    }

    function loadImageElementFromFile(file) {
        return new Promise(function(resolve, reject) {
            const objectUrl = URL.createObjectURL(file);
            const image = new Image();

            image.onload = function() {
                URL.revokeObjectURL(objectUrl);
                resolve(image);
            };

            image.onerror = function() {
                URL.revokeObjectURL(objectUrl);
                reject(new Error('بارگذاری تصویر انجام نشد.'));
            };

            image.src = objectUrl;
        });
    }

    function withTimeout(promise, timeoutMs, timeoutMessage) {
        return new Promise(function(resolve, reject) {
            let settled = false;
            const timer = window.setTimeout(function() {
                if (settled) {
                    return;
                }
                settled = true;
                reject(new Error(timeoutMessage || 'زمان عملیات به پایان رسید.'));
            }, Math.max(1000, Number(timeoutMs || 0)));

            promise.then(function(value) {
                if (settled) {
                    return;
                }
                settled = true;
                window.clearTimeout(timer);
                resolve(value);
            }).catch(function(error) {
                if (settled) {
                    return;
                }
                settled = true;
                window.clearTimeout(timer);
                reject(error);
            });
        });
    }

    function pollingFetch(resource, options, timeoutMs) {
        const timeout = Math.max(4000, Number(timeoutMs || (document.hidden ? 28000 : 18000)));
        if (window.SitePerformance && typeof window.SitePerformance.fetchWithTimeout === 'function') {
            return window.SitePerformance.fetchWithTimeout(resource, options || {}, timeout);
        }

        return window.fetch(resource, options || {});
    }

    function canvasToBlob(canvas, mimeType, quality) {
        return new Promise(function(resolve, reject) {
            canvas.toBlob(function(blob) {
                if (!blob) {
                    reject(new Error('فشرده‌سازی تصویر انجام نشد.'));
                    return;
                }
                resolve(blob);
            }, mimeType, quality);
        });
    }

    async function optimizeImageForUpload(file) {
        if (!file || typeof file.type !== 'string' || file.type.indexOf('image/') !== 0) {
            return file;
        }

        if (isAndroidWrapperApp()) {
            return file;
        }

        const normalizedType = String(file.type || '').toLowerCase();
        const shouldOptimize = normalizedType === 'image/jpeg'
            || normalizedType === 'image/png'
            || normalizedType === 'image/webp';

        if (!shouldOptimize) {
            return file;
        }

        if (typeof HTMLCanvasElement === 'undefined' || typeof document.createElement !== 'function') {
            return file;
        }

        const config = window.CHAT_IMAGE_OPTIMIZE_CONFIG || {};
        const maxDimension = Math.max(320, Number(config.maxDimension || 1920));
        const jpegQuality = Math.min(0.92, Math.max(0.5, Number(config.jpegQuality || 0.82)));
        const webpQuality = Math.min(0.92, Math.max(0.5, Number(config.webpQuality || 0.8)));
        const optimizationTimeoutMs = 15000;
        const maxClientOptimizationBytes = 12 * 1024 * 1024;

        if (Number(file.size || 0) > maxClientOptimizationBytes) {
            return file;
        }

        const image = await withTimeout(
            loadImageElementFromFile(file),
            optimizationTimeoutMs,
            'آماده‌سازی تصویر بیش از حد طول کشید.'
        );
        const sourceWidth = Math.max(1, Number(image.naturalWidth || image.width || 0));
        const sourceHeight = Math.max(1, Number(image.naturalHeight || image.height || 0));
        const scale = Math.min(1, maxDimension / sourceWidth, maxDimension / sourceHeight);
        const targetWidth = Math.max(1, Math.round(sourceWidth * scale));
        const targetHeight = Math.max(1, Math.round(sourceHeight * scale));

        const canvas = document.createElement('canvas');
        canvas.width = targetWidth;
        canvas.height = targetHeight;

        const context = canvas.getContext('2d', { alpha: true });
        if (!context) {
            return file;
        }

        context.drawImage(image, 0, 0, targetWidth, targetHeight);

        let outputType = 'image/jpeg';
        let outputQuality = jpegQuality;
        if (file.type === 'image/png' || file.type === 'image/webp') {
            outputType = 'image/webp';
            outputQuality = webpQuality;
        }

        let optimizedBlob;
        try {
            optimizedBlob = await withTimeout(
                canvasToBlob(canvas, outputType, outputQuality),
                optimizationTimeoutMs,
                'فشرده‌سازی تصویر بیش از حد طول کشید.'
            );
        } catch (error) {
            return file;
        }

        const resized = targetWidth !== sourceWidth || targetHeight !== sourceHeight;
        if (!resized && optimizedBlob.size >= Number(file.size || 0)) {
            return file;
        }

        const optimizedName = buildOptimizedImageName(file.name, outputType);
        return new File([optimizedBlob], optimizedName, {
            type: outputType,
            lastModified: Date.now()
        });
    }

    function selectSupportedVoiceMimeType() {
        if (typeof MediaRecorder === 'undefined') {
            return '';
        }

        const androidCandidates = [
            'audio/mp4',
            'audio/webm;codecs=opus',
            'audio/webm',
            'video/webm;codecs=opus',
            'video/webm',
            'audio/ogg;codecs=opus',
            'audio/ogg'
        ];
        const otherCandidates = [
            'audio/mp4',
            'audio/webm;codecs=opus',
            'audio/webm',
            'video/webm;codecs=opus',
            'video/webm',
            'audio/ogg;codecs=opus',
            'audio/ogg'
        ];
        const candidates = isAndroidWrapperApp() ? androidCandidates : otherCandidates;

        if (typeof MediaRecorder.isTypeSupported !== 'function') {
            return candidates[0];
        }

        for (const candidate of candidates) {
            if (MediaRecorder.isTypeSupported(candidate)) {
                return candidate;
            }
        }

        return '';
    }

    function createMediaRecorderForStream(stream) {
        const audioBitsPerSecond = Math.max(12000, Number(window.CHAT_VOICE_RECORDING_BITS_PER_SECOND || 24000));
        const candidates = [];
        const preferredMimeType = selectSupportedVoiceMimeType();
        if (preferredMimeType) {
            candidates.push({ mimeType: preferredMimeType, audioBitsPerSecond: audioBitsPerSecond });
        }
        candidates.push({ audioBitsPerSecond: audioBitsPerSecond });
        candidates.push({});

        let lastError = null;
        for (const options of candidates) {
            try {
                return new MediaRecorder(stream, options);
            } catch (error) {
                lastError = error;
            }
        }

        throw lastError || new Error('MediaRecorder unavailable');
    }

    function recorderMimeNeedsSingleBlob(mimeType) {
        const normalized = String(mimeType || '').toLowerCase();
        return normalized.indexOf('mp4') !== -1
            || normalized.indexOf('m4a') !== -1
            || normalized.indexOf('aac') !== -1;
    }

    function resolveAbsoluteUrl(url) {
        const rawUrl = String(url || '').trim();
        if (rawUrl === '') {
            return '';
        }

        try {
            return new URL(rawUrl, window.location.href).toString();
        } catch (error) {
            return rawUrl;
        }
    }

    function createAttachmentDownloadLink(url, downloadName) {
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', downloadName || '');
        link.rel = 'noopener noreferrer';
        document.body.appendChild(link);
        link.click();
        window.setTimeout(function() {
            if (link.parentNode) {
                link.parentNode.removeChild(link);
            }
        }, 150);
    }

    async function triggerBrowserDownload(downloadUrl, downloadName, mimeType) {
        const resolvedUrl = resolveAbsoluteUrl(downloadUrl);
        if (!resolvedUrl) {
            return false;
        }

        try {
            const response = await window.fetch(resolvedUrl, {
                credentials: 'same-origin'
            });
            if (!response.ok) {
                throw new Error('HTTP_' + response.status);
            }

            const blob = await response.blob();
            const safeName = String(downloadName || '').trim() || 'download';
            const objectUrl = URL.createObjectURL(blob);
            createAttachmentDownloadLink(objectUrl, safeName);
            window.setTimeout(function() {
                URL.revokeObjectURL(objectUrl);
            }, 4000);
            return true;
        } catch (error) {
            createAttachmentDownloadLink(resolvedUrl, downloadName || '');
            return false;
        }
    }

    function triggerNativeAttachmentDownload(downloadUrl, downloadName, mimeType) {
        const resolvedUrl = resolveAbsoluteUrl(downloadUrl);
        if (!resolvedUrl || !isAndroidWrapperApp() || !window.AfteruAndroid || typeof window.AfteruAndroid.downloadFile !== 'function') {
            return false;
        }

        try {
            return window.AfteruAndroid.downloadFile(resolvedUrl, downloadName || '', mimeType || '') !== false;
        } catch (error) {
            return false;
        }
    }

    function triggerAttachmentDownload(downloadUrl, downloadName, mimeType) {
        if (triggerNativeAttachmentDownload(downloadUrl, downloadName, mimeType)) {
            return true;
        }

        triggerBrowserDownload(downloadUrl, downloadName, mimeType).catch(function() {
            if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === 'function') {
                window.ChatCrypto.setStatus('دانلود فایل انجام نشد.', true);
            }
        });
        return true;
    }

    function triggerImageDownload(downloadUrl, downloadName) {
        return triggerAttachmentDownload(downloadUrl, downloadName, 'image/*');
    }

    function formatVideoTime(seconds) {
        if (!isFinite(seconds) || seconds < 0) {
            return '0:00';
        }
        const m = Math.floor(seconds / 60);
        const s = Math.floor(seconds % 60);
        return m + ':' + (s < 10 ? '0' : '') + s;
    }

    function updateVideoModalPlayIcon(paused) {
        if (!videoModalPlayBtn) {
            return;
        }
        const playIcon = videoModalPlayBtn.querySelector('.chat-video-modal-play-icon');
        const pauseIcon = videoModalPlayBtn.querySelector('.chat-video-modal-pause-icon');
        if (playIcon) {
            playIcon.hidden = !paused;
        }
        if (pauseIcon) {
            pauseIcon.hidden = paused;
        }
        videoModalPlayBtn.setAttribute('aria-label', paused ? 'پخش ویدیو' : 'توقف ویدیو');
    }

    function syncVideoModalPlayIcon() {
        if (!videoModalVideo) {
            updateVideoModalPlayIcon(true);
            return;
        }

        updateVideoModalPlayIcon(videoModalVideo.paused || videoModalVideo.ended);
    }

    function openVideoModal(videoUrl, downloadUrl, downloadName) {
        if (!videoModal || !videoModalVideo || !videoUrl) {
            return;
        }
        if (videoModalProgress) {
            videoModalProgress.value = 0;
        }
        if (videoModalTimeEl) {
            videoModalTimeEl.textContent = '0:00';
        }
        updateVideoModalPlayIcon(true);
        videoModalVideo.src = videoUrl;
        if (videoModalSave) {
            videoModalSave.href = downloadUrl || videoUrl;
            videoModalSave.setAttribute('download', downloadName || '');
        }
        videoModal.hidden = false;
        videoModalVideo.play().then(function() {
            syncVideoModalPlayIcon();
        }).catch(function() {
            updateVideoModalPlayIcon(true);
        });
    }

    function closeVideoModal() {
        if (!videoModal || videoModal.hidden) {
            return;
        }
        if (videoModalVideo) {
            videoModalVideo.pause();
            videoModalVideo.removeAttribute('src');
            videoModalVideo.load();
        }
        if (videoModalProgress) {
            videoModalProgress.value = 0;
        }
        if (videoModalTimeEl) {
            videoModalTimeEl.textContent = '0:00';
        }
        syncVideoModalPlayIcon();
        videoModal.hidden = true;
    }

    function openImageModal(imageUrl, downloadUrl, downloadName) {
        if (!imageModal || !imageModalImage || !imageModalSave || !imageUrl) {
            return;
        }

        resetImageModalDrag();
        imageModalImage.src = imageUrl;
        imageModalSave.href = downloadUrl || imageUrl;
        imageModalSave.setAttribute('download', downloadName || '');
        imageModal.hidden = false;
    }

    function closeImageModal() {
        if (!imageModal || imageModal.hidden) {
            return;
        }

        resetImageModalDrag();
        imageModal.hidden = true;
        if (imageModalImage) {
            imageModalImage.removeAttribute('src');
        }
        if (imageModalSave) {
            imageModalSave.setAttribute('href', '#');
        }
    }

    if (imageModalSave) {
        imageModalSave.addEventListener('click', function(event) {
            const downloadUrl = imageModalSave.getAttribute('href') || '';
            const downloadName = imageModalSave.getAttribute('download') || '';
            event.preventDefault();
            triggerAttachmentDownload(downloadUrl, downloadName, 'image/*');
        });
    }

    if (videoModalSave) {
        videoModalSave.addEventListener('click', function(event) {
            const downloadUrl = videoModalSave.getAttribute('href') || '';
            const downloadName = videoModalSave.getAttribute('download') || '';
            event.preventDefault();
            triggerAttachmentDownload(downloadUrl, downloadName, 'video/*');
        });
    }

    function resetImageModalDrag() {
        imageModalDragState = null;
        if (imageModalImage) {
            imageModalImage.style.transform = '';
            imageModalImage.style.opacity = '';
            imageModalImage.classList.remove('is-dragging');
        }
        if (imageModalDialog) {
            imageModalDialog.style.opacity = '';
        }
    }

    function handleImageModalDragStart(event) {
        if (!imageModalImage || !imageModalDialog || !imageModal || imageModal.hidden) {
            return;
        }
        if (event.pointerType === 'mouse' && event.button !== 0) {
            return;
        }

        imageModalDragState = {
            pointerId: event.pointerId,
            startX: event.clientX,
            startY: event.clientY,
            deltaX: 0,
            deltaY: 0
        };
        imageModalImage.classList.add('is-dragging');
        if (typeof imageModalImage.setPointerCapture === 'function') {
            try {
                imageModalImage.setPointerCapture(event.pointerId);
            } catch (error) {
            }
        }
    }

    function handleImageModalDragMove(event) {
        if (!imageModalDragState || imageModalDragState.pointerId !== event.pointerId || !imageModalImage || !imageModalDialog) {
            return;
        }

        const deltaX = event.clientX - imageModalDragState.startX;
        const deltaY = event.clientY - imageModalDragState.startY;
        const distance = Math.sqrt((deltaX * deltaX) + (deltaY * deltaY));
        const opacity = Math.max(0.42, 1 - (distance / 360));

        imageModalDragState.deltaX = deltaX;
        imageModalDragState.deltaY = deltaY;
        imageModalImage.style.transform = 'translate(' + deltaX + 'px, ' + deltaY + 'px)';
        imageModalImage.style.opacity = String(opacity);
        imageModalDialog.style.opacity = String(Math.max(0.58, 1 - (distance / 520)));
    }

    function handleImageModalDragEnd(event) {
        if (!imageModalDragState || imageModalDragState.pointerId !== event.pointerId || !imageModalImage) {
            return;
        }

        const deltaX = imageModalDragState.deltaX;
        const deltaY = imageModalDragState.deltaY;
        const distance = Math.sqrt((deltaX * deltaX) + (deltaY * deltaY));

        if (typeof imageModalImage.releasePointerCapture === 'function') {
            try {
                imageModalImage.releasePointerCapture(event.pointerId);
            } catch (error) {
            }
        }

        if (distance >= 110) {
            closeImageModal();
            return;
        }

        resetImageModalDrag();
    }

    function openProfileModal() {
        if (isGroupChat || !profileModal) {
            return;
        }

        profileModal.hidden = false;
    }

    function closeProfileModal() {
        if (!profileModal || profileModal.hidden) {
            return;
        }

        profileModal.hidden = true;
    }

    function createImageActionSheet() {
        let activeImageUrl = '';
        let activeDownloadUrl = '';
        let activeDownloadName = '';
        let overlay = null;
        let closeTimer = null;
        let panel = null;
        let saveButton = null;
        let cancelButton = null;

        function build() {
            if (overlay) {
                return;
            }

            overlay = document.createElement('div');
            overlay.className = 'chat-action-sheet-overlay';
            overlay.style.display = 'none';

            panel = document.createElement('div');
            panel.className = 'chat-action-sheet';

            saveButton = document.createElement('button');
            saveButton.type = 'button';
            saveButton.className = 'chat-action-sheet-item';
            saveButton.textContent = 'ذخیره تصویر';

            cancelButton = document.createElement('button');
            cancelButton.type = 'button';
            cancelButton.className = 'chat-action-sheet-item is-cancel';
            cancelButton.textContent = 'انصراف';

            panel.appendChild(saveButton);
            panel.appendChild(cancelButton);
            overlay.appendChild(panel);
            document.body.appendChild(overlay);

            overlay.addEventListener('click', function(event) {
                if (event.target === overlay) {
                    close();
                }
            });

            cancelButton.addEventListener('click', close);

            saveButton.addEventListener('click', function() {
                if (activeDownloadUrl) {
                    triggerAttachmentDownload(activeDownloadUrl, activeDownloadName, 'image/*');
                }
                close();
            });
        }

        function close() {
            if (!overlay || overlay.style.display === 'none') {
                return;
            }

            overlay.classList.remove('is-open');
            overlay.classList.add('is-closing');
            if (closeTimer) {
                window.clearTimeout(closeTimer);
            }
            closeTimer = window.setTimeout(function() {
                if (overlay && overlay.parentNode) {
                    overlay.parentNode.removeChild(overlay);
                }
                overlay = null;
                panel = null;
                saveButton = null;
                cancelButton = null;
                activeImageUrl = '';
                activeDownloadUrl = '';
                activeDownloadName = '';
                closeTimer = null;
            }, 1000);
        }

        return {
            open(imageUrl, downloadUrl, downloadName) {
                if (!imageUrl) {
                    return;
                }
                build();
                activeImageUrl = imageUrl;
                activeDownloadUrl = downloadUrl || imageUrl;
                activeDownloadName = downloadName || '';
                overlay.style.display = '';
                overlay.classList.remove('is-closing');
                if (closeTimer) {
                    window.clearTimeout(closeTimer);
                    closeTimer = null;
                }
                window.requestAnimationFrame(function() {
                    overlay.classList.add('is-open');
                });
            },
            close: close
        };
    }

    const imageActionSheet = createImageActionSheet();

    function attachImageViewer(target, imageUrl, downloadUrl, downloadName) {
        if (!target || !imageUrl) {
            return;
        }

        let imageLongPressTimer = null;
        let suppressNextClick = false;

        target.addEventListener('click', async function(event) {
            event.preventDefault();
            event.stopPropagation();
            if (suppressNextClick) {
                suppressNextClick = false;
                return;
            }
            openImageModal(imageUrl, downloadUrl, downloadName);
        });

        target.addEventListener('contextmenu', function(event) {
            event.preventDefault();
            event.stopPropagation();
            imageActionSheet.open(imageUrl, downloadUrl, downloadName);
        });

        target.addEventListener('touchstart', function(event) {
            event.stopPropagation();
            window.clearTimeout(imageLongPressTimer);
            imageLongPressTimer = window.setTimeout(function() {
                suppressNextClick = true;
                imageActionSheet.open(imageUrl, downloadUrl, downloadName);
            }, 450);
        }, { passive: true });

        function cancelImageLongPress(event) {
            if (event) {
                event.stopPropagation();
            }
            window.clearTimeout(imageLongPressTimer);
            imageLongPressTimer = null;
        }

        target.addEventListener('touchend', cancelImageLongPress);
        target.addEventListener('touchcancel', cancelImageLongPress);
        target.addEventListener('touchmove', cancelImageLongPress);
        target.addEventListener('mousedown', function(event) {
            event.stopPropagation();
        });
    }

    function clearSelectedAttachment() {
        selectedImageFile = null;
        selectedVideoFile = null;
        selectedAudioFile = null;
        selectedPdfFile = null;
        revokeAttachmentPreviewUrl();
        if (imageInput) {
            imageInput.value = '';
        }
        if (attachmentPreview) {
            attachmentPreview.hidden = true;
        }
        if (attachmentThumb) {
            attachmentThumb.removeAttribute('src');
            attachmentThumb.hidden = true;
        }
        if (attachmentVideo) {
            attachmentVideo.removeAttribute('src');
            attachmentVideo.load();
            attachmentVideo.hidden = true;
        }
        if (attachmentName) {
            attachmentName.textContent = '';
        }
        if (attachmentNote) {
            attachmentNote.textContent = attachmentLimitNoteText();
        }
        updateSendButtonMode();
        syncComposerStateClasses();
    }

    function showSelectedAttachment(file) {
        if (!file) {
            clearSelectedAttachment();
            return;
        }

        closeStickerPicker();
        const isAudio = looksLikeAudioAttachmentFile(file);
        const isPdf = looksLikePdfFile(file);
        selectedPdfFile = isPdf ? file : null;
        selectedAudioFile = isAudio ? file : null;
        selectedVideoFile = (!isPdf && !isAudio && looksLikeVideoFile(file)) ? file : null;
        selectedImageFile = (!isPdf && !isAudio && !looksLikeVideoFile(file)) ? file : null;
        revokeAttachmentPreviewUrl();

        if (selectedImageFile || selectedVideoFile) {
            selectedImagePreviewUrl = URL.createObjectURL(file);
        }

        if (attachmentThumb) {
            if (selectedImageFile) {
                attachmentThumb.src = selectedImagePreviewUrl;
                attachmentThumb.hidden = false;
            } else {
                attachmentThumb.removeAttribute('src');
                attachmentThumb.hidden = true;
            }
        }
        if (attachmentVideo) {
            if (selectedVideoFile) {
                attachmentVideo.src = selectedImagePreviewUrl;
                attachmentVideo.hidden = false;
                attachmentVideo.load();
            } else {
                attachmentVideo.removeAttribute('src');
                attachmentVideo.load();
                attachmentVideo.hidden = true;
            }
        }
        if (attachmentName) {
            attachmentName.textContent = file.name || (selectedVideoFile ? 'ویدیوی انتخاب‌شده' : selectedAudioFile ? 'فایل صوتی انتخاب‌شده' : selectedPdfFile ? 'PDF انتخاب‌شده' : 'تصویر انتخاب‌شده');
        }
        if (attachmentNote) {
            attachmentNote.textContent = attachmentLimitNoteText();
        }
        if (attachmentPreview) {
            attachmentPreview.hidden = false;
        }
        showPageToast(
            selectedVideoFile
                ? 'ویدیو برای ارسال آماده شد. بعد از دیدن پیش‌نمایش، دکمه ارسال را بزنید و تا پایان ارسال صبر کنید.'
                : selectedAudioFile
                    ? 'فایل صوتی برای ارسال آماده شد. دکمه ارسال را بزنید.'
                : selectedPdfFile
                    ? 'فایل PDF برای ارسال آماده شد. دکمه ارسال را بزنید.'
                    : 'تصویر برای ارسال آماده شد. بعد از دیدن پیش‌نمایش، دکمه ارسال را بزنید و تا پایان ارسال صبر کنید.',
            5000
        );
        updateSendButtonMode();
        syncComposerStateClasses();
    }

    function closeStickerPicker() {
        if (!stickerPicker || stickerPicker.hidden) {
            syncComposerStateClasses();
            return;
        }

        stickerPicker.classList.remove('is-open');
        stickerPicker.classList.add('is-closing');
        if (stickerBackdrop) {
            stickerBackdrop.classList.remove('is-open');
            stickerBackdrop.classList.add('is-closing');
        }
        if (stickerPickerCloseTimer) {
            window.clearTimeout(stickerPickerCloseTimer);
        }
        stickerPickerCloseTimer = window.setTimeout(function() {
            stickerPicker.hidden = true;
            stickerPicker.classList.remove('is-closing');
            if (stickerBackdrop) {
                stickerBackdrop.hidden = true;
                stickerBackdrop.classList.remove('is-closing');
            }
            stickerPickerCloseTimer = null;
            syncComposerStateClasses();
        }, 180);
        syncComposerStateClasses();
    }

    function openStickerPicker() {
        if (!stickerPicker || !canUseStickers()) {
            return;
        }

        stickerPicker.hidden = false;
        stickerPicker.classList.remove('is-closing');
        if (stickerBackdrop) {
            stickerBackdrop.hidden = false;
            stickerBackdrop.classList.remove('is-closing');
        }
        if (stickerPickerCloseTimer) {
            window.clearTimeout(stickerPickerCloseTimer);
            stickerPickerCloseTimer = null;
        }
        window.requestAnimationFrame(function() {
            stickerPicker.classList.add('is-open');
            if (stickerBackdrop) {
                stickerBackdrop.classList.add('is-open');
            }
            syncComposerStateClasses();
        });
        syncComposerStateClasses();
    }

    function toggleStickerPicker() {
        if (!stickerPicker) {
            return;
        }

        if (stickerPicker.hidden) {
            openStickerPicker();
            return;
        }

        closeStickerPicker();
    }

    function insertEmojiAtCursor(emojiValue) {
        const emoji = String(emojiValue || '');
        if (emoji === '' || !canUseStickers()) {
            return;
        }

        const start = typeof msgInput.selectionStart === 'number' ? msgInput.selectionStart : msgInput.value.length;
        const end = typeof msgInput.selectionEnd === 'number' ? msgInput.selectionEnd : msgInput.value.length;
        const currentValue = String(msgInput.value || '');
        msgInput.value = currentValue.slice(0, start) + emoji + currentValue.slice(end);
        const nextCaret = start + emoji.length;
        if (typeof msgInput.setSelectionRange === 'function') {
            msgInput.setSelectionRange(nextCaret, nextCaret);
        }
        msgInput.focus();
        autoResize();
        updateSendButtonMode();
    }

    function renderStickerPicker() {
        if (!stickerGrid) {
            return;
        }

        stickerGrid.innerHTML = '';
        stickerPack.forEach(function(sticker) {
            const emoji = String(sticker && sticker.emoji || '').trim();
            if (!emoji) {
                return;
            }

            const stickerItem = document.createElement('button');
            stickerItem.type = 'button';
            stickerItem.className = 'chat-sticker-item';
            stickerItem.setAttribute('aria-label', String(sticker.label || emoji));
            stickerItem.title = String(sticker.label || emoji);

            const stickerImage = document.createElement('span');
            stickerImage.className = 'chat-sticker-item-glyph';
            stickerImage.textContent = emoji;
            stickerImage.setAttribute('aria-hidden', 'true');
            stickerItem.appendChild(stickerImage);

            stickerItem.addEventListener('click', function() {
                insertEmojiAtCursor(emoji);
                closeStickerPicker();
            });

            stickerGrid.appendChild(stickerItem);
        });
    }

    function stopActiveRecorderStream() {
        if (!activeRecorderStream) {
            return;
        }

        activeRecorderStream.getTracks().forEach(function(track) {
            track.stop();
        });
        activeRecorderStream = null;
    }

    function stopRecordingTicker() {
        if (recordingTicker) {
            window.clearInterval(recordingTicker);
            recordingTicker = null;
        }
    }

    function hideVoiceRecordingModal() {
        if (!voiceModal) {
            return;
        }

        voiceModal.hidden = true;
        if (voiceModalStatus) {
            voiceModalStatus.textContent = 'در حال ضبط پیام صوتی...';
        }
        if (voiceModalTimer) {
            voiceModalTimer.textContent = '00:00';
        }
    }

    function updateVoiceRecordingModal(durationMs) {
        if (!voiceModal || !voiceModalStatus || !voiceModalTimer) {
            return;
        }

        if (!isRecordingVoice) {
            hideVoiceRecordingModal();
            return;
        }

        voiceModal.hidden = false;
        voiceModalStatus.textContent = 'در حال ضبط پیام صوتی...';
        voiceModalTimer.textContent = formatVoiceDuration(durationMs);
    }

    async function beginVoiceRecording() {
        if (!shouldShowMicMode() || isRecordingVoice || isVoiceCapturePending) {
            return;
        }

        closeStickerPicker();
        document.querySelectorAll('.chat-voice-audio-element, .chat-audio-element').forEach(function(audioNode) {
            try {
                audioNode.pause();
            } catch (error) {
            }
        });
        if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function' || typeof MediaRecorder === 'undefined') {
            window.ChatCrypto.setStatus('مرورگر یا اپ شما از ضبط پیام صوتی پشتیبانی نمی‌کند.', true);
            return;
        }

        if (window.isSecureContext === false) {
            window.ChatCrypto.setStatus('برای ضبط پیام صوتی، چت باید در بستر امن HTTPS باز شود.', true);
            return;
        }

        isVoiceCapturePending = true;
        setComposerEnabled(true, 'در حال آماده‌سازی ضبط...');

        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                audio: {
                    channelCount: 1,
                    echoCancellation: true,
                    noiseSuppression: true,
                    autoGainControl: true
                }
            });

            const recorder = createMediaRecorderForStream(stream);
            activeRecorder = recorder;
            activeRecorderStream = stream;
            activeRecordingMimeType = recorder.mimeType || 'audio/webm';
            activeRecordingChunks = [];
            recordingStartedAt = Date.now();

            recorder.addEventListener('dataavailable', function(event) {
                if (event.data && event.data.size > 0) {
                    activeRecordingChunks.push(event.data);
                }
            });

            if (recorderMimeNeedsSingleBlob(activeRecordingMimeType)) {
                recorder.start();
            } else {
                recorder.start(1000);
            }
            isRecordingVoice = true;
            updateVoiceRecordingModal(0);
            recordingTicker = window.setInterval(function() {
                const elapsedMs = Date.now() - recordingStartedAt;
                updateVoiceRecordingModal(elapsedMs);
                if (elapsedMs >= (Number(window.CHAT_VOICE_MAX_DURATION_SECONDS || 90) * 1000)) {
                    if (voiceModalStatus) {
                        voiceModalStatus.textContent = 'زمان ضبط به پایان رسید. پیام در حال ارسال است...';
                    }
                    finishVoiceRecording();
                }
            }, 250);
            showPageToast('', 0);
        } catch (error) {
            stopActiveRecorderStream();
            if (error && error.name === 'NotAllowedError') {
                window.ChatCrypto.setStatus('دسترسی میکروفون رد شد یا توسط تنظیمات مرورگر/سایت مسدود است.', true);
            } else if (error && error.name === 'NotFoundError') {
                window.ChatCrypto.setStatus('هیچ میکروفونی برای ضبط پیام صوتی پیدا نشد.', true);
            } else if (error && error.name === 'NotReadableError') {
                window.ChatCrypto.setStatus('میکروفون در دسترس نیست یا توسط برنامه دیگری استفاده می‌شود.', true);
            } else {
                window.ChatCrypto.setStatus('شروع ضبط پیام صوتی انجام نشد.', true);
            }
        } finally {
            isVoiceCapturePending = false;
            setComposerEnabled(true, isRecordingVoice ? 'در حال ضبط پیام صوتی...' : 'پیام خود را بنویسید...');
        }
    }

    function createPendingVoiceMessage(blob, durationMs) {
        removePendingUploadNode();

        const previewUrl = URL.createObjectURL(blob);
        const wrapper = document.createElement('div');
        wrapper.className = 'chat-message mine is-pending';
        wrapper.dataset.messageTime = String(Math.floor(Date.now() / 1000));
        wrapper.dataset.previewUrl = previewUrl;

        const bubble = document.createElement('div');
        bubble.className = 'chat-bubble';

        const voiceCard = document.createElement('div');
        voiceCard.className = 'chat-voice-card is-pending';

        const voiceMeta = document.createElement('div');
        voiceMeta.className = 'chat-voice-meta';

        const voiceTitle = document.createElement('div');
        voiceTitle.className = 'chat-voice-title';
        voiceTitle.textContent = 'پیام صوتی در حال ارسال';
        voiceMeta.appendChild(voiceTitle);

        const voiceDuration = document.createElement('div');
        voiceDuration.className = 'chat-voice-duration';
        voiceDuration.textContent = formatVoiceDuration(durationMs);
        voiceMeta.appendChild(voiceDuration);
        voiceCard.appendChild(voiceMeta);

        const progress = buildUploadProgressNode();
        voiceCard.appendChild(progress.node);
        bubble.appendChild(voiceCard);

        const metaNode = document.createElement('div');
        metaNode.className = 'chat-message-meta';
        if (!isGroupChat) {
            metaNode.appendChild(createReadReceiptNode(false));
        }

        const timeNode = document.createElement('div');
        timeNode.className = 'chat-message-time';
        timeNode.textContent = formatMessageTime(Date.now() / 1000);
        metaNode.appendChild(timeNode);

        bubble.appendChild(metaNode);
        appendMessageRowContent(wrapper, bubble, window.MY_EMAIL, true);
        chatBox.appendChild(wrapper);
        chatBox.scrollTop = chatBox.scrollHeight;
        pendingUploadNode = wrapper;

        return {
            node: wrapper,
            setProgress: progress.setProgress
        };
    }

    function finishVoiceRecording(options) {
        if (!isRecordingVoice || !activeRecorder) {
            return;
        }

        const shouldDiscard = !!(options && options.discard);
        isRecordingVoice = false;
        stopRecordingTicker();
        hideVoiceRecordingModal();

        const recorder = activeRecorder;
        const mimeType = activeRecordingMimeType || recorder.mimeType || 'audio/webm';
        const durationMs = Math.max(1, Date.now() - recordingStartedAt);

        activeRecorder = null;
        activeRecordingMimeType = '';
        recordingStartedAt = 0;

        recorder.addEventListener('stop', async function() {
            stopActiveRecorderStream();

            const chunks = activeRecordingChunks.slice();
            activeRecordingChunks = [];
            if (shouldDiscard) {
                setComposerEnabled(true, chatReady ? 'پیام خود را بنویسید...' : 'در حال آماده‌سازی رمزنگاری...');
                window.ChatCrypto.setStatus('ضبط پیام صوتی لغو شد.', false);
                return;
            }

            const voiceBlob = new Blob(chunks, { type: mimeType });
            const maxBytes = Number(window.CHAT_VOICE_MAX_BYTES || 0);
            if (voiceBlob.size <= 0) {
                setComposerEnabled(true, chatReady ? 'پیام خود را بنویسید...' : 'در حال آماده‌سازی رمزنگاری...');
                window.ChatCrypto.setStatus('پیام صوتی ضبط نشد.', true);
                return;
            }
            if (maxBytes > 0 && voiceBlob.size > maxBytes) {
                setComposerEnabled(true, chatReady ? 'پیام خود را بنویسید...' : 'در حال آماده‌سازی رمزنگاری...');
                window.ChatCrypto.setStatus('حجم پیام صوتی بیشتر از حد مجاز است.', true);
                return;
            }

            isSubmittingMessage = true;
            isUploadingVoice = true;
            setComposerEnabled(true, 'در حال ارسال پیام صوتی...');

            const extension = mimeType.indexOf('ogg') !== -1
                ? 'ogg'
                : (mimeType.indexOf('mp4') !== -1 || mimeType.indexOf('m4a') !== -1 || mimeType.indexOf('aac') !== -1 ? 'm4a' : 'webm');
            const voiceFile = new File([voiceBlob], 'voice-' + Date.now() + '.' + extension, {
                type: mimeType,
                lastModified: Date.now()
            });
            const pendingMessage = createPendingVoiceMessage(voiceBlob, durationMs);
            showPageToast('در حال آپلود و ارسال پیام صوتی. لطفا صبر کنید.', 5000);

            try {
                const body = new FormData();
                body.set('action', 'send');
                body.set('csrf_token', window.CSRF_TOKEN || '');
                body.set('response_format', 'json');
                if (isGroupChat) {
                    body.set('gid', window.GROUP_ID || '');
                } else {
                    body.set('cid', window.CHAT_CID || '');
                }
                body.set('voice', voiceFile);
                body.set('voice_duration_ms', String(durationMs));
                if (replyingToMessage && replyingToMessage.id) {
                    body.set('reply_to_id', String(replyingToMessage.id));
                }

                const response = await sendWithUploadProgress(body, function(progressValue) {
                    pendingMessage.setProgress(progressValue);
                }, 'ارسال پیام صوتی انجام نشد.', 'ارسال پیام صوتی لغو شد.', voiceUploadTimeoutMs(voiceFile));
                const payload = await parseJsonResponseOrThrow(response, 'ارسال پیام صوتی انجام نشد.');
                if (payload && payload.message) {
                    const messages = await decryptRows([payload.message]);
                    appendMessages(messages, true);
                }
                setReplyState(null);
            } catch (error) {
                window.ChatCrypto.setStatus(error.message || 'ارسال پیام صوتی انجام نشد.', true);
            } finally {
                removePendingUploadNode();
                isUploadingVoice = false;
                isSubmittingMessage = false;
                setComposerEnabled(true, chatReady ? 'پیام خود را بنویسید...' : 'در حال آماده‌سازی رمزنگاری...');
            }
        }, { once: true });

        try {
            if (!recorderMimeNeedsSingleBlob(mimeType) && typeof recorder.requestData === 'function' && recorder.state === 'recording') {
                try {
                    recorder.requestData();
                } catch (ignored) {
                }
            }
            recorder.stop();
        } catch (error) {
            stopActiveRecorderStream();
            activeRecordingChunks = [];
            isUploadingVoice = false;
            isSubmittingMessage = false;
            setComposerEnabled(true, chatReady ? 'پیام خود را بنویسید...' : 'در حال آماده‌سازی رمزنگاری...');
            window.ChatCrypto.setStatus('پایان ضبط پیام صوتی انجام نشد.', true);
        }
    }

    function cancelVoiceRecording() {
        if (!isRecordingVoice || !activeRecorder) {
            hideVoiceRecordingModal();
            return;
        }

        finishVoiceRecording({ discard: true });
    }

    function formatMessageTime(timestamp) {
        const date = new Date(Number(timestamp || 0) * 1000);
        if (Number.isNaN(date.getTime())) {
            return '';
        }

        try {
            return new Intl.DateTimeFormat('fa-IR', {
                hour: '2-digit',
                minute: '2-digit'
            }).format(date);
        } catch (error) {
            const hours = String(date.getHours()).padStart(2, '0');
            const minutes = String(date.getMinutes()).padStart(2, '0');
            return hours + ':' + minutes;
        }
    }

    function isEmojiOnlyMessage(text) {
        const normalized = String(text || '').trim();
        if (normalized === '') {
            return false;
        }

        // Older iOS Safari versions can fail to parse Unicode property escapes
        // and blank the whole chat page before any script runs.
        const nonEmojiContent = normalized
            .replace(/\s+/g, '')
            .replace(/[\u200D\uFE0F]/g, '')
            .replace(/[\u2600-\u27BF]/g, '')
            .replace(/[\uD83C-\uDBFF][\uDC00-\uDFFF]/g, '')
            .trim();

        return nonEmojiContent === '';
    }

    async function throwIfNotOk(response, fallbackMessage) {
        if (response.ok) {
            return;
        }

        const responseText = String(await response.text()).trim();
        if (responseText && /[^\w-]/u.test(responseText)) {
            throw new Error(responseText);
        }

        throw new Error(fallbackMessage);
    }

    async function parseJsonResponseOrThrow(response, fallbackMessage) {
        const responseText = String(await response.text()).trim();
        if (!response.ok) {
            throw new Error(parseErrorText(responseText, fallbackMessage));
        }

        try {
            return responseText ? JSON.parse(responseText) : {};
        } catch (error) {
            throw new Error(fallbackMessage);
        }
    }

    async function deleteMessageForMe(messageId) {
        if (!messageId) {
            return;
        }

        const body = new URLSearchParams({
            action: 'delete_message_for_me',
            csrf_token: window.CSRF_TOKEN || '',
            message_id: String(messageId)
        });
        if (isGroupChat) {
            body.set('gid', window.GROUP_ID || '');
        } else {
            body.set('cid', window.CHAT_CID || '');
        }

        const response = await fetch('api', {
            method: 'POST',
            body: body
        });

        await throwIfNotOk(response, 'حذف پیام انجام نشد.');
    }

    async function editOwnMessage(messageId, text) {
        if (!messageId) {
            return;
        }

        const body = new URLSearchParams({
            action: 'edit_own_message',
            csrf_token: window.CSRF_TOKEN || '',
            message_id: String(messageId)
        });

        if (isGroupChat) {
            body.set('gid', window.GROUP_ID || '');
            const peerKeys = groupPeerKeys();
            if (window.ChatCrypto.isCurrentUserUnlocked && window.ChatCrypto.isCurrentUserUnlocked() && window.ChatCrypto.hasAllPeerPublicKeys(peerKeys)) {
                const payload = await window.ChatCrypto.encryptMessageForMany(peerKeys, text);
                body.set('payload', JSON.stringify(payload));
            } else {
                body.set('msg', text);
            }
        } else {
            body.set('cid', window.CHAT_CID || '');
            if (window.ChatCrypto.isCurrentUserUnlocked && window.ChatCrypto.isCurrentUserUnlocked() && window.ChatCrypto.hasPeerPublicKey(window.OTHER_PUBLIC_KEY)) {
                const payload = await window.ChatCrypto.encryptMessageFor(window.OTHER_EMAIL, window.OTHER_PUBLIC_KEY, text);
                body.set('payload', JSON.stringify(payload));
            } else {
                body.set('msg', text);
            }
        }

        const response = await fetch('api', {
            method: 'POST',
            body: body
        });

        await throwIfNotOk(response, 'ویرایش پیام انجام نشد.');
    }

    async function setMessageReaction(messageId, emoji) {
        if (!messageId) {
            throw new Error('پیام معتبر نیست.');
        }

        const body = new URLSearchParams({
            action: 'react_message',
            csrf_token: window.CSRF_TOKEN || '',
            message_id: String(messageId),
            emoji: String(emoji || '')
        });

        if (isGroupChat) {
            body.set('gid', window.GROUP_ID || '');
        } else {
            body.set('cid', window.CHAT_CID || '');
        }

        const response = await fetch('api', {
            method: 'POST',
            body: body
        });

        return parseJsonResponseOrThrow(response, 'ثبت واکنش انجام نشد.');
    }

    async function clearChatForMe() {
        const body = new URLSearchParams({
            action: 'clear_chat_for_me',
            csrf_token: window.CSRF_TOKEN || ''
        });
        if (isGroupChat) {
            body.set('gid', window.GROUP_ID || '');
        } else {
            body.set('cid', window.CHAT_CID || '');
        }

        const response = await fetch('api', {
            method: 'POST',
            body: body
        });

        await throwIfNotOk(response, 'پاک کردن گفتگو انجام نشد.');
    }

    async function markVoicePlayed(messageId) {
        if (!messageId || isGroupChat || markedVoicePlaybackIds.has(String(messageId))) {
            return;
        }

        const response = await fetch('api', {
            method: 'POST',
            body: new URLSearchParams({
                action: 'mark_voice_played',
                csrf_token: window.CSRF_TOKEN || '',
                cid: window.CHAT_CID || '',
                message_id: String(messageId)
            })
        });

        await throwIfNotOk(response, 'ثبت پخش پیام صوتی انجام نشد.');
        markedVoicePlaybackIds.add(String(messageId));
    }

    function findMessageNodeById(messageId) {
        const normalizedMessageId = String(messageId || '');
        if (normalizedMessageId === '') {
            return null;
        }

        const messageNodes = chatBox.querySelectorAll('.chat-message[data-message-id]');
        for (const node of messageNodes) {
            if (String(node.dataset.messageId || '') === normalizedMessageId) {
                return node;
            }
        }

        return null;
    }

    function animateDeletedMessage(messageId) {
        const normalizedMessageId = String(messageId || '');
        const messageNode = findMessageNodeById(normalizedMessageId);
        if (!messageNode) {
            return Promise.resolve(false);
        }

        messageNode.classList.add('is-deleting');
        return new Promise(function(resolve) {
            window.setTimeout(function() {
                if (messageNode.parentNode) {
                    messageNode.parentNode.removeChild(messageNode);
                }
                renderedMessageIds.delete(normalizedMessageId);
                messageLookup.delete(normalizedMessageId);
                refreshReplyReferenceNodes();
                resolve(true);
            }, 420);
        });
    }

    function appendSystemMessage(text) {
        const wrapper = document.createElement('div');
        wrapper.className = 'chat-message system';

        const bubble = document.createElement('div');
        bubble.className = 'chat-bubble';
        bubble.textContent = text;

        wrapper.appendChild(bubble);
        chatBox.appendChild(wrapper);
        chatBox.scrollTop = chatBox.scrollHeight;
    }

    function parseErrorText(responseText, fallbackMessage) {
        const normalized = String(responseText || '').trim();
        if (normalized && /[^\w-]/u.test(normalized)) {
            return normalized;
        }
        return fallbackMessage;
    }

    function buildUploadProgressNode() {
        const progressNode = document.createElement('div');
        progressNode.className = 'chat-message-upload-progress';

        const ring = document.createElement('div');
        ring.className = 'chat-message-upload-ring';

        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('viewBox', '0 0 36 36');

        const track = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        track.setAttribute('cx', '18');
        track.setAttribute('cy', '18');
        track.setAttribute('r', '15.5');
        track.classList.add('chat-message-upload-ring-track');
        svg.appendChild(track);

        const fill = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        fill.setAttribute('cx', '18');
        fill.setAttribute('cy', '18');
        fill.setAttribute('r', '15.5');
        fill.classList.add('chat-message-upload-ring-fill');
        const circumference = 2 * Math.PI * 15.5;
        fill.style.strokeDasharray = String(circumference);
        fill.style.strokeDashoffset = String(circumference);
        svg.appendChild(fill);

        const percentNode = document.createElement('div');
        percentNode.className = 'chat-message-upload-percent';
        percentNode.textContent = '0%';

        ring.appendChild(svg);
        ring.appendChild(percentNode);
        progressNode.appendChild(ring);

        return {
            node: progressNode,
            setProgress(value) {
                const progress = Math.max(0, Math.min(100, Number(value || 0)));
                const offset = circumference * (1 - (progress / 100));
                fill.style.strokeDashoffset = String(offset);
                percentNode.textContent = Math.round(progress) + '%';
            }
        };
    }

    function removePendingUploadNode() {
        if (!pendingUploadNode) {
            return;
        }

        if (pendingUploadNode.dataset.previewUrl) {
            URL.revokeObjectURL(pendingUploadNode.dataset.previewUrl);
        }
        pendingUploadNode.remove();
        pendingUploadNode = null;
    }

    function createPendingUploadMessage(file, text) {
        removePendingUploadNode();

        const isVideo = looksLikeVideoFile(file);
        const isAudio = looksLikeAudioAttachmentFile(file);
        const isPdf = looksLikePdfFile(file);
        const hasVisualMedia = !isAudio && !isPdf;
        const isMediaOnly = hasVisualMedia && !text;
        const needsPreviewUrl = isVideo || (!isAudio && !isPdf);
        const previewUrl = needsPreviewUrl ? URL.createObjectURL(file) : '';
        const wrapper = document.createElement('div');
        wrapper.className = 'chat-message mine is-pending';
        wrapper.dataset.messageTime = String(Math.floor(Date.now() / 1000));
        if (previewUrl) {
            wrapper.dataset.previewUrl = previewUrl;
        }

        const bubble = document.createElement('div');
        bubble.className = 'chat-bubble';
        applyVisualMediaBubbleState(bubble, hasVisualMedia, isMediaOnly);

        const mediaFrame = document.createElement('div');
        mediaFrame.className = 'chat-message-upload-frame';

        if (isVideo) {
            const videoNode = document.createElement('video');
            videoNode.className = 'chat-video';
            videoNode.src = previewUrl;
            videoNode.controls = true;
            videoNode.preload = 'metadata';
            videoNode.playsInline = true;
            configureVideoPlaybackNode(videoNode);
            mediaFrame.appendChild(videoNode);
        } else if (isAudio || isPdf) {
            const fileCard = document.createElement('div');
            fileCard.className = 'chat-pdf-card';

            const icon = document.createElement('span');
            icon.className = 'chat-pdf-icon';
            icon.textContent = isAudio ? audioAttachmentTypeLabel(file && file.name, file && file.type) : 'PDF';
            fileCard.appendChild(icon);

            const info = document.createElement('span');
            info.className = 'chat-pdf-info';

            const name = document.createElement('span');
            name.className = 'chat-pdf-name';
            name.textContent = String(file && file.name || (isAudio ? 'فایل صوتی' : 'فایل PDF'));
            info.appendChild(name);

            const meta = document.createElement('span');
            meta.className = 'chat-pdf-meta';
            meta.textContent = formatUploadLimit(Number(file && file.size || 0));
            info.appendChild(meta);

            fileCard.appendChild(info);
            mediaFrame.appendChild(fileCard);
        } else {
            const imageNode = document.createElement('img');
            imageNode.className = 'chat-image';
            imageNode.src = previewUrl;
            imageNode.alt = 'تصویر در حال ارسال';
            mediaFrame.appendChild(imageNode);
        }

        const progress = buildUploadProgressNode();
        mediaFrame.appendChild(progress.node);
        bubble.appendChild(mediaFrame);

        if (text) {
            const textNode = document.createElement('div');
            textNode.className = 'chat-message-text';
            textNode.textContent = text;
            bubble.appendChild(textNode);
        }

        const metaNode = document.createElement('div');
        metaNode.className = 'chat-message-meta';
        if (!isGroupChat) {
            metaNode.appendChild(createReadReceiptNode(false));
        }

        const timeNode = document.createElement('div');
        timeNode.className = 'chat-message-time';
        timeNode.textContent = formatMessageTime(Date.now() / 1000);
        metaNode.appendChild(timeNode);

        bubble.appendChild(metaNode);
        appendMessageRowContent(wrapper, bubble, window.MY_EMAIL, true);
        chatBox.appendChild(wrapper);
        chatBox.scrollTop = chatBox.scrollHeight;
        pendingUploadNode = wrapper;

        return {
            node: wrapper,
            setProgress: progress.setProgress
        };
    }

    function sendWithUploadProgress(body, onProgress, errorMessage, cancelMessage, timeoutMs) {
        return new Promise(function(resolve, reject) {
            const request = new XMLHttpRequest();
            request.open('POST', 'api', true);
            request.withCredentials = true;
            request.timeout = Math.max(lowBandwidth ? 300000 : 180000, Number(timeoutMs || 0));

            request.upload.addEventListener('progress', function(event) {
                if (!event.lengthComputable || typeof onProgress !== 'function') {
                    return;
                }
                onProgress((event.loaded / event.total) * 100);
            });

            request.addEventListener('load', function() {
                resolve({
                    ok: request.status >= 200 && request.status < 300,
                    status: request.status,
                    text: function() {
                        return Promise.resolve(request.responseText || '');
                    }
                });
            });

            request.addEventListener('error', function() {
                reject(new Error(errorMessage || 'ارسال فایل انجام نشد.'));
            });

            request.addEventListener('abort', function() {
                reject(new Error(cancelMessage || 'ارسال فایل لغو شد.'));
            });

            request.addEventListener('timeout', function() {
                reject(new Error('پاسخی از سرور دریافت نشد. دوباره تلاش کنید.'));
            });

            request.send(body);
        });
    }

    function attachmentUploadTimeoutMs(file) {
        const sizeBytes = Math.max(0, Number(file && file.size || 0));
        const sizeBlocks = Math.ceil(sizeBytes / (5 * 1024 * 1024));
        let timeoutMs = lowBandwidth ? 420000 : 300000;

        if (file && looksLikeVideoFile(file)) {
            timeoutMs = lowBandwidth ? 1200000 : 900000;
        } else if (file && looksLikeAudioAttachmentFile(file)) {
            timeoutMs = lowBandwidth ? 420000 : 300000;
        } else if (file && looksLikePdfFile(file)) {
            timeoutMs = lowBandwidth ? 720000 : 480000;
        } else if (file) {
            timeoutMs = lowBandwidth ? 600000 : 420000;
        }

        timeoutMs += sizeBlocks * 45000;
        if (isAndroidWrapperApp()) {
            timeoutMs += 60000;
        }

        return Math.min(1800000, timeoutMs);
    }

    function voiceUploadTimeoutMs(file) {
        const sizeBytes = Math.max(0, Number(file && file.size || 0));
        const sizeBlocks = Math.ceil(sizeBytes / (512 * 1024));
        let timeoutMs = lowBandwidth ? 300000 : 210000;
        timeoutMs += sizeBlocks * 15000;
        if (isAndroidWrapperApp()) {
            timeoutMs += 30000;
        }
        return Math.min(600000, timeoutMs);
    }

    function createReadReceiptNode(seenByPeer) {
        const receiptNode = document.createElement('div');
        receiptNode.className = 'chat-message-receipt' + (seenByPeer ? ' is-seen' : '');
        receiptNode.setAttribute('aria-label', seenByPeer ? 'دیده شده' : 'ارسال شده');

        const singleTick = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        singleTick.setAttribute('viewBox', '0 0 16 16');
        singleTick.setAttribute('aria-hidden', 'true');
        singleTick.classList.add('chat-message-tick', 'tick-primary');
        const singlePath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        singlePath.setAttribute('d', 'M6.2 11.6 2.9 8.3l1-1 2.3 2.3L12 3.8l1 1z');
        singleTick.appendChild(singlePath);
        receiptNode.appendChild(singleTick);

        const secondTick = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        secondTick.setAttribute('viewBox', '0 0 16 16');
        secondTick.setAttribute('aria-hidden', 'true');
        secondTick.classList.add('chat-message-tick', 'tick-secondary');
        const secondPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        secondPath.setAttribute('d', 'M6.2 11.6 2.9 8.3l1-1 2.3 2.3L12 3.8l1 1z');
        secondTick.appendChild(secondPath);
        receiptNode.appendChild(secondTick);

        return receiptNode;
    }

    function updateSeenReceipts(nextPeerLastReadTime) {
        if (isGroupChat) {
            return;
        }

        const normalizedTime = Math.max(0, Number(nextPeerLastReadTime || 0));
        peerLastReadTime = normalizedTime;

        chatBox.querySelectorAll('.chat-message.mine[data-message-time]').forEach(function(node) {
            const receiptNode = node.querySelector('.chat-message-receipt');
            if (!receiptNode) {
                return;
            }

            const messageTime = Number(node.dataset.messageTime || 0);
            receiptNode.classList.toggle('is-seen', messageTime > 0 && messageTime <= normalizedTime);
            receiptNode.setAttribute('aria-label', messageTime > 0 && messageTime <= normalizedTime ? 'دیده شده' : 'ارسال شده');
        });
    }

    function buildReplyPreviewText(message) {
        if (!message) {
            return 'پیام در دسترس نیست.';
        }
        if (message.text) {
            return String(message.text);
        }
        const parts = [];
        if (message.imageUrl) {
            parts.push('تصویر');
        } else if (message.imageExpired) {
            parts.push('تصویر منقضی‌شده');
        }
        if (message.videoUrl) {
            parts.push('ویدیو');
        } else if (message.videoExpired) {
            parts.push('ویدیوی منقضی‌شده');
        }
        if (message.audioUrl) {
            parts.push('فایل صوتی');
        } else if (message.audioExpired) {
            parts.push('فایل صوتی منقضی‌شده');
        }
        if (message.pdfUrl) {
            parts.push('PDF');
        } else if (message.pdfExpired) {
            parts.push('PDF منقضی‌شده');
        }
        if (message.voiceUrl) {
            parts.push('پیام صوتی');
        } else if (message.voiceExpired) {
            parts.push('پیام صوتی منقضی‌شده');
        }
        if (parts.length > 0) {
            return parts.join(' و ');
        }
        return 'پیام در دسترس نیست.';
    }

    function rememberMessageForReply(message) {
        const messageId = String(message && message.id || '');
        if (messageId === '') {
            return;
        }

        messageLookup.set(messageId, {
            id: messageId,
            from: String(message.from || ''),
            text: String(message.text || ''),
            imageUrl: String(message.imageUrl || ''),
            imageExpired: !!message.imageExpired,
            videoUrl: String(message.videoUrl || ''),
            videoExpired: !!message.videoExpired,
            audioUrl: String(message.audioUrl || ''),
            audioExpired: !!message.audioExpired,
            voiceUrl: String(message.voiceUrl || ''),
            voiceExpired: !!message.voiceExpired,
            pdfUrl: String(message.pdfUrl || ''),
            pdfExpired: !!message.pdfExpired
        });
    }

    function replyAuthorLabel(message) {
        if (!message) {
            return 'پیام';
        }
        if (message.from === window.MY_EMAIL) {
            return 'خودتان';
        }
        return (window.EMAIL_NAME_MAP && window.EMAIL_NAME_MAP[message.from]) || message.from || 'پیام';
    }

    function setReplyState(message) {
        if (!replyBar || !replyAuthor || !replyText) {
            return;
        }

        if (!message || !message.id) {
            replyingToMessage = null;
            replyBar.hidden = true;
            if (!editingMessageId && chatReady) {
                msgInput.placeholder = 'پیام خود را بنویسید...';
            }
            updateSendButtonMode();
            syncComposerStateClasses();
            return;
        }

        if (editingMessageId) {
            setEditingState(null);
        }

        replyingToMessage = {
            id: String(message.id),
            from: String(message.from || ''),
            text: String(message.text || ''),
            imageUrl: String(message.imageUrl || ''),
            imageExpired: !!message.imageExpired,
            videoUrl: String(message.videoUrl || ''),
            videoExpired: !!message.videoExpired,
            audioUrl: String(message.audioUrl || ''),
            audioExpired: !!message.audioExpired,
            voiceUrl: String(message.voiceUrl || ''),
            voiceExpired: !!message.voiceExpired,
            pdfUrl: String(message.pdfUrl || ''),
            pdfExpired: !!message.pdfExpired
        };
        replyAuthor.textContent = replyAuthorLabel(replyingToMessage);
        replyText.textContent = buildReplyPreviewText(replyingToMessage);
        replyBar.hidden = false;
        msgInput.placeholder = 'پاسخ خود را بنویسید...';
        updateSendButtonMode();
        syncComposerStateClasses();
        msgInput.focus();
    }

    function populateReplyReferenceNode(referenceNode, replyToId) {
        if (!referenceNode) {
            return;
        }

        const message = messageLookup.get(String(replyToId || ''));
        const authorNode = referenceNode.querySelector('.chat-reply-reference-author');
        const textNode = referenceNode.querySelector('.chat-reply-reference-text');
        if (!authorNode || !textNode) {
            return;
        }

        if (!message) {
            authorNode.textContent = 'پیام';
            textNode.textContent = 'پیام اصلی در دسترس نیست.';
            referenceNode.classList.add('is-missing');
            return;
        }

        authorNode.textContent = replyAuthorLabel(message);
        textNode.textContent = buildReplyPreviewText(message);
        referenceNode.classList.remove('is-missing');
    }

    function refreshReplyReferenceNodes() {
        chatBox.querySelectorAll('.chat-reply-reference[data-reply-to-id]').forEach(function(node) {
            populateReplyReferenceNode(node, String(node.dataset.replyToId || ''));
        });
    }

    function syncRenderedMessageState(message) {
        const messageId = String(message && message.id || '');
        if (messageId === '') {
            return;
        }

        lastMsgTime = Math.max(lastMsgTime, Number(message.cursorTime || message.time || 0));

        rememberMessageForReply(message);

        const wrapper = findMessageNodeById(messageId);
        if (!wrapper) {
            return;
        }

        const bubble = wrapper.querySelector('.chat-bubble');
        const metaNode = bubble ? bubble.querySelector('.chat-message-meta') : null;
        if (!bubble || !metaNode) {
            return;
        }

        const previousReactionNode = metaNode.querySelector('.chat-message-reactions');
        if (previousReactionNode) {
            previousReactionNode.remove();
        }

        const reactionNode = buildMessageReactionNode(message);
        if (reactionNode) {
            metaNode.insertBefore(reactionNode, metaNode.firstChild || null);
        }

        bubble._chatActionMessage = {
            id: messageId,
            from: String(message.from || ''),
            text: String(message.text || ''),
            imageUrl: String(message.imageUrl || ''),
            imageExpired: !!message.imageExpired,
            videoUrl: String(message.videoUrl || ''),
            videoExpired: !!message.videoExpired,
            audioUrl: String(message.audioUrl || ''),
            audioExpired: !!message.audioExpired,
            voiceUrl: String(message.voiceUrl || ''),
            voiceExpired: !!message.voiceExpired,
            pdfUrl: String(message.pdfUrl || ''),
            pdfExpired: !!message.pdfExpired,
            reactions: normalizeReactionItems(message.reactions),
            ownReaction: String(message.ownReaction || ''),
            canDelete: !!message.canDelete,
            canEdit: !!message.canEdit
        };

        refreshReplyReferenceNodes();
    }

    function setEditingState(message) {
        if (!editBar || !editLabel) {
            return;
        }

        if (!message || !message.id) {
            editingMessageId = '';
            editBar.hidden = true;
            editLabel.textContent = 'در حال ویرایش پیام';
            if (chatReady && !replyingToMessage) {
                msgInput.placeholder = 'پیام خود را بنویسید...';
            }
            if (imageInput) {
                imageInput.disabled = !chatReady;
            }
            if (attachImageButton) {
                attachImageButton.disabled = !chatReady;
            }
            updateSendButtonMode();
            syncComposerStateClasses();
            return;
        }

        if (replyingToMessage) {
            setReplyState(null);
        }

        closeStickerPicker();
        editingMessageId = String(message.id);
        editLabel.textContent = 'ویرایش پیام';
        editBar.hidden = false;
        clearSelectedAttachment();
        if (imageInput) {
            imageInput.disabled = true;
        }
        if (attachImageButton) {
            attachImageButton.disabled = true;
        }
        msgInput.value = message.text || '';
        msgInput.placeholder = 'پیام ویرایش‌شده را بنویسید...';
        autoResize();
        updateSendButtonMode();
        syncComposerStateClasses();
        msgInput.focus();
    }

    function createActionSheet() {
        const overlay = document.createElement('div');
        overlay.className = 'chat-action-sheet-overlay';
        overlay.hidden = true;
        let closeTimer = null;
        let currentMessage = null;

        const panel = document.createElement('div');
        panel.className = 'chat-action-sheet';

        const reactionBar = document.createElement('div');
        reactionBar.className = 'chat-action-sheet-reactions';
        reactionBar.hidden = true;

        const reactionGrid = document.createElement('div');
        reactionGrid.className = 'chat-action-sheet-reaction-grid';
        reactionGrid.hidden = true;

        const reactionSummary = document.createElement('div');
        reactionSummary.className = 'chat-action-sheet-reaction-summary';
        reactionSummary.hidden = true;

        const replyButton = document.createElement('button');
        replyButton.type = 'button';
        replyButton.className = 'chat-action-sheet-item';
        replyButton.textContent = 'پاسخ';

        const editButton = document.createElement('button');
        editButton.type = 'button';
        editButton.className = 'chat-action-sheet-item';
        editButton.textContent = 'ویرایش پیام';

        const deleteButton = document.createElement('button');
        deleteButton.type = 'button';
        deleteButton.className = 'chat-action-sheet-item';
        deleteButton.textContent = 'حذف از گفتگوی من';

        const copyButton = document.createElement('button');
        copyButton.type = 'button';
        copyButton.className = 'chat-action-sheet-item';
        copyButton.textContent = 'کپی پیام';

        const cancelButton = document.createElement('button');
        cancelButton.type = 'button';
        cancelButton.className = 'chat-action-sheet-item is-cancel';
        cancelButton.textContent = 'انصراف';

        panel.appendChild(reactionBar);
        panel.appendChild(reactionGrid);
        panel.appendChild(reactionSummary);
        panel.appendChild(replyButton);
        panel.appendChild(editButton);
        panel.appendChild(deleteButton);
        panel.appendChild(copyButton);
        panel.appendChild(cancelButton);
        overlay.appendChild(panel);
        document.body.appendChild(overlay);

        function createReactionButton(emoji, active) {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'chat-action-sheet-reaction-button' + (active ? ' is-active' : '');
            button.textContent = emoji;
            button.setAttribute('aria-label', 'واکنش ' + emoji);
            return button;
        }

        async function applyReactionSelection(emoji) {
            if (!currentMessage || !currentMessage.id) {
                return;
            }

            const targetMessage = currentMessage;
            close();

            try {
                const payload = await setMessageReaction(targetMessage.id, emoji);
                const updatedRows = await decryptRows([payload.message || {}]);
                if (!updatedRows[0] || !updatedRows[0].id) {
                    await loadAllMessages(false);
                    return;
                }

                syncRenderedMessageState(updatedRows[0]);
            } catch (error) {
                window.ChatCrypto.setStatus(error.message || 'ثبت واکنش انجام نشد.', true);
            }
        }

        function renderReactionChoices(message) {
            reactionBar.innerHTML = '';
            reactionGrid.innerHTML = '';
            reactionSummary.innerHTML = '';
            reactionGrid.hidden = true;

            if (!message || !message.id) {
                reactionBar.hidden = true;
                reactionSummary.hidden = true;
                return;
            }

            const currentReaction = String(message.ownReaction || '');
            reactionBar.hidden = false;

            quickReactionEmojis.forEach(function(emoji) {
                const button = createReactionButton(emoji, currentReaction === emoji);
                button.addEventListener('click', function() {
                    applyReactionSelection(emoji);
                });
                reactionBar.appendChild(button);
            });

            const expandButton = document.createElement('button');
            expandButton.type = 'button';
            expandButton.className = 'chat-action-sheet-reaction-button is-expand';
            expandButton.innerHTML = '<span aria-hidden="true">+</span>';
            expandButton.setAttribute('aria-label', 'نمایش ایموجی‌های بیشتر');
            expandButton.addEventListener('click', function() {
                const shouldOpen = reactionGrid.hidden;
                reactionGrid.hidden = !shouldOpen;
                expandButton.classList.toggle('is-active', shouldOpen);
                expandButton.innerHTML = shouldOpen
                    ? '<span aria-hidden="true">×</span>'
                    : '<span aria-hidden="true">+</span>';
                expandButton.setAttribute(
                    'aria-label',
                    shouldOpen ? 'بستن فهرست ایموجی‌ها' : 'نمایش ایموجی‌های بیشتر'
                );
            });
            reactionBar.appendChild(expandButton);

            const seenEmojis = [];
            stickerPack.forEach(function(sticker) {
                const emoji = String(sticker && sticker.emoji || '');
                if (emoji === '' || seenEmojis.indexOf(emoji) !== -1) {
                    return;
                }
                seenEmojis.push(emoji);

                const button = createReactionButton(emoji, currentReaction === emoji);
                button.addEventListener('click', function() {
                    applyReactionSelection(emoji);
                });
                reactionGrid.appendChild(button);
            });

            const summarizedReactions = normalizeReactionItems(message.reactions).filter(function(item) {
                return item.users.length > 0;
            });
            reactionSummary.hidden = summarizedReactions.length === 0;
            summarizedReactions.forEach(function(item) {
                const summaryRow = document.createElement('div');
                summaryRow.className = 'chat-action-sheet-reaction-summary-item';

                const emojiNode = document.createElement('span');
                emojiNode.className = 'chat-action-sheet-reaction-summary-emoji';
                emojiNode.setAttribute('aria-hidden', 'true');
                emojiNode.textContent = item.emoji;
                summaryRow.appendChild(emojiNode);

                const textNode = document.createElement('span');
                textNode.className = 'chat-action-sheet-reaction-summary-text';
                textNode.textContent = item.users.join('، ');
                summaryRow.appendChild(textNode);

                reactionSummary.appendChild(summaryRow);
            });
        }

        function close() {
            overlay.classList.remove('is-open');
            overlay.classList.add('is-closing');
            currentMessage = null;
            reactionBar.innerHTML = '';
            reactionBar.hidden = true;
            reactionGrid.innerHTML = '';
            reactionGrid.hidden = true;
            replyButton.onclick = null;
            editButton.onclick = null;
            deleteButton.onclick = null;
            copyButton.onclick = null;
            if (closeTimer) {
                window.clearTimeout(closeTimer);
            }
            closeTimer = window.setTimeout(function() {
                overlay.hidden = true;
                overlay.classList.remove('is-closing');
                closeTimer = null;
            }, 1000);
        }

        overlay.addEventListener('click', function(event) {
            if (event.target === overlay) {
                close();
            }
        });
        cancelButton.addEventListener('click', close);

        return {
            open(message) {
                if (!message || !message.id) {
                    return;
                }

                currentMessage = message;
                overlay.hidden = false;
                overlay.classList.remove('is-closing');
                if (closeTimer) {
                    window.clearTimeout(closeTimer);
                    closeTimer = null;
                }
                window.requestAnimationFrame(function() {
                    overlay.classList.add('is-open');
                });
                renderReactionChoices(message);
                replyButton.hidden = false;
                editButton.hidden = !message.canEdit;
                deleteButton.hidden = !message.canDelete;
                copyButton.hidden = String(message.text || '') === '';
                replyButton.onclick = function() {
                    close();
                    setReplyState(message);
                };
                editButton.onclick = function() {
                    close();
                    setEditingState(message);
                };
                copyButton.onclick = async function() {
                    close();
                    const messageText = String(message.text || '');
                    if (messageText === '') {
                        return;
                    }

                    try {
                        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
                            await navigator.clipboard.writeText(messageText);
                        } else {
                            const helper = document.createElement('textarea');
                            helper.value = messageText;
                            helper.setAttribute('readonly', 'readonly');
                            helper.style.position = 'fixed';
                            helper.style.opacity = '0';
                            helper.style.pointerEvents = 'none';
                            document.body.appendChild(helper);
                            helper.select();
                            document.execCommand('copy');
                            document.body.removeChild(helper);
                        }
                        window.ChatCrypto.setStatus('پیام کپی شد.');
                    } catch (error) {
                        window.ChatCrypto.setStatus('کپی پیام انجام نشد.', true);
                    }
                };
                deleteButton.onclick = async function() {
                    close();
                    const confirmed = await confirmDialog.ask('این پیام فقط از گفتگوی شما حذف شود؟', 'حذف پیام', 'انصراف');
                    if (!confirmed) {
                        return;
                    }

                    try {
                        await deleteMessageForMe(message.id);
                        if (editingMessageId === String(message.id)) {
                            setEditingState(null);
                        }
                        const removedLocally = await animateDeletedMessage(message.id);
                        if (!removedLocally) {
                            await loadAllMessages(true);
                        }
                    } catch (error) {
                        window.ChatCrypto.setStatus(error.message || 'حذف پیام انجام نشد.', true);
                    }
                };
            },
            close: close
        };
    }

    const actionSheet = createActionSheet();

    function createConfirmDialog() {
        const overlay = document.createElement('div');
        overlay.className = 'chat-confirm-overlay';
        overlay.hidden = true;

        const dialog = document.createElement('div');
        dialog.className = 'chat-confirm-dialog';

        const messageNode = document.createElement('div');
        messageNode.className = 'chat-confirm-message';

        const actionsNode = document.createElement('div');
        actionsNode.className = 'chat-confirm-actions';

        const cancelButton = document.createElement('button');
        cancelButton.type = 'button';
        cancelButton.className = 'chat-confirm-button chat-confirm-cancel';
        cancelButton.textContent = 'انصراف';

        const confirmButton = document.createElement('button');
        confirmButton.type = 'button';
        confirmButton.className = 'chat-confirm-button chat-confirm-approve';
        confirmButton.textContent = 'تأیید';

        actionsNode.appendChild(cancelButton);
        actionsNode.appendChild(confirmButton);
        dialog.appendChild(messageNode);
        dialog.appendChild(actionsNode);
        overlay.appendChild(dialog);
        document.body.appendChild(overlay);

        let resolver = null;

        function close(result) {
            overlay.hidden = true;
            if (resolver) {
                resolver(result);
                resolver = null;
            }
        }

        overlay.addEventListener('click', function(event) {
            if (event.target === overlay) {
                close(false);
            }
        });

        cancelButton.addEventListener('click', function() {
            close(false);
        });

        confirmButton.addEventListener('click', function() {
            close(true);
        });

        return {
            ask(message, confirmLabel, cancelLabel) {
                messageNode.textContent = String(message || '');
                confirmButton.textContent = confirmLabel || 'تأیید';
                cancelButton.textContent = cancelLabel || 'انصراف';
                overlay.hidden = false;
                return new Promise(function(resolve) {
                    resolver = resolve;
                });
            }
        };
    }

    const confirmDialog = createConfirmDialog();

    function isMessageActionExcludedTarget(sourceTarget) {
        const node = sourceTarget && sourceTarget.nodeType === 1 ? sourceTarget : null;
        if (!node) {
            return false;
        }

        return !!node.closest(
            'a, button, input, textarea, select, video, audio, .chat-reply-reference, .chat-voice-message, .chat-video-message, .chat-pdf-message, .chat-video-thumb, .chat-video-thumb-overlay, .chat-video-thumb-play-icon, .chat-message-image-link, .chat-image'
        );
    }

    function attachMessageActions(target, message) {
        if (!target || !message || !message.id) {
            return;
        }

        target._chatActionMessage = message;

        function openMessageActionSheet(event) {
            if (event && typeof event.preventDefault === 'function' && event.type === 'contextmenu') {
                event.preventDefault();
            }
            if (event && isMessageActionExcludedTarget(event.target)) {
                return;
            }
            event.stopPropagation();
            clearTimeout(longPressTimer);
            longPressTimer = null;
            actionSheet.open(target._chatActionMessage || message);
        }

        target.oncontextmenu = openMessageActionSheet;
        target.addEventListener('contextmenu', openMessageActionSheet);
        target.addEventListener('click', function(event) {
            if (window.getSelection && String(window.getSelection() || '').trim() !== '') {
                return;
            }
            openMessageActionSheet(event);
        });
    }

    function findActionMessageFromEventTarget(target) {
        let node = target || null;

        while (node) {
            if (node.nodeType === 1 && node.classList && node.classList.contains('chat-bubble')) {
                return node._chatActionMessage || null;
            }
            node = node.parentNode || null;
        }

        return null;
    }

    document.addEventListener('contextmenu', function(event) {
        const message = findActionMessageFromEventTarget(event.target);
        if (!message || !message.id) {
            return;
        }

        if (isMessageActionExcludedTarget(event.target)) {
            return;
        }

        event.preventDefault();
        event.stopPropagation();
        if (typeof event.stopImmediatePropagation === 'function') {
            event.stopImmediatePropagation();
        }
        clearTimeout(longPressTimer);
        longPressTimer = null;
        actionSheet.open(message);
    }, true);

    function createVoicePlayerNode(message) {
        const audioNode = document.createElement('audio');
        audioNode.className = 'chat-voice-audio-element';
        audioNode.preload = 'none';
        audioNode.playsInline = true;
        audioNode.setAttribute('playsinline', '');

        const controlsNode = document.createElement('div');
        controlsNode.className = 'chat-voice-controls';

        const playButton = document.createElement('button');
        playButton.type = 'button';
        playButton.className = 'chat-voice-play';
        playButton.setAttribute('aria-label', 'پخش پیام صوتی');
        const playIcon = document.createElement('span');
        playIcon.className = 'chat-voice-play-icon chat-voice-play-icon-play';
        playIcon.setAttribute('aria-hidden', 'true');
        playIcon.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>';
        const pauseIcon = document.createElement('span');
        pauseIcon.className = 'chat-voice-play-icon chat-voice-play-icon-pause';
        pauseIcon.setAttribute('aria-hidden', 'true');
        pauseIcon.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 19h4V5H6zm8-14v14h4V5z"/></svg>';
        playButton.appendChild(playIcon);
        playButton.appendChild(pauseIcon);
        controlsNode.appendChild(playButton);

        const timelineNode = document.createElement('div');
        timelineNode.className = 'chat-voice-timeline';

        const progressWrap = document.createElement('div');
        progressWrap.className = 'chat-voice-progress';

        const progressVisual = document.createElement('div');
        progressVisual.className = 'chat-voice-progress-visual';

        const progressRange = document.createElement('input');
        progressRange.type = 'range';
        progressRange.className = 'chat-voice-progress-input';
        progressRange.min = '0';
        progressRange.max = '1000';
        progressRange.step = '1';
        progressRange.value = '0';
        progressRange.setAttribute('aria-label', 'محل پخش پیام صوتی');

        const waveformHeights = [30, 52, 42, 68, 47, 58, 35, 72, 50, 76, 45, 64, 34, 57, 41, 70, 54, 78, 49, 60, 37, 66, 43, 74, 46, 62, 33, 56];

        function buildWaveformLayer(className) {
            const layer = document.createElement('div');
            layer.className = 'chat-voice-waveform ' + className;
            waveformHeights.forEach(function(height) {
                const bar = document.createElement('span');
                bar.className = 'chat-voice-waveform-bar';
                bar.style.setProperty('--voice-bar-height', String(height) + '%');
                layer.appendChild(bar);
            });
            return layer;
        }

        const waveformBase = buildWaveformLayer('is-base');
        const waveformActive = buildWaveformLayer('is-active');
        const progressHandle = document.createElement('span');
        progressHandle.className = 'chat-voice-progress-handle';

        progressVisual.appendChild(waveformBase);
        progressVisual.appendChild(waveformActive);
        progressVisual.appendChild(progressHandle);
        progressWrap.appendChild(progressVisual);
        progressWrap.appendChild(progressRange);
        timelineNode.appendChild(progressWrap);

        const durationNode = document.createElement('div');
        durationNode.className = 'chat-voice-time';
        durationNode.textContent = formatVoiceDuration(message.voiceDurationMs || 0);
        timelineNode.appendChild(durationNode);
        controlsNode.appendChild(timelineNode);

        const speedButton = document.createElement('button');
        speedButton.type = 'button';
        speedButton.className = 'chat-voice-speed';
        speedButton.textContent = '1x';
        speedButton.setAttribute('aria-label', 'سرعت پخش');
        controlsNode.appendChild(speedButton);

        const playbackRates = [1, 1.5, 2];
        let rateIndex = 0;
        let wasPlaybackAcked = false;
        let isSeeking = false;
        let pendingSeekRatio = null;
        let voiceLoadPromise = null;
        let playInFlight = false;
        let voiceRetryCounter = 0;

        function browserLikelySupportsVoiceMime() {
            const voiceMime = String(message.voiceMime || '').trim();
            if (voiceMime === '' || typeof audioNode.canPlayType !== 'function') {
                return true;
            }

            return audioNode.canPlayType(voiceMime) !== '' || audioNode.canPlayType(voiceMime.split(';')[0]) !== '';
        }

        function effectiveDurationMs() {
            if (Number.isFinite(audioNode.duration) && audioNode.duration > 0) {
                return Math.round(audioNode.duration * 1000);
            }

            return Number(message.voiceDurationMs || 0);
        }

        function voicePlaybackUrl(forceFresh) {
            const voiceUrl = String(message.voiceUrl || '');
            if (!forceFresh) {
                return voiceUrl;
            }

            voiceRetryCounter += 1;
            const separator = voiceUrl.indexOf('?') === -1 ? '?' : '&';
            return voiceUrl + separator + 'play_retry=' + encodeURIComponent(String(Date.now())) + '_' + encodeURIComponent(String(voiceRetryCounter));
        }

        function clampProgressRatio(value) {
            return Math.max(0, Math.min(1, Number(value || 0)));
        }

        function setProgressRatio(ratio) {
            const clampedRatio = clampProgressRatio(ratio);
            waveformActive.style.width = String(clampedRatio * 100) + '%';
            progressHandle.style.left = String(clampedRatio * 100) + '%';
            progressRange.value = String(Math.round(clampedRatio * 1000));

            const totalDuration = effectiveDurationMs();
            const currentDuration = Math.round(totalDuration * clampedRatio);
            progressRange.setAttribute(
                'aria-valuetext',
                formatVoiceDuration(currentDuration) + ' از ' + formatVoiceDuration(totalDuration)
            );
        }

        function updateDurationLabel() {
            const totalDuration = effectiveDurationMs();
            const currentTime = isSeeking && pendingSeekRatio !== null
                ? Math.round(totalDuration * pendingSeekRatio)
                : Math.max(0, Math.round(audioNode.currentTime * 1000));
            durationNode.textContent = formatVoiceDuration(currentTime) + ' / ' + formatVoiceDuration(totalDuration);
        }

        function updatePlayButton() {
            playButton.classList.toggle('is-playing', !audioNode.paused);
            playButton.setAttribute('aria-label', audioNode.paused ? 'پخش پیام صوتی' : 'توقف پخش');
        }

        function syncProgress() {
            if (isSeeking) {
                return;
            }

            const duration = Number(audioNode.duration || 0);
            const currentTime = Number(audioNode.currentTime || 0);
            if (duration > 0) {
                setProgressRatio(currentTime / duration);
            } else {
                setProgressRatio(0);
            }
        }

        function waitForVoiceReady() {
            return new Promise(function(resolve, reject) {
                let settled = false;
                let timeoutId = null;

                function cleanup() {
                    if (timeoutId) {
                        window.clearTimeout(timeoutId);
                        timeoutId = null;
                    }
                    audioNode.removeEventListener('loadedmetadata', handleReady);
                    audioNode.removeEventListener('canplay', handleReady);
                    audioNode.removeEventListener('error', handleError);
                }

                function finish(callback) {
                    if (settled) {
                        return;
                    }
                    settled = true;
                    cleanup();
                    callback();
                }

                function handleReady() {
                    finish(function() {
                        resolve(audioNode.src);
                    });
                }

                function handleError() {
                    finish(function() {
                        reject(new Error('بارگذاری پیام صوتی انجام نشد.'));
                    });
                }

                if (audioNode.readyState >= 1 || (Number.isFinite(audioNode.duration) && audioNode.duration > 0)) {
                    resolve(audioNode.src);
                    return;
                }

                timeoutId = window.setTimeout(handleError, isAndroidWrapperApp() ? 10000 : 7000);
                audioNode.addEventListener('loadedmetadata', handleReady);
                audioNode.addEventListener('canplay', handleReady);
                audioNode.addEventListener('error', handleError);
            });
        }

        async function ensureVoiceLoaded(forceReload) {
            const voiceUrl = voicePlaybackUrl(forceReload);
            if (!voiceUrl) {
                throw new Error('بارگذاری پیام صوتی انجام نشد.');
            }

            if (forceReload) {
                voiceLoadPromise = null;
                audioNode.pause();
                audioNode.removeAttribute('src');
                audioNode.load();
            }

            if (!audioNode.src) {
                audioNode.src = voiceUrl;
                audioNode.load();
            }

            if (audioNode.readyState >= 1 || (Number.isFinite(audioNode.duration) && audioNode.duration > 0)) {
                return audioNode.src;
            }

            if (!voiceLoadPromise) {
                voiceLoadPromise = waitForVoiceReady().finally(function() {
                    voiceLoadPromise = null;
                });
            }

            return voiceLoadPromise;
        }

        function applyPendingSeek() {
            const duration = Number(audioNode.duration || 0);
            if (pendingSeekRatio === null || duration <= 0) {
                return;
            }

            audioNode.currentTime = pendingSeekRatio * duration;
            pendingSeekRatio = null;
            updateDurationLabel();
            syncProgress();
        }

        function scheduleSeek(ratio) {
            pendingSeekRatio = clampProgressRatio(ratio);
            setProgressRatio(pendingSeekRatio);
            updateDurationLabel();

            if (Number(audioNode.duration || 0) > 0) {
                applyPendingSeek();
                return;
            }

            ensureVoiceLoaded(false).catch(function() {
                if (!browserLikelySupportsVoiceMime()) {
                    window.ChatCrypto.setStatus('فرمت این پیام صوتی در مرورگر یا اپ شما پشتیبانی نمی‌شود.', true);
                } else {
                    window.ChatCrypto.setStatus('بارگذاری پیام صوتی انجام نشد.', true);
                }
            });
        }

        playButton.addEventListener('click', async function() {
            if (playInFlight) {
                return;
            }

            if (audioNode.paused) {
                playInFlight = true;
                try {
                    const voiceUrl = voicePlaybackUrl(false);
                    if (!voiceUrl) {
                        throw new Error('بارگذاری پیام صوتی انجام نشد.');
                    }

                    if (!audioNode.src) {
                        audioNode.src = voiceUrl;
                    }
                    audioNode.preload = 'auto';

                    try {
                        await audioNode.play();
                    } catch (initialPlayError) {
                        await ensureVoiceLoaded(true);
                        audioNode.preload = 'auto';
                        await audioNode.play();
                    }
                } catch (error) {
                    if (!browserLikelySupportsVoiceMime()) {
                        window.ChatCrypto.setStatus('فرمت این پیام صوتی در مرورگر یا اپ شما پشتیبانی نمی‌شود.', true);
                    } else {
                        window.ChatCrypto.setStatus('پخش پیام صوتی انجام نشد.', true);
                    }
                } finally {
                    playInFlight = false;
                }
            } else {
                audioNode.pause();
            }
        });

        speedButton.addEventListener('click', function() {
            rateIndex = (rateIndex + 1) % playbackRates.length;
            audioNode.playbackRate = playbackRates[rateIndex];
            speedButton.textContent = String(playbackRates[rateIndex]).replace('.0', '') + 'x';
        });

        progressRange.addEventListener('pointerdown', function() {
            isSeeking = true;
        });

        progressRange.addEventListener('input', function() {
            const ratio = clampProgressRatio(Number(progressRange.value || 0) / 1000);
            scheduleSeek(ratio);
        });

        progressRange.addEventListener('change', function() {
            const ratio = clampProgressRatio(Number(progressRange.value || 0) / 1000);
            scheduleSeek(ratio);
            isSeeking = false;
        });

        progressRange.addEventListener('keydown', function() {
            isSeeking = true;
        });

        progressRange.addEventListener('keyup', function() {
            isSeeking = false;
        });

        progressRange.addEventListener('blur', function() {
            isSeeking = false;
        });

        audioNode.addEventListener('loadedmetadata', function() {
            applyPendingSeek();
            updateDurationLabel();
            syncProgress();
        });

        audioNode.addEventListener('canplay', function() {
            applyPendingSeek();
            updateDurationLabel();
            syncProgress();
        });

        audioNode.addEventListener('timeupdate', function() {
            updateDurationLabel();
            syncProgress();
        });

        audioNode.addEventListener('play', function() {
            document.querySelectorAll('.chat-voice-audio-element').forEach(function(otherAudio) {
                if (otherAudio !== audioNode) {
                    otherAudio.pause();
                }
            });
            updatePlayButton();
            if (message.voiceNeedsRecipientPlayAck && !wasPlaybackAcked) {
                wasPlaybackAcked = true;
                markVoicePlayed(message.id).catch(function(error) {
                    window.ChatCrypto.setStatus(error.message || 'ثبت پخش پیام صوتی انجام نشد.', true);
                });
            }
        });

        audioNode.addEventListener('pause', updatePlayButton);
        audioNode.addEventListener('error', function() {
            if (!browserLikelySupportsVoiceMime()) {
                window.ChatCrypto.setStatus('فرمت این پیام صوتی در مرورگر یا اپ شما پشتیبانی نمی‌شود.', true);
            }
        });
        audioNode.addEventListener('ended', function() {
            updatePlayButton();
            syncProgress();
        });

        updatePlayButton();
        updateDurationLabel();
        setProgressRatio(0);
        const wrapper = document.createElement('div');
        wrapper.className = 'chat-voice-player';
        wrapper.appendChild(audioNode);
        wrapper.appendChild(controlsNode);
        return wrapper;
    }

    function buildVoiceMessageNode(message) {
        if (!message || (!message.voiceUrl && !message.voiceExpired)) {
            return null;
        }

        if (message.voiceExpired) {
            const expiredNode = document.createElement('div');
            expiredNode.className = 'chat-voice-expired';
            expiredNode.textContent = 'این پیام صوتی منقضی شده است.';
            return expiredNode;
        }

        const voiceCard = document.createElement('div');
        voiceCard.className = 'chat-voice-card';
        voiceCard.appendChild(createVoicePlayerNode(message));

        return voiceCard;
    }

    function buildVideoMessageNode(message) {
        if (!message || (!message.videoUrl && !message.videoExpired)) {
            return null;
        }

        if (message.videoExpired) {
            const expiredNode = document.createElement('div');
            expiredNode.className = 'chat-video-expired';
            expiredNode.textContent = 'این ویدیو منقضی شده است.';
            return expiredNode;
        }

        const thumb = document.createElement('div');
        thumb.className = 'chat-video-thumb';

        const thumbVideo = document.createElement('video');
        thumbVideo.className = 'chat-video-thumb-el';
        thumbVideo.preload = 'metadata';
        thumbVideo.playsInline = true;
        thumbVideo.muted = true;
        thumbVideo.src = message.videoUrl;
        thumb.appendChild(thumbVideo);

        const overlay = document.createElement('div');
        overlay.className = 'chat-video-thumb-overlay';

        const playIcon = document.createElement('div');
        playIcon.className = 'chat-video-thumb-play-icon';
        playIcon.innerHTML = '<svg viewBox="0 0 24 24" fill="#fff" width="26" height="26"><path d="M8 5v14l11-7z"/></svg>';
        overlay.appendChild(playIcon);
        thumb.appendChild(overlay);

        thumb.addEventListener('click', function(event) {
            event.preventDefault();
            event.stopPropagation();
            openVideoModal(message.videoUrl, message.videoDownloadUrl, message.videoDownloadName);
        });

        thumb.addEventListener('contextmenu', function(event) {
            event.preventDefault();
            event.stopPropagation();
        });

        return thumb;
    }

    function buildPdfMessageNode(message) {
        if (!message || (!message.pdfUrl && !message.pdfExpired)) {
            return null;
        }

        if (message.pdfExpired) {
            const expiredNode = document.createElement('div');
            expiredNode.className = 'chat-pdf-expired';
            expiredNode.textContent = 'این فایل PDF منقضی شده است.';
            return expiredNode;
        }

        const card = document.createElement('a');
        card.className = 'chat-pdf-card';
        card.href = message.pdfDownloadUrl || message.pdfUrl;
        card.setAttribute('download', message.pdfDownloadName || '');
        card.setAttribute('aria-label', 'دانلود PDF: ' + (message.pdfDownloadName || 'فایل PDF'));

        const icon = document.createElement('span');
        icon.className = 'chat-pdf-icon';
        icon.setAttribute('aria-hidden', 'true');
        icon.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M20 2H8a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2zm-8.5 7.5c0 .83-.67 1.5-1.5 1.5H9v2H7.5V7H10c.83 0 1.5.67 1.5 1.5v1zm5 2c0 .83-.67 1.5-1.5 1.5h-2.5V7H15c.83 0 1.5.67 1.5 1.5v3zm4-3H19v1h1.5V11H19v2h-1.5V7h3v1.5zM9 9.5h1v-1H9v1zM4 6H2v14a2 2 0 0 0 2 2h14v-2H4V6zm10 5.5h1v-3h-1v3z"/></svg>';

        const info = document.createElement('span');
        info.className = 'chat-pdf-info';

        const name = document.createElement('span');
        name.className = 'chat-pdf-name';
        name.textContent = message.pdfDownloadName || 'فایل PDF';

        const meta = document.createElement('span');
        meta.className = 'chat-pdf-meta';
        if (message.pdfSize > 0) {
            const kb = Math.round(message.pdfSize / 1024);
            meta.textContent = kb > 1024 ? (kb / 1024).toFixed(1) + ' MB' : kb + ' KB';
        }

        info.appendChild(name);
        if (message.pdfSize > 0) {
            info.appendChild(meta);
        }

        card.appendChild(icon);
        card.appendChild(info);
        card.addEventListener('click', function(event) {
            event.preventDefault();
            triggerAttachmentDownload(card.href, message.pdfDownloadName || '', 'application/pdf');
        });

        return card;
    }

    function buildAudioMessageNode(message) {
        if (!message || (!message.audioUrl && !message.audioExpired)) {
            return null;
        }

        if (message.audioExpired) {
            const expiredNode = document.createElement('div');
            expiredNode.className = 'chat-pdf-expired';
            expiredNode.textContent = 'این فایل صوتی منقضی شده است.';
            return expiredNode;
        }

        const card = document.createElement('div');
        card.className = 'chat-audio-card';

        const icon = document.createElement('span');
        icon.className = 'chat-pdf-icon';
        icon.setAttribute('aria-hidden', 'true');
        icon.textContent = audioAttachmentTypeLabel(message.audioDownloadName, message.audioMime);

        const header = document.createElement('div');
        header.className = 'chat-audio-header';

        const info = document.createElement('span');
        info.className = 'chat-pdf-info';

        const name = document.createElement('span');
        name.className = 'chat-pdf-name';
        name.textContent = message.audioDownloadName || 'فایل صوتی';

        const meta = document.createElement('span');
        meta.className = 'chat-pdf-meta';
        if (message.audioSize > 0) {
            const kb = Math.round(message.audioSize / 1024);
            meta.textContent = kb > 1024 ? (kb / 1024).toFixed(1) + ' MB' : kb + ' KB';
        }

        info.appendChild(name);
        if (message.audioSize > 0) {
            info.appendChild(meta);
        }

        header.appendChild(icon);
        header.appendChild(info);
        card.appendChild(header);

        const audioNode = document.createElement('audio');
        audioNode.className = 'chat-audio-element';
        audioNode.preload = 'none';
        audioNode.controls = true;
        audioNode.playsInline = true;
        audioNode.src = message.audioUrl || '';
        audioNode.addEventListener('error', function() {
            if (window.ChatCrypto && typeof window.ChatCrypto.setStatus === 'function') {
                window.ChatCrypto.setStatus('پخش فایل صوتی انجام نشد.', true);
            }
        });
        card.appendChild(audioNode);

        const actions = document.createElement('div');
        actions.className = 'chat-audio-actions';

        const downloadButton = document.createElement('button');
        downloadButton.type = 'button';
        downloadButton.className = 'chat-audio-download-button';
        downloadButton.textContent = 'دانلود فایل صوتی';
        downloadButton.addEventListener('click', function() {
            triggerAttachmentDownload(message.audioDownloadUrl || message.audioUrl, message.audioDownloadName || '', message.audioMime || 'audio/mpeg');
        });
        actions.appendChild(downloadButton);
        card.appendChild(actions);

        return card;
    }

    function normalizeReactionItems(reactions) {
        return (Array.isArray(reactions) ? reactions : []).map(function(item) {
            return {
                emoji: String(item && item.emoji || ''),
                count: Math.max(0, Number(item && item.count || 0)),
                reacted: !!(item && item.reacted),
                users: Array.isArray(item && item.users)
                    ? item.users.map(function(entry) {
                        return String(entry || '').trim();
                    }).filter(function(entry) {
                        return entry !== '';
                    })
                    : [],
            };
        }).filter(function(item) {
            return item.emoji !== '' && item.count > 0;
        });
    }

    function buildMessageReactionNode(message) {
        const items = normalizeReactionItems(message && message.reactions);
        if (items.length === 0) {
            return null;
        }

        const container = document.createElement('div');
        container.className = 'chat-message-reactions';

        items.forEach(function(item) {
            const chip = document.createElement('span');
            chip.className = 'chat-message-reaction' + (item.reacted ? ' is-reacted' : '');

            const emojiNode = document.createElement('span');
            emojiNode.className = 'chat-message-reaction-emoji';
            emojiNode.textContent = item.emoji;
            chip.appendChild(emojiNode);

            if (item.count > 1) {
                const countNode = document.createElement('span');
                countNode.className = 'chat-message-reaction-count';
                countNode.textContent = String(item.count);
                chip.appendChild(countNode);
            }

            container.appendChild(chip);
        });

        return container;
    }

    function timestampToDateString(ts) {
        const d = new Date(Number(ts || 0) * 1000);
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return y + '-' + m + '-' + day;
    }

    function formatFloatingDate(dateString) {
        if (!dateString) return '';
        const now = new Date();
        const todayStr = now.getFullYear() + '-' +
            String(now.getMonth() + 1).padStart(2, '0') + '-' +
            String(now.getDate()).padStart(2, '0');
        const yesterday = new Date(now);
        yesterday.setDate(yesterday.getDate() - 1);
        const yesterdayStr = yesterday.getFullYear() + '-' +
            String(yesterday.getMonth() + 1).padStart(2, '0') + '-' +
            String(yesterday.getDate()).padStart(2, '0');
        if (dateString === todayStr) return 'امروز';
        if (dateString === yesterdayStr) return 'دیروز';
        try {
            const parts = dateString.split('-');
            const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
            return new Intl.DateTimeFormat('fa-IR', { year: 'numeric', month: 'long', day: 'numeric' }).format(d);
        } catch (e) {
            return dateString;
        }
    }

    function updateFloatingDate() {
        if (!dateFloatNode) return;
        const messages = chatBox.querySelectorAll('.chat-message[data-date]');
        if (messages.length === 0) {
            dateFloatNode.hidden = true;
            return;
        }
        const boxTop = chatBox.getBoundingClientRect().top;
        let currentDate = null;
        for (const msg of messages) {
            const rect = msg.getBoundingClientRect();
            if (rect.bottom > boxTop + 8) {
                currentDate = msg.dataset.date;
                break;
            }
        }
        if (!currentDate) {
            currentDate = messages[messages.length - 1].dataset.date;
        }
        dateFloatNode.textContent = formatFloatingDate(currentDate);
        dateFloatNode.hidden = false;
        clearTimeout(dateFloatHideTimer);
        dateFloatHideTimer = setTimeout(function() {
            dateFloatNode.hidden = true;
        }, 1800);
    }

    chatBox.addEventListener('scroll', function() {
        keepAutoScroll = isAtBottom();
        updateFloatingDate();
        if (chatBox.scrollTop <= 40) {
            void loadOlderMessages();
        }
    });

    function appendMessages(msgs, forceScroll, prepend) {
        let added = false;
        let firstUnreadNode = null;
        const fragment = document.createDocumentFragment();
        for (const m of msgs) {
            if (typeof m.time === 'undefined') {
                continue;
            }
            const messageId = String(m.id || '');
            const isNewById = messageId !== '' && !renderedMessageIds.has(messageId);
            const messageCursorTime = Number(m.cursorTime || m.time || 0);

            if (!isNewById && messageId !== '') {
                if (messageCursorTime > lastMsgTime) {
                    syncRenderedMessageState(m);
                }
                lastMsgTime = Math.max(lastMsgTime, messageCursorTime);
                continue;
            }

            if (isNewById || messageCursorTime > lastMsgTime) {
                const mine = m.from === window.MY_EMAIL;
                const displayName = mine
                    ? 'من'
                    : ((window.EMAIL_NAME_MAP && window.EMAIL_NAME_MAP[m.from]) || m.from);

                const wrapper = document.createElement('div');
                wrapper.className = mine ? 'chat-message mine' : 'chat-message theirs';
                wrapper.dataset.messageTime = String(m.time || 0);
                wrapper.dataset.messageId = messageId;
                wrapper.dataset.date = timestampToDateString(m.time);

                const bubble = document.createElement('div');
                bubble.className = 'chat-bubble';
                const hasVisualMedia = !!(m.imageUrl || m.videoUrl);

                if (isGroupChat) {
                    const nameNode = document.createElement('div');
                    nameNode.className = 'chat-message-label';
                    nameNode.textContent = displayName;
                    bubble.appendChild(nameNode);
                }

                applyGroupMessageTone(bubble, m.from, mine);

                if (m.replyToId) {
                    const replyReferenceNode = document.createElement('div');
                    replyReferenceNode.className = 'chat-reply-reference';
                    replyReferenceNode.dataset.replyToId = String(m.replyToId);

                    const replyAuthorNode = document.createElement('div');
                    replyAuthorNode.className = 'chat-reply-reference-author';
                    replyReferenceNode.appendChild(replyAuthorNode);

                    const replyTextNode = document.createElement('div');
                    replyTextNode.className = 'chat-reply-reference-text';
                    replyReferenceNode.appendChild(replyTextNode);

                    populateReplyReferenceNode(replyReferenceNode, m.replyToId);
                    replyReferenceNode.addEventListener('click', function() {
                        const targetNode = findMessageNodeById(m.replyToId);
                        if (!targetNode) {
                            return;
                        }
                        targetNode.scrollIntoView({ block: 'center', behavior: 'smooth' });
                        targetNode.classList.add('is-highlighted');
                        window.setTimeout(function() {
                            targetNode.classList.remove('is-highlighted');
                        }, 1600);
                    });
                    bubble.appendChild(replyReferenceNode);
                }

                if (m.imageUrl) {
                    const imageLink = document.createElement('a');
                    imageLink.className = 'chat-message-image-link';
                    imageLink.href = '#';
                    imageLink.setAttribute('role', 'button');
                    imageLink.setAttribute('aria-label', 'نمایش تصویر');

                    const imageNode = document.createElement('img');
                    imageNode.className = 'chat-image';
                    imageNode.alt = 'تصویر ارسالی';
                    imageNode.loading = 'lazy';
                    imageNode.src = m.imageUrl;
                    imageNode.addEventListener('error', function() {
                        if (!imageLink.parentNode) {
                            return;
                        }
                        const imageErrorNode = document.createElement('div');
                        imageErrorNode.className = 'chat-image-expired';
                        imageErrorNode.textContent = 'نمایش این تصویر انجام نشد.';
                        imageLink.replaceWith(imageErrorNode);
                    }, { once: true });
                    imageLink.appendChild(imageNode);
                    attachImageViewer(imageLink, m.imageUrl, m.imageDownloadUrl || m.imageUrl, m.imageDownloadName || '');
                    bubble.appendChild(imageLink);
                } else if (m.imageExpired) {
                    const imageExpiredNode = document.createElement('div');
                    imageExpiredNode.className = 'chat-image-expired';
                    imageExpiredNode.textContent = 'این تصویر منقضی شده است.';
                    bubble.appendChild(imageExpiredNode);
                }

                const videoNode = buildVideoMessageNode(m);
                if (videoNode) {
                    bubble.appendChild(videoNode);
                }

                const audioNode = buildAudioMessageNode(m);
                if (audioNode) {
                    bubble.appendChild(audioNode);
                }

                const voiceNode = buildVoiceMessageNode(m);
                if (voiceNode) {
                    bubble.appendChild(voiceNode);
                }

                const pdfNode = buildPdfMessageNode(m);
                if (pdfNode) {
                    bubble.appendChild(pdfNode);
                }

                if (m.text) {
                    const textNode = document.createElement('div');
                    const isEmojiOnly = !m.imageUrl
                        && !m.imageExpired
                        && !m.videoUrl
                        && !m.videoExpired
                        && !m.audioUrl
                        && !m.audioExpired
                        && !m.voiceUrl
                        && !m.voiceExpired
                        && !m.pdfUrl
                        && !m.pdfExpired
                        && isEmojiOnlyMessage(m.text);
                    textNode.className = 'chat-message-text' + (isEmojiOnly ? ' is-emoji-only' : '');
                    textNode.textContent = m.text;
                    bubble.appendChild(textNode);
                }

                applyVisualMediaBubbleState(
                    bubble,
                    hasVisualMedia,
                    hasVisualMedia
                        && !m.text
                        && !m.replyToId
                        && !m.audioUrl
                        && !m.audioExpired
                        && !m.voiceUrl
                        && !m.voiceExpired
                        && !m.pdfUrl
                        && !m.pdfExpired
                );

                const metaNode = document.createElement('div');
                metaNode.className = 'chat-message-meta';

                const reactionNode = buildMessageReactionNode(m);
                if (reactionNode) {
                    metaNode.appendChild(reactionNode);
                }

                if (mine && !isGroupChat) {
                    metaNode.appendChild(createReadReceiptNode(!!m.seenByPeer));
                }

                const timeNode = document.createElement('div');
                timeNode.className = 'chat-message-time';
                timeNode.textContent = formatMessageTime(m.time);
                metaNode.appendChild(timeNode);

                bubble.appendChild(metaNode);
                attachMessageActions(bubble, {
                    id: m.id,
                    from: m.from,
                    text: m.text || '',
                    imageUrl: m.imageUrl || '',
                    imageExpired: !!m.imageExpired,
                    videoUrl: m.videoUrl || '',
                    videoExpired: !!m.videoExpired,
                    audioUrl: m.audioUrl || '',
                    audioExpired: !!m.audioExpired,
                    voiceUrl: m.voiceUrl || '',
                    voiceExpired: !!m.voiceExpired,
                    pdfUrl: m.pdfUrl || '',
                    pdfExpired: !!m.pdfExpired,
                    reactions: normalizeReactionItems(m.reactions),
                    ownReaction: m.ownReaction || '',
                    canDelete: !!m.canDelete,
                    canEdit: !!m.canEdit
                });

                appendMessageRowContent(wrapper, bubble, m.from, mine);

                fragment.appendChild(wrapper);
                if (messageId !== '') {
                    renderedMessageIds.add(messageId);
                    rememberMessageForReply(m);
                }
                if (!hasAppliedInitialScrollPosition && firstUnreadNode === null && Number(m.time || 0) > initialThreadLastRead) {
                    firstUnreadNode = wrapper;
                }
                lastMsgTime = Math.max(lastMsgTime, messageCursorTime);
                if (messageCursorTime > 0 && (oldestLoadedCursorTime === 0 || messageCursorTime < oldestLoadedCursorTime)) {
                    oldestLoadedCursorTime = messageCursorTime;
                }
                added = true;
            }
        }
        if (added) {
            if (prepend && chatBox.firstChild) {
                chatBox.insertBefore(fragment, chatBox.firstChild);
            } else {
                chatBox.appendChild(fragment);
            }
        }
        refreshReplyReferenceNodes();
        updateSeenReceipts(peerLastReadTime);
        if (!hasAppliedInitialScrollPosition && forceScroll) {
            hasAppliedInitialScrollPosition = true;
            if (firstUnreadNode) {
                firstUnreadNode.scrollIntoView({ block: 'start' });
                return;
            }
        }
        if ((forceScroll && added) || (keepAutoScroll && added)) {
            chatBox.scrollTop = chatBox.scrollHeight;
        }
    }

    function rowNeedsClientDecryption(row) {
        return !!(row && !row.text && row.version && row.ciphertext && row.iv);
    }

    async function ensureEncryptedMessagesReadable(rows) {
        if (!Array.isArray(rows) || !rows.some(rowNeedsClientDecryption)) {
            return true;
        }

        if (!window.ChatCrypto || typeof window.ChatCrypto.ensureCurrentUserReady !== 'function') {
            return false;
        }

        if (window.ChatCrypto.isCurrentUserUnlocked && window.ChatCrypto.isCurrentUserUnlocked()) {
            return true;
        }

        if (encryptedMessageUnlockAttempted && window.CHAT_CRYPTO_ALLOW_PASSWORD_PROMPT === false) {
            return false;
        }

        encryptedMessageUnlockAttempted = true;
        const previousPromptSetting = window.CHAT_CRYPTO_ALLOW_PASSWORD_PROMPT;
        window.CHAT_CRYPTO_ALLOW_PASSWORD_PROMPT = true;

        try {
            await window.ChatCrypto.ensureCurrentUserReady();
            return true;
        } catch (error) {
            window.CHAT_CRYPTO_ALLOW_PASSWORD_PROMPT = previousPromptSetting;
            if (window.ChatCrypto.setStatus) {
                window.ChatCrypto.setStatus(error && error.message ? error.message : 'راه‌اندازی رمزنگاری انجام نشد.', true);
            }
            return false;
        }
    }

    async function decryptRows(rows) {
        const canDecryptEncryptedRows = await ensureEncryptedMessagesReadable(rows);
        return Promise.all((Array.isArray(rows) ? rows : []).map(async function(row) {
            let text = '';
            if (typeof row.text === 'string') {
                text = row.text;
            } else if (row && row.version && row.ciphertext && row.iv) {
                try {
                    if (!canDecryptEncryptedRows) {
                        throw new Error('private-key-not-ready');
                    }
                    text = await window.ChatCrypto.decryptMessage(row);
                } catch (error) {
                    text = 'این پیام رمزنگاری‌شده است و کلید خصوصی این دستگاه هنوز آماده نیست.';
                }
            }
            return {
                id: row.id || '',
                from: row.from,
                time: row.time,
                cursorTime: Number(row.cursor_time || row.time || 0),
                text: text,
                imageUrl: row.image_url || '',
                imageDownloadUrl: row.image_download_url || '',
                imageDownloadName: row.image_download_name || '',
                imageExpired: !!row.image_expired,
                videoUrl: row.video_url || '',
                videoDownloadUrl: row.video_download_url || '',
                videoDownloadName: row.video_download_name || '',
                videoExpired: !!row.video_expired,
                voiceUrl: row.voice_url || '',
                voiceMime: row.voice_mime || '',
                voiceDurationMs: Number(row.voice_duration_ms || 0),
                voiceExpired: !!row.voice_expired,
                audioUrl: row.audio_url || '',
                audioDownloadUrl: row.audio_download_url || '',
                audioDownloadName: row.audio_download_name || '',
                audioSize: Number(row.audio_size || 0),
                audioMime: row.audio_mime || '',
                audioExpired: !!row.audio_expired,
                pdfUrl: row.pdf_url || '',
                pdfDownloadUrl: row.pdf_download_url || '',
                pdfDownloadName: row.pdf_download_name || '',
                pdfSize: Number(row.pdf_size || 0),
                pdfExpired: !!row.pdf_expired,
                voiceNeedsRecipientPlayAck: !!row.voice_needs_recipient_play_ack,
                replyToId: row.reply_to_id || '',
                reactions: normalizeReactionItems(row.reactions),
                ownReaction: String(row.own_reaction || ''),
                seenByPeer: !!row.seen_by_peer,
                canDelete: !!row.can_delete,
                canEdit: !!row.can_edit
            };
        }));
    }

    async function loadAllMessages(forceScroll) {
        const shouldShowLoader = !chatReady || renderedMessageIds.size === 0 || chatBox.childElementCount === 0;
        if (shouldShowLoader) {
            queueMessageLoader('در حال بارگذاری پیام‌ها...', 180);
        }

        try {
            const response = await pollingFetch(buildFetchUrl(0, 0, 150), {
                cache: 'no-store'
            }, document.hidden ? 30000 : 20000);
            if (!response.ok) {
                throw new Error('بارگذاری پیام‌ها انجام نشد.');
            }
            const payload = normalizeFetchPayload(await response.json());
            const messages = await decryptRows(payload.messages);
            chatBox.innerHTML = '';
            lastMsgTime = 0;
            oldestLoadedCursorTime = 0;
            hasOlderHistory = !!payload.hasOlder;
            renderedMessageIds = new Set();
            messageLookup = new Map();
            appendMessages(messages, forceScroll, false);
            await applyFetchMeta(payload);
            clearCurrentThreadTabAttention();
        } finally {
            hideMessageLoader();
        }
    }

    async function loadOlderMessages() {
        if (isLoadingOlderHistory || !hasOlderHistory || oldestLoadedCursorTime <= 0) {
            return;
        }

        isLoadingOlderHistory = true;
        const previousScrollHeight = chatBox.scrollHeight;
        const previousScrollTop = chatBox.scrollTop;
        try {
            const response = await pollingFetch(buildFetchUrl(0, oldestLoadedCursorTime, 100), {
                cache: 'no-store'
            }, document.hidden ? 32000 : 22000);
            if (!response.ok) {
                throw new Error('بارگذاری پیام‌های قبلی انجام نشد.');
            }
            const payload = normalizeFetchPayload(await response.json());
            const messages = await decryptRows(payload.messages);
            if (messages.length === 0) {
                hasOlderHistory = false;
                return;
            }

            appendMessages(messages, false, true);
            hasOlderHistory = !!payload.hasOlder;
            await applyFetchMeta(payload);
            chatBox.scrollTop = chatBox.scrollHeight - previousScrollHeight + previousScrollTop;
        } finally {
            isLoadingOlderHistory = false;
        }
    }

    async function pollNewMessages() {
        const response = await pollingFetch(buildFetchUrl(lastMsgTime, 0, 0), {
            cache: 'no-store'
        }, document.hidden ? 28000 : 18000);
        if (!response.ok) {
            throw new Error('به‌روزرسانی پیام‌ها انجام نشد.');
        }
        const payload = normalizeFetchPayload(await response.json());
        const messages = await decryptRows(payload.messages);

        let notify = false;
        let notifyMsg = '';
        let notifySender = '';

        messages.forEach(function(message) {
            if (message.from !== window.MY_EMAIL && (document.hidden || !chatWindowFocused || (typeof document.hasFocus === 'function' && !document.hasFocus()))) {
                notify = true;
                notifyMsg = message.text
                    || (message.imageUrl || message.imageExpired ? 'تصویر' : '')
                    || (message.videoUrl || message.videoExpired ? 'ویدیو' : '')
                    || (message.audioUrl || message.audioExpired ? 'فایل صوتی' : '')
                    || (message.voiceUrl || message.voiceExpired ? 'پیام صوتی' : '')
                    || (message.pdfUrl || message.pdfExpired ? 'PDF' : '')
                    || 'پیام جدید';
                notifySender = window.EMAIL_NAME_MAP[message.from] || message.from;
            }
        });

        appendMessages(messages, false, false);
        await applyFetchMeta(payload);
        clearCurrentThreadTabAttention();

        if (notify) {
            if (shouldSuppressCurrentChatSystemNotification()) {
                return;
            }

            playNotificationChime();
            triggerNotificationVibration();
            if ((document.hidden || !chatWindowFocused || (typeof document.hasFocus === 'function' && !document.hasFocus()))
                && window.SiteNotifications && window.SiteNotifications.permission() === 'granted') {
                window.SiteNotifications.showNotification('پیام جدید', {
                    body: notifySender + ': ' + notifyMsg,
                    icon: 'icon.png',
                    url: window.location.href
                });
            }
        }
    }

    function currentChatPollInterval(hasError) {
        if (hasError) {
            return CHAT_POLL_ERROR_MS;
        }

        if (window.SitePerformance && window.SitePerformance.isOffline()) {
            return CHAT_POLL_ERROR_MS;
        }

        if (
            currentCall
            && callUsesSpecialVideoMode(currentCall)
            && (currentCall.status === 'ringing' || currentCall.status === 'active')
            && !document.hidden
        ) {
            return 1000;
        }

        return document.hidden ? CHAT_POLL_HIDDEN_MS : CHAT_POLL_ACTIVE_MS;
    }

    function scheduleChatPoll(delay) {
        if (chatPollTimer) {
            window.clearTimeout(chatPollTimer);
        }

        chatPollTimer = window.setTimeout(runChatPollCycle, Math.max(250, Number(delay || 0)));
    }

    function clearTransientChatPollError() {
        const statusNode = document.getElementById('crypto-status');
        if (!statusNode) {
            return;
        }

        const currentStatus = String(statusNode.textContent || '').trim();
        if (currentStatus === 'به‌روزرسانی پیام‌ها انجام نشد.' || currentStatus === 'بارگذاری پیام‌ها انجام نشد.') {
            window.ChatCrypto.setStatus('رمزنگاری گفتگو فعال است.', false);
        }
    }

    async function runChatPollCycle() {
        if (chatPollInFlight) {
            scheduleChatPoll(currentChatPollInterval(false));
            return;
        }

        chatPollInFlight = true;
        try {
            await pollNewMessages();
            clearTransientChatPollError();
            scheduleChatPoll(currentChatPollInterval(false));
        } catch (error) {
            try {
                await refreshVisibleChatState(false);
                scheduleChatPoll(currentChatPollInterval(false));
            } catch (refreshError) {
                window.ChatCrypto.setStatus('به‌روزرسانی پیام‌ها انجام نشد.', true);
                scheduleChatPoll(currentChatPollInterval(true));
            }
        } finally {
            chatPollInFlight = false;
        }
    }

    async function refreshReadState() {
        if (isGroupChat) {
            return;
        }

        const response = await pollingFetch(buildReadStateUrl(), {
            cache: 'no-store'
        }, document.hidden ? 24000 : 16000);
        if (!response.ok) {
            throw new Error('وضعیت مشاهده پیام‌ها به‌روزرسانی نشد.');
        }

        const payload = await response.json();
        updateSeenReceipts(payload.peer_last_read || 0);
        await syncCallState(payload.current_call || null);
    }

    async function refreshVisibleChatState(forceScroll) {
        if (document.hidden || !chatReady) {
            return;
        }

        await loadAllMessages(!!forceScroll);
        if (!isGroupChat) {
            await refreshReadState();
        }
        clearTransientChatPollError();
    }

    async function startVoiceCall() {
        if (!canUseVoiceCalls || isStartingCall || isAnsweringCall || isEndingCall) {
            return;
        }
        if (currentCall && (currentCall.status === 'ringing' || currentCall.status === 'active')) {
            window.ChatCrypto.setStatus('ابتدا تماس فعلی را پایان دهید.', true);
            return;
        }
        if (!callSupportsRequiredFeatures()) {
            window.ChatCrypto.setStatus('مرورگر یا شبکه فعلی از تماس صوتی مستقیم پشتیبانی نمی‌کند.', true);
            return;
        }

        isStartingCall = true;
        pendingCallMediaMode = 'voice_relay';
        resetCallPeerState();
        currentCall = null;
        updateCallUi();

        try {
            const payload = await postCallAction('call_start', {
                media_mode: 'voice_relay',
                offer: JSON.stringify({
                    type: 'offer',
                    sdp: 'relay-call'
                })
            }, 'شروع تماس انجام نشد.');

            await syncCallState(payload.call || null);
            scheduleChatPoll(700);
        } catch (error) {
            resetCallPeerState();
            currentCall = null;
            pendingCallMediaMode = '';
            updateCallUi();
            window.ChatCrypto.setStatus(mapCallErrorMessage(error.message || '', 'شروع تماس انجام نشد.'), true);
        } finally {
            isStartingCall = false;
            updateCallUi();
        }
    }

    async function startVideoCall() {
        if (!canUseVideoCalls || isStartingCall || isAnsweringCall || isEndingCall) {
            return;
        }
        if (currentCall && (currentCall.status === 'ringing' || currentCall.status === 'active')) {
            window.ChatCrypto.setStatus('ابتدا تماس فعلی را پایان دهید.', true);
            return;
        }
        if (!videoCallSupportsRequiredFeatures()) {
            window.ChatCrypto.setStatus(
                shouldUseVideoRelayMode()
                    ? 'مرورگر یا شبکه فعلی از تماس تصویری اشتراکی پشتیبانی نمی‌کند.'
                    : 'مرورگر یا شبکه فعلی از تماس تصویری مستقیم پشتیبانی نمی‌کند.',
                true
            );
            return;
        }

        const useVideoRelay = shouldUseVideoRelayMode();
        isStartingCall = true;
        pendingCallMediaMode = useVideoRelay ? 'video_relay' : 'video_webrtc';
        resetCallPeerState();
        currentCall = null;
        updateCallUi();

        try {
            let offer = null;
            if (useVideoRelay) {
                await ensureVideoLocalStream({ relayMode: true });
                offer = buildVideoRelayDescription('offer');
            } else {
                offer = await buildVideoOfferDescription();
            }
            if (!offer) {
                throw new Error('ساخت اطلاعات تماس تصویری انجام نشد.');
            }

            const payload = await postCallAction('call_start', {
                media_mode: useVideoRelay ? 'video_relay' : 'video_webrtc',
                offer: JSON.stringify(offer)
            }, 'شروع تماس تصویری انجام نشد.');

            await syncCallState(payload.call || null);
            scheduleChatPoll(700);
        } catch (error) {
            resetCallPeerState();
            currentCall = null;
            pendingCallMediaMode = '';
            updateCallUi();
            window.ChatCrypto.setStatus(mapVideoCaptureError(error), true);
        } finally {
            isStartingCall = false;
            updateCallUi();
        }
    }

    function specialVideoRoomFromCall(call) {
        const sdp = String(
            call && call.answer && call.answer.sdp
                ? call.answer.sdp
                : (call && call.offer && call.offer.sdp || '')
        ).trim();
        const match = sdp.match(/special-video:([A-Z0-9]{4,12})/i);
        return match ? match[1].toUpperCase() : '';
    }

    function startSpecialVideoTransportIfReady(call) {
        if (!call || !callUsesSpecialVideoMode(call) || call.status !== 'active') {
            return false;
        }

        const room = specialVideoRoomFromCall(call);
        if (room === '') {
            return false;
        }

        startSpecialVideoTransport(call, room).catch(function(error) {
            window.ChatCrypto.setStatus(error.message || 'راه‌اندازی تماس ویژه انجام نشد.', true);
            setVideoCallStatus(error.message || 'راه‌اندازی تماس ویژه انجام نشد.');
        });
        return true;
    }

    function specialVideoApiUrl(action, params) {
        const baseUrl = String(window.CHAT_SPECIAL_VIDEO_CALL_URL || 'videocall.php');
        const url = new URL(baseUrl, window.location.href);
        url.searchParams.set('api', action);
        if (specialVideoRoom) {
            url.searchParams.set('room', specialVideoRoom);
        }
        Object.keys(params || {}).forEach(function(key) {
            if (params[key] !== undefined && params[key] !== null && params[key] !== '') {
                url.searchParams.set(key, String(params[key]));
            }
        });
        return url.toString();
    }

    function specialVideoApiFetch(action, params, body, headers) {
        const requestOptions = {
            credentials: 'same-origin',
            cache: 'no-store',
            method: body !== undefined ? 'POST' : 'GET'
        };
        if (body !== undefined) {
            requestOptions.body = body;
            requestOptions.headers = headers || {};
        }
        return fetch(specialVideoApiUrl(action, params), requestOptions);
    }

    async function specialVideoApiJson(action, params, body, headers) {
        const response = await specialVideoApiFetch(action, params, body, headers);
        return parseJsonResponseOrThrow(response, 'درخواست تماس ویژه انجام نشد.');
    }

    async function createSpecialVideoRoom() {
        const baseUrl = String(window.CHAT_SPECIAL_VIDEO_CALL_URL || 'videocall.php');
        const url = new URL(baseUrl, window.location.href);
        url.searchParams.set('api', 'create');
        const response = await fetch(url.toString(), {
            credentials: 'same-origin',
            cache: 'no-store'
        });
        const payload = await parseJsonResponseOrThrow(response, 'ساخت اتاق تماس ویژه انجام نشد.');
        const room = String(payload.room || '').trim().toUpperCase();
        if (!payload.ok || room === '') {
            throw new Error(payload.error || 'ساخت اتاق تماس ویژه انجام نشد.');
        }
        return room;
    }

    function ensureSpecialVideoRemoteImage() {
        if (specialVideoRemoteImage) {
            return specialVideoRemoteImage;
        }
        if (!videoStage) {
            return null;
        }

        specialVideoRemoteImage = document.createElement('img');
        specialVideoRemoteImage.className = 'chat-video-special-remote';
        specialVideoRemoteImage.alt = '';
        specialVideoRemoteImage.hidden = true;
        videoStage.insertBefore(specialVideoRemoteImage, videoStage.firstChild || null);
        return specialVideoRemoteImage;
    }

    async function ensureSpecialVideoLocalStream() {
        if (specialVideoLocalStream) {
            return specialVideoLocalStream;
        }

        specialVideoLocalStream = await navigator.mediaDevices.getUserMedia({
            video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' },
            audio: true
        });

        if (videoLocal) {
            videoLocal.srcObject = specialVideoLocalStream;
            videoLocal.muted = true;
            videoLocal.play().catch(function() {
            });
        }

        return specialVideoLocalStream;
    }

    function specialVideoCanvasState() {
        if (!specialVideoCanvas) {
            specialVideoCanvas = document.createElement('canvas');
            specialVideoCanvasContext = specialVideoCanvas.getContext('2d');
        }
        return {
            canvas: specialVideoCanvas,
            context: specialVideoCanvasContext
        };
    }

    function specialVideoPeerRole() {
        return specialVideoRole === 'caller' ? 'callee' : 'caller';
    }

    function specialVideoSupportedAudioMime() {
        if (typeof MediaRecorder === 'undefined') {
            return '';
        }
        const types = [
            'audio/webm;codecs=opus',
            'audio/ogg;codecs=opus',
            'audio/webm',
            'audio/ogg',
            'audio/mp4'
        ];
        if (typeof MediaRecorder.isTypeSupported !== 'function') {
            return types[0];
        }
        for (const type of types) {
            if (MediaRecorder.isTypeSupported(type)) {
                return type;
            }
        }
        return '';
    }

    async function startSpecialVideoTransport(call, room) {
        const sessionId = String(call && call.sessionId || '');
        if (specialVideoActive && specialVideoSessionId === sessionId && specialVideoRoom === room) {
            return;
        }
        if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function' || typeof MediaRecorder === 'undefined') {
            throw new Error('مرورگر فعلی از تماس ویژه پشتیبانی نمی‌کند.');
        }

        stopSpecialVideoTransport({ keepCurrentMedia: false });
        specialVideoSessionId = sessionId;
        specialVideoRoom = String(room || '').trim().toUpperCase();
        specialVideoRole = call.initiator === window.MY_EMAIL ? 'caller' : 'callee';
        specialVideoActive = true;

        const remoteImage = ensureSpecialVideoRemoteImage();
        if (videoRemote) {
            videoRemote.hidden = true;
        }
        if (remoteImage) {
            remoteImage.hidden = false;
        }
        clearFrozenRemoteFrame();
        syncVideoRemotePlaceholder();

        await ensureSpecialVideoLocalStream();
        setVideoCallStatus('در حال اتصال تماس ویژه...');
        if (videoNote) {
            videoNote.textContent = 'تصویر و صدا از روش جدید تماس ویژه منتقل می‌شود.';
        }
        setVideoCallActionVisibility(false, false, true);

        runSpecialVideoPingLoop();
        runSpecialVideoPushLoop();
        runSpecialVideoPullLoop();
        runSpecialAudioPushLoop();
        runSpecialAudioPullLoop();
    }

    async function runSpecialVideoPingLoop() {
        while (specialVideoActive && currentCall && currentCall.sessionId === specialVideoSessionId) {
            try {
                const payload = await specialVideoApiJson('ping', { role: specialVideoRole }, ' ', { 'Content-Type': 'text/plain' });
                if (payload.partner_online) {
                    setVideoCallStatus('تماس ویژه برقرار شد.');
                    if (videoNote) {
                        videoNote.textContent = '';
                    }
                } else {
                    setVideoCallStatus('در انتظار اتصال مخاطب...');
                }
            } catch (error) {
            }
            await new Promise(function(resolve) { window.setTimeout(resolve, 3000); });
        }
    }

    async function runSpecialVideoPushLoop() {
        while (specialVideoActive && currentCall && currentCall.sessionId === specialVideoSessionId) {
            const startedAt = Date.now();
            try {
                if (videoLocal && videoLocal.videoWidth > 0) {
                    const state = specialVideoCanvasState();
                    if (state.context) {
                        const ratio = videoLocal.videoWidth / Math.max(1, videoLocal.videoHeight);
                        const width = 320;
                        const height = Math.max(1, Math.round(width / ratio));
                        if (state.canvas.width !== width) {
                            state.canvas.width = width;
                        }
                        if (state.canvas.height !== height) {
                            state.canvas.height = height;
                        }
                        state.context.drawImage(videoLocal, 0, 0, width, height);
                        const blob = await new Promise(function(resolve) {
                            state.canvas.toBlob(resolve, 'image/jpeg', 0.68);
                        });
                        if (blob && specialVideoActive) {
                            specialVideoApiFetch('push_video', { role: specialVideoRole }, blob, { 'Content-Type': 'image/jpeg' }).catch(function() {
                            });
                        }
                    }
                }
            } catch (error) {
            }
            const waitMs = 220 - (Date.now() - startedAt);
            if (waitMs > 0) {
                await new Promise(function(resolve) { window.setTimeout(resolve, waitMs); });
            }
        }
    }

    async function runSpecialVideoPullLoop() {
        const remoteImage = ensureSpecialVideoRemoteImage();
        while (specialVideoActive && currentCall && currentCall.sessionId === specialVideoSessionId) {
            const startedAt = Date.now();
            try {
                const response = await specialVideoApiFetch('pull_video', { from: specialVideoPeerRole(), t: Date.now() });
                if (response.ok && remoteImage) {
                    const blob = await response.blob();
                    const nextUrl = URL.createObjectURL(blob);
                    const previousUrl = remoteImage.src || '';
                    remoteImage.src = nextUrl;
                    if (previousUrl.indexOf('blob:') === 0) {
                        URL.revokeObjectURL(previousUrl);
                    }
                }
            } catch (error) {
            }
            const waitMs = 180 - (Date.now() - startedAt);
            if (waitMs > 0) {
                await new Promise(function(resolve) { window.setTimeout(resolve, waitMs); });
            }
        }
    }

    function runSpecialAudioPushLoop() {
        specialVideoAudioMime = specialVideoSupportedAudioMime();
        if (!specialVideoAudioMime || !specialVideoLocalStream) {
            return;
        }
        recordSpecialAudioChunk();
    }

    function recordSpecialAudioChunk() {
        if (!specialVideoActive || !specialVideoLocalStream || !currentCall || currentCall.sessionId !== specialVideoSessionId) {
            return;
        }

        const audioTracks = specialVideoLocalStream.getAudioTracks();
        if (audioTracks.length === 0) {
            return;
        }

        const audioStream = new MediaStream(audioTracks);
        let recorder = null;
        try {
            recorder = new MediaRecorder(audioStream, { mimeType: specialVideoAudioMime, audioBitsPerSecond: 48000 });
        } catch (error) {
            recorder = new MediaRecorder(audioStream);
            specialVideoAudioMime = recorder.mimeType || specialVideoAudioMime;
        }

        recorder.addEventListener('dataavailable', function(event) {
            if (!event.data || event.data.size <= 100 || !specialVideoActive) {
                return;
            }
            specialVideoApiFetch('push_audio', { role: specialVideoRole }, event.data, { 'Content-Type': specialVideoAudioMime }).catch(function() {
            });
        });
        recorder.addEventListener('stop', function() {
            if (specialVideoActive) {
                window.setTimeout(recordSpecialAudioChunk, 10);
            }
        }, { once: true });

        recorder.start();
        window.setTimeout(function() {
            if (recorder && recorder.state === 'recording') {
                try {
                    recorder.stop();
                } catch (error) {
                }
            }
        }, 400);
    }

    async function runSpecialAudioPullLoop() {
        while (specialVideoActive && currentCall && currentCall.sessionId === specialVideoSessionId) {
            try {
                const meta = await specialVideoApiJson('meta');
                const remoteSeq = Math.max(0, Number(meta[specialVideoPeerRole() + '_audio_seq'] || 0));
                if (remoteSeq - specialVideoRemoteAudioSeq > 18) {
                    specialVideoRemoteAudioSeq = Math.max(0, remoteSeq - 3);
                    specialVideoAudioQueue = [];
                    specialVideoAudioInFlight = new Set();
                }
                while (
                    specialVideoRemoteAudioSeq < remoteSeq
                    && (specialVideoAudioQueue.length + specialVideoAudioInFlight.size) < 10
                ) {
                    specialVideoRemoteAudioSeq += 1;
                    fetchSpecialAudioChunk(specialVideoRemoteAudioSeq);
                }
            } catch (error) {
            }
            await new Promise(function(resolve) { window.setTimeout(resolve, 100); });
        }
    }

    async function fetchSpecialAudioChunk(seq) {
        if (specialVideoAudioInFlight.has(seq)) {
            return;
        }
        specialVideoAudioInFlight.add(seq);
        for (let attempt = 0; attempt < 4 && specialVideoActive; attempt += 1) {
            if (attempt > 0) {
                await new Promise(function(resolve) { window.setTimeout(resolve, 150); });
            }
            try {
                const response = await specialVideoApiFetch('pull_audio', { from: specialVideoPeerRole(), seq: seq });
                if (response.ok) {
                    const blob = await response.blob();
                    if (blob.size > 60) {
                        specialVideoAudioQueue.push({ seq: seq, blob: blob });
                        specialVideoAudioQueue.sort(function(left, right) { return left.seq - right.seq; });
                        playNextSpecialAudioChunk();
                    }
                    specialVideoAudioInFlight.delete(seq);
                    return;
                }
            } catch (error) {
            }
        }
        specialVideoAudioInFlight.delete(seq);
    }

    function playNextSpecialAudioChunk() {
        if (specialVideoAudioPlaying || specialVideoAudioQueue.length === 0 || !specialVideoActive) {
            return;
        }
        specialVideoAudioPlaying = true;
        const item = specialVideoAudioQueue.shift();
        const url = URL.createObjectURL(item.blob);
        const audio = new Audio(url);
        audio.addEventListener('ended', function() {
            URL.revokeObjectURL(url);
            specialVideoAudioPlaying = false;
            playNextSpecialAudioChunk();
        }, { once: true });
        audio.addEventListener('error', function() {
            URL.revokeObjectURL(url);
            specialVideoAudioPlaying = false;
            playNextSpecialAudioChunk();
        }, { once: true });
        audio.play().catch(function() {
            URL.revokeObjectURL(url);
            specialVideoAudioPlaying = false;
            playNextSpecialAudioChunk();
        });
    }

    async function startSpecialVideoCall() {
        if (!canUseSpecialVideoCalls || isStartingCall || isAnsweringCall || isEndingCall) {
            return;
        }
        if (currentCall && (currentCall.status === 'ringing' || currentCall.status === 'active')) {
            window.ChatCrypto.setStatus('ابتدا تماس فعلی را پایان دهید.', true);
            return;
        }
        if (window.isSecureContext === false || !navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function' || typeof MediaRecorder === 'undefined') {
            window.ChatCrypto.setStatus('مرورگر فعلی از تماس ویژه پشتیبانی نمی‌کند.', true);
            return;
        }

        isStartingCall = true;
        pendingCallMediaMode = 'special_video';
        resetCallPeerState();
        currentCall = null;
        updateCallUi();

        try {
            const payload = await postCallAction('call_start', {
                media_mode: 'special_video',
                offer: JSON.stringify({
                    type: 'offer',
                    sdp: 'special-video-pending'
                })
            }, 'شروع تماس ویژه انجام نشد.');

            await syncCallState(payload.call || null);
            scheduleChatPoll(700);
        } catch (error) {
            resetCallPeerState();
            currentCall = null;
            pendingCallMediaMode = '';
            updateCallUi();
            window.ChatCrypto.setStatus(error.message || 'شروع تماس ویژه انجام نشد.', true);
        } finally {
            isStartingCall = false;
            updateCallUi();
        }
    }

    async function answerIncomingCall() {
        if (
            !currentCall
            || currentCall.status !== 'ringing'
            || currentCall.recipient !== window.MY_EMAIL
            || !currentCall.offer
            || isAnsweringCall
            || isStartingCall
        ) {
            return;
        }

        if (callUsesSpecialVideoMode(currentCall)) {
            await answerIncomingSpecialVideoCall();
            return;
        }

        if (callUsesVideoMode(currentCall)) {
            await answerIncomingVideoCall();
            return;
        }

        if (!callSupportsRequiredFeatures()) {
            window.ChatCrypto.setStatus('مرورگر یا شبکه فعلی از تماس صوتی مستقیم پشتیبانی نمی‌کند.', true);
            return;
        }

        isAnsweringCall = true;
        pendingCallMediaMode = 'voice_relay';
        resetCallPeerState();
        updateCallUi();

        try {
            const payload = await postCallAction('call_answer', {
                session_id: currentCall.sessionId,
                answer: JSON.stringify({
                    type: 'answer',
                    sdp: 'relay-call'
                })
            }, 'پاسخ به تماس انجام نشد.');

            await syncCallState(payload.call || null);
            scheduleChatPoll(700);
        } catch (error) {
            resetCallPeerState();
            pendingCallMediaMode = '';
            window.ChatCrypto.setStatus(mapCallErrorMessage(error.message || '', 'پاسخ به تماس انجام نشد.'), true);
        } finally {
            isAnsweringCall = false;
            updateCallUi();
        }
    }

    async function answerIncomingVideoCall() {
        if (
            !currentCall
            || !callUsesVideoMode(currentCall)
            || currentCall.status !== 'ringing'
            || currentCall.recipient !== window.MY_EMAIL
            || !currentCall.offer
            || isAnsweringCall
            || isStartingCall
        ) {
            return;
        }
        if (!videoCallSupportsRequiredFeatures()) {
            window.ChatCrypto.setStatus(
                callUsesVideoRelayMode(currentCall)
                    ? 'مرورگر یا شبکه فعلی از تماس تصویری اشتراکی پشتیبانی نمی‌کند.'
                    : 'مرورگر یا شبکه فعلی از تماس تصویری مستقیم پشتیبانی نمی‌کند.',
                true
            );
            return;
        }

        isAnsweringCall = true;
        pendingCallMediaMode = currentCall.mediaMode || 'video_webrtc';
        resetCallPeerState();
        updateCallUi();

        try {
            let answer = null;
            if (callUsesVideoRelayMode(currentCall)) {
                await ensureVideoLocalStream({ relayMode: true });
                answer = buildVideoRelayDescription('answer');
            } else {
                answer = await buildVideoAnswerDescription(currentCall.offer);
            }
            if (!answer) {
                throw new Error('ساخت پاسخ تماس تصویری انجام نشد.');
            }

            const payload = await postCallAction('call_answer', {
                session_id: currentCall.sessionId,
                answer: JSON.stringify(answer)
            }, 'پاسخ به تماس تصویری انجام نشد.');

            await syncCallState(payload.call || null);
            scheduleChatPoll(700);
        } catch (error) {
            resetCallPeerState();
            pendingCallMediaMode = '';
            setVideoCallStatus(mapVideoCaptureError(error));
            window.ChatCrypto.setStatus(mapVideoCaptureError(error), true);
        } finally {
            isAnsweringCall = false;
            updateCallUi();
        }
    }

    async function answerIncomingSpecialVideoCall() {
        if (
            !currentCall
            || !callUsesSpecialVideoMode(currentCall)
            || currentCall.status !== 'ringing'
            || currentCall.recipient !== window.MY_EMAIL
            || !currentCall.offer
            || isAnsweringCall
            || isStartingCall
        ) {
            return;
        }

        isAnsweringCall = true;
        pendingCallMediaMode = 'special_video';
        resetCallPeerState();
        updateCallUi();

        try {
            const room = await createSpecialVideoRoom();
            const payload = await postCallAction('call_answer', {
                session_id: currentCall.sessionId,
                answer: JSON.stringify({
                    type: 'answer',
                    sdp: 'special-video:' + room
                })
            }, 'پاسخ به تماس ویژه انجام نشد.');

            const call = payload.call || null;
            await syncCallState(call);
        } catch (error) {
            resetCallPeerState();
            pendingCallMediaMode = '';
            window.ChatCrypto.setStatus(error.message || 'پاسخ به تماس ویژه انجام نشد.', true);
        } finally {
            isAnsweringCall = false;
            updateCallUi();
        }
    }

    async function sendCallAudioChunk(blob, durationMs) {
        if (!currentCall || currentCall.status !== 'active' || !currentCall.sessionId) {
            return;
        }
        if (!blob || blob.size <= 0) {
            return;
        }

        const maxBytes = Number(window.CHAT_CALL_AUDIO_MAX_BYTES || 0);
        if (maxBytes > 0 && blob.size > maxBytes) {
            throw new Error('حجم صدای تماس بیشتر از حد مجاز است.');
        }

        const mimeType = String(blob.type || 'audio/webm');
        const extension = mimeType.indexOf('ogg') !== -1
            ? 'ogg'
            : (mimeType.indexOf('mp4') !== -1 || mimeType.indexOf('m4a') !== -1 || mimeType.indexOf('aac') !== -1 ? 'm4a' : 'webm');
        const voiceFile = new File([blob], 'call-' + Date.now() + '.' + extension, {
            type: mimeType,
            lastModified: Date.now()
        });

        const body = new FormData();
        body.set('action', 'call_audio_push');
        body.set('csrf_token', window.CSRF_TOKEN || '');
        body.set('cid', window.CHAT_CID || '');
        body.set('session_id', currentCall.sessionId);
        body.set('voice', voiceFile);
        body.set('voice_duration_ms', String(durationMs));

        isSendingCallAudio = true;
        setCallLiveStatus('در حال ارسال صدای شما...');
        updateCallPttButtonState();
        try {
            const response = await fetch('api', {
                method: 'POST',
                body: body
            });
            await parseApiJsonPayload(response, 'ارسال صدای تماس انجام نشد.');
            if (!isRecordingCallAudio) {
                setCallLiveStatus('آخرین بخش صدا ارسال شد. در انتظار صدای مخاطب...');
            }
        } finally {
            isSendingCallAudio = false;
            updateCallPttButtonState();
        }
    }

    async function drainCallAudioChunkQueue() {
        if (callOutgoingChunkDrainInFlight) {
            return;
        }

        callOutgoingChunkDrainInFlight = true;
        try {
            while (callOutgoingChunkQueue.length > 0) {
                const nextChunk = callOutgoingChunkQueue.shift();
                if (!nextChunk || !nextChunk.blob || nextChunk.blob.size <= 0) {
                    continue;
                }
                await sendCallAudioChunk(nextChunk.blob, nextChunk.durationMs);
            }
        } finally {
            callOutgoingChunkDrainInFlight = false;
        }
    }

    function queueCallAudioChunk(blob, durationMs) {
        if (!blob || blob.size <= 0) {
            return;
        }

        callOutgoingChunkQueue.push({
            blob: blob,
            durationMs: Math.max(1, Number(durationMs || 0))
        });
        drainCallAudioChunkQueue().catch(function(error) {
            window.ChatCrypto.setStatus(error.message || 'ارسال صدای تماس انجام نشد.', true);
            setCallLiveStatus('ارسال صدا انجام نشد.');
        });
    }

    async function startCallAudioSegment(stream) {
        if (!callTalkPressActive || !currentCall || currentCall.status !== 'active') {
            return;
        }

        const recorder = createMediaRecorderForStream(stream);
        let segmentFinalized = false;
        callRecorder = recorder;
        callRecordingChunkStartedAt = Date.now();

        recorder.addEventListener('dataavailable', function(event) {
            if (segmentFinalized || !event.data || event.data.size <= 0) {
                return;
            }

            segmentFinalized = true;
            const durationMs = Math.max(1, Date.now() - callRecordingChunkStartedAt);
            queueCallAudioChunk(event.data, durationMs);
        });

        recorder.addEventListener('stop', async function() {
            if (callRecorder === recorder) {
                callRecorder = null;
            }
            callRecordingChunkStartedAt = 0;

            if (callTalkPressActive && currentCall && currentCall.status === 'active') {
                try {
                    await startCallAudioSegment(stream);
                } catch (error) {
                    callTalkPressActive = false;
                    isRecordingCallAudio = false;
                    updateCallPttButtonState();
                    window.ChatCrypto.setStatus('ادامه ضبط صدای تماس انجام نشد.', true);
                    setCallLiveStatus('ضبط زنده صدا متوقف شد.');
                }
                return;
            }

            isRecordingCallAudio = false;
            updateCallPttButtonState();

            try {
                await drainCallAudioChunkQueue();
                setCallLiveStatus('صحبت شما متوقف شد. در انتظار صدای مخاطب...');
            } catch (error) {
                window.ChatCrypto.setStatus(error.message || 'ارسال صدای تماس انجام نشد.', true);
                setCallLiveStatus('ارسال صدا انجام نشد.');
            }
        }, { once: true });

        recorder.start();
        window.setTimeout(function() {
            if (callRecorder !== recorder || recorder.state === 'inactive') {
                return;
            }

            try {
                recorder.stop();
            } catch (error) {
            }
        }, CALL_AUDIO_SEGMENT_MS);
    }

    async function beginCallTalkCapture() {
        if (!currentCall || currentCall.status !== 'active' || isRecordingCallAudio) {
            return;
        }
        if (!callSupportsRequiredFeatures()) {
            window.ChatCrypto.setStatus('مرورگر یا دستگاه از واکی تاکی صوتی پشتیبانی نمی‌کند.', true);
            return;
        }

        try {
            const stream = await ensureCallLocalStream();
            if (!callTalkPressActive) {
                return;
            }
            callRecordingChunks = [];
            callRecordingStartedAt = Date.now();
            isRecordingCallAudio = true;
            setCallLiveStatus('در حال صحبت... صدا به صورت زنده و با کمی تاخیر فرستاده می‌شود.');
            updateCallPttButtonState();
            await startCallAudioSegment(stream);

            stopCallTalkTimer();
            callTalkTimer = window.setTimeout(function() {
                callTalkPressActive = false;
                stopCallTalkCapture();
            }, Math.max(1000, Number(window.CHAT_CALL_AUDIO_MAX_DURATION_SECONDS || 20) * 1000));
        } catch (error) {
            callTalkPressActive = false;
            isRecordingCallAudio = false;
            callRecorder = null;
            callRecordingStartedAt = 0;
            callRecordingChunkStartedAt = 0;
            updateCallPttButtonState();
            window.ChatCrypto.setStatus('شروع ضبط صدای تماس انجام نشد.', true);
        }
    }

    function stopCallTalkCapture() {
        stopCallTalkTimer();
        if (!callRecorder || callRecorder.state === 'inactive') {
            callTalkPressActive = false;
            isRecordingCallAudio = false;
            updateCallPttButtonState();
            return;
        }
        try {
            callRecorder.stop();
        } catch (error) {
            callTalkPressActive = false;
            isRecordingCallAudio = false;
            callRecorder = null;
            callRecordingStartedAt = 0;
            callRecordingChunkStartedAt = 0;
            updateCallPttButtonState();
        }
    }

    async function sendCallVideoChunk(sessionId, blob, durationMs) {
        sessionId = String(sessionId || '');
        if (
            !currentCall
            || currentCall.status !== 'active'
            || !currentCall.sessionId
            || currentCall.sessionId !== sessionId
            || !callUsesVideoRelayMode(currentCall)
        ) {
            return;
        }
        if (!blob || blob.size <= 0) {
            return;
        }

        const maxBytes = Number(window.CHAT_CALL_VIDEO_MAX_BYTES || 0);
        if (maxBytes > 0 && blob.size > maxBytes) {
            throw new Error('حجم ویدیوی تماس بیشتر از حد مجاز است.');
        }

        const mimeType = String(blob.type || 'video/webm');
        const extension = mimeType.indexOf('mp4') !== -1 ? 'mp4' : (mimeType.indexOf('ogg') !== -1 ? 'ogv' : 'webm');
        const videoFile = new File([blob], 'call-video-' + Date.now() + '.' + extension, {
            type: mimeType,
            lastModified: Date.now()
        });

        const body = new FormData();
        body.set('action', 'call_video_push');
        body.set('csrf_token', window.CSRF_TOKEN || '');
        body.set('cid', window.CHAT_CID || '');
        body.set('session_id', sessionId);
        body.set('video', videoFile);
        body.set('video_duration_ms', String(durationMs));

        isSendingCallVideo = true;
        try {
            const response = await fetch('api', {
                method: 'POST',
                body: body
            });
            await parseApiJsonPayload(response, 'ارسال تصویر تماس انجام نشد.');
        } finally {
            isSendingCallVideo = false;
        }
    }

    async function drainCallVideoChunkQueue() {
        if (callOutgoingVideoDrainInFlight) {
            return;
        }

        callOutgoingVideoDrainInFlight = true;
        try {
            while (callOutgoingVideoQueue.length > 0) {
                const nextChunk = callOutgoingVideoQueue.shift();
                if (!nextChunk || !nextChunk.blob || nextChunk.blob.size <= 0) {
                    continue;
                }
                await sendCallVideoChunk(nextChunk.sessionId, nextChunk.blob, nextChunk.durationMs);
            }
        } finally {
            callOutgoingVideoDrainInFlight = false;
        }
    }

    function queueCallVideoChunk(sessionId, blob, durationMs) {
        if (!blob || blob.size <= 0) {
            return;
        }

        const maxQueueLength = 2;
        if (callOutgoingVideoQueue.length >= maxQueueLength) {
            callOutgoingVideoQueue.shift();
        }

        callOutgoingVideoQueue.push({
            sessionId: String(sessionId || ''),
            blob: blob,
            durationMs: Math.max(1, Number(durationMs || 0))
        });
        drainCallVideoChunkQueue().catch(function(error) {
            window.ChatCrypto.setStatus(error.message || 'ارسال تصویر تماس انجام نشد.', true);
            setVideoCallStatus('ارسال تصویر انجام نشد.');
        });
    }

    async function startCallVideoRelaySegment(stream) {
        if (!currentCall || currentCall.status !== 'active' || !callUsesVideoRelayMode(currentCall)) {
            return;
        }

        const recordingSessionId = String(currentCall.sessionId || '');
        const recorder = createVideoRelayRecorderForStream(stream);
        let segmentFinalized = false;
        videoRecorder = recorder;
        videoRecordingChunkStartedAt = Date.now();
        isRecordingCallVideo = true;

        recorder.addEventListener('dataavailable', function(event) {
            if (segmentFinalized || !event.data || event.data.size <= 0) {
                return;
            }

            segmentFinalized = true;
            const durationMs = Math.max(1, Date.now() - videoRecordingChunkStartedAt);
            queueCallVideoChunk(recordingSessionId, event.data, durationMs);
        });

        recorder.addEventListener('stop', async function() {
            if (videoRecorder === recorder) {
                videoRecorder = null;
            }
            videoRecordingChunkStartedAt = 0;

            if (
                currentCall
                && currentCall.status === 'active'
                && callUsesVideoRelayMode(currentCall)
                && currentCallVideoSessionId === recordingSessionId
                && String(currentCall.sessionId || '') === recordingSessionId
            ) {
                try {
                    await startCallVideoRelaySegment(stream);
                } catch (error) {
                    isRecordingCallVideo = false;
                    window.ChatCrypto.setStatus('ادامه ارسال تصویر تماس انجام نشد.', true);
                    setVideoCallStatus('ارسال تصویر زنده متوقف شد.');
                }
                return;
            }

            isRecordingCallVideo = false;
            try {
                await drainCallVideoChunkQueue();
            } catch (error) {
                window.ChatCrypto.setStatus(error.message || 'ارسال تصویر تماس انجام نشد.', true);
                setVideoCallStatus('ارسال تصویر انجام نشد.');
            }
        }, { once: true });

        recorder.start();
        window.setTimeout(function() {
            if (videoRecorder !== recorder || recorder.state === 'inactive') {
                return;
            }

            try {
                recorder.stop();
            } catch (error) {
            }
        }, Math.min(CALL_VIDEO_SEGMENT_MS, Math.max(900, Number(window.CHAT_CALL_VIDEO_MAX_DURATION_SECONDS || 4) * 1000)));
    }

    async function startVideoRelayCapture() {
        if (
            isStartingCallVideoCapture
            || isRecordingCallVideo
            || videoRecorder
            || !currentCall
            || currentCall.status !== 'active'
            || !callUsesVideoRelayMode(currentCall)
        ) {
            return;
        }
        if (!videoRelaySupportsRequiredFeatures()) {
            throw new Error('مرورگر یا شبکه فعلی از تماس تصویری اشتراکی پشتیبانی نمی‌کند.');
        }

        isStartingCallVideoCapture = true;
        try {
            const stream = await ensureVideoLocalStream({ relayMode: true });
            if (!currentCall || currentCall.status !== 'active' || !callUsesVideoRelayMode(currentCall)) {
                return;
            }
            setVideoCallStatus('در حال همگام‌سازی تصویر...');
            await startCallVideoRelaySegment(stream);
        } finally {
            isStartingCallVideoCapture = false;
        }
    }

    async function endCurrentCall(preferDecline) {
        if (!currentCall || !currentCall.sessionId || isEndingCall) {
            return;
        }

        const activeCall = currentCall;
        const action = preferDecline ? 'call_decline' : 'call_end';
        isEndingCall = true;
        updateCallUi();

        try {
            const payload = await postCallAction(action, {
                session_id: activeCall.sessionId
            }, action === 'call_decline' ? 'رد تماس انجام نشد.' : 'قطع تماس انجام نشد.');
            await syncCallState(payload.call || null);
        } catch (error) {
            currentCall = {
                sessionId: activeCall.sessionId,
                initiator: activeCall.initiator,
                recipient: activeCall.recipient,
                status: action === 'call_decline' ? 'declined' : 'ended',
                offer: activeCall.offer,
                answer: activeCall.answer,
                createdAt: activeCall.createdAt,
                updatedAt: Date.now() / 1000,
                answeredAt: activeCall.answeredAt,
                endedAt: Date.now() / 1000,
                endedBy: window.MY_EMAIL,
                endReason: action === 'call_decline' ? 'declined' : 'hangup'
            };
            resetCallPeerState();
            updateCallUi();
            window.ChatCrypto.setStatus(mapCallErrorMessage(error.message || '', 'پایان تماس انجام نشد.'), true);
        } finally {
            isEndingCall = false;
            resetCallPeerState();
            updateCallUi();
            scheduleChatPoll(700);
        }
    }

    function sendCallEndBeacon() {
        if (!canUseVoiceCalls || !currentCall || !currentCall.sessionId || !navigator.sendBeacon) {
            return;
        }
        if (currentCall.status !== 'ringing' && currentCall.status !== 'active') {
            return;
        }

        const action = currentCall.status === 'ringing' && currentCall.recipient === window.MY_EMAIL
            ? 'call_decline'
            : 'call_end';
        const body = new FormData();
        body.set('action', action);
        body.set('csrf_token', window.CSRF_TOKEN || '');
        body.set('cid', window.CHAT_CID || '');
        body.set('session_id', currentCall.sessionId);
        navigator.sendBeacon('api', body);
    }

    function autoResize() {
        msgInput.style.height = 'auto';
        msgInput.style.height = msgInput.scrollHeight + 'px';
    }

    function focusComposerInput() {
        if (!msgInput || msgInput.disabled) {
            return;
        }

        msgInput.focus();
        if (typeof msgInput.setSelectionRange === 'function') {
            const cursorPosition = String(msgInput.value || '').length;
            msgInput.setSelectionRange(cursorPosition, cursorPosition);
        }
    }

    function validateSelectedImage(file) {
        if (!file) {
            return 'تصویری انتخاب نشده است.';
        }

        if (typeof file.type === 'string' && file.type !== '' && file.type.indexOf('image/') !== 0 && !looksLikeHeicImageFile(file)) {
            return 'فایل انتخاب‌شده تصویر معتبر نیست.';
        }

        const maxBytes = Number(window.CHAT_IMAGE_MAX_BYTES || 0);
        if (maxBytes > 0 && Number(file.size || 0) > maxBytes) {
            return 'حجم تصویر بیشتر از حد مجاز است. حداکثر ' + uploadLimitLabel(window.CHAT_IMAGE_MAX_LABEL || '', maxBytes) + '.';
        }

        return '';
    }

    function validateSelectedVideo(file) {
        if (!file) {
            return 'ویدیویی انتخاب نشده است.';
        }

        if (!canUploadVideo) {
            return 'ارسال ویدیو برای این حساب فعال نیست.';
        }

        if (!looksLikeVideoFile(file)) {
            return 'فایل انتخاب‌شده ویدیوی معتبر نیست.';
        }

        const maxBytes = Math.max(0, Number(window.CHAT_VIDEO_MAX_BYTES || 0));
        if (maxBytes > 0 && Number(file.size || 0) > maxBytes) {
            return 'حجم ویدیو بیشتر از حد مجاز است. حداکثر ' + uploadLimitLabel(window.CHAT_VIDEO_MAX_LABEL || '', maxBytes) + '.';
        }

        return '';
    }

    function validateSelectedPdf(file) {
        if (!file) {
            return 'فایلی انتخاب نشده است.';
        }

        if (!looksLikePdfFile(file)) {
            return 'فایل انتخاب‌شده PDF معتبر نیست.';
        }

        const maxBytes = Math.max(0, Number(window.CHAT_PDF_MAX_BYTES || 0));
        if (maxBytes > 0 && Number(file.size || 0) > maxBytes) {
            return 'حجم فایل PDF بیشتر از حد مجاز است. حداکثر ' + uploadLimitLabel(window.CHAT_PDF_MAX_LABEL || '', maxBytes) + '.';
        }

        return '';
    }

    function validateSelectedAudio(file) {
        if (!file) {
            return 'فایلی انتخاب نشده است.';
        }

        if (!looksLikeAudioAttachmentFile(file)) {
            return 'فایل صوتی انتخاب‌شده معتبر نیست.';
        }

        const maxBytes = Math.max(0, Number(window.CHAT_AUDIO_MAX_BYTES || 0));
        if (maxBytes > 0 && Number(file.size || 0) > maxBytes) {
            return 'حجم فایل صوتی بیشتر از حد مجاز است. حداکثر ' + uploadLimitLabel(window.CHAT_AUDIO_MAX_LABEL || '', maxBytes) + '.';
        }

        return '';
    }

    function validateSelectedAttachment(file) {
        if (looksLikeAudioAttachmentFile(file)) {
            return validateSelectedAudio(file);
        }
        if (looksLikePdfFile(file)) {
            return validateSelectedPdf(file);
        }
        return looksLikeVideoFile(file) ? validateSelectedVideo(file) : validateSelectedImage(file);
    }

    msgInput.addEventListener('input', function() {
        autoResize();
        updateSendButtonMode();
    });

    if (attachImageButton && imageInput) {
        const isAppleMobileFilePicker = /iPad|iPhone|iPod/.test(navigator.userAgent || '')
            || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
        if (isAppleMobileFilePicker) {
            imageInput.removeAttribute('accept');
        }

        attachImageButton.addEventListener('click', function() {
            if (attachImageButton.disabled) {
                return;
            }
            imageInput.click();
        });

        imageInput.addEventListener('change', async function() {
            const file = imageInput.files && imageInput.files[0] ? imageInput.files[0] : null;
            if (!file) {
                clearSelectedAttachment();
                return;
            }

            const attachmentError = validateSelectedAttachment(file);
            if (attachmentError) {
                clearSelectedAttachment();
                window.ChatCrypto.setStatus(attachmentError, true);
                return;
            }

            if (looksLikeVideoFile(file) || looksLikePdfFile(file) || looksLikeAudioAttachmentFile(file)) {
                showSelectedAttachment(file);
                return;
            }

            isPreparingImage = true;
            setComposerEnabled(chatReady, 'در حال آماده‌سازی تصویر...');
            showPageToast('در حال بهینه‌سازی تصویر برای کاهش مصرف اینترنت و فشار سرور...', 5000);
            try {
                const optimizedFile = await optimizeImageForUpload(file);
                showSelectedAttachment(optimizedFile);
            } catch (error) {
                showSelectedAttachment(file);
                window.ChatCrypto.setStatus('بهینه‌سازی تصویر انجام نشد. فایل اصلی برای ارسال استفاده می‌شود.', false);
            } finally {
                isPreparingImage = false;
                setComposerEnabled(chatReady, 'پیام خود را بنویسید...');
            }
        });
    }

    if (attachmentRemoveButton) {
        attachmentRemoveButton.addEventListener('click', function() {
            clearSelectedAttachment();
        });
    }

    if (stickerButton) {
        if (stickerPack.length === 0) {
            stickerButton.hidden = true;
        } else {
            stickerButton.addEventListener('click', function() {
                if (stickerButton.disabled) {
                    return;
                }
                toggleStickerPicker();
            });
        }
    }

    if (stickerBackdrop) {
        stickerBackdrop.addEventListener('click', closeStickerPicker);
    }

    if (stickerCloseButton) {
        stickerCloseButton.addEventListener('click', closeStickerPicker);
    }

    if (imageModalClose) {
        imageModalClose.addEventListener('click', closeImageModal);
    }

    if (imageModalBackdrop) {
        imageModalBackdrop.addEventListener('click', closeImageModal);
    }

    if (imageModalSave) {
        imageModalSave.addEventListener('click', function() {
            if (imageModalSave.href && imageModalSave.href !== '#') {
                window.setTimeout(closeImageModal, 0);
            }
        });
    }

    if (imageModalImage) {
        imageModalImage.addEventListener('pointerdown', handleImageModalDragStart);
        imageModalImage.addEventListener('pointermove', handleImageModalDragMove);
        imageModalImage.addEventListener('pointerup', handleImageModalDragEnd);
        imageModalImage.addEventListener('pointercancel', resetImageModalDrag);
    }

    if (videoModalClose) {
        videoModalClose.addEventListener('click', closeVideoModal);
    }

    if (videoModalBackdrop) {
        videoModalBackdrop.addEventListener('click', closeVideoModal);
    }

    if (videoModalVideo) {
        videoModalVideo.addEventListener('timeupdate', function() {
            if (!videoModalProgress || !videoModalTimeEl) {
                return;
            }
            const duration = videoModalVideo.duration;
            const current = videoModalVideo.currentTime;
            if (isFinite(duration) && duration > 0) {
                videoModalProgress.value = String((current / duration) * 100);
                videoModalTimeEl.textContent = formatVideoTime(current) + ' / ' + formatVideoTime(duration);
            } else {
                videoModalTimeEl.textContent = formatVideoTime(current);
            }
        });
        videoModalVideo.addEventListener('play', function() {
            syncVideoModalPlayIcon();
        });
        videoModalVideo.addEventListener('playing', function() {
            syncVideoModalPlayIcon();
        });
        videoModalVideo.addEventListener('pause', function() {
            syncVideoModalPlayIcon();
        });
        videoModalVideo.addEventListener('ended', function() {
            syncVideoModalPlayIcon();
        });
    }

    if (videoModalPlayBtn) {
        videoModalPlayBtn.addEventListener('click', function() {
            if (!videoModalVideo) {
                return;
            }
            if (videoModalVideo.paused) {
                updateVideoModalPlayIcon(false);
                videoModalVideo.play().then(function() {
                    syncVideoModalPlayIcon();
                }).catch(function() {
                    updateVideoModalPlayIcon(true);
                });
            } else {
                videoModalVideo.pause();
                syncVideoModalPlayIcon();
            }
        });
    }

    if (videoModalProgress) {
        videoModalProgress.addEventListener('input', function() {
            if (!videoModalVideo || !isFinite(videoModalVideo.duration)) {
                return;
            }
            videoModalVideo.currentTime = (Number(videoModalProgress.value) / 100) * videoModalVideo.duration;
        });
    }

    if (videoModalSeekBack) {
        videoModalSeekBack.addEventListener('click', function() {
            if (videoModalVideo) {
                videoModalVideo.currentTime = Math.max(0, videoModalVideo.currentTime - 10);
            }
        });
    }

    if (videoModalSeekFwd) {
        videoModalSeekFwd.addEventListener('click', function() {
            if (videoModalVideo && isFinite(videoModalVideo.duration)) {
                videoModalVideo.currentTime = Math.min(videoModalVideo.duration, videoModalVideo.currentTime + 10);
            }
        });
    }

    if (videoModalSave) {
        videoModalSave.addEventListener('click', function() {
            if (videoModalSave.href && videoModalSave.href !== '#') {
                window.setTimeout(closeVideoModal, 0);
            }
        });
    }

    if (profileTrigger) {
        profileTrigger.addEventListener('click', openProfileModal);
    }

    if (profileNameButton) {
        profileNameButton.addEventListener('click', openProfileModal);
    }

    if (profileModalClose) {
        profileModalClose.addEventListener('click', closeProfileModal);
    }

    if (profileModalBackdrop) {
        profileModalBackdrop.addEventListener('click', closeProfileModal);
    }

    if (callButton) {
        callButton.addEventListener('click', function() {
            closeCallPanel();
            startVoiceCall();
        });
    }

    if (videoCallButton) {
        videoCallButton.addEventListener('click', function() {
            closeCallPanel();
            startVideoCall();
        });
    }

    if (specialVideoCallButton) {
        specialVideoCallButton.addEventListener('click', function() {
            closeCallPanel();
            startSpecialVideoCall();
        });
    }

    if (callAnswerButton) {
        callAnswerButton.addEventListener('click', function() {
            answerIncomingCall();
        });
    }

    if (callDeclineButton) {
        callDeclineButton.addEventListener('click', function() {
            endCurrentCall(true);
        });
    }

    if (callHangupButton) {
        callHangupButton.addEventListener('click', function() {
            endCurrentCall(false);
        });
    }

    if (videoAnswerButton) {
        videoAnswerButton.addEventListener('click', function() {
            answerIncomingVideoCall();
        });
    }

    if (videoDeclineButton) {
        videoDeclineButton.addEventListener('click', function() {
            endCurrentCall(true);
        });
    }

    if (videoHangupButton) {
        videoHangupButton.addEventListener('click', function() {
            endCurrentCall(false);
        });
    }

    if (videoRemote) {
        videoRemote.addEventListener('loadeddata', function() {
            if (!currentCall || !callUsesVideoRelayMode(currentCall)) {
                return;
            }

            captureFrozenRemoteFrame();
        });
        videoRemote.addEventListener('timeupdate', function() {
            if (!currentCall || !callUsesVideoRelayMode(currentCall)) {
                return;
            }

            captureFrozenRemoteFrame();
        });
        videoRemote.addEventListener('ended', function() {
            if (!currentCall || !callUsesVideoRelayMode(currentCall)) {
                return;
            }

            isCallVideoChunkPlaying = false;
            captureFrozenRemoteFrame();
            playNextCallVideoChunk();
        });
        videoRemote.addEventListener('error', function() {
            if (!currentCall || !callUsesVideoRelayMode(currentCall)) {
                return;
            }

            isCallVideoChunkPlaying = false;
            setVideoCallStatus('پخش تصویر مخاطب انجام نشد.');
            playNextCallVideoChunk();
        });
        videoRemote.addEventListener('playing', function() {
            if (!currentCall || !callUsesVideoRelayMode(currentCall)) {
                return;
            }

            isCallVideoChunkPlaying = true;
            hideFrozenRemoteFrameForPlayback();
            syncVideoRemotePlaceholder();
        });
    }

    if (videoLocal && typeof window.PointerEvent === 'function') {
        videoLocal.addEventListener('pointerdown', handleVideoLocalDragStart);
        videoLocal.addEventListener('pointermove', handleVideoLocalDragMove);
        videoLocal.addEventListener('pointerup', handleVideoLocalDragEnd);
        videoLocal.addEventListener('pointercancel', handleVideoLocalDragEnd);
    }

    if (callRemoteAudio) {
        callRemoteAudio.addEventListener('ended', function() {
            isCallChunkPlaying = false;
            if (!isRecordingCallAudio && !isSendingCallAudio) {
                setCallLiveStatus('در انتظار صدای مخاطب...');
            }
            playNextCallChunk();
        });
        callRemoteAudio.addEventListener('error', function() {
            isCallChunkPlaying = false;
            setCallLiveStatus('پخش صدای مخاطب انجام نشد.');
            playNextCallChunk();
        });
    }

    function toggleCallTalkCapture() {
        if (!currentCall || currentCall.status !== 'active') {
            return;
        }

        if (isRecordingCallAudio || callTalkPressActive) {
            callTalkPressActive = false;
            stopCallTalkCapture();
            return;
        }

        callTalkPressActive = true;
        beginCallTalkCapture();
    }

    if (callPttButton) {
        callPttButton.addEventListener('click', function(event) {
            event.preventDefault();
            toggleCallTalkCapture();
        });
        callPttButton.addEventListener('contextmenu', function(event) {
            event.preventDefault();
        });
    }

    if (voiceModalSendButton) {
        voiceModalSendButton.addEventListener('click', function() {
            finishVoiceRecording();
        });
    }

    if (voiceModalCancelButton) {
        voiceModalCancelButton.addEventListener('click', function() {
            cancelVoiceRecording();
        });
    }

    if (canUseVoiceMessages) {
        function clearVoiceStartPressTimer() {
            if (voiceStartPressTimer) {
                window.clearTimeout(voiceStartPressTimer);
                voiceStartPressTimer = null;
            }
        }

        function handleVoiceStartLongPress() {
            clearVoiceStartPressTimer();
            if (!shouldShowMicMode()) {
                return;
            }
            suppressNextVoiceClick = true;
            beginVoiceRecording();
        }

        sendButton.addEventListener('click', function(event) {
            if (suppressNextVoiceClick) {
                suppressNextVoiceClick = false;
                event.preventDefault();
                event.stopPropagation();
                return;
            }

            if (shouldShowMicMode()) {
                event.preventDefault();
                event.stopPropagation();
                beginVoiceRecording();
            }
        });

        sendButton.addEventListener('contextmenu', function(event) {
            if (shouldShowMicMode() || isRecordingVoice) {
                event.preventDefault();
            }
        });

        if (typeof window.PointerEvent === 'function') {
            sendButton.addEventListener('pointerdown', function(event) {
                const isPrimaryPointer = event.pointerType !== 'mouse' || event.button === 0;
                if (!isPrimaryPointer || !shouldShowMicMode()) {
                    return;
                }

                clearVoiceStartPressTimer();
                voiceStartPressTimer = window.setTimeout(handleVoiceStartLongPress, 260);
            });

            sendButton.addEventListener('pointerup', clearVoiceStartPressTimer);
            sendButton.addEventListener('pointercancel', clearVoiceStartPressTimer);
            sendButton.addEventListener('pointerleave', clearVoiceStartPressTimer);
        } else {
            sendButton.addEventListener('touchstart', function() {
                if (!shouldShowMicMode()) {
                    return;
                }

                clearVoiceStartPressTimer();
                voiceStartPressTimer = window.setTimeout(handleVoiceStartLongPress, 260);
            }, { passive: true });

            sendButton.addEventListener('touchend', clearVoiceStartPressTimer);
            sendButton.addEventListener('touchcancel', clearVoiceStartPressTimer);

            sendButton.addEventListener('mousedown', function(event) {
                if (event.button !== 0 || !shouldShowMicMode()) {
                    return;
                }

                clearVoiceStartPressTimer();
                voiceStartPressTimer = window.setTimeout(handleVoiceStartLongPress, 260);
            });

            sendButton.addEventListener('mouseup', clearVoiceStartPressTimer);
            sendButton.addEventListener('mouseleave', clearVoiceStartPressTimer);
        }
    }

    document.addEventListener('keydown', function(event) {
        if (event.key === 'Escape') {
            cancelVoiceRecording();
            closeImageModal();
            closeProfileModal();
            imageActionSheet.close();
            closeStickerPicker();
        }
    });

    function sendToServiceWorker(msg) {
        if (!navigator.serviceWorker) return;
        navigator.serviceWorker.ready.then(function(reg) {
            if (reg && reg.active) reg.active.postMessage(msg);
        }).catch(function() {});
    }

    document.addEventListener('visibilitychange', function() {
        if (!document.hidden) {
            scheduleChatPoll(400);
            void refreshVisibleChatState(false);
            sendToServiceWorker({ type: 'notification-poll-stop' });
        } else {
            // Page hidden — stop chat poll (prevents marking messages as read on server,
            // which would hide them from the SW's unread detection) and hand off to SW.
            if (chatPollTimer) { window.clearTimeout(chatPollTimer); chatPollTimer = null; }
            if (window.API_URL) {
                let swSnapshot = {};
                try {
                    const key = 'message-notification-snapshot:' + String(window.MY_EMAIL || '').trim().toLowerCase();
                    const saved = localStorage.getItem(key);
                    if (saved) swSnapshot = JSON.parse(saved) || {};
                } catch (e) {}
                sendToServiceWorker({ type: 'notification-poll-start', apiUrl: window.API_URL, snapshot: swSnapshot });
            }
        }
    });

    window.addEventListener('pageshow', function() {
        if (!document.hidden) {
            void refreshVisibleChatState(false);
            scheduleChatPoll(450);
        }
    });

    window.addEventListener('focus', function() {
        if (!document.hidden) {
            scheduleChatPoll(450);
            void refreshVisibleChatState(false);
        }
    });

    window.addEventListener('online', function() {
        scheduleChatPoll(700);
        if (!document.hidden) {
            void refreshVisibleChatState(false);
        }
    });

    window.addEventListener('orientationchange', function() {
        window.setTimeout(function() {
            autoResize();
            if (!document.hidden) {
                scheduleChatPoll(350);
                void refreshVisibleChatState(false);
            }
        }, 220);
    });

    window.addEventListener('beforeunload', function() {
        sendCallEndBeacon();
        revokeAttachmentPreviewUrl();
        if (voiceStartPressTimer) {
            window.clearTimeout(voiceStartPressTimer);
            voiceStartPressTimer = null;
        }
        if (chatPollTimer) {
            window.clearTimeout(chatPollTimer);
            chatPollTimer = null;
        }
        if (callOverlayTimer) {
            window.clearTimeout(callOverlayTimer);
            callOverlayTimer = null;
        }
        resetCallPeerState();
        stopActiveRecorderStream();
        stopRecordingTicker();
    });

    form.onsubmit = async function(e) {
        e.preventDefault();
        closeStickerPicker();
        const messageText = selectedMessageText();
        const attachmentFileToSend = selectedAttachmentFile();
        const isVideoAttachment = looksLikeVideoFile(attachmentFileToSend);
        const isAudioAttachment = looksLikeAudioAttachmentFile(attachmentFileToSend);
        const isPdfAttachment = looksLikePdfFile(attachmentFileToSend);
        if (!chatReady || isUploadingImage || isUploadingVoice || isPreparingImage || isSubmittingMessage || isRecordingVoice || isVoiceCapturePending || (!messageText && !attachmentFileToSend)) {
            return;
        }

        isSubmittingMessage = true;
        if (!ensureDirectChatKeyTrustedForSend()) {
            isSubmittingMessage = false;
            setComposerEnabled(true, chatReady ? 'پیام خود را بنویسید...' : 'در حال آماده‌سازی رمزنگاری...');
            focusComposerInput();
            return;
        }
        msgInput.value = '';
        autoResize();
        setComposerEnabled(true, attachmentFileToSend ? 'در حال آماده‌سازی ارسال...' : 'در حال ارسال پیام...');
        if (attachmentFileToSend) {
            clearSelectedAttachment();
        }

        try {
            if (editingMessageId) {
                await editOwnMessage(editingMessageId, messageText);
                setEditingState(null);
                autoResize();
                await loadAllMessages(true);
                isSubmittingMessage = false;
                setComposerEnabled(true, 'پیام خود را بنویسید...');
                focusComposerInput();
                return;
            }

            const body = new FormData();
            body.set('action', 'send');
            body.set('csrf_token', window.CSRF_TOKEN || '');
            body.set('response_format', 'json');
            if (replyingToMessage && replyingToMessage.id) {
                body.set('reply_to_id', String(replyingToMessage.id));
            }

            if (attachmentFileToSend) {
                const attachmentError = validateSelectedAttachment(attachmentFileToSend);
                if (attachmentError) {
                    throw new Error(attachmentError);
                }
                if (isPdfAttachment) {
                    body.set('pdf', attachmentFileToSend);
                } else if (isAudioAttachment) {
                    body.set('audio', attachmentFileToSend);
                } else if (isVideoAttachment) {
                    body.set('video', attachmentFileToSend);
                } else {
                    body.set('image', attachmentFileToSend);
                }
            }

            if (isGroupChat) {
                body.set('gid', window.GROUP_ID || '');
                const peerKeys = groupPeerKeys();
                if (messageText !== '') {
                    if (window.ChatCrypto.isCurrentUserUnlocked && window.ChatCrypto.isCurrentUserUnlocked() && window.ChatCrypto.hasAllPeerPublicKeys(peerKeys)) {
                        const payload = await window.ChatCrypto.encryptMessageForMany(peerKeys, messageText);
                        body.set('payload', JSON.stringify(payload));
                    } else {
                        body.set('msg', messageText);
                    }
                }
            } else {
                body.set('cid', window.CHAT_CID || '');
                if (window.ChatCrypto.isCurrentUserUnlocked && window.ChatCrypto.isCurrentUserUnlocked() && window.ChatCrypto.hasPeerPublicKey(window.OTHER_PUBLIC_KEY)) {
                    if (messageText !== '') {
                        const payload = await window.ChatCrypto.encryptMessageFor(window.OTHER_EMAIL, window.OTHER_PUBLIC_KEY, messageText);
                        body.set('payload', JSON.stringify(payload));
                    }
                } else if (messageText !== '') {
                    body.set('msg', messageText);
                }
            }

            if (attachmentFileToSend) {
                isUploadingImage = true;
                setComposerEnabled(true, isPdfAttachment ? 'در حال ارسال PDF...' : isAudioAttachment ? 'در حال ارسال فایل صوتی...' : isVideoAttachment ? 'در حال ارسال ویدیو...' : 'در حال ارسال تصویر...');
                const pendingMessage = createPendingUploadMessage(attachmentFileToSend, messageText);
                showPageToast(
                    isPdfAttachment
                        ? 'در حال آپلود و ارسال PDF. لطفا تا پایان ارسال صبر کنید.'
                        : isAudioAttachment
                            ? 'در حال آپلود و ارسال فایل صوتی. لطفا تا پایان ارسال صبر کنید.'
                        : isVideoAttachment
                            ? 'در حال آپلود و ارسال ویدیو. لطفا تا پایان ارسال صبر کنید.'
                            : 'در حال آپلود و ارسال تصویر. لطفا تا پایان ارسال صبر کنید.',
                    5000
                );

                const response = await sendWithUploadProgress(body, function(progressValue) {
                    pendingMessage.setProgress(progressValue);
                }, isPdfAttachment ? 'ارسال PDF انجام نشد.' : isAudioAttachment ? 'ارسال فایل صوتی انجام نشد.' : isVideoAttachment ? 'ارسال ویدیو انجام نشد.' : 'ارسال تصویر انجام نشد.',
                   isPdfAttachment ? 'ارسال PDF لغو شد.' : isAudioAttachment ? 'ارسال فایل صوتی لغو شد.' : isVideoAttachment ? 'ارسال ویدیو لغو شد.' : 'ارسال تصویر لغو شد.',
                   attachmentUploadTimeoutMs(attachmentFileToSend));
                const payload = await parseJsonResponseOrThrow(response, 'ارسال پیام انجام نشد.');
                if (payload && payload.message) {
                    const messages = await decryptRows([payload.message]);
                    appendMessages(messages, true);
                }
            } else {
                const response = await fetch('api', {
                    method: 'POST',
                    body: body
                });
                const payload = await parseJsonResponseOrThrow(response, 'ارسال پیام انجام نشد.');
                if (payload && payload.message) {
                    const messages = await decryptRows([payload.message]);
                    appendMessages(messages, true);
                }
            }

            removePendingUploadNode();
            isUploadingImage = false;
            isUploadingVoice = false;
            isSubmittingMessage = false;
            setEditingState(null);
            setReplyState(null);
            setComposerEnabled(true, 'پیام خود را بنویسید...');
            autoResize();
            focusComposerInput();
        } catch (error) {
            removePendingUploadNode();
            isUploadingImage = false;
            isUploadingVoice = false;
            isSubmittingMessage = false;
            if (messageText) {
                msgInput.value = messageText;
                autoResize();
            }
            if (attachmentFileToSend && !selectedAttachmentFile()) {
                showSelectedAttachment(attachmentFileToSend);
            }
            setComposerEnabled(true, chatReady ? 'پیام خود را بنویسید...' : 'در حال آماده‌سازی رمزنگاری...');
            focusComposerInput();
            window.ChatCrypto.setStatus(error.message || 'ارسال پیام انجام نشد.', true);
        }
    };

    async function initializeChat() {
        if (!window.ChatCrypto || !window.ChatCrypto.supportsRequiredCrypto()) {
            const cryptoError = window.ChatCrypto && window.ChatCrypto.cryptoUnavailableMessage
                ? window.ChatCrypto.cryptoUnavailableMessage()
                : 'مرورگر شما از رمزنگاری لازم برای این چت پشتیبانی نمی‌کند.';
            setComposerEnabled(false, cryptoError);
            appendSystemMessage(cryptoError);
            return;
        }

        setComposerEnabled(false, 'در حال آماده‌سازی گفتگو...');

        if (window.CHAT_CRYPTO_ALLOW_PASSWORD_PROMPT !== false || (window.ChatCrypto.isCurrentUserUnlocked && window.ChatCrypto.isCurrentUserUnlocked())) {
            try {
                await window.ChatCrypto.ensureCurrentUserReady();
            } catch (error) {
                if (window.CHAT_CRYPTO_ALLOW_PASSWORD_PROMPT !== false) {
                    setComposerEnabled(false, 'برای باز کردن چت باید رمز عبور را وارد کنید.');
                    appendSystemMessage(error.message || 'راه‌اندازی رمزنگاری انجام نشد.');
                    return;
                }
            }
        }

        chatReady = true;
        setComposerEnabled(true, 'پیام خود را بنویسید...');
        window.ChatCrypto.setStatus('رمزنگاری گفتگو فعال است.', false);
        if (isGroupChat) {
            const peerKeys = groupPeerKeys();
            if (!window.ChatCrypto.hasAllPeerPublicKeys(peerKeys)) {
                const membersWithoutKeys = Object.keys(peerKeys).filter(function(email) {
                    return !peerKeys[email];
                }).map(function(email) {
                    return (window.EMAIL_NAME_MAP && window.EMAIL_NAME_MAP[email]) || email;
                });

                appendSystemMessage(
                    'برخی اعضای گروه هنوز کلید عمومی خود را ایجاد نکرده‌اند: ' +
                    membersWithoutKeys.join('، ') +
                    '. تا آن زمان پیام‌های جدید این گروه با رمزنگاری سمت سرور ذخیره می‌شوند.'
                );
            }
        } else if (!window.ChatCrypto.hasPeerPublicKey(window.OTHER_PUBLIC_KEY)) {
            appendSystemMessage('این مخاطب هنوز کلید عمومی خود را ایجاد نکرده است. تا آن زمان پیام‌ها با رمزنگاری سمت سرور ذخیره می‌شوند و پس از فعال شدن کلید مخاطب، پیام‌های جدید با رمزنگاری مرورگر ارسال خواهند شد.');
        }

        try {
            await loadAllMessages(true);
        } catch (error) {
            window.ChatCrypto.setStatus('بارگذاری پیام‌ها انجام نشد.', true);
        }

        scheduleChatPoll(currentChatPollInterval(false));
    }

    renderStickerPicker();
    if (videoRemote) {
        configureVideoPlaybackNode(videoRemote);
        videoRemote.controls = false;
        videoRemote.removeAttribute('controls');
    }
    if (videoLocal) {
        configureVideoPlaybackNode(videoLocal);
    }
    autoResize();
    updateSendButtonMode();
    updateCallUi();
    syncComposerStateClasses();
    const clearChatButton = document.getElementById('clear-chat-button');
    const chatMenuToggle = document.getElementById('chat-menu-toggle');
    const chatMenuPanel = document.getElementById('chat-menu-panel');
    const editCancelButton = document.getElementById('chat-edit-cancel');
    let callPanelCloseTimer = null;
    let chatMenuCloseTimer = null;

    function openCallPanel() {
        if (!callPanel) {
            return;
        }
        callPanel.hidden = false;
        callPanel.classList.remove('is-closing');
        if (callPanelCloseTimer) {
            window.clearTimeout(callPanelCloseTimer);
            callPanelCloseTimer = null;
        }
        window.requestAnimationFrame(function() {
            callPanel.classList.add('is-open');
        });
    }

    function closeCallPanel() {
        if (!callPanel || callPanel.hidden) {
            return;
        }
        callPanel.classList.remove('is-open');
        callPanel.classList.add('is-closing');
        if (callPanelCloseTimer) {
            window.clearTimeout(callPanelCloseTimer);
        }
        callPanelCloseTimer = window.setTimeout(function() {
            callPanel.hidden = true;
            callPanel.classList.remove('is-closing');
            callPanelCloseTimer = null;
        }, 180);
    }

    function openChatMenu() {
        if (!chatMenuPanel) {
            return;
        }
        chatMenuPanel.hidden = false;
        chatMenuPanel.classList.remove('is-closing');
        if (chatMenuCloseTimer) {
            window.clearTimeout(chatMenuCloseTimer);
            chatMenuCloseTimer = null;
        }
        window.requestAnimationFrame(function() {
            chatMenuPanel.classList.add('is-open');
        });
    }

    function closeChatMenu() {
        if (!chatMenuPanel || chatMenuPanel.hidden) {
            return;
        }
        chatMenuPanel.classList.remove('is-open');
        chatMenuPanel.classList.add('is-closing');
        if (chatMenuCloseTimer) {
            window.clearTimeout(chatMenuCloseTimer);
        }
        chatMenuCloseTimer = window.setTimeout(function() {
            chatMenuPanel.hidden = true;
            chatMenuPanel.classList.remove('is-closing');
            chatMenuCloseTimer = null;
        }, 180);
    }

    if (editCancelButton) {
        editCancelButton.addEventListener('click', function() {
            setEditingState(null);
            msgInput.value = '';
            autoResize();
        });
    }

    if (replyCancelButton) {
        replyCancelButton.addEventListener('click', function() {
            setReplyState(null);
        });
    }

    if (callToggleButton && callPanel) {
        callToggleButton.addEventListener('click', function(event) {
            event.stopPropagation();
            if (callPanel.hidden) {
                openCallPanel();
            } else {
                closeCallPanel();
            }
        });

        document.addEventListener('click', function(event) {
            if (!callPanel.hidden && !callPanel.contains(event.target) && event.target !== callToggleButton) {
                closeCallPanel();
            }
        });
    }

    if (chatMenuToggle && chatMenuPanel) {
        chatMenuToggle.addEventListener('click', function(event) {
            event.stopPropagation();
            if (chatMenuPanel.hidden) {
                openChatMenu();
            } else {
                closeChatMenu();
            }
        });

        document.addEventListener('click', function(event) {
            if (!chatMenuPanel.hidden && !chatMenuPanel.contains(event.target) && event.target !== chatMenuToggle) {
                closeChatMenu();
            }
        });
    }

    if (clearChatButton) {
        clearChatButton.hidden = false;
        clearChatButton.addEventListener('click', async function() {
            closeChatMenu();
            const confirmed = await confirmDialog.ask('همه پیام‌های فعلی فقط از دید شما پاک شوند؟', 'پاک کردن گفتگو', 'انصراف');
            if (!confirmed) {
                return;
            }

            try {
                await clearChatForMe();
                setEditingState(null);
                setReplyState(null);
                await loadAllMessages(true);
                window.ChatCrypto.setStatus('گفتگو فقط برای شما پاک شد.', false);
            } catch (error) {
                window.ChatCrypto.setStatus(error.message || 'پاک کردن گفتگو انجام نشد.', true);
            }
        });
    }

    initializeChat();
});
