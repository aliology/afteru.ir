window.SitePerformance = (function() {
    let deferredParticlesPromise = null;
    const particlesEnabled = !!(typeof window !== 'undefined' && window.CHAT_ENABLE_PARTICLES === true);

    function connectionInfo() {
        if (typeof navigator === 'undefined') {
            return null;
        }

        return navigator.connection || navigator.mozConnection || navigator.webkitConnection || null;
    }

    function isLowBandwidthConnection() {
        const connection = connectionInfo();
        if (!connection) {
            return false;
        }

        if (connection.saveData) {
            return true;
        }

        const effectiveType = String(connection.effectiveType || '').toLowerCase();
        return effectiveType === 'slow-2g' || effectiveType === '2g';
    }

    function isOffline() {
        return typeof navigator !== 'undefined' && navigator.onLine === false;
    }

    function fetchWithTimeout(resource, options, timeoutMs) {
        const timeout = Math.max(1000, Number(timeoutMs || 0));
        if (typeof window.AbortController !== 'function' || timeout <= 0) {
            return window.fetch(resource, options || {});
        }

        const controller = new AbortController();
        const nextOptions = Object.assign({}, options || {});
        if (!nextOptions.signal) {
            nextOptions.signal = controller.signal;
        }

        const timer = window.setTimeout(function() {
            controller.abort();
        }, timeout);

        return window.fetch(resource, nextOptions).finally(function() {
            window.clearTimeout(timer);
        });
    }

    function loadScript(src) {
        return new Promise(function(resolve, reject) {
            const script = document.createElement('script');
            script.src = src;
            script.async = true;
            script.onload = function() {
                resolve();
            };
            script.onerror = reject;
            document.head.appendChild(script);
        });
    }

    function ensureParticlesScript() {
        if (!particlesEnabled) {
            return Promise.resolve(false);
        }

        if (typeof window !== 'undefined' && typeof window.particlesJS === 'function') {
            return Promise.resolve(true);
        }

        if (!deferredParticlesPromise) {
            deferredParticlesPromise = Promise.resolve(false);
        }

        return deferredParticlesPromise;
    }

    function loadParticlesWhenIdle(elementId, config) {
        if (!particlesEnabled) {
            const particlesNode = document.getElementById(String(elementId || 'particles-js'));
            if (particlesNode) {
                particlesNode.style.display = 'none';
            }
            return;
        }

        function start() {
            ensureParticlesScript()
                .then(function(loaded) {
                    if (!loaded) {
                        return;
                    }
                    if (typeof window !== 'undefined' && typeof window.particlesJS === 'function') {
                        window.particlesJS(String(elementId || 'particles-js'), config || {});
                    }
                })
                .catch(function() {
                });
        }

        const delay = isLowBandwidthConnection() ? 1400 : 150;
        if (document.readyState === 'complete') {
            window.setTimeout(start, delay);
            return;
        }

        window.addEventListener('load', function() {
            window.setTimeout(start, delay);
        }, { once: true });
    }

    return {
        fetchWithTimeout: fetchWithTimeout,
        isLowBandwidthConnection: isLowBandwidthConnection,
        isOffline: isOffline,
        loadParticlesWhenIdle: loadParticlesWhenIdle,
    };
})();

function readLegacyPreviewRuntime() {
    const runtime = window.AfteruLegacyPreviewRuntime;
    return runtime && typeof runtime === 'object' ? runtime : null;
}

function readMigrationPageConfig() {
    const config = window.AfteruMigrationConfig;
    return config && typeof config === 'object' ? config : null;
}

function isReactRecentPreviewPage() {
    const config = readMigrationPageConfig();
    return !!(config && config.pageKind === 'recentThreads');
}

function isReactMigrationPreviewPage() {
    const config = readMigrationPageConfig();
    return !!(config && (config.pageKind === 'recentThreads' || config.pageKind === 'chatPreview'));
}

function legacyPreviewTransport() {
    const runtime = readLegacyPreviewRuntime();
    const transport = runtime && runtime.transport;
    return transport && typeof transport === 'object' ? transport : null;
}

function legacyPreviewApiUrl() {
    const runtime = readLegacyPreviewRuntime();
    if (runtime && runtime.apiUrl) {
        return String(runtime.apiUrl || '');
    }

    return String(window.API_URL || '');
}

function legacyPreviewCsrfToken() {
    const runtime = readLegacyPreviewRuntime();
    if (runtime && runtime.csrfToken) {
        return String(runtime.csrfToken || '');
    }

    return String(window.CSRF_TOKEN || '');
}

function legacyPreviewMyEmail() {
    const runtime = readLegacyPreviewRuntime();
    if (runtime && runtime.myEmail) {
        return String(runtime.myEmail || '');
    }

    return String(window.MY_EMAIL || '');
}

function legacyPreviewPushPublicKeyUrl(apiUrl) {
    const transport = legacyPreviewTransport();
    if (transport && transport.pushPublicKeyUrl) {
        return String(transport.pushPublicKeyUrl || '');
    }

    const requestUrl = new URL(String(apiUrl || ''), window.location.origin);
    requestUrl.searchParams.set('action', 'push_public_key');
    return requestUrl.toString();
}

function legacyPreviewPushSubscribeUrl(apiUrl) {
    const transport = legacyPreviewTransport();
    if (transport && transport.pushSubscribeUrl) {
        return String(transport.pushSubscribeUrl || '');
    }

    return String(apiUrl || '');
}

function legacyPreviewPushTestUrl(apiUrl) {
    const transport = legacyPreviewTransport();
    if (transport && transport.pushTestUrl) {
        return String(transport.pushTestUrl || '');
    }

    return String(apiUrl || '');
}

function legacyPreviewMessageNotificationsUrl() {
    const transport = legacyPreviewTransport();
    if (transport && transport.recentMessageNotificationsUrl) {
        return String(transport.recentMessageNotificationsUrl || '');
    }

    const requestUrl = new URL(legacyPreviewApiUrl(), window.location.origin);
    requestUrl.searchParams.set('action', 'message_notifications');
    return requestUrl.toString();
}

function legacyPreviewIncomingCallsUrl() {
    const transport = legacyPreviewTransport();
    if (transport && transport.recentIncomingCallsUrl) {
        return String(transport.recentIncomingCallsUrl || '');
    }

    const requestUrl = new URL(legacyPreviewApiUrl(), window.location.origin);
    requestUrl.searchParams.set('action', 'incoming_calls');
    return requestUrl.toString();
}

function legacyPreviewCallActionUrl() {
    const transport = legacyPreviewTransport();
    if (transport && transport.callActionUrl) {
        return String(transport.callActionUrl || '');
    }

    return legacyPreviewApiUrl();
}

function legacyPreviewServiceWorkerPollConfig() {
    const transport = legacyPreviewTransport();
    if (transport) {
        return {
            messageNotificationsUrl: String(transport.recentMessageNotificationsUrl || ''),
            pushAckUrl: String(transport.pushAckUrl || ''),
            pushPollUrl: String(transport.pushPollUrl || ''),
        };
    }

    return {
        messageNotificationsUrl: legacyPreviewMessageNotificationsUrl(),
        pushAckUrl: legacyPreviewApiUrl(),
        pushPollUrl: legacyPreviewApiUrl(),
    };
}

