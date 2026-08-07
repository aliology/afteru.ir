(() => {
    'use strict';

    const PRIVATE_JWK_KEY = 'chat_unlocked_private_jwk';
    const PRIVATE_EMAIL_KEY = 'chat_unlocked_private_email';
    const PRIVATE_PERSISTED_STATE_KEY = 'chat_unlocked_private_state';
    const PRIVATE_BOX_LOCAL_PREFIX = 'chat_private_key_box:';
    const LOCAL_RECOVERY_SECRET_PREFIX = 'chat_local_key_recovery_secret:';
    const PENDING_AUTH_KEY = 'chat_pending_auth';
    const PENDING_PASSWORD_TTL_MS = 10 * 60 * 1000;
    const PRIVATE_PERSISTED_TTL_MS = 30 * 24 * 60 * 60 * 1000;
    const PBKDF2_ITERATIONS = 210000;
    const PRIVATE_BOX_VERSION = 'pbkdf2-aes-gcm-v1';
    const MESSAGE_VERSION = 'e2ee-v1';
    const USER_CRYPTO_VERSION = 'e2ee-rsa-oaep-aes-gcm-v1';
    const textEncoder = new TextEncoder();
    const textDecoder = (() => {
        try {
            return new TextDecoder('utf-8', { fatal: true });
        } catch (error) {
            return new TextDecoder();
        }
    })();
    const BASE64_PATTERN = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;
    const BASE64URL_PATTERN = /^[A-Za-z0-9_-]+$/;
    const MIN_PBKDF2_ITERATIONS = 100000;
    const MAX_PBKDF2_ITERATIONS = 1000000;
    let readyPromise = null;
    let pendingPasswordCache = null;
    let pendingPasswordTimer = null;
    let passwordPromptPromise = null;

    function normalizeEmail(value) {
        return String(value || '').trim().toLowerCase();
    }

    function readLegacyPreviewRuntime() {
        const runtime = window.AfteruLegacyPreviewRuntime;
        return runtime && typeof runtime === 'object' ? runtime : null;
    }

    function readMigrationPageConfig() {
        const config = window.AfteruMigrationConfig;
        return config && typeof config === 'object' ? config : null;
    }

    function isReactMigrationChatPreviewPage() {
        const config = readMigrationPageConfig();
        return !!(config && config.pageKind === 'chatPreview');
    }

    function legacyPreviewTransport() {
        const runtime = readLegacyPreviewRuntime();
        const transport = runtime && runtime.transport;
        return transport && typeof transport === 'object' ? transport : null;
    }

    function legacyPreviewCsrfToken() {
        const runtime = readLegacyPreviewRuntime();
        if (runtime && runtime.csrfToken) {
            return String(runtime.csrfToken || '');
        }

        return String(window.CSRF_TOKEN || '');
    }

    function legacyPreviewCurrentUserCrypto() {
        const runtime = readLegacyPreviewRuntime();
        if (runtime && Object.prototype.hasOwnProperty.call(runtime, 'currentUserCrypto')) {
            return runtime.currentUserCrypto || null;
        }

        return window.CURRENT_USER_CRYPTO || null;
    }

    function legacyPreviewMyEmail() {
        const runtime = readLegacyPreviewRuntime();
        if (runtime && runtime.myEmail) {
            return String(runtime.myEmail || '');
        }

        return String(window.MY_EMAIL || '');
    }

    function legacyPreviewAccountApiUrl() {
        const transport = legacyPreviewTransport();
        if (transport && transport.accountApiUrl) {
            return String(transport.accountApiUrl || '');
        }

        return 'api';
    }

    function normalizeAuthResponsePayload(payload) {
        if (!payload || typeof payload !== 'object') {
            return null;
        }

        return {
            error: String(payload.error || payload.errorMessage || payload.message || ''),
            legacyRequired: payload.legacy_required === true || payload.legacyRequired === true,
            ok: payload.ok === true,
            redirectUrl: String(payload.redirect_url || payload.redirectUrl || '')
        };
    }

    function isSecureCryptoContext() {
        if (window.isSecureContext === true) {
            return true;
        }

        const hostname = String(window.location && window.location.hostname || '').toLowerCase();
        return hostname === 'localhost' || hostname === '127.0.0.1';
    }

    function cryptoUnavailableMessage() {
        if (!isSecureCryptoContext()) {
            return 'این صفحه باید با اتصال امن HTTPS باز شود تا رمزنگاری گفتگو فعال باشد.';
        }

        if (!window.crypto || !window.crypto.subtle) {
            return 'مرورگر شما از رمزنگاری لازم برای این چت پشتیبانی نمی‌کند.';
        }

        if (!window.TextEncoder || !window.TextDecoder) {
            return 'مرورگر شما از ابزارهای لازم برای رمزنگاری این چت پشتیبانی نمی‌کند.';
        }

        return 'مرورگر شما از رمزنگاری لازم برای این چت پشتیبانی نمی‌کند.';
    }

    function supportsRequiredCrypto() {
        return isSecureCryptoContext() && !!(window.crypto && window.crypto.subtle && window.TextEncoder && window.TextDecoder);
    }

    function statusNode() {
        return document.getElementById('crypto-status');
    }

    function setStatus(message, isError) {
        const node = statusNode();
        if (!node) {
            return;
        }

        node.textContent = message || '';
        node.style.color = isError ? '#ffd7d7' : '#f3f4f6';
    }

    function readSession(key) {
        try {
            return window.sessionStorage.getItem(key);
        } catch (error) {
            return null;
        }
    }

    function readLocal(key) {
        try {
            return window.localStorage.getItem(key);
        } catch (error) {
            return null;
        }
    }

    function writeLocal(key, value) {
        try {
            window.localStorage.setItem(key, value);
        } catch (error) {
            // Ignore storage failures and continue with session-only state.
        }
    }

    function removeLocal(key) {
        try {
            window.localStorage.removeItem(key);
        } catch (error) {
            // Ignore storage failures.
        }
    }

    function writeSession(key, value) {
        try {
            window.sessionStorage.setItem(key, value);
        } catch (error) {
            // Ignore storage failures and continue with in-memory state only.
        }
    }

    function removeSession(key) {
        try {
            window.sessionStorage.removeItem(key);
        } catch (error) {
            // Ignore storage failures.
        }
    }

    function clearSessionSecrets() {
        removeSession(PRIVATE_JWK_KEY);
        removeSession(PRIVATE_EMAIL_KEY);
        clearPendingPassword();
        removeLocal(PRIVATE_PERSISTED_STATE_KEY);
        if (pendingPasswordTimer) {
            window.clearTimeout(pendingPasswordTimer);
            pendingPasswordTimer = null;
        }
        pendingPasswordCache = null;
    }

    function clearPendingPassword() {
        removeSession(PENDING_AUTH_KEY);
        if (pendingPasswordTimer) {
            window.clearTimeout(pendingPasswordTimer);
            pendingPasswordTimer = null;
        }
        pendingPasswordCache = null;
    }

    function clearUnlockedPrivateKeyState() {
        removeSession(PRIVATE_JWK_KEY);
        removeSession(PRIVATE_EMAIL_KEY);
        removeLocal(PRIVATE_PERSISTED_STATE_KEY);
    }

    function createCryptoError(code, message) {
        const error = new Error(message);
        error.code = String(code || 'crypto-error');
        return error;
    }

    function isRecord(value) {
        return !!value && typeof value === 'object' && !Array.isArray(value);
    }

    function isBase64(value, maxLength) {
        const normalized = String(value || '').trim();
        if (!normalized || normalized.length > maxLength || normalized.length % 4 !== 0) {
            return false;
        }

        return BASE64_PATTERN.test(normalized);
    }

    function isBase64Url(value, maxLength) {
        const normalized = String(value || '').trim();
        if (!normalized || normalized.length > maxLength) {
            return false;
        }

        return BASE64URL_PATTERN.test(normalized);
    }

    function normalizeIterations(value) {
        const iterations = Number(value);
        if (!Number.isInteger(iterations) || iterations < MIN_PBKDF2_ITERATIONS || iterations > MAX_PBKDF2_ITERATIONS) {
            return 0;
        }

        return iterations;
    }

    function validatePublicJwkShape(jwk) {
        if (!isRecord(jwk)) {
            return null;
        }

        if (String(jwk.kty || '') !== 'RSA') {
            return null;
        }

        if (!isBase64Url(jwk.n, 12000) || !isBase64Url(jwk.e, 128)) {
            return null;
        }

        return jwk;
    }

    function normalizePublicJwkForFingerprint(publicJwk) {
        const normalized = validatePublicJwkShape(publicJwk);
        if (!normalized) {
            return null;
        }

        return {
            kty: 'RSA',
            e: String(normalized.e),
            n: String(normalized.n)
        };
    }

    async function getPublicKeyFingerprintRaw(publicJwk) {
        const normalized = normalizePublicJwkForFingerprint(publicJwk);
        if (!normalized) {
            throw new Error('کلید عمومی برای ساخت اثر انگشت معتبر نیست.');
        }

        const digest = await window.crypto.subtle.digest(
            'SHA-256',
            textEncoder.encode(JSON.stringify(normalized))
        );

        return bytesToHex(new Uint8Array(digest));
    }

    async function getPublicKeyFingerprint(publicJwk) {
        const hex = await getPublicKeyFingerprintRaw(publicJwk);
        return hex
            .toUpperCase()
            .match(/.{1,4}/g)
            .join(' ');
    }

    async function publicKeyMatchesPrivateKey(publicJwk, privateJwk) {
        const normalizedPublicJwk = validatePublicJwkShape(publicJwk);
        const derivedPublicJwk = derivePublicJwkFromPrivate(privateJwk);
        if (!normalizedPublicJwk || !derivedPublicJwk) {
            return false;
        }

        const [publicFingerprint, derivedFingerprint] = await Promise.all([
            getPublicKeyFingerprintRaw(normalizedPublicJwk),
            getPublicKeyFingerprintRaw(derivedPublicJwk)
        ]);

        return publicFingerprint === derivedFingerprint;
    }

    function validatePrivateJwkShape(jwk) {
        if (!validatePublicJwkShape(jwk)) {
            return null;
        }

        const requiredFields = ['d', 'p', 'q', 'dp', 'dq', 'qi'];
        for (const field of requiredFields) {
            if (!isBase64Url(jwk[field], 12000)) {
                return null;
            }
        }

        return jwk;
    }

    function validatePrivateKeyBoxShape(box) {
        if (!isRecord(box)) {
            return null;
        }

        const iterations = normalizeIterations(box.iterations);
        if (
            String(box.version || '') !== PRIVATE_BOX_VERSION
            || !iterations
            || !isBase64(box.salt, 256)
            || !isBase64(box.iv, 256)
            || !isBase64(box.ciphertext, 40000)
        ) {
            return null;
        }

        let saltBytes;
        let ivBytes;
        try {
            saltBytes = base64ToBytes(box.salt);
            ivBytes = base64ToBytes(box.iv);
        } catch (error) {
            return null;
        }

        if (saltBytes.length < 16 || ivBytes.length !== 12) {
            return null;
        }

        return {
            version: PRIVATE_BOX_VERSION,
            salt: String(box.salt),
            iv: String(box.iv),
            ciphertext: String(box.ciphertext),
            iterations: iterations
        };
    }

    function derivePublicJwkFromPrivate(privateJwk) {
        const normalizedPrivateJwk = validatePrivateJwkShape(privateJwk);
        if (!normalizedPrivateJwk) {
            return null;
        }

        return {
            kty: 'RSA',
            n: normalizedPrivateJwk.n,
            e: normalizedPrivateJwk.e,
            alg: normalizedPrivateJwk.alg || 'RSA-OAEP-256',
            ext: true,
            key_ops: ['encrypt']
        };
    }

    function savePendingPassword(email, password) {
        if (!email || !password) {
            return;
        }

        const pendingState = {
            email: normalizeEmail(email),
            password: String(password),
            expiresAt: Date.now() + PENDING_PASSWORD_TTL_MS
        };
        pendingPasswordCache = pendingState;
        writeSession(PENDING_AUTH_KEY, JSON.stringify(pendingState));

        if (pendingPasswordTimer) {
            window.clearTimeout(pendingPasswordTimer);
        }

        pendingPasswordTimer = window.setTimeout(() => {
            pendingPasswordCache = null;
            pendingPasswordTimer = null;
            removeSession(PENDING_AUTH_KEY);
        }, PENDING_PASSWORD_TTL_MS);
    }

    function takePendingPassword(email) {
        const normalizedEmail = normalizeEmail(email);
        const states = [];
        if (pendingPasswordCache) {
            states.push(pendingPasswordCache);
        }

        const persistedState = readSession(PENDING_AUTH_KEY);
        if (persistedState) {
            try {
                states.push(JSON.parse(persistedState));
            } catch (error) {
                removeSession(PENDING_AUTH_KEY);
            }
        }

        for (const state of states) {
            if (!state || normalizeEmail(state.email) !== normalizedEmail || typeof state.password !== 'string') {
                continue;
            }

            if (Number(state.expiresAt || 0) < Date.now()) {
                continue;
            }

            return state.password;
        }

        clearPendingPassword();
        return '';
    }

    function saveUnlockedPrivateJwk(email, jwk) {
        const normalizedJwk = validatePrivateJwkShape(jwk);
        if (!email || !normalizedJwk) {
            return;
        }

        const normalizedEmail = normalizeEmail(email);
        writeSession(PRIVATE_EMAIL_KEY, normalizedEmail);
        writeSession(PRIVATE_JWK_KEY, JSON.stringify(normalizedJwk));
        writeLocal(PRIVATE_PERSISTED_STATE_KEY, JSON.stringify({
            email: normalizedEmail,
            jwk: normalizedJwk,
            expiresAt: Date.now() + PRIVATE_PERSISTED_TTL_MS
        }));
        // Now that the private key is safely cached in both session and local storage,
        // the pending password (stored briefly after login to allow seamless warm-up) is
        // no longer needed. Clearing it here instead of immediately after password
        // verification prevents a race window: if the user navigates to chat.php before
        // PBKDF2 decryption completes, the pending password stays available so chat.php
        // can decrypt the key without prompting again.
        clearPendingPassword();
    }

    function loadUnlockedPrivateJwk(email) {
        const normalizedEmail = normalizeEmail(email);
        const savedEmail = normalizeEmail(readSession(PRIVATE_EMAIL_KEY));
        const rawJwk = readSession(PRIVATE_JWK_KEY);
        if (rawJwk && savedEmail === normalizedEmail) {
            try {
                const parsed = JSON.parse(rawJwk);
                if (!validatePrivateJwkShape(parsed)) {
                    removeSession(PRIVATE_JWK_KEY);
                    removeSession(PRIVATE_EMAIL_KEY);
                } else {
                    return parsed;
                }
            } catch (error) {
                removeSession(PRIVATE_JWK_KEY);
                removeSession(PRIVATE_EMAIL_KEY);
            }
        }

        const persistedStateRaw = readLocal(PRIVATE_PERSISTED_STATE_KEY);
        if (persistedStateRaw) {
            try {
                const persistedState = JSON.parse(persistedStateRaw);
                const persistedEmail = normalizeEmail(persistedState && persistedState.email);
                const persistedJwk = validatePrivateJwkShape(persistedState && persistedState.jwk);
                const expiresAt = Math.max(0, Number(persistedState && persistedState.expiresAt || 0));
                if (persistedEmail === normalizedEmail && persistedJwk && expiresAt >= Date.now()) {
                    writeSession(PRIVATE_EMAIL_KEY, normalizedEmail);
                    writeSession(PRIVATE_JWK_KEY, JSON.stringify(persistedJwk));
                    return persistedJwk;
                }
            } catch (error) {
            }

            removeLocal(PRIVATE_PERSISTED_STATE_KEY);
        }

        return null;
    }

    function hasPendingPassword(email) {
        const normalizedEmail = normalizeEmail(email);
        if (!normalizedEmail) {
            return false;
        }

        if (pendingPasswordCache
            && normalizeEmail(pendingPasswordCache.email) === normalizedEmail
            && typeof pendingPasswordCache.password === 'string'
            && Number(pendingPasswordCache.expiresAt || 0) >= Date.now()) {
            return true;
        }

        const persistedState = readSession(PENDING_AUTH_KEY);
        if (!persistedState) {
            return false;
        }

        try {
            const parsed = JSON.parse(persistedState);
            return normalizeEmail(parsed && parsed.email) === normalizedEmail
                && typeof (parsed && parsed.password) === 'string'
                && Number(parsed && parsed.expiresAt || 0) >= Date.now();
        } catch (error) {
            return false;
        }
    }

    function passwordPromptAllowed() {
        return window.CHAT_CRYPTO_ALLOW_PASSWORD_PROMPT !== false;
    }

    function isCurrentUserUnlocked() {
        const currentUser = legacyPreviewCurrentUserCrypto();
        const email = normalizeEmail(currentUser && currentUser.email);
        return !!(email && loadUnlockedPrivateJwk(email));
    }

    function privateKeyBoxStorageKey(email) {
        const normalizedEmail = normalizeEmail(email);
        return normalizedEmail ? (PRIVATE_BOX_LOCAL_PREFIX + normalizedEmail) : '';
    }

    function savePrivateKeyBoxLocally(email, box) {
        const normalizedBox = validatePrivateKeyBoxShape(box);
        const storageKey = privateKeyBoxStorageKey(email);
        if (!storageKey || !normalizedBox) {
            return;
        }

        try {
            window.localStorage.setItem(storageKey, JSON.stringify(normalizedBox));
        } catch (error) {
            // Ignore storage failures and continue with the server copy.
        }
    }

    function loadPrivateKeyBoxLocally(email) {
        const storageKey = privateKeyBoxStorageKey(email);
        if (!storageKey) {
            return null;
        }

        try {
            const raw = window.localStorage.getItem(storageKey);
            if (!raw) {
                return null;
            }

            const parsed = JSON.parse(raw);
            const normalizedBox = validatePrivateKeyBoxShape(parsed);
            if (!normalizedBox) {
                window.localStorage.removeItem(storageKey);
                return null;
            }

            return normalizedBox;
        } catch (error) {
            try {
                window.localStorage.removeItem(storageKey);
            } catch (storageError) {
            }
            return null;
        }
    }

    function clearPrivateKeyBoxLocally(email) {
        const storageKey = privateKeyBoxStorageKey(email);
        if (!storageKey) {
            return;
        }

        try {
            window.localStorage.removeItem(storageKey);
        } catch (error) {
            // Ignore storage failures.
        }
    }

    function localRecoverySecretStorageKey(email) {
        const normalizedEmail = normalizeEmail(email);
        return normalizedEmail ? (LOCAL_RECOVERY_SECRET_PREFIX + normalizedEmail) : '';
    }

    function createLocalRecoverySecret() {
        const bytes = new Uint8Array(32);
        window.crypto.getRandomValues(bytes);
        return bytesToBase64(bytes);
    }

    function getOrCreateLocalRecoveryPassword(email) {
        const storageKey = localRecoverySecretStorageKey(email);
        if (!storageKey) {
            return createLocalRecoverySecret();
        }

        try {
            const existing = String(window.localStorage.getItem(storageKey) || '');
            if (existing !== '') {
                return existing;
            }

            const created = createLocalRecoverySecret();
            window.localStorage.setItem(storageKey, created);
            return created;
        } catch (error) {
            return createLocalRecoverySecret();
        }
    }

    async function passwordForNewKeyRecovery(email, message) {
        try {
            return await requestVerifiedPassword(email, message);
        } catch (error) {
            if (passwordPromptAllowed()) {
                throw error;
            }

            return getOrCreateLocalRecoveryPassword(email);
        }
    }

    function ensurePasswordPromptUi() {
        let overlay = document.getElementById('chat-password-prompt');
        if (overlay) {
            return overlay;
        }

        overlay = document.createElement('div');
        overlay.id = 'chat-password-prompt';
        overlay.className = 'chat-password-modal';
        overlay.hidden = true;
        overlay.innerHTML = [
            '<div class="chat-password-modal-backdrop"></div>',
            '<div class="chat-password-modal-dialog" role="dialog" aria-modal="true" aria-labelledby="chat-password-modal-title">',
            '<div class="chat-password-modal-eyebrow">رمز عبور حساب</div>',
            '<h2 class="chat-password-modal-title" id="chat-password-modal-title">برای ادامه، رمز عبور را وارد کنید</h2>',
            '<div class="chat-password-modal-message" id="chat-password-modal-message"></div>',
            '<input class="chat-password-modal-input" id="chat-password-modal-input" type="password" autocomplete="current-password" inputmode="text" dir="rtl">',
            '<div class="chat-password-modal-error" id="chat-password-modal-error" hidden></div>',
            '<div class="chat-password-modal-actions">',
            '<button type="button" class="chat-password-modal-button is-cancel" id="chat-password-modal-cancel">انصراف</button>',
            '<button type="button" class="chat-password-modal-button is-confirm" id="chat-password-modal-confirm">تأیید</button>',
            '</div>',
            '</div>'
        ].join('');
        document.body.appendChild(overlay);
        return overlay;
    }

    function showPasswordPrompt(message, errorMessage) {
        if (passwordPromptPromise) {
            return passwordPromptPromise;
        }

        passwordPromptPromise = new Promise((resolve) => {
            const overlay = ensurePasswordPromptUi();
            const input = overlay.querySelector('#chat-password-modal-input');
            const messageNode = overlay.querySelector('#chat-password-modal-message');
            const errorNode = overlay.querySelector('#chat-password-modal-error');
            const confirmButton = overlay.querySelector('#chat-password-modal-confirm');
            const cancelButton = overlay.querySelector('#chat-password-modal-cancel');

            let settled = false;

            function cleanup(value) {
                if (settled) {
                    return;
                }
                settled = true;
                overlay.hidden = true;
                overlay.removeEventListener('click', handleOverlayClick);
                document.removeEventListener('keydown', handleKeyDown, true);
                confirmButton.removeEventListener('click', handleConfirm);
                cancelButton.removeEventListener('click', handleCancel);
                if (input) {
                    input.value = '';
                }
                passwordPromptPromise = null;
                resolve(String(value || ''));
            }

            function handleConfirm() {
                cleanup(input ? input.value : '');
            }

            function handleCancel() {
                cleanup('');
            }

            function handleOverlayClick(event) {
                if (event.target === overlay || (event.target && event.target.classList && event.target.classList.contains('chat-password-modal-backdrop'))) {
                    cleanup('');
                }
            }

            function handleKeyDown(event) {
                if (overlay.hidden) {
                    return;
                }

                if (event.key === 'Escape') {
                    event.preventDefault();
                    cleanup('');
                    return;
                }

                if (event.key === 'Enter') {
                    const activeElement = document.activeElement;
                    if (activeElement === input || activeElement === confirmButton) {
                        event.preventDefault();
                        handleConfirm();
                    }
                }
            }

            if (messageNode) {
                messageNode.textContent = String(message || 'برای ادامه، رمز عبور حساب را وارد کنید.');
            }
            if (errorNode) {
                errorNode.hidden = !errorMessage;
                errorNode.textContent = String(errorMessage || '');
            }
            overlay.hidden = false;
            overlay.addEventListener('click', handleOverlayClick);
            document.addEventListener('keydown', handleKeyDown, true);
            confirmButton.addEventListener('click', handleConfirm);
            cancelButton.addEventListener('click', handleCancel);

            window.setTimeout(() => {
                if (input) {
                    input.focus();
                    input.select();
                }
            }, 20);
        });

        return passwordPromptPromise;
    }

    function bytesToBase64(bytes) {
        let binary = '';
        const chunkSize = 0x8000;
        for (let index = 0; index < bytes.length; index += chunkSize) {
            const slice = bytes.subarray(index, Math.min(index + chunkSize, bytes.length));
            binary += String.fromCharCode.apply(null, slice);
        }
        return window.btoa(binary);
    }

    function bytesToHex(bytes) {
        let hex = '';
        for (let index = 0; index < bytes.length; index += 1) {
            hex += bytes[index].toString(16).padStart(2, '0');
        }
        return hex;
    }

    function base64ToBytes(value) {
        const binary = window.atob(String(value || ''));
        const bytes = new Uint8Array(binary.length);
        for (let index = 0; index < binary.length; index += 1) {
            bytes[index] = binary.charCodeAt(index);
        }
        return bytes;
    }

    async function derivePasswordKey(password, salt, iterations, usages) {
        const baseKey = await window.crypto.subtle.importKey(
            'raw',
            textEncoder.encode(String(password)),
            'PBKDF2',
            false,
            ['deriveKey']
        );

        return window.crypto.subtle.deriveKey(
            {
                name: 'PBKDF2',
                salt: salt,
                iterations: iterations,
                hash: 'SHA-256'
            },
            baseKey,
            {
                name: 'AES-GCM',
                length: 256
            },
            false,
            usages
        );
    }

    async function deriveAuthHash(password, email) {
        const normalizedEmail = normalizeEmail(email);
        if (!password || !normalizedEmail) {
            throw new Error('اطلاعات ورود کامل نیست.');
        }

        const baseKey = await window.crypto.subtle.importKey(
            'raw',
            textEncoder.encode(String(password)),
            'PBKDF2',
            false,
            ['deriveBits']
        );

        const rawHash = new Uint8Array(await window.crypto.subtle.deriveBits(
            {
                name: 'PBKDF2',
                salt: textEncoder.encode('afteru-auth-v1:' + normalizedEmail),
                iterations: PBKDF2_ITERATIONS,
                hash: 'SHA-256'
            },
            baseKey,
            256
        ));

        return bytesToBase64(rawHash);
    }

    async function importPublicKey(jwk) {
        const normalizedJwk = validatePublicJwkShape(jwk);
        if (!normalizedJwk) {
            throw createCryptoError('invalid-public-key', 'کلید عمومی گفتگو معتبر نیست.');
        }

        return window.crypto.subtle.importKey(
            'jwk',
            normalizedJwk,
            {
                name: 'RSA-OAEP',
                hash: 'SHA-256'
            },
            false,
            ['encrypt']
        );
    }

    async function importPrivateKey(jwk) {
        const normalizedJwk = validatePrivateJwkShape(jwk);
        if (!normalizedJwk) {
            throw createCryptoError('invalid-private-key', 'کلید خصوصی گفتگو معتبر نیست.');
        }

        return window.crypto.subtle.importKey(
            'jwk',
            normalizedJwk,
            {
                name: 'RSA-OAEP',
                hash: 'SHA-256'
            },
            false,
            ['decrypt']
        );
    }

    async function createPrivateKeyBox(password, privateJwk) {
        const salt = window.crypto.getRandomValues(new Uint8Array(16));
        const iv = window.crypto.getRandomValues(new Uint8Array(12));
        const wrappingKey = await derivePasswordKey(password, salt, PBKDF2_ITERATIONS, ['encrypt']);
        const ciphertext = new Uint8Array(await window.crypto.subtle.encrypt(
            {
                name: 'AES-GCM',
                iv: iv
            },
            wrappingKey,
            textEncoder.encode(JSON.stringify(privateJwk))
        ));

        return {
            version: PRIVATE_BOX_VERSION,
            salt: bytesToBase64(salt),
            iv: bytesToBase64(iv),
            ciphertext: bytesToBase64(ciphertext),
            iterations: PBKDF2_ITERATIONS
        };
    }

    async function openPrivateKeyBox(password, box) {
        const normalizedBox = validatePrivateKeyBoxShape(box);
        if (!normalizedBox) {
            throw createCryptoError('invalid-private-key-box', 'کلید خصوصی ذخیره‌شده معتبر نیست.');
        }

        const wrappingKey = await derivePasswordKey(
            password,
            base64ToBytes(normalizedBox.salt),
            normalizedBox.iterations,
            ['decrypt']
        );

        let plaintext;
        try {
            plaintext = await window.crypto.subtle.decrypt(
                {
                    name: 'AES-GCM',
                    iv: base64ToBytes(normalizedBox.iv)
                },
                wrappingKey,
                base64ToBytes(normalizedBox.ciphertext)
            );
        } catch (error) {
            throw createCryptoError('private-key-auth-failed', 'رمز عبور برای باز کردن کلید خصوصی گفتگو صحیح نیست.');
        }

        let privateJwk;
        try {
            privateJwk = JSON.parse(textDecoder.decode(plaintext));
        } catch (error) {
            throw createCryptoError('invalid-private-key-box', 'کلید خصوصی ذخیره‌شده قابل خواندن نیست.');
        }

        if (!validatePrivateJwkShape(privateJwk)) {
            throw createCryptoError('invalid-private-key-box', 'کلید خصوصی ذخیره‌شده معتبر نیست.');
        }

        return privateJwk;
    }

    async function generateUserKeys(password) {
        const pair = await window.crypto.subtle.generateKey(
            {
                name: 'RSA-OAEP',
                modulusLength: 3072,
                publicExponent: new Uint8Array([1, 0, 1]),
                hash: 'SHA-256'
            },
            true,
            ['encrypt', 'decrypt']
        );

        const publicJwk = await window.crypto.subtle.exportKey('jwk', pair.publicKey);
        const privateJwk = await window.crypto.subtle.exportKey('jwk', pair.privateKey);
        const privateKeyBox = await createPrivateKeyBox(password, privateJwk);

        return {
            publicJwk: publicJwk,
            privateJwk: privateJwk,
            privateKeyBox: privateKeyBox,
            publicKey: pair.publicKey,
            privateKey: pair.privateKey
        };
    }

    async function postKeyMaterial(action, publicKey, privateKeyBox) {
        const response = await window.fetch(legacyPreviewAccountApiUrl(), {
            method: 'POST',
            body: new URLSearchParams({
                action: action,
                csrf_token: legacyPreviewCsrfToken(),
                public_key: JSON.stringify(publicKey),
                private_key_box: JSON.stringify(privateKeyBox)
            })
        });

        if (!response.ok) {
            throw new Error('ذخیره کلیدهای رمزنگاری روی سرور انجام نشد.');
        }
    }

    async function verifyAccountPassword(password) {
        const currentUser = legacyPreviewCurrentUserCrypto();
        const email = normalizeEmail(currentUser && currentUser.email);
        const authHash = await deriveAuthHash(password, email);

        let response = await window.fetch(legacyPreviewAccountApiUrl(), {
                method: 'POST',
                body: new URLSearchParams({
                    action: 'verify_password',
                    csrf_token: legacyPreviewCsrfToken(),
                    auth_hash: authHash
                })
            });

        if (response.status === 428) {
            response = await window.fetch(legacyPreviewAccountApiUrl(), {
                method: 'POST',
                body: new URLSearchParams({
                    action: 'verify_password',
                    csrf_token: legacyPreviewCsrfToken(),
                    password: String(password || '')
                })
            });
        }

        return response.ok;
    }

    async function requestVerifiedPassword(email, message) {
        let password = takePendingPassword(email);
        let errorMessage = '';

        while (true) {
            if (!password) {
                if (!passwordPromptAllowed()) {
                    throw new Error('کلید خصوصی این دستگاه آماده نیست؛ گفتگو بدون درخواست رمز عبور باز شد.');
                }
                password = await showPasswordPrompt(message, errorMessage);
                if (!password) {
                    throw new Error('برای ادامه باید رمز عبور حساب را وارد کنید.');
                }
            }

            const valid = await verifyAccountPassword(password);
            if (valid) {
                return password;
            }

            clearPendingPassword();
            password = '';
            errorMessage = 'رمز عبور حساب صحیح نیست.';
        }
    }

    async function requestPrivateKeyPasswordWithPrompt(email, box) {
        let password = takePendingPassword(email);
        let errorMessage = '';
        let triedLocalRecoverySecret = false;

        while (true) {
            if (!password && !triedLocalRecoverySecret) {
                triedLocalRecoverySecret = true;
                password = readLocal(localRecoverySecretStorageKey(email)) || '';
            }

            if (!password) {
                password = await showPasswordPrompt(
                    'برای خواندن پیام‌های رمزنگاری‌شده، رمز عبور حساب را وارد کنید. اگر رمز عبور حساب را عوض کرده‌اید، رمز عبور قبلی را هم امتحان کنید.',
                    errorMessage
                );
                if (!password) {
                    throw new Error('برای خواندن پیام‌های رمزنگاری‌شده باید رمز عبور حساب را وارد کنید.');
                }
            }

            try {
                return await openPrivateKeyBox(password, box);
            } catch (error) {
                if (error && error.code !== 'private-key-auth-failed') {
                    throw error;
                }
            }

            clearPendingPassword();
            password = '';
            if (triedLocalRecoverySecret) {
                errorMessage = 'این رمز عبور کلید خصوصی پیام‌ها را باز نکرد.';
            }
        }
    }

    async function regenerateKeysWithPassword(email, password) {
        const generated = await generateUserKeys(password);
        await postKeyMaterial('replace_keys', generated.publicJwk, generated.privateKeyBox);

        const currentUser = legacyPreviewCurrentUserCrypto() || {};
        currentUser.publicKey = generated.publicJwk;
        currentUser.privateKeyBox = generated.privateKeyBox;
        currentUser.cryptoVersion = USER_CRYPTO_VERSION;
        savePrivateKeyBoxLocally(email, generated.privateKeyBox);
        saveUnlockedPrivateJwk(email, generated.privateJwk);

        return {
            email: email,
            publicKey: generated.publicKey,
            privateKey: generated.privateKey,
            publicJwk: generated.publicJwk,
            privateJwk: generated.privateJwk
        };
    }

    async function preparePrivateKeyBoxForPassword(newPassword, currentPassword) {
        if (!newPassword) {
            throw new Error('رمز عبور جدید نامعتبر است.');
        }

        if (currentPassword) {
            const currentUser = legacyPreviewCurrentUserCrypto();
            savePendingPassword(currentUser && currentUser.email, currentPassword);
        }

        const ready = await ensureCurrentUserReady();
        return createPrivateKeyBox(newPassword, ready.privateJwk);
    }

    async function ensureCurrentUserReady() {
        if (readyPromise) {
            return readyPromise;
        }

        readyPromise = (async () => {
            if (!supportsRequiredCrypto()) {
                throw new Error(cryptoUnavailableMessage());
            }

            const currentUser = legacyPreviewCurrentUserCrypto();
            const email = normalizeEmail(currentUser && currentUser.email);
            if (!currentUser || !email) {
                throw new Error('اطلاعات کاربر برای راه‌اندازی رمزنگاری در دسترس نیست.');
            }

            const storedPublicJwk = validatePublicJwkShape(currentUser.publicKey);
            const remotePrivateKeyBox = validatePrivateKeyBoxShape(currentUser.privateKeyBox);
            const localPrivateKeyBox = loadPrivateKeyBoxLocally(email);
            let privateJwk = loadUnlockedPrivateJwk(email);
            const storedPrivateKeyBox = remotePrivateKeyBox || localPrivateKeyBox;
            const hasAnyStoredKeyMaterial = !!(storedPublicJwk || remotePrivateKeyBox || localPrivateKeyBox);

            if (!hasAnyStoredKeyMaterial) {
                setStatus('در حال ساخت کلیدهای رمزنگاری گفتگوها...');
                const password = await passwordForNewKeyRecovery(email, 'برای فعال‌سازی رمزنگاری گفتگوها، رمز عبور حساب را وارد کنید:');

                const generated = await generateUserKeys(password);
                await postKeyMaterial('store_keys', generated.publicJwk, generated.privateKeyBox);

                currentUser.publicKey = generated.publicJwk;
                currentUser.privateKeyBox = generated.privateKeyBox;
                currentUser.cryptoVersion = USER_CRYPTO_VERSION;
                privateJwk = generated.privateJwk;
                savePrivateKeyBoxLocally(email, generated.privateKeyBox);
                saveUnlockedPrivateJwk(email, privateJwk);
                setStatus('رمزنگاری مرورگر برای این حساب فعال شد.', false);

                return {
                    email: email,
                    publicKey: generated.publicKey,
                    privateKey: generated.privateKey,
                    publicJwk: generated.publicJwk,
                    privateJwk: generated.privateJwk
                };
            }

            if (remotePrivateKeyBox) {
                savePrivateKeyBoxLocally(email, remotePrivateKeyBox);
            }

            if (privateJwk && storedPublicJwk) {
                const cachedKeyMatchesCurrentPublicKey = await publicKeyMatchesPrivateKey(storedPublicJwk, privateJwk);
                if (!cachedKeyMatchesCurrentPublicKey) {
                    // Another device may have rotated this account's E2EE keys.
                    // Discard the stale unlocked key so we reopen the current box.
                    clearUnlockedPrivateKeyState();
                    privateJwk = null;
                }
            }

            if (!privateJwk) {
                setStatus('در حال باز کردن کلید خصوصی گفتگوها...');

                if (!storedPrivateKeyBox) {
                    const password = await passwordForNewKeyRecovery(email, 'برای باز کردن گفتگوهای رمزنگاری‌شده، رمز عبور حساب را وارد کنید:');
                    setStatus('کلید خصوصی این حساب پیدا نشد؛ در حال ساخت کلید جدید...');
                    return regenerateKeysWithPassword(email, password);
                }

                privateJwk = await requestPrivateKeyPasswordWithPrompt(email, storedPrivateKeyBox);

                if (storedPublicJwk) {
                    const openedKeyMatchesCurrentPublicKey = await publicKeyMatchesPrivateKey(storedPublicJwk, privateJwk);
                    if (!openedKeyMatchesCurrentPublicKey) {
                        clearUnlockedPrivateKeyState();
                        clearPrivateKeyBoxLocally(email);
                        throw new Error('کلیدهای رمزنگاری این دستگاه قدیمی شده‌اند. صفحه را دوباره باز کنید و دوباره وارد شوید.');
                    }
                }

                saveUnlockedPrivateJwk(email, privateJwk);
            }

            const effectivePublicJwk = storedPublicJwk || derivePublicJwkFromPrivate(privateJwk);
            if (!effectivePublicJwk) {
                throw new Error('کلید عمومی گفتگو برای این حساب معتبر نیست.');
            }

            setStatus('رمزنگاری مرورگر فعال است.', false);
            return {
                email: email,
                publicKey: await importPublicKey(effectivePublicJwk),
                privateKey: await importPrivateKey(privateJwk),
                publicJwk: effectivePublicJwk,
                privateJwk: privateJwk
            };
        })().catch((error) => {
            readyPromise = null;
            setStatus(error.message || 'راه‌اندازی رمزنگاری انجام نشد.', true);
            throw error;
        });

        return readyPromise;
    }

    async function encryptMessageFor(otherEmail, otherPublicJwk, plaintext) {
        return encryptMessageForMany({
            [normalizeEmail(otherEmail)]: otherPublicJwk
        }, plaintext);
    }

    async function encryptMessageForMany(publicKeyMap, plaintext) {
        const ready = await ensureCurrentUserReady();
        const recipients = [];

        Object.keys(publicKeyMap || {}).forEach((email) => {
            const normalizedEmail = normalizeEmail(email);
            const publicJwk = publicKeyMap[email];
            if (!normalizedEmail || normalizedEmail === ready.email) {
                return;
            }

            if (!validatePublicJwkShape(publicJwk)) {
                throw new Error('کلید عمومی یکی از اعضای گفتگو هنوز در دسترس نیست.');
            }

            recipients.push({
                email: normalizedEmail,
                publicJwk: publicJwk
            });
        });

        if (recipients.length === 0) {
            throw new Error('کلید عمومی اعضای گفتگو در دسترس نیست.');
        }

        const contentKey = await window.crypto.subtle.generateKey(
            {
                name: 'AES-GCM',
                length: 256
            },
            true,
            ['encrypt', 'decrypt']
        );
        const rawContentKey = new Uint8Array(await window.crypto.subtle.exportKey('raw', contentKey));
        const iv = window.crypto.getRandomValues(new Uint8Array(12));
        const ciphertext = new Uint8Array(await window.crypto.subtle.encrypt(
            {
                name: 'AES-GCM',
                iv: iv
            },
            contentKey,
            textEncoder.encode(String(plaintext))
        ));

        const keys = Object.create(null);
        keys[ready.email] = bytesToBase64(new Uint8Array(await window.crypto.subtle.encrypt(
                { name: 'RSA-OAEP' },
                ready.publicKey,
                rawContentKey
            )));

        for (const recipient of recipients) {
            const publicKey = await importPublicKey(recipient.publicJwk);
            keys[recipient.email] = bytesToBase64(new Uint8Array(await window.crypto.subtle.encrypt(
                { name: 'RSA-OAEP' },
                publicKey,
                rawContentKey
            )));
        }

        return {
            version: MESSAGE_VERSION,
            ciphertext: bytesToBase64(ciphertext),
            iv: bytesToBase64(iv),
            keys: keys
        };
    }

    async function decryptMessage(messageRow) {
        const ready = await ensureCurrentUserReady();
        const wrappedKey = messageRow && isRecord(messageRow.keys) ? messageRow.keys[ready.email] : null;
        if (
            !messageRow
            || String(messageRow.version || '') !== MESSAGE_VERSION
            || !isBase64(messageRow.iv, 512)
            || !isBase64(messageRow.ciphertext, 40000)
        ) {
            return 'پیام رمزگشایی نشد';
        }

        if (!wrappedKey) {
            return 'کلید این پیام برای حساب شما موجود نیست.';
        }

        if (!isBase64(wrappedKey, 12000)) {
            return 'پیام رمزگشایی نشد';
        }

        try {
            const rawContentKey = await window.crypto.subtle.decrypt(
                { name: 'RSA-OAEP' },
                ready.privateKey,
                base64ToBytes(wrappedKey)
            );
            const contentKey = await window.crypto.subtle.importKey(
                'raw',
                rawContentKey,
                { name: 'AES-GCM' },
                false,
                ['decrypt']
            );
            const plaintext = await window.crypto.subtle.decrypt(
                {
                    name: 'AES-GCM',
                    iv: base64ToBytes(messageRow.iv)
                },
                contentKey,
                base64ToBytes(messageRow.ciphertext)
            );

            return textDecoder.decode(plaintext);
        } catch (error) {
            return 'پیام رمزگشایی نشد';
        }
    }

    document.addEventListener('DOMContentLoaded', () => {
        const authForm = document.getElementById('auth-form');
        if (authForm) {
            authForm.addEventListener('submit', async (event) => {
                if (authForm.dataset.authSubmitting === '1') {
                    return;
                }

                const emailField = authForm.querySelector('input[name="email"]:not(:disabled)');
                const passwordField = authForm.querySelector('input[name="password"]:not(:disabled)');
                const submitButton = authForm.querySelector('button[type="submit"]:not(:disabled)');
                const csrfField = authForm.querySelector('input[name="csrf_token"]');
                const authModeField = authForm.querySelector('input[name="auth_mode"]');
                const nameField = authForm.querySelector('input[name="name"]:not(:disabled)');
                const stayLoggedInField = authForm.querySelector('input[name="stay_logged_in"]:not(:disabled)');
                savePendingPassword(emailField ? emailField.value : '', passwordField ? passwordField.value : '');
                if (submitButton) {
                    submitButton.disabled = true;
                }

                if (
                    !authModeField
                    || authModeField.value !== 'login'
                    || !emailField
                    || !passwordField
                    || !csrfField
                    || !window.fetch
                    || !window.crypto
                    || !window.crypto.subtle
                ) {
                    return;
                }

                event.preventDefault();

                function ensureErrorNode() {
                    let errorNode = document.getElementById('auth-error');
                    if (errorNode) {
                        return errorNode;
                    }

                    errorNode = document.createElement('div');
                    errorNode.id = 'auth-error';
                    errorNode.className = 'error';
                    authForm.parentNode.insertBefore(errorNode, authForm);
                    return errorNode;
                }

                function showAuthError(message) {
                    const errorNode = ensureErrorNode();
                    errorNode.textContent = String(message || 'ورود انجام نشد.');
                }

                try {
                    const authHash = await deriveAuthHash(passwordField.value, emailField.value);
                    const body = new URLSearchParams();
                    body.set('csrf_token', csrfField.value || '');
                    body.set('auth_mode', 'login');
                    body.set('email', emailField.value || '');
                    body.set('auth_hash', authHash);
                    body.set('response_format', 'json');
                    if (nameField) {
                        body.set('name', nameField.value || '');
                    }
                    if (stayLoggedInField && stayLoggedInField.checked) {
                        body.set('stay_logged_in', '1');
                    }

                    const response = await window.fetch(window.location.href, {
                        method: 'POST',
                        credentials: 'same-origin',
                        headers: {
                            'Accept': 'application/json'
                        },
                        body: body
                    });

                    let payload = null;
                    try {
                        payload = normalizeAuthResponsePayload(await response.json());
                    } catch (error) {
                        payload = null;
                    }

                    if (response.ok && payload && payload.ok === true && payload.redirectUrl) {
                        window.location.href = payload.redirectUrl;
                        return;
                    }

                    if (response.status === 428 && payload && payload.legacyRequired === true) {
                        authForm.dataset.authSubmitting = '1';
                        authForm.submit();
                        return;
                    }

                    showAuthError(payload && payload.error ? payload.error : 'ورود انجام نشد. لطفاً دوباره تلاش کنید.');
                } catch (error) {
                    authForm.dataset.authSubmitting = '1';
                    authForm.submit();
                    return;
                }

                if (submitButton) {
                    submitButton.disabled = false;
                }
            });
        }

        const logoutForm = document.getElementById('logout-form');
        if (logoutForm) {
            logoutForm.addEventListener('submit', () => {
                clearSessionSecrets();
            });
        }

        const currentUserCrypto = legacyPreviewCurrentUserCrypto();
        if (currentUserCrypto && currentUserCrypto.email) {
            const body = document.body;
            const isChatPage = !!(body && body.classList && body.classList.contains('chat-page'));
            const currentEmail = normalizeEmail(currentUserCrypto.email);
            const isReactChatPreviewPage = isReactMigrationChatPreviewPage();

            if (isChatPage && isReactChatPreviewPage) {
                return;
            }

            if (window.CHAT_CRYPTO_AUTO_INIT !== false && isChatPage) {
                ensureCurrentUserReady().catch(() => {
                    // The page-specific scripts handle the surfaced error state.
                });
            } else if (currentEmail && !loadUnlockedPrivateJwk(currentEmail) && hasPendingPassword(currentEmail)) {
                ensureCurrentUserReady().catch(() => {
                    // Silent warm-up on non-chat pages should never block UI.
                });
            } else {
                const supported = supportsRequiredCrypto();
                setStatus(
                    supported ? 'رمزنگاری گفتگوها آماده است.' : cryptoUnavailableMessage(),
                    !supported
                );
            }
        }
    });

    window.ChatCrypto = {
        clearSessionSecrets: clearSessionSecrets,
        decryptMessage: decryptMessage,
        deriveAccountAuthHash: deriveAuthHash,
        encryptMessageFor: encryptMessageFor,
        encryptMessageForMany: encryptMessageForMany,
        ensureCurrentUserReady: ensureCurrentUserReady,
        getPublicKeyFingerprint: getPublicKeyFingerprint,
        getPublicKeyFingerprintRaw: getPublicKeyFingerprintRaw,
        hasPeerPublicKey: function(otherPublicJwk) {
            return !!validatePublicJwkShape(otherPublicJwk);
        },
        hasAllPeerPublicKeys: function(publicKeyMap) {
            const peerEmails = Object.keys(publicKeyMap || {}).filter((email) => normalizeEmail(email) !== normalizeEmail(legacyPreviewMyEmail()));
            return peerEmails.length > 0 && peerEmails.every((email) => !!validatePublicJwkShape(publicKeyMap[email]));
        },
        isCurrentUserUnlocked: isCurrentUserUnlocked,
        preparePrivateKeyBoxForPassword: preparePrivateKeyBoxForPassword,
        savePendingPassword: savePendingPassword,
        savePrivateKeyBoxLocally: savePrivateKeyBoxLocally,
        cryptoUnavailableMessage: cryptoUnavailableMessage,
        setStatus: setStatus,
        supportsRequiredCrypto: supportsRequiredCrypto
    };
})();
