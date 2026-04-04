(() => {
    'use strict';

    const PRIVATE_JWK_KEY = 'chat_unlocked_private_jwk';
    const PRIVATE_EMAIL_KEY = 'chat_unlocked_private_email';
    const PENDING_AUTH_KEY = 'chat_pending_auth';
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
    const PENDING_PASSWORD_TTL_MS = 120000;

    let readyPromise = null;
    let pendingPasswordCache = null;
    let pendingPasswordTimer = null;

    function normalizeEmail(value) {
        return String(value || '').trim().toLowerCase();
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
        removeSession(PENDING_AUTH_KEY);
        if (pendingPasswordTimer) {
            window.clearTimeout(pendingPasswordTimer);
            pendingPasswordTimer = null;
        }
        pendingPasswordCache = null;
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

        pendingPasswordCache = {
            email: normalizeEmail(email),
            password: String(password)
        };

        writeSession(PENDING_AUTH_KEY, JSON.stringify({
            email: normalizeEmail(email),
            password: String(password),
            expiresAt: Date.now() + PENDING_PASSWORD_TTL_MS
        }));

        if (pendingPasswordTimer) {
            window.clearTimeout(pendingPasswordTimer);
        }

        pendingPasswordTimer = window.setTimeout(() => {
            pendingPasswordCache = null;
            pendingPasswordTimer = null;
        }, 30000);
    }

    function takePendingPassword(email) {
        if (pendingPasswordCache) {
            if (normalizeEmail(pendingPasswordCache.email) === normalizeEmail(email) && typeof pendingPasswordCache.password === 'string') {
                const password = pendingPasswordCache.password;
                pendingPasswordCache = null;
                if (pendingPasswordTimer) {
                    window.clearTimeout(pendingPasswordTimer);
                    pendingPasswordTimer = null;
                }
                removeSession(PENDING_AUTH_KEY);
                return password;
            }
        }

        const raw = readSession(PENDING_AUTH_KEY);
        if (!raw) {
            return '';
        }

        try {
            const parsed = JSON.parse(raw);
            const expiresAt = Math.max(0, Number(parsed && parsed.expiresAt || 0));
            if (
                normalizeEmail(parsed && parsed.email) === normalizeEmail(email)
                && typeof (parsed && parsed.password) === 'string'
                && expiresAt > Date.now()
            ) {
                removeSession(PENDING_AUTH_KEY);
                return parsed.password;
            }
        } catch (error) {
        }

        removeSession(PENDING_AUTH_KEY);

        return '';
    }

    function saveUnlockedPrivateJwk(email, jwk) {
        const normalizedJwk = validatePrivateJwkShape(jwk);
        if (!email || !normalizedJwk) {
            return;
        }

        writeSession(PRIVATE_EMAIL_KEY, normalizeEmail(email));
        writeSession(PRIVATE_JWK_KEY, JSON.stringify(normalizedJwk));
    }

    function loadUnlockedPrivateJwk(email) {
        const savedEmail = normalizeEmail(readSession(PRIVATE_EMAIL_KEY));
        const rawJwk = readSession(PRIVATE_JWK_KEY);
        if (!rawJwk || savedEmail !== normalizeEmail(email)) {
            return null;
        }

        try {
            const parsed = JSON.parse(rawJwk);
            if (!validatePrivateJwkShape(parsed)) {
                removeSession(PRIVATE_JWK_KEY);
                removeSession(PRIVATE_EMAIL_KEY);
                return null;
            }
            return parsed;
        } catch (error) {
            removeSession(PRIVATE_JWK_KEY);
            removeSession(PRIVATE_EMAIL_KEY);
            return null;
        }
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
                modulusLength: 2048,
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
        const response = await window.fetch('api', {
            method: 'POST',
            body: new URLSearchParams({
                action: action,
                csrf_token: window.CSRF_TOKEN || '',
                public_key: JSON.stringify(publicKey),
                private_key_box: JSON.stringify(privateKeyBox)
            })
        });

        if (!response.ok) {
            throw new Error('ذخیره کلیدهای رمزنگاری روی سرور انجام نشد.');
        }
    }

    async function verifyAccountPassword(password) {
        const response = await window.fetch('api', {
            method: 'POST',
            body: new URLSearchParams({
                action: 'verify_password',
                csrf_token: window.CSRF_TOKEN || '',
                password: String(password || '')
            })
        });

        return response.ok;
    }

    async function requestVerifiedPassword(email, message) {
        let password = takePendingPassword(email);
        if (!password) {
            password = window.prompt(message) || '';
        }
        if (!password) {
            throw new Error('برای ادامه باید رمز عبور حساب را وارد کنید.');
        }

        const valid = await verifyAccountPassword(password);
        if (!valid) {
            throw new Error('رمز عبور حساب صحیح نیست.');
        }

        return password;
    }

    async function regenerateKeysWithPassword(email, password) {
        const generated = await generateUserKeys(password);
        await postKeyMaterial('replace_keys', generated.publicJwk, generated.privateKeyBox);

        const currentUser = window.CURRENT_USER_CRYPTO || {};
        currentUser.publicKey = generated.publicJwk;
        currentUser.privateKeyBox = generated.privateKeyBox;
        currentUser.cryptoVersion = USER_CRYPTO_VERSION;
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
            savePendingPassword(window.CURRENT_USER_CRYPTO && window.CURRENT_USER_CRYPTO.email, currentPassword);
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

            const currentUser = window.CURRENT_USER_CRYPTO || null;
            const email = normalizeEmail(currentUser && currentUser.email);
            if (!currentUser || !email) {
                throw new Error('اطلاعات کاربر برای راه‌اندازی رمزنگاری در دسترس نیست.');
            }

            let privateJwk = loadUnlockedPrivateJwk(email);
            const storedPublicJwk = validatePublicJwkShape(currentUser.publicKey);
            const storedPrivateKeyBox = validatePrivateKeyBoxShape(currentUser.privateKeyBox);
            const hasAnyStoredKeyMaterial = !!(currentUser.publicKey || currentUser.privateKeyBox);

            if (!hasAnyStoredKeyMaterial) {
                setStatus('در حال ساخت کلیدهای رمزنگاری گفتگوها...');
                const password = await requestVerifiedPassword(email, 'برای فعال‌سازی رمزنگاری گفتگوها، رمز عبور حساب را وارد کنید:');

                const generated = await generateUserKeys(password);
                await postKeyMaterial('store_keys', generated.publicJwk, generated.privateKeyBox);

                currentUser.publicKey = generated.publicJwk;
                currentUser.privateKeyBox = generated.privateKeyBox;
                currentUser.cryptoVersion = USER_CRYPTO_VERSION;
                privateJwk = generated.privateJwk;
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

            if (!storedPrivateKeyBox) {
                throw new Error('کلید خصوصی ذخیره‌شده این حساب معتبر نیست. برای جلوگیری از از دست رفتن پیام‌های قبلی، بازسازی خودکار متوقف شد.');
            }

            if (!privateJwk) {
                setStatus('در حال باز کردن کلید خصوصی گفتگوها...');
                const password = await requestVerifiedPassword(email, 'برای باز کردن گفتگوهای رمزنگاری‌شده، رمز عبور حساب را وارد کنید:');

                try {
                    privateJwk = await openPrivateKeyBox(password, storedPrivateKeyBox);
                } catch (error) {
                    if (error && error.code !== 'private-key-auth-failed') {
                        throw error;
                    }

                    const shouldReset = window.confirm('کلید خصوصی با این رمز عبور باز نشد. احتمالاً هنگام راه‌اندازی اولیه رمز عبور اشتباه وارد شده است. اگر کلیدها را از نو بسازید، پیام‌های رمزنگاری‌شده قبلی دیگر قابل خواندن نخواهند بود. آیا بازسازی انجام شود؟');
                    if (!shouldReset) {
                        throw new Error('رمز عبور برای باز کردن کلید خصوصی صحیح نیست.');
                    }

                    setStatus('در حال بازسازی کلیدهای رمزنگاری...');
                    return regenerateKeysWithPassword(email, password);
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
            authForm.addEventListener('submit', () => {
                const emailField = authForm.querySelector('input[name="email"]');
                const passwordField = authForm.querySelector('input[name="password"]');
                const submitButton = authForm.querySelector('button[type="submit"]');
                savePendingPassword(emailField ? emailField.value : '', passwordField ? passwordField.value : '');
                if (submitButton) {
                    submitButton.disabled = true;
                }
            });
        }

        const logoutForm = document.getElementById('logout-form');
        if (logoutForm) {
            logoutForm.addEventListener('submit', () => {
                clearSessionSecrets();
            });
        }

        if (window.CHAT_CRYPTO_AUTO_INIT !== false && window.CURRENT_USER_CRYPTO && window.CURRENT_USER_CRYPTO.email) {
            ensureCurrentUserReady().catch(() => {
                // The page-specific scripts handle the surfaced error state.
            });
        }
    });

    window.ChatCrypto = {
        clearSessionSecrets: clearSessionSecrets,
        decryptMessage: decryptMessage,
        encryptMessageFor: encryptMessageFor,
        encryptMessageForMany: encryptMessageForMany,
        ensureCurrentUserReady: ensureCurrentUserReady,
        hasPeerPublicKey: function(otherPublicJwk) {
            return !!validatePublicJwkShape(otherPublicJwk);
        },
        hasAllPeerPublicKeys: function(publicKeyMap) {
            const peerEmails = Object.keys(publicKeyMap || {}).filter((email) => normalizeEmail(email) !== normalizeEmail(window.MY_EMAIL));
            return peerEmails.length > 0 && peerEmails.every((email) => !!validatePublicJwkShape(publicKeyMap[email]));
        },
        preparePrivateKeyBoxForPassword: preparePrivateKeyBoxForPassword,
        cryptoUnavailableMessage: cryptoUnavailableMessage,
        setStatus: setStatus,
        supportsRequiredCrypto: supportsRequiredCrypto
    };
})();