window.SiteNotifications = (function() {
    let serviceWorkerRegistrationPromise = null;
    let pushPublicKeyPromise = null;
    const NATIVE_PERMISSION_WAIT_MS = 3200;
    const NATIVE_PERMISSION_POLL_MS = 160;
    const NOTIFICATIONS_ENABLED_KEY = 'site_notifications_enabled';

    function nativeBridge() {
        if (typeof window === 'undefined') {
            return null;
        }

        const bridge = window.AfteruAndroid;
        if (!bridge || typeof bridge.showNotification !== 'function') {
            return null;
        }

        return bridge;
    }

    function isSupported() {
        return !!nativeBridge() || (typeof window !== 'undefined' && 'Notification' in window);
    }

    function wait(ms) {
        return new Promise(function(resolve) {
            window.setTimeout(resolve, ms);
        });
    }

    function permission() {
        const bridge = nativeBridge();
        if (bridge && typeof bridge.notificationPermission === 'function') {
            try {
                return String(bridge.notificationPermission() || 'default');
            } catch (error) {
            }
        }

        return isSupported() && typeof Notification !== 'undefined' ? Notification.permission : 'unsupported';
    }

    function notificationsEnabled() {
        try {
            return window.localStorage.getItem(NOTIFICATIONS_ENABLED_KEY) !== '0';
        } catch (error) {
            return true;
        }
    }

    function setNotificationsEnabled(enabled) {
        try {
            window.localStorage.setItem(NOTIFICATIONS_ENABLED_KEY, enabled ? '1' : '0');
        } catch (error) {
        }
    }

    function canUseServiceWorkerNotifications() {
        return typeof navigator !== 'undefined'
            && 'serviceWorker' in navigator
            && typeof window !== 'undefined'
            && !!window.isSecureContext;
    }

    function supportsRemotePush() {
        return !nativeBridge()
            && canUseServiceWorkerNotifications()
            && typeof window !== 'undefined'
            && 'PushManager' in window;
    }

    function usesNativeBridge() {
        return !!nativeBridge();
    }

    function urlBase64ToUint8Array(value) {
        const normalized = String(value || '').replace(/-/g, '+').replace(/_/g, '/');
        const padding = normalized.length % 4 ? '='.repeat(4 - (normalized.length % 4)) : '';
        const decoded = window.atob(normalized + padding);
        const bytes = new Uint8Array(decoded.length);
        for (let index = 0; index < decoded.length; index += 1) {
            bytes[index] = decoded.charCodeAt(index);
        }
        return bytes;
    }

    function fetchPushPublicKey(apiUrl) {
        const pushPublicKeyUrl = legacyPreviewPushPublicKeyUrl(apiUrl);
        if (!supportsRemotePush() || !pushPublicKeyUrl) {
            return Promise.resolve('');
        }

        if (!pushPublicKeyPromise) {
            const requestUrl = new URL(pushPublicKeyUrl, window.location.origin);
            requestUrl.searchParams.set('_', String(Date.now()));
            pushPublicKeyPromise = window.fetch(requestUrl.toString(), {
                    cache: 'no-store',
                    credentials: 'same-origin'
                }).then(function(response) {
                if (!response.ok) {
                    throw new Error('push-public-key');
                }
                return response.json();
            }).then(function(payload) {
                return payload && payload.ok === true ? String(payload.public_key || payload.publicKey || '') : '';
            }).catch(function() {
                pushPublicKeyPromise = null;
                return '';
            });
        }

        return pushPublicKeyPromise;
    }

    function ensureServiceWorkerRegistration() {
        if (!canUseServiceWorkerNotifications()) {
            return Promise.resolve(null);
        }

        if (!serviceWorkerRegistrationPromise) {
            serviceWorkerRegistrationPromise = navigator.serviceWorker.register('/sw.js')
                .then(function() {
                    return navigator.serviceWorker.ready;
                })
                .catch(function() {
                    return null;
                });
        }

        return serviceWorkerRegistrationPromise;
    }

    async function ensurePushSubscription(apiUrl) {
        const pushSubscribeUrl = legacyPreviewPushSubscribeUrl(apiUrl);
        if (!notificationsEnabled() || !supportsRemotePush() || !pushSubscribeUrl || permission() !== 'granted') {
            return false;
        }

        const registration = await ensureServiceWorkerRegistration();
        if (!registration || !registration.pushManager) {
            return false;
        }

        let subscription = await registration.pushManager.getSubscription();
        if (!subscription) {
            const publicKey = await fetchPushPublicKey(apiUrl);
            if (!publicKey) {
                return false;
            }

            subscription = await registration.pushManager.subscribe({
                userVisibleOnly: true,
                applicationServerKey: urlBase64ToUint8Array(publicKey)
            });
        }

        const body = new URLSearchParams();
        body.set('action', 'push_subscribe');
        body.set('csrf_token', legacyPreviewCsrfToken());
        body.set('subscription', JSON.stringify(subscription));

        const response = await window.fetch(pushSubscribeUrl, {
            method: 'POST',
            credentials: 'same-origin',
            body: body
        });

        return !!response.ok;
    }

    async function sendTestPush(apiUrl) {
        const pushTestUrl = legacyPreviewPushTestUrl(apiUrl);
        if (!notificationsEnabled() || !supportsRemotePush() || !pushTestUrl || permission() !== 'granted') {
            return false;
        }

        const subscribed = await ensurePushSubscription(apiUrl);
        if (!subscribed) {
            return false;
        }

        const body = new URLSearchParams();
        body.set('action', 'push_test_notification');
        body.set('csrf_token', legacyPreviewCsrfToken());

        const response = await window.fetch(pushTestUrl, {
            method: 'POST',
            credentials: 'same-origin',
            body: body
        });

        return !!response.ok;
    }

    async function requestPermission() {
        if (!isSupported()) {
            return 'unsupported';
        }

        const bridge = nativeBridge();
        if (bridge && typeof bridge.requestNotificationPermission === 'function') {
            setNotificationsEnabled(true);
            const initialPermission = permission();

            if (initialPermission === 'granted' || initialPermission === 'denied') {
                return initialPermission;
            }

            try {
                bridge.requestNotificationPermission();
            } catch (error) {
            }

            const deadline = Date.now() + NATIVE_PERMISSION_WAIT_MS;
            let latestPermission = initialPermission;

            while (Date.now() < deadline) {
                latestPermission = permission();
                if (latestPermission === 'granted') {
                    return latestPermission;
                }

                await wait(NATIVE_PERMISSION_POLL_MS);
            }

            return permission();
        }

        if (typeof Notification === 'undefined' || typeof Notification.requestPermission !== 'function') {
            return permission();
        }

        try {
            setNotificationsEnabled(true);
            if (Notification.requestPermission.length > 0) {
                return await new Promise(function(resolve) {
                    try {
                        Notification.requestPermission(function(result) {
                            resolve(String(result || Notification.permission || 'default'));
                        });
                    } catch (callbackError) {
                        resolve(String(Notification.permission || 'default'));
                    }
                });
            }

            return await Notification.requestPermission();
        } catch (error) {
            return Notification.permission || 'default';
        }
    }

    function openPermissionSettings() {
        const bridge = nativeBridge();
        if (bridge && typeof bridge.openNotificationSettings === 'function') {
            try {
                bridge.openNotificationSettings();
                return true;
            } catch (error) {
                return false;
            }
        }

        return false;
    }

    async function showNotification(title, options) {
        if (!notificationsEnabled() || !isSupported() || permission() !== 'granted') {
            return false;
        }

        const normalizedOptions = Object.assign({
            body: '',
            icon: 'icon.png',
            data: {},
        }, options || {});
        const notificationUrl = String(normalizedOptions.url || (normalizedOptions.data && normalizedOptions.data.url) || '').trim();
        normalizedOptions.data = Object.assign({}, normalizedOptions.data || {}, notificationUrl !== '' ? { url: notificationUrl } : {});

        const bridge = nativeBridge();
        if (bridge && typeof bridge.showNotification === 'function') {
            try {
                return !!bridge.showNotification(
                    String(title || 'اعلان جدید'),
                    String(normalizedOptions.body || ''),
                    notificationUrl,
                    String(normalizedOptions.tag || notificationUrl || title || 'default')
                );
            } catch (error) {
                return false;
            }
        }

        const registration = await ensureServiceWorkerRegistration();
        if (registration && typeof registration.showNotification === 'function') {
            try {
                await registration.showNotification(String(title || 'اعلان جدید'), normalizedOptions);
                return true;
            } catch (error) {
            }
        }

        try {
            const notification = new Notification(String(title || 'اعلان جدید'), normalizedOptions);
            if (notificationUrl !== '') {
                notification.onclick = function() {
                    try {
                        window.focus();
                    } catch (error) {
                    }

                    window.location.href = notificationUrl;
                    notification.close();
                };
            }
            return true;
        } catch (error) {
            return false;
        }
    }

    async function disableNotifications(apiUrl) {
        setNotificationsEnabled(false);

        const bridge = nativeBridge();
        if (bridge && typeof bridge.configureBackgroundNotifications === 'function') {
            try {
                bridge.configureBackgroundNotifications(apiUrl || legacyPreviewApiUrl() || 'api', false);
            } catch (error) {
            }
        }

        let subscriptionPayload = '';
        if (canUseServiceWorkerNotifications()) {
            try {
                const registration = await ensureServiceWorkerRegistration();
                const subscription = registration && registration.pushManager ? await registration.pushManager.getSubscription() : null;
                if (subscription) {
                    subscriptionPayload = JSON.stringify(subscription);
                    await subscription.unsubscribe();
                }
            } catch (error) {
            }
        }

        const unsubscribeUrl = legacyPreviewPushSubscribeUrl(apiUrl || legacyPreviewApiUrl());
        if (unsubscribeUrl) {
            try {
                const body = new URLSearchParams();
                body.set('action', 'push_unsubscribe');
                body.set('csrf_token', legacyPreviewCsrfToken());
                if (subscriptionPayload !== '') {
                    body.set('subscription', subscriptionPayload);
                }
                await window.fetch(unsubscribeUrl, {
                    method: 'POST',
                    credentials: 'same-origin',
                    body: body
                });
            } catch (error) {
            }
        }

        if (navigator.serviceWorker && navigator.serviceWorker.controller) {
            try {
                navigator.serviceWorker.controller.postMessage({ type: 'notification-poll-stop' });
            } catch (error) {
            }
        }

        return true;
    }

    async function enableNotifications(apiUrl) {
        setNotificationsEnabled(true);
        if (permission() === 'granted') {
            await ensureServiceWorkerRegistration();
            await ensurePushSubscription(apiUrl || legacyPreviewApiUrl());
        }
        return true;
    }

    return {
        isSupported: isSupported,
        supportsRemotePush: supportsRemotePush,
        usesNativeBridge: usesNativeBridge,
        permission: permission,
        notificationsEnabled: notificationsEnabled,
        requestPermission: requestPermission,
        openPermissionSettings: openPermissionSettings,
        ensureServiceWorkerRegistration: ensureServiceWorkerRegistration,
        ensurePushSubscription: ensurePushSubscription,
        sendTestPush: sendTestPush,
        showNotification: showNotification,
        enableNotifications: enableNotifications,
        disableNotifications: disableNotifications,
    };
})();

document.addEventListener('DOMContentLoaded', function() {
    if (isReactMigrationPreviewPage()) {
        return;
    }

    if (!navigator.serviceWorker) {
        return;
    }

    function registerWhenNeeded() {
        if (
            !window.SiteNotifications
            || typeof window.SiteNotifications.ensureServiceWorkerRegistration !== 'function'
        ) {
            return;
        }

        window.SiteNotifications.ensureServiceWorkerRegistration().then(function() {
            const apiUrl = legacyPreviewApiUrl();
            if (
                !apiUrl
                || !window.SiteNotifications
                || typeof window.SiteNotifications.ensurePushSubscription !== 'function'
                || window.SiteNotifications.permission() !== 'granted'
            ) {
                return;
            }

            window.SiteNotifications.ensurePushSubscription(apiUrl).catch(function() {});
        });
    }

    if (document.readyState === 'complete') {
        window.setTimeout(registerWhenNeeded, 1200);
    } else {
        window.addEventListener('load', function() {
            window.setTimeout(registerWhenNeeded, 1200);
        }, { once: true });
    }

    navigator.serviceWorker.addEventListener('message', function(event) {
        const data = event && event.data ? event.data : null;
        if (!data || data.type !== 'site-notification-navigate') {
            return;
        }

        const targetUrl = String(data.url || '').trim();
        if (!targetUrl) {
            return;
        }

        try {
            window.focus();
        } catch (error) {
        }

        if (window.location.href !== targetUrl) {
            window.location.href = targetUrl;
        }
    });
});

document.addEventListener('DOMContentLoaded', function() {
    const notices = document.querySelectorAll('.site-notice');

    notices.forEach(function(notice) {
        const summary = notice.querySelector('.site-notice-summary');
        const panel = notice.querySelector('.site-notice-panel');

        if (!summary || !panel) {
            return;
        }

        panel.style.height = notice.open ? 'auto' : '0px';
        summary.setAttribute('aria-expanded', notice.open ? 'true' : 'false');
        if (notice.open) {
            notice.classList.add('is-open');
        }

        function finishOpen() {
            panel.style.height = 'auto';
            notice.classList.remove('is-opening');
            notice.classList.add('is-open');
            delete notice.dataset.animating;
            summary.setAttribute('aria-expanded', 'true');
        }

        function finishClose() {
            notice.open = false;
            notice.classList.remove('is-closing', 'is-open');
            panel.style.height = '0px';
            delete notice.dataset.animating;
            summary.setAttribute('aria-expanded', 'false');
        }

        function openNotice() {
            if (notice.dataset.animating === '1' || notice.open) {
                return;
            }

            notice.dataset.animating = '1';
            notice.open = true;
            notice.classList.remove('is-closing');
            notice.classList.add('is-opening');
            panel.style.height = '0px';

            window.requestAnimationFrame(function() {
                panel.style.height = panel.scrollHeight + 'px';
            });

            window.setTimeout(finishOpen, 320);
        }

        function closeNotice() {
            if (notice.dataset.animating === '1' || !notice.open) {
                return;
            }

            notice.dataset.animating = '1';
            panel.style.height = panel.scrollHeight + 'px';
            notice.classList.remove('is-opening', 'is-open');
            notice.classList.add('is-closing');

            window.requestAnimationFrame(function() {
                panel.style.height = '0px';
            });

            window.setTimeout(finishClose, 320);
        }

        summary.addEventListener('click', function(event) {
            event.preventDefault();
            if (notice.open) {
                closeNotice();
                return;
            }
            openNotice();
        });
    });
});

document.addEventListener('DOMContentLoaded', function() {
    const guides = document.querySelectorAll('.app-guide');

    guides.forEach(function(guide) {
        const summary = guide.querySelector('.app-guide-summary');
        const panel = guide.querySelector('.app-guide-panel');

        if (!summary || !panel) {
            return;
        }

        panel.style.height = guide.open ? 'auto' : '0px';
        summary.setAttribute('aria-expanded', guide.open ? 'true' : 'false');
        guide.classList.remove('is-opening', 'is-closing');
        if (guide.open) {
            guide.classList.add('is-open');
        }

        function isExpanded() {
            return guide.classList.contains('is-open') || guide.classList.contains('is-opening');
        }

        function finishOpen() {
            panel.style.height = 'auto';
            guide.classList.remove('is-opening');
            guide.classList.add('is-open');
            delete guide.dataset.animating;
            summary.setAttribute('aria-expanded', 'true');
        }

        function finishClose() {
            guide.open = false;
            guide.classList.remove('is-closing', 'is-open');
            panel.style.height = '0px';
            delete guide.dataset.animating;
            summary.setAttribute('aria-expanded', 'false');
        }

        function openGuide() {
            if (guide.dataset.animating === '1' || isExpanded()) {
                return;
            }

            guide.dataset.animating = '1';
            guide.open = true;
            guide.classList.remove('is-closing');
            guide.classList.add('is-opening');
            panel.style.height = '0px';

            window.requestAnimationFrame(function() {
                panel.style.height = panel.scrollHeight + 'px';
            });

            window.setTimeout(finishOpen, 340);
        }

        function closeGuide() {
            if (guide.dataset.animating === '1' || !isExpanded()) {
                return;
            }

            guide.dataset.animating = '1';
            panel.style.height = panel.scrollHeight + 'px';
            guide.classList.remove('is-opening', 'is-open');
            guide.classList.add('is-closing');

            window.requestAnimationFrame(function() {
                panel.style.height = '0px';
            });

            window.setTimeout(finishClose, 340);
        }

        summary.addEventListener('click', function(event) {
            event.preventDefault();
            if (isExpanded()) {
                closeGuide();
                return;
            }
            openGuide();
        });
    });
});

document.addEventListener('DOMContentLoaded', function() {
    if (isReactRecentPreviewPage()) {
        return;
    }

    const groupPanels = document.querySelectorAll('.group-create-panel');

    groupPanels.forEach(function(panel) {
        const summary = panel.querySelector('.group-create-toggle');
        const form = panel.querySelector('.group-create-form');

        if (!summary || !form) {
            return;
        }

        panel.classList.remove('is-opening', 'is-closing');
        form.style.height = panel.open ? 'auto' : '0px';
        summary.setAttribute('aria-expanded', panel.open ? 'true' : 'false');
        if (panel.open) {
            panel.classList.add('is-open');
        }

        function isExpanded() {
            return panel.classList.contains('is-open') || panel.classList.contains('is-opening');
        }

        function finishOpen() {
            form.style.height = 'auto';
            panel.classList.remove('is-opening');
            panel.classList.add('is-open');
            delete panel.dataset.animating;
            summary.setAttribute('aria-expanded', 'true');
        }

        function finishClose() {
            panel.open = false;
            panel.classList.remove('is-closing', 'is-open');
            form.style.height = '0px';
            delete panel.dataset.animating;
            summary.setAttribute('aria-expanded', 'false');
        }

        function openPanel() {
            if (panel.dataset.animating === '1' || isExpanded()) {
                return;
            }

            panel.dataset.animating = '1';
            panel.open = true;
            panel.classList.remove('is-closing');
            panel.classList.add('is-opening');
            form.style.height = '0px';

            window.requestAnimationFrame(function() {
                form.style.height = form.scrollHeight + 'px';
            });

            window.setTimeout(finishOpen, 320);
        }

        function closePanel() {
            if (panel.dataset.animating === '1' || !isExpanded()) {
                return;
            }

            panel.dataset.animating = '1';
            form.style.height = form.scrollHeight + 'px';
            panel.classList.remove('is-opening', 'is-open');
            panel.classList.add('is-closing');

            window.requestAnimationFrame(function() {
                form.style.height = '0px';
            });

            window.setTimeout(finishClose, 320);
        }

        summary.addEventListener('click', function(event) {
            event.preventDefault();
            if (isExpanded()) {
                closePanel();
                return;
            }
            openPanel();
        });
    });
});

document.addEventListener('DOMContentLoaded', function() {
    if (isReactRecentPreviewPage()) {
        return;
    }

    if (!legacyPreviewApiUrl() || !legacyPreviewMyEmail()) {
        return;
    }

    const apiUrl = legacyPreviewApiUrl() || 'api';
    const myEmail = legacyPreviewMyEmail().trim().toLowerCase();
    const notificationsSupported = !!(window.SiteNotifications && typeof window.SiteNotifications.permission === 'function' && typeof window.SiteNotifications.showNotification === 'function');
    const desktopTabAttentionEnabled = !(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    const originalDocumentTitle = String(document.title || '');
    const faviconDefaultHref = 'icon.png';
    if (!myEmail) {
        return;
    }

    const lowBandwidth = !!(window.SitePerformance && window.SitePerformance.isLowBandwidthConnection());
    const pollVisibleMs = lowBandwidth ? 45000 : 30000;
    const pollHiddenMs = lowBandwidth ? 60000 : 45000;
    const pollErrorMs = lowBandwidth ? 120000 : 90000;
    const iOSPwaHiddenPollMs = lowBandwidth ? 25000 : 15000;
    const pollRequestVisibleTimeoutMs = lowBandwidth ? 24000 : 18000;
    const pollRequestHiddenTimeoutMs = lowBandwidth ? 32000 : 24000;
    const storageKey = 'message-notification-snapshot:' + myEmail;
    const storageVersionKey = storageKey + ':version';
    let notificationTimer = null;
    let notificationInFlight = false;
    let hasPrimedSnapshot = false;
    let snapshot = {};
    let snapshotVersion = 0;
    let faviconLinkNode = null;
    let baseFaviconImagePromise = null;
    let serviceWorkerBackgroundPollActive = false;

    function readPersistedSnapshotState() {
        let nextSnapshot = {};
        let nextVersion = 0;

        try {
            const savedSnapshot = window.localStorage.getItem(storageKey);
            if (savedSnapshot) {
                const parsedSnapshot = JSON.parse(savedSnapshot);
                if (parsedSnapshot && typeof parsedSnapshot === 'object') {
                    nextSnapshot = normalizeThreadSnapshotState(parsedSnapshot);
                }
            }

            nextVersion = Math.max(0, Number(window.localStorage.getItem(storageVersionKey) || 0));
        } catch (error) {
            nextSnapshot = {};
            nextVersion = 0;
        }

        return {
            snapshot: nextSnapshot,
            version: nextVersion
        };
    }

    const persistedSnapshotState = readPersistedSnapshotState();
    snapshot = persistedSnapshotState.snapshot;
    snapshotVersion = persistedSnapshotState.version;
    hasPrimedSnapshot = Object.keys(snapshot).length > 0;

    function ensureFaviconLinkNode() {
        if (faviconLinkNode && faviconLinkNode.parentNode) {
            return faviconLinkNode;
        }

        faviconLinkNode = document.querySelector('link[rel~="icon"]');
        if (faviconLinkNode) {
            return faviconLinkNode;
        }

        faviconLinkNode = document.createElement('link');
        faviconLinkNode.rel = 'icon';
        faviconLinkNode.href = faviconDefaultHref;
        document.head.appendChild(faviconLinkNode);
        return faviconLinkNode;
    }

    function loadBaseFaviconImage() {
        if (baseFaviconImagePromise) {
            return baseFaviconImagePromise;
        }

        baseFaviconImagePromise = new Promise(function(resolve) {
            const image = new Image();
            image.onload = function() {
                resolve(image);
            };
            image.onerror = function() {
                resolve(null);
            };
            image.src = faviconDefaultHref;
        });

        return baseFaviconImagePromise;
    }

    function tabAttentionState(threads) {
        let unreadCount = 0;
        let hasReactionOnlyActivity = false;

        Object.keys(threads || {}).forEach(function(threadId) {
            const thread = threads[threadId] || {};
            const threadUnread = Math.max(0, Number(thread.unread || 0));
            unreadCount += threadUnread;
            if (threadUnread <= 0 && !!thread.hasUnseenReaction) {
                hasReactionOnlyActivity = true;
            }
        });

        return {
            unreadCount: unreadCount,
            hasActivity: unreadCount > 0 || hasReactionOnlyActivity,
        };
    }

    function buildAttentionTitle(attention) {
        if (!attention || !attention.hasActivity) {
            return originalDocumentTitle;
        }

        if (attention.unreadCount > 0) {
            return '(' + attention.unreadCount + ') ' + originalDocumentTitle;
        }

        return '(•) ' + originalDocumentTitle;
    }

    function drawAttentionFavicon(attention) {
        if (!desktopTabAttentionEnabled) {
            return;
        }

        const faviconNode = ensureFaviconLinkNode();
        if (!attention || !attention.hasActivity) {
            faviconNode.href = faviconDefaultHref;
            return;
        }

        loadBaseFaviconImage().then(function(baseImage) {
            const canvas = document.createElement('canvas');
            canvas.width = 32;
            canvas.height = 32;
            const context = canvas.getContext('2d');
            if (!context) {
                faviconNode.href = faviconDefaultHref;
                return;
            }

            if (baseImage) {
                context.drawImage(baseImage, 0, 0, 32, 32);
            }

            context.fillStyle = '#dc2626';
            context.beginPath();
            context.arc(24, 8, 7, 0, Math.PI * 2);
            context.fill();

            if (attention.unreadCount > 0) {
                const countLabel = attention.unreadCount > 9 ? '9+' : String(attention.unreadCount);
                context.fillStyle = '#ffffff';
                context.font = attention.unreadCount > 9 ? 'bold 8px sans-serif' : 'bold 10px sans-serif';
                context.textAlign = 'center';
                context.textBaseline = 'middle';
                context.fillText(countLabel, 24, 8.5);
            }

            faviconNode.href = canvas.toDataURL('image/png');
        }).catch(function() {
            faviconNode.href = faviconDefaultHref;
        });
    }

    function updateTabAttention(nextSnapshot) {
        const attention = tabAttentionState(nextSnapshot);
        document.title = buildAttentionTitle(attention);
        drawAttentionFavicon(attention);
    }

    updateTabAttention(snapshot);
    syncNativeBackgroundNotifications();

    function isIOSStandaloneMode() {
        const isAppleMobile = /iPad|iPhone|iPod/.test(navigator.userAgent || '')
            || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
        if (!isAppleMobile) {
            return false;
        }

        const standaloneByNavigator = typeof window.navigator !== 'undefined' && window.navigator.standalone === true;
        const standaloneByMedia = typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches;
        return !!(standaloneByNavigator || standaloneByMedia);
    }

    function notificationPollInterval(hasError) {
        if (hasError) {
            return pollErrorMs;
        }

        if (window.SitePerformance && window.SitePerformance.isOffline()) {
            return pollErrorMs;
        }

        if (document.hidden && isIOSStandaloneMode()) {
            return iOSPwaHiddenPollMs;
        }

        return document.hidden ? pollHiddenMs : pollVisibleMs;
    }

    function scheduleNotificationPoll(delay) {
        if (notificationTimer) {
            window.clearTimeout(notificationTimer);
        }

        notificationTimer = window.setTimeout(runNotificationPollCycle, Math.max(1000, Number(delay || 0)));
    }

    function persistSnapshotState(nextSnapshot, nextVersion) {
        try {
            window.localStorage.setItem(storageKey, JSON.stringify(nextSnapshot));
            window.localStorage.setItem(storageVersionKey, String(Math.max(0, Number(nextVersion || 0))));
        } catch (error) {
        }
    }

    function syncNativeBackgroundNotifications() {
        if (typeof window === 'undefined') {
            return;
        }

        const bridge = window.AfteruAndroid;
        if (!bridge) {
            return;
        }

        const enabled = notificationsSupported
            && window.SiteNotifications.permission() === 'granted'
            && (typeof window.SiteNotifications.notificationsEnabled !== 'function' || window.SiteNotifications.notificationsEnabled());

        if (typeof bridge.configureBackgroundNotifications === 'function') {
            try {
                bridge.configureBackgroundNotifications(apiUrl, enabled);
            } catch (error) {
            }
        }

        if (typeof bridge.updateBackgroundNotificationSnapshot === 'function') {
            try {
                bridge.updateBackgroundNotificationSnapshot(JSON.stringify(snapshot && typeof snapshot === 'object' ? snapshot : {}));
            } catch (error) {
            }
        }
    }

    function nativeBridgeOwnsBackgroundNotifications() {
        return !!(window.SiteNotifications
            && typeof window.SiteNotifications.usesNativeBridge === 'function'
            && window.SiteNotifications.usesNativeBridge());
    }

    function backgroundNotificationsOwnHiddenPage() {
        return document.hidden && (serviceWorkerBackgroundPollActive || nativeBridgeOwnsBackgroundNotifications());
    }

    function applyNotificationSnapshot(nextSnapshot, options) {
        const normalizedSnapshot = normalizeThreadSnapshotState(nextSnapshot);
        const settings = options && typeof options === 'object' ? options : {};

        snapshot = normalizedSnapshot;
        snapshotVersion = Math.max(0, Number(settings.version || 0));
        hasPrimedSnapshot = true;

        if (!settings.skipPersist) {
            persistSnapshotState(snapshot, snapshotVersion);
        }

        updateTabAttention(snapshot);
        syncNativeBackgroundNotifications();
    }

    function normalizeThreadSnapshotItem(thread) {
        const threadId = String(
            thread && (thread.thread_id || thread.threadId) || ''
        ).trim();
        if (!threadId) {
            return null;
        }

        return {
            threadId: threadId,
            threadType: String(thread && (thread.type || thread.threadType) || ''),
            label: String(thread && (thread.label || thread.threadTitle) || ''),
            url: String(thread && (thread.url || thread.threadUrl) || ''),
            unread: Math.max(0, Number(thread && thread.unread || 0)),
            latestUnreadAt: Math.max(0, Number(thread && (thread.latest_unread_at || thread.latestUnreadAt) || 0)),
            latestReactionAt: Math.max(0, Number(thread && (thread.latest_reaction_at || thread.latestReactionAt) || 0)),
            hasUnseenReaction: !!(thread && (thread.has_unseen_reaction || thread.hasUnseenReaction)),
            notificationSenderLabel: String(thread && (thread.notification_sender_label || thread.notificationSenderLabel) || ''),
            notificationPreview: String(thread && (thread.notification_preview || thread.notificationPreview) || 'پیام جدید'),
        };
    }

    function normalizeMessageNotificationsPayload(payload) {
        if (!payload || typeof payload !== 'object') {
            return {
                unchanged: false,
                version: 0,
                threads: [],
            };
        }

        return {
            unchanged: !!(payload.unchanged || payload.isUnchanged),
            version: Math.max(0, Number(payload.version || 0)),
            threads: Array.isArray(payload.threads) ? payload.threads : [],
        };
    }

    function normalizeThreadSnapshot(threads) {
        const nextSnapshot = {};

        (Array.isArray(threads) ? threads : []).forEach(function(thread) {
            const normalizedThread = normalizeThreadSnapshotItem(thread);
            if (!normalizedThread) {
                return;
            }

            nextSnapshot[normalizedThread.threadId] = normalizedThread;
        });

        return nextSnapshot;
    }

    function normalizeThreadSnapshotState(value) {
        if (!value || typeof value !== 'object') {
            return {};
        }

        return Object.keys(value).reduce(function(nextSnapshot, key) {
            const normalizedThread = normalizeThreadSnapshotItem(value[key]);
            if (!normalizedThread) {
                return nextSnapshot;
            }

            nextSnapshot[normalizedThread.threadId] = normalizedThread;
            return nextSnapshot;
        }, {});
    }

    function playNotificationChime() {
        if (localStorage.getItem('notif_pref_sound') !== '1') return;
        try {
            var ctx = new (window.AudioContext || window.webkitAudioContext)();
            [[880, 0], [1174.66, 0.13], [1760, 0.26]].forEach(function(note) {
                var osc = ctx.createOscillator();
                var gain = ctx.createGain();
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.type = 'sine';
                osc.frequency.value = note[0];
                var t = ctx.currentTime + note[1];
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

    function shouldShowBrowserNotification() {
        if (!notificationsSupported || window.SiteNotifications.permission() !== 'granted') {
            return false;
        }

        if (typeof window.SiteNotifications.notificationsEnabled === 'function' && !window.SiteNotifications.notificationsEnabled()) {
            return false;
        }

        if (backgroundNotificationsOwnHiddenPage()) {
            return false;
        }

        if (document.hidden) {
            return true;
        }

        return typeof document.hasFocus === 'function' ? !document.hasFocus() : false;
    }

    function buildNotificationTitle(thread) {
        const senderLabel = String(thread.notificationSenderLabel || '').trim();
        const isReactionOnly = Math.max(0, Number(thread.unread || 0)) <= 0 && !!thread.hasUnseenReaction;
        if (isReactionOnly) {
            if (thread.threadType === 'group') {
                return 'واکنش جدید در ' + String(thread.label || 'گروه');
            }

            if (senderLabel !== '') {
                return 'واکنش جدید در چت با ' + senderLabel;
            }

            return 'واکنش جدید';
        }

        if (thread.threadType === 'group') {
            return 'پیام جدید در ' + String(thread.label || 'گروه');
        }

        if (senderLabel !== '') {
            return 'پیام جدید از ' + senderLabel;
        }

        return 'پیام جدید';
    }

    function buildNotificationBody(thread) {
        const senderLabel = String(thread.notificationSenderLabel || '').trim();
        const preview = String(thread.notificationPreview || 'پیام جدید').trim() || 'پیام جدید';
        const isReactionOnly = Math.max(0, Number(thread.unread || 0)) <= 0 && !!thread.hasUnseenReaction;

        if (isReactionOnly) {
            return preview;
        }

        if (thread.threadType === 'group' && senderLabel !== '') {
            return senderLabel + ': ' + preview;
        }

        return preview;
    }

    function isCurrentPageForThread(thread) {
        if (!thread || !thread.url) {
            return false;
        }

        try {
            return new URL(String(thread.url || ''), window.location.origin).href === window.location.href;
        } catch (error) {
            return false;
        }
    }

    function showThreadNotification(thread) {
        if (isCurrentPageForThread(thread)) {
            return Promise.resolve(false);
        }

        return window.SiteNotifications.showNotification(buildNotificationTitle(thread), {
            body: buildNotificationBody(thread),
            icon: 'icon.png',
            tag: String(thread.threadId || ''),
            url: String(thread.url || ''),
        });
    }

    function notifyForSnapshotChanges(previousSnapshot, nextSnapshot) {
        var hasNew = false;

        Object.keys(nextSnapshot).forEach(function(threadId) {
            const nextThread = nextSnapshot[threadId];
            const previousThread = previousSnapshot[threadId] || null;
            const previousUnreadTime = previousThread ? Math.max(0, Number(previousThread.latestUnreadAt || 0)) : 0;
            const previousReactionTime = previousThread ? Math.max(0, Number(previousThread.latestReactionAt || 0)) : 0;
            const nextUnreadCount = Math.max(0, Number(nextThread.unread || 0));
            const nextUnreadTime = Math.max(0, Number(nextThread.latestUnreadAt || 0));
            const nextReactionTime = Math.max(0, Number(nextThread.latestReactionAt || 0));
            const hasReactionOnlyActivity = nextUnreadCount <= 0 && !!nextThread.hasUnseenReaction;

            if (nextUnreadCount > 0) {
                if (nextUnreadTime <= previousUnreadTime) {
                    return;
                }
            } else if (hasReactionOnlyActivity) {
                if (nextReactionTime <= previousReactionTime) {
                    return;
                }
            } else {
                return;
            }

            hasNew = true;
            if (shouldShowBrowserNotification()) {
                showThreadNotification(nextThread);
            }
        });

            if (hasNew) {
                playNotificationChime();
                triggerNotificationVibration();
                // If the home page is open, immediately refresh the recent-chats list
                // instead of waiting for its slow baseline poll timer.
            if (typeof window.refreshRecentChatsNow === 'function') {
                window.refreshRecentChatsNow();
            }
        }
    }

    function currentNotificationSnapshot() {
        return snapshot && typeof snapshot === 'object' ? snapshot : {};
    }

    function markThreadRead(threadId) {
        const normalizedThreadId = String(threadId || '').trim();
        if (!normalizedThreadId) {
            return false;
        }

        const currentSnapshot = currentNotificationSnapshot();
        if (!Object.prototype.hasOwnProperty.call(currentSnapshot, normalizedThreadId)) {
            return false;
        }

        const currentThread = currentSnapshot[normalizedThreadId] || {};
        if (Math.max(0, Number(currentThread.unread || 0)) <= 0 && !currentThread.hasUnseenReaction) {
            return false;
        }

        const nextSnapshot = Object.assign({}, currentSnapshot);
        nextSnapshot[normalizedThreadId] = Object.assign({}, currentThread, {
            unread: 0,
            latestUnreadAt: 0,
            latestReactionAt: 0,
            hasUnseenReaction: false,
        });

        applyNotificationSnapshot(nextSnapshot);
        return true;
    }

    function refreshMessageNotificationSnapshotNow() {
        if (notificationInFlight) {
            scheduleNotificationPoll(900);
            return Promise.resolve(false);
        }

        return runNotificationPollCycle().then(function() {
            return true;
        }).catch(function() {
            return false;
        });
    }

    async function runNotificationPollCycle() {
        if (notificationInFlight) {
            scheduleNotificationPoll(notificationPollInterval(false));
            return;
        }

        notificationInFlight = true;
        try {
            const requestUrl = new URL(legacyPreviewMessageNotificationsUrl(), window.location.origin);
            requestUrl.searchParams.set('since', String(snapshotVersion || 0));
            requestUrl.searchParams.set('_', String(Date.now()));
            const response = await window.SitePerformance.fetchWithTimeout(
                requestUrl.toString(),
                {
                    cache: 'no-store',
                },
                document.hidden ? pollRequestHiddenTimeoutMs : pollRequestVisibleTimeoutMs
            );
            if (!response.ok) {
                throw new Error('message-notifications');
            }

            const payload = normalizeMessageNotificationsPayload(await response.json());
            if (payload && payload.unchanged) {
                if (payload.version) {
                    snapshotVersion = Math.max(0, Number(payload.version || 0));
                }
                scheduleNotificationPoll(notificationPollInterval(false));
                return;
            }

            const nextSnapshot = normalizeThreadSnapshot(payload && payload.threads ? payload.threads : []);
            const nextVersion = Math.max(0, Number(payload && payload.version ? payload.version : 0));

            if (hasPrimedSnapshot && !backgroundNotificationsOwnHiddenPage()) {
                notifyForSnapshotChanges(snapshot, nextSnapshot);
            }

            applyNotificationSnapshot(nextSnapshot, { version: nextVersion });
            scheduleNotificationPoll(notificationPollInterval(false));
        } catch (error) {
            scheduleNotificationPoll(notificationPollInterval(true));
        } finally {
            notificationInFlight = false;
        }
    }

    function sendToServiceWorker(message) {
        if (!navigator.serviceWorker) return;
        navigator.serviceWorker.ready.then(function(reg) {
            if (reg && reg.active) {
                reg.active.postMessage(message);
            }
        }).catch(function() {});
    }

    document.addEventListener('visibilitychange', function() {
        if (document.hidden) {
            if (isIOSStandaloneMode()) {
                serviceWorkerBackgroundPollActive = false;
                // iOS installed PWAs are less reliable with background SW polling.
                // Keep page polling alive while hidden for the best available behavior.
                scheduleNotificationPoll(1200);
            } else {
                if (notificationTimer) { window.clearTimeout(notificationTimer); notificationTimer = null; }
                if (nativeBridgeOwnsBackgroundNotifications()) {
                    serviceWorkerBackgroundPollActive = false;
                    sendToServiceWorker({ type: 'notification-poll-stop' });
                } else {
                    serviceWorkerBackgroundPollActive = true;
                    // Page is hidden/minimized — stop page poll and hand off to the Service Worker
                    // so notifications still arrive after the browser suspends page JS.
                    sendToServiceWorker({
                        type: 'notification-poll-start',
                        pollConfig: legacyPreviewServiceWorkerPollConfig(),
                        snapshot: snapshot,
                        version: snapshotVersion
                    });
                }
                syncNativeBackgroundNotifications();
            }
        } else {
            serviceWorkerBackgroundPollActive = false;
            // Page is visible again — stop SW polling, resume page polling.
            sendToServiceWorker({ type: 'notification-poll-stop' });
            syncNativeBackgroundNotifications();
            scheduleNotificationPoll(1200);
        }
    });

    window.addEventListener('focus', function() {
        if (!document.hidden) {
            scheduleNotificationPoll(900);
        }
    });

    window.addEventListener('online', function() {
        scheduleNotificationPoll(1200);
    });

    window.addEventListener('storage', function(event) {
        if (event.key !== storageKey && event.key !== storageVersionKey) {
            return;
        }

        const persistedState = readPersistedSnapshotState();
        applyNotificationSnapshot(persistedState.snapshot, {
            skipPersist: true,
            version: persistedState.version
        });
    });

    window.SiteTabAttention = {
        markThreadRead: markThreadRead,
        refreshNow: refreshMessageNotificationSnapshotNow,
    };

    window.addEventListener('beforeunload', function() {
        if (notificationTimer) {
            window.clearTimeout(notificationTimer);
            notificationTimer = null;
        }
    });

    scheduleNotificationPoll(notificationPollInterval(false));
});

document.addEventListener('DOMContentLoaded', function() {
    if (isReactRecentPreviewPage()) {
        return;
    }

    if (
        !legacyPreviewMyEmail()
        || !legacyPreviewCsrfToken()
        || document.body.classList.contains('chat-page')
    ) {
        return;
    }

    let incomingCallPollTimer = null;
    let incomingCallPollInFlight = false;
    let currentIncomingCallSessionId = '';
    let currentIncomingCallVersion = 0;
    const apiUrl = legacyPreviewApiUrl() || 'api';

    function createIncomingCallOverlay() {
        const overlay = document.createElement('div');
        overlay.className = 'chat-call-overlay';
        overlay.hidden = true;

        const backdrop = document.createElement('div');
        backdrop.className = 'chat-call-backdrop';
        overlay.appendChild(backdrop);

        const dialog = document.createElement('div');
        dialog.className = 'chat-call-dialog';
        dialog.setAttribute('role', 'dialog');
        dialog.setAttribute('aria-modal', 'true');
        dialog.setAttribute('aria-label', 'تماس ورودی');

        const eyebrow = document.createElement('div');
        eyebrow.className = 'chat-call-eyebrow';
        eyebrow.textContent = 'تماس ورودی';
        dialog.appendChild(eyebrow);

        const title = document.createElement('h2');
        title.className = 'chat-call-title';
        title.textContent = 'مخاطب';
        dialog.appendChild(title);

        const status = document.createElement('div');
        status.className = 'chat-call-status';
        status.textContent = 'در حال تماس با شماست.';
        dialog.appendChild(status);

        const note = document.createElement('div');
        note.className = 'chat-call-note';
        note.textContent = 'می‌توانید از همین‌جا تماس را رد کنید یا برای پاسخ، مستقیم وارد صفحه گفت‌وگو شوید.';
        dialog.appendChild(note);

        const actions = document.createElement('div');
        actions.className = 'chat-call-actions';

        const answerButton = document.createElement('button');
        answerButton.type = 'button';
        answerButton.className = 'chat-call-action is-answer';
        answerButton.textContent = 'پاسخ';
        actions.appendChild(answerButton);

        const declineButton = document.createElement('button');
        declineButton.type = 'button';
        declineButton.className = 'chat-call-action is-decline';
        declineButton.textContent = 'رد تماس';
        actions.appendChild(declineButton);

        dialog.appendChild(actions);
        overlay.appendChild(dialog);
        document.body.appendChild(overlay);

        return {
            overlay: overlay,
            title: title,
            status: status,
            answerButton: answerButton,
            declineButton: declineButton,
        };
    }

    const incomingCallUi = createIncomingCallOverlay();
    const lowBandwidth = !!(window.SitePerformance && window.SitePerformance.isLowBandwidthConnection());
    const incomingVisibleIdleMs = lowBandwidth ? 30000 : 20000;
    const incomingVisibleActiveMs = lowBandwidth ? 9000 : 6000;
    const incomingHiddenMs = lowBandwidth ? 45000 : 30000;
    const incomingErrorMs = lowBandwidth ? 45000 : 30000;
    const incomingLeaderLeaseMs = lowBandwidth ? 32000 : 24000;
    const incomingStoragePrefix = 'incoming-call-sync:' + legacyPreviewMyEmail().trim().toLowerCase();
    const incomingLeaderKey = incomingStoragePrefix + ':leader';
    const incomingStateKey = incomingStoragePrefix + ':state';
    const incomingVersionKey = incomingStoragePrefix + ':version';
    const incomingTabId = 'tab-' + Date.now() + '-' + Math.random().toString(36).slice(2);

    function readLocalJson(key) {
        try {
            const raw = window.localStorage.getItem(key);
            return raw ? JSON.parse(raw) : null;
        } catch (error) {
            return null;
        }
    }

    function writeLocalJson(key, value) {
        try {
            window.localStorage.setItem(key, JSON.stringify(value));
            return true;
        } catch (error) {
            return false;
        }
    }

    function removeLocalJson(key) {
        try {
            window.localStorage.removeItem(key);
        } catch (error) {
        }
    }

    const persistedIncomingVersion = normalizeIncomingCallVersionPayload(readLocalJson(incomingVersionKey));
    currentIncomingCallVersion = persistedIncomingVersion.version;

    function currentIncomingCallDelay(hasError) {
        if (hasError || (window.SitePerformance && window.SitePerformance.isOffline())) {
            return incomingErrorMs;
        }

        if (document.hidden) {
            return incomingHiddenMs;
        }

        return currentIncomingCallSessionId ? incomingVisibleActiveMs : incomingVisibleIdleMs;
    }

    function readIncomingCallLeader() {
        return normalizeIncomingCallLeaderRecord(readLocalJson(incomingLeaderKey));
    }

    function normalizeIncomingCallLeaderRecord(record) {
        if (!record || typeof record !== 'object') {
            return null;
        }

        const tabId = String(record.tab_id || record.tabId || '').trim();
        const expiresAt = Math.max(0, Number(record.expires_at || record.expiresAt || 0));
        if (!tabId || expiresAt <= 0) {
            return null;
        }

        return {
            expiresAt: expiresAt,
            tabId: tabId,
        };
    }

    function hasIncomingCallLeadership() {
        const record = readIncomingCallLeader();
        return !!(
            record
            && String(record.tabId || '') === incomingTabId
            && Number(record.expiresAt || 0) > Date.now()
        );
    }

    function claimIncomingCallLeadership(force) {
        const currentLeader = readIncomingCallLeader();
        const now = Date.now();
        const leaderIsActive = currentLeader && Number(currentLeader.expiresAt || 0) > now;
        if (!force && leaderIsActive && String(currentLeader.tabId || '') !== incomingTabId) {
            return false;
        }

        writeLocalJson(incomingLeaderKey, {
            tabId: incomingTabId,
            expiresAt: now + incomingLeaderLeaseMs
        });
        return true;
    }

    function refreshIncomingCallLeadership() {
        if (!hasIncomingCallLeadership()) {
            return;
        }

        writeLocalJson(incomingLeaderKey, {
            tabId: incomingTabId,
            expiresAt: Date.now() + incomingLeaderLeaseMs
        });
    }

    function releaseIncomingCallLeadership() {
        const record = readIncomingCallLeader();
        if (!record || String(record.tabId || '') !== incomingTabId) {
            return;
        }

        removeLocalJson(incomingLeaderKey);
    }

    function normalizeIncomingCall(call) {
        const sessionId = String(
            call && (call.session_id || call.sessionId) || ''
        ).trim();
        const chatUrl = String(
            call && (call.chat_url || call.chatUrl) || ''
        ).trim();
        if (!sessionId || !chatUrl) {
            return null;
        }

        return {
            sessionId: sessionId,
            chatUrl: chatUrl,
            cid: String(call && call.cid || ''),
            peerName: String(call && (call.peer_name || call.peerName) || ''),
            peerEmail: String(call && (call.peer_email || call.peerEmail) || ''),
        };
    }

    function normalizeIncomingCallPollPayload(payload) {
        if (!payload || typeof payload !== 'object') {
            return {
                call: null,
                unchanged: false,
                version: 0,
            };
        }

        return {
            call: normalizeIncomingCall(payload.call || payload.incomingCall || null),
            unchanged: !!(payload.unchanged || payload.isUnchanged),
            version: Math.max(0, Number(payload.version || 0)),
        };
    }

    function normalizeIncomingCallStatePayload(payload) {
        if (!payload || typeof payload !== 'object') {
            return {
                call: null,
                updatedAt: 0,
            };
        }

        return {
            call: normalizeIncomingCall(payload.call || payload.incomingCall || null),
            updatedAt: Math.max(0, Number(payload.updated_at || payload.updatedAt || 0)),
        };
    }

    function normalizeIncomingCallVersionPayload(payload) {
        if (!payload || typeof payload !== 'object') {
            return {
                updatedAt: 0,
                version: 0,
            };
        }

        return {
            updatedAt: Math.max(0, Number(payload.updated_at || payload.updatedAt || 0)),
            version: Math.max(0, Number(payload.version || 0)),
        };
    }

    function broadcastIncomingCallState(call) {
        const normalizedCall = normalizeIncomingCall(call);
        writeLocalJson(incomingStateKey, {
            updatedAt: Date.now(),
            call: normalizedCall
        });
        writeLocalJson(incomingVersionKey, {
            updatedAt: Date.now(),
            version: currentIncomingCallVersion
        });
    }

    function scheduleIncomingCallPoll(delay) {
        if (incomingCallPollTimer) {
            window.clearTimeout(incomingCallPollTimer);
        }

        incomingCallPollTimer = window.setTimeout(runIncomingCallPollCycle, Math.max(1200, Number(delay || 0)));
    }

    function setIncomingCall(call) {
        const normalizedCall = normalizeIncomingCall(call);
        if (!normalizedCall) {
            incomingCallUi.overlay.hidden = true;
            currentIncomingCallSessionId = '';
            return;
        }

        currentIncomingCallSessionId = normalizedCall.sessionId;
        incomingCallUi.title.textContent = String(normalizedCall.peerName || normalizedCall.peerEmail || 'مخاطب');
        incomingCallUi.status.textContent = String(normalizedCall.peerName || normalizedCall.peerEmail || 'مخاطب') + ' در حال تماس با شماست.';
        incomingCallUi.overlay.hidden = false;

        incomingCallUi.answerButton.onclick = function() {
            window.location.href = normalizedCall.chatUrl;
        };

        incomingCallUi.declineButton.onclick = async function() {
            incomingCallUi.declineButton.disabled = true;
            try {
                const body = new FormData();
                body.set('action', 'call_decline');
                body.set('csrf_token', legacyPreviewCsrfToken());
                body.set('cid', normalizedCall.cid);
                body.set('session_id', currentIncomingCallSessionId);
                await fetch(legacyPreviewCallActionUrl(), {
                    method: 'POST',
                    body: body,
                });
            } finally {
                incomingCallUi.declineButton.disabled = false;
                setIncomingCall(null);
                if (hasIncomingCallLeadership()) {
                    broadcastIncomingCallState(null);
                }
            }
        };
    }

    async function runIncomingCallPollCycle() {
        if (incomingCallPollInFlight) {
            scheduleIncomingCallPoll(currentIncomingCallDelay(false));
            return;
        }

        if (!hasIncomingCallLeadership() && !claimIncomingCallLeadership(!document.hidden)) {
            scheduleIncomingCallPoll(currentIncomingCallDelay(false));
            return;
        }

        incomingCallPollInFlight = true;
        try {
            refreshIncomingCallLeadership();
            const requestUrl = new URL(legacyPreviewIncomingCallsUrl(), window.location.origin);
            requestUrl.searchParams.set('since', String(currentIncomingCallVersion || 0));
            requestUrl.searchParams.set('_', String(Date.now()));
            const response = await fetch(
                requestUrl.toString(),
                {
                    cache: 'no-store',
                }
            );
            if (!response.ok) {
                throw new Error('incoming-calls');
            }
            const payload = normalizeIncomingCallPollPayload(await response.json());
            if (payload && payload.version) {
                currentIncomingCallVersion = Math.max(0, Number(payload.version || 0));
            }
            if (payload && payload.unchanged) {
                scheduleIncomingCallPoll(currentIncomingCallDelay(false));
                return;
            }
            const nextCall = payload && payload.call ? payload.call : null;
            setIncomingCall(nextCall);
            broadcastIncomingCallState(nextCall);
            scheduleIncomingCallPoll(currentIncomingCallDelay(false));
        } catch (error) {
            scheduleIncomingCallPoll(currentIncomingCallDelay(true));
        } finally {
            incomingCallPollInFlight = false;
        }
    }

    window.addEventListener('storage', function(event) {
        if (event.key === incomingStateKey && event.newValue) {
            try {
                const payload = normalizeIncomingCallStatePayload(JSON.parse(event.newValue));
                setIncomingCall(payload.call);
            } catch (error) {
            }
            return;
        }

        if (event.key === incomingVersionKey && event.newValue) {
            try {
                const payload = normalizeIncomingCallVersionPayload(JSON.parse(event.newValue));
                currentIncomingCallVersion = payload.version;
            } catch (error) {
            }
            return;
        }

        if (event.key === incomingLeaderKey && !hasIncomingCallLeadership() && !document.hidden) {
            scheduleIncomingCallPoll(1800);
        }
    });

    document.addEventListener('visibilitychange', function() {
        if (!document.hidden) {
            claimIncomingCallLeadership(true);
            scheduleIncomingCallPoll(300);
        }
    });

    window.addEventListener('focus', function() {
        claimIncomingCallLeadership(true);
        scheduleIncomingCallPoll(300);
    });

    window.addEventListener('online', function() {
        scheduleIncomingCallPoll(600);
    });

    window.addEventListener('beforeunload', function() {
        releaseIncomingCallLeadership();
        if (incomingCallPollTimer) {
            window.clearTimeout(incomingCallPollTimer);
            incomingCallPollTimer = null;
        }
    });

    const savedIncomingCallState = normalizeIncomingCallStatePayload(readLocalJson(incomingStateKey));
    setIncomingCall(savedIncomingCallState.call);

    scheduleIncomingCallPoll(400);
});
