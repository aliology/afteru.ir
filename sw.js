// Bump version when caching strategy changes so stale entries are evicted.
const BUILD_VERSION = 'v7';
const STATIC_CACHE = 'afteru-static-' + BUILD_VERSION;
const STATIC_CACHE_PREFIX = 'afteru-static-';
// The Node server replaces this empty build-time list with the exact hashed
// Vite assets from frontend/dist/manifest.json before serving this file.
const BUILD_ASSET_URLS = [];
const PRECACHE_URLS = [
    '/',
    '/home',
    '/settings',
    '/manifest.webmanifest',
    '/icon.png',
    '/icon-192.png',
    '/icon-512.png',
    '/apple-touch-icon.png',
    '/legacy-assets/crypto.js',
    ...BUILD_ASSET_URLS,
];

self.addEventListener('install', function(event) {
    event.waitUntil((async function() {
        const cache = await caches.open(STATIC_CACHE);
        await cache.addAll(PRECACHE_URLS.map(function(path) {
            return new Request(path, {
                cache: 'reload',
                credentials: 'same-origin',
            });
        }));
        await self.skipWaiting();
    })().catch(function() {
        return self.skipWaiting();
    }));
});

self.addEventListener('activate', function(event) {
    event.waitUntil((async function() {
        const keys = await caches.keys();
        await Promise.all(keys.map(function(key) {
            if (key.indexOf(STATIC_CACHE_PREFIX) === 0 && key !== STATIC_CACHE) {
                return caches.delete(key);
            }
            return Promise.resolve(false);
        }));
        await self.clients.claim();
    })());
});

function isCacheableStaticRequest(url) {
    if (url.origin === self.location.origin) {
        if (url.pathname === '/api' || url.pathname === '/api.php' || url.pathname.startsWith('/api/')) {
            return false;
        }

        if (url.pathname === '/sw.js') {
            return false;
        }

        if (
            url.pathname === '/manifest.webmanifest'
            || url.pathname === '/icon.png'
            || url.pathname === '/icon-192.png'
            || url.pathname === '/icon-512.png'
            || url.pathname === '/apple-touch-icon.png'
            || url.pathname === '/font_file.php'
        ) {
            return true;
        }

        return url.pathname.startsWith('/assets/');
    }

    if (url.hostname === 'fonts.googleapis.com' && url.pathname === '/css2') {
        return true;
    }

    if (url.hostname === 'fonts.gstatic.com') {
        return true;
    }

    return url.hostname === 'cdn.jsdelivr.net'
        && url.pathname === '/npm/particles.js@2.0.0/particles.min.js';
}

self.addEventListener('fetch', function(event) {
    const request = event.request;
    if (!request || request.method !== 'GET') {
        return;
    }

    const url = new URL(request.url);
    if (request.mode === 'navigate' && url.origin === self.location.origin) {
        event.respondWith((async function() {
            try {
                return await fetch(request);
            } catch (error) {
                const cache = await caches.open(STATIC_CACHE);
                return await cache.match('/') || Response.error();
            }
        })());
        return;
    }

    if (!isCacheableStaticRequest(url)) {
        return;
    }

    event.respondWith((async function() {
        const cache = await caches.open(STATIC_CACHE);
        const cachedResponse = await cache.match(request);
        if (cachedResponse) {
            event.waitUntil((async function() {
                try {
                    const refreshedResponse = await fetch(request);
                    if (refreshedResponse && (refreshedResponse.ok || refreshedResponse.type === 'opaque')) {
                        await cache.put(request, refreshedResponse.clone());
                    }
                } catch (error) {
                }
            })());
            return cachedResponse;
        }

        const networkResponse = await fetch(request);
        if (networkResponse && (networkResponse.ok || networkResponse.type === 'opaque')) {
            event.waitUntil(cache.put(request, networkResponse.clone()).catch(function() {
            }));
        }
        return networkResponse;
    })());
});

// ── Background notification polling ──
// Runs while the page is hidden/minimized so notifications still arrive
// even after Android suspends the page's JavaScript thread.
let _bgPoll = { running: false, config: null, snapshot: {}, version: 0 };

function _readString(value) {
    return typeof value === 'string' ? value : '';
}

function _readNumber(value) {
    const number = Number(value);
    return Number.isFinite(number) ? Math.max(0, number) : 0;
}

function _normalizePushEvent(value) {
    if (!value || typeof value !== 'object') {
        return null;
    }

    const type = _readString(value.type).trim().toLowerCase() === 'call' ? 'call' : 'message';
    return {
        body: _readString(value.body),
        id: _readString(value.id),
        tag: _readString(value.tag),
        title: _readString(value.title),
        type: type,
        url: _readString(value.url),
    };
}

function _normalizePushEvents(payload) {
    const rawEvents = payload && Array.isArray(payload.events) ? payload.events : [];
    return rawEvents.map(_normalizePushEvent).filter(function(event) {
        return !!event && event.title.trim() !== '';
    });
}

function _normalizeThreadAttentionItem(value) {
    if (!value || typeof value !== 'object') {
        return null;
    }

    return {
        hasUnseenReaction: !!(value.hasUnseenReaction || value.has_unseen_reaction),
        latestReactionAt: _readNumber(value.latestReactionAt || value.latest_reaction_at),
        latestUnreadAt: _readNumber(value.latestUnreadAt || value.latest_unread_at),
        notificationPreview: _readString(value.notificationPreview || value.notification_preview || 'پیام جدید'),
        notificationSenderLabel: _readString(value.notificationSenderLabel || value.notification_sender_label),
        threadId: _readString(value.threadId || value.thread_id),
        threadType: _readString(value.threadType || value.type),
        unread: _readNumber(value.unread),
        url: _readString(value.url || '/'),
        label: _readString(value.label),
    };
}

function _normalizeThreadAttentionSnapshot(snapshot) {
    if (!snapshot || typeof snapshot !== 'object') {
        return {};
    }

    return Object.keys(snapshot).reduce(function(nextSnapshot, key) {
        const item = _normalizeThreadAttentionItem(snapshot[key]);
        if (item && item.threadId !== '') {
            nextSnapshot[item.threadId] = item;
        }
        return nextSnapshot;
    }, {});
}

function _legacyServiceWorkerPollConfig(apiUrl) {
    const normalizedApiUrl = _readString(apiUrl).trim();
    if (normalizedApiUrl === '') {
        return {
            messageNotificationsUrl: '',
            pushAckUrl: '',
            pushPollUrl: '',
        };
    }

    const baseUrl = new URL(normalizedApiUrl, self.location.origin);
    const messageNotificationsUrl = new URL(baseUrl.toString());
    messageNotificationsUrl.searchParams.set('action', 'message_notifications');

    const pushPollUrl = new URL(baseUrl.toString());
    pushPollUrl.searchParams.set('action', 'push_poll');

    return {
        messageNotificationsUrl: messageNotificationsUrl.toString(),
        pushAckUrl: baseUrl.toString(),
        pushPollUrl: pushPollUrl.toString(),
    };
}

function _normalizeRecentThreads(payload) {
    const rawThreads = payload && Array.isArray(payload.threads) ? payload.threads : [];
    return rawThreads.map(_normalizeThreadAttentionItem).filter(function(thread) {
        return !!thread && thread.threadId !== '';
    });
}

async function _currentPushEndpointHash() {
    if (!self.registration || !self.registration.pushManager) {
        return '';
    }

    const subscription = await self.registration.pushManager.getSubscription();
    if (!subscription || !subscription.endpoint) {
        return '';
    }

    const data = new TextEncoder().encode(String(subscription.endpoint));
    const digest = await crypto.subtle.digest('SHA-256', data);
    const bytes = new Uint8Array(digest);
    let hex = '';
    for (let index = 0; index < bytes.length; index += 1) {
        hex += bytes[index].toString(16).padStart(2, '0');
    }
    return hex;
}

async function _showQueuedPushEvents() {
    const endpointHash = await _currentPushEndpointHash();
    if (!endpointHash) {
        return;
    }

    const pollUrl = new URL((_bgPoll.config && _bgPoll.config.pushPollUrl) || '/api?action=push_poll', self.location.origin);
    pollUrl.searchParams.set('endpoint_hash', endpointHash);
    pollUrl.searchParams.set('_', String(Date.now()));

    const response = await fetch(pollUrl.toString(), {
        cache: 'no-store',
    });
    if (!response.ok) {
        return;
    }

    const payload = await response.json();
    const events = _normalizePushEvents(payload);
    for (const item of events) {
        if (await _shouldSuppressVisibleThreadNotification(item.url || '/')) {
            continue;
        }

        await self.registration.showNotification(item.title || 'اعلان جدید', _pushNotificationOptions(item));
    }
}

async function _ackDeliveredPushEvents(eventIds) {
    const endpointHash = await _currentPushEndpointHash();
    if (!endpointHash || !Array.isArray(eventIds) || eventIds.length === 0) {
        return;
    }

    const body = new URLSearchParams();
    body.set('action', 'push_ack');
    body.set('endpoint_hash', endpointHash);
    body.set('event_ids', JSON.stringify(eventIds));

    await fetch((_bgPoll.config && _bgPoll.config.pushAckUrl) || '/api', {
        method: 'POST',
        body: body,
        cache: 'no-store',
    });
}

async function _showPayloadPushEvents(payload) {
    const events = _normalizePushEvents(payload);
    const deliveredIds = [];

    for (const item of events) {
        const eventId = item.id.trim();
        if (eventId !== '') {
            deliveredIds.push(eventId);
        }

        if (await _shouldSuppressVisibleThreadNotification(item.url || '/')) {
            continue;
        }

        await self.registration.showNotification(item.title || 'اعلان جدید', _pushNotificationOptions(item));
    }

    if (deliveredIds.length > 0) {
        await _ackDeliveredPushEvents(deliveredIds);
    }
}

function _pushNotificationOptions(item) {
    const type = String(item && item.type ? item.type : 'message').trim().toLowerCase();
    const eventId = String(item && item.id ? item.id : '').trim();
    const baseTag = String(item && item.tag ? item.tag : '').trim();
    const notificationTag = type === 'call'
        ? (baseTag || eventId || 'afteru-call')
        : (baseTag || eventId || 'afteru');

    return {
        body: String(item && item.body ? item.body : ''),
        icon: '/icon-192.png',
        badge: '/icon-192.png',
        tag: notificationTag,
        renotify: type === 'call',
        data: {
            url: String(item && item.url ? item.url : '/'),
            event_id: eventId,
            event_type: type,
        },
    };
}

async function _parsePushPayload(pushData) {
    if (!pushData) {
        return null;
    }

    try {
        const rawText = await pushData.text();
        const text = String(rawText || '').replace(/^\uFEFF/, '').trim();
        if (!text) {
            return null;
        }

        const payload = JSON.parse(text);
        if (payload && payload.type === 'afteru-push' && Array.isArray(payload.events) && payload.events.length > 0) {
            return payload;
        }
    } catch (error) {
    }

    return null;
}

async function _shouldSuppressVisibleThreadNotification(targetUrl) {
    const absoluteTargetUrl = new URL(String(targetUrl || '/'), self.location.origin).href;
    const clientList = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
    });

    for (const client of clientList) {
        if (!client) {
            continue;
        }

        if (String(client.visibilityState || '') !== 'visible' || !client.focused) {
            continue;
        }

        if (String(client.url || '') === absoluteTargetUrl) {
            return true;
        }
    }

    return false;
}

self.addEventListener('push', function(event) {
    event.waitUntil((async function() {
        const payload = await _parsePushPayload(event.data);
        if (payload) {
            await _showPayloadPushEvents(payload);
            return;
        }

        await _showQueuedPushEvents();
    })().catch(function() {}));
});

self.addEventListener('message', function(event) {
    const d = event && event.data;
    if (!d) return;
    if (d.type === 'afteru-skip-waiting') {
        event.waitUntil(self.skipWaiting());
    } else if (d.type === 'notification-poll-start') {
        const pollConfig = d.pollConfig && typeof d.pollConfig === 'object'
            ? d.pollConfig
            : _legacyServiceWorkerPollConfig(d.apiUrl);
        _bgPoll.config = {
            messageNotificationsUrl: String(pollConfig.messageNotificationsUrl || ''),
            pushAckUrl: String(pollConfig.pushAckUrl || ''),
            pushPollUrl: String(pollConfig.pushPollUrl || ''),
        };
        _bgPoll.snapshot = _normalizeThreadAttentionSnapshot(d.snapshot);
        _bgPoll.version = Math.max(0, Number(d.version || 0));
        if (!_bgPoll.running) {
            // event.waitUntil keeps the SW alive for the duration of the promise
            event.waitUntil(_bgPollLoop());
        }
    } else if (d.type === 'notification-poll-stop') {
        _bgPoll.running = false;
    }
});

async function _bgPollLoop() {
    _bgPoll.running = true;
    while (_bgPoll.running && _bgPoll.config && _bgPoll.config.messageNotificationsUrl) {
        await _bgPollOnce().catch(function() {});
        if (!_bgPoll.running) break;
        await new Promise(function(r) { setTimeout(r, 30000); });
    }
    _bgPoll.running = false;
}

async function _bgPollOnce() {
    const messageNotificationsUrl = _bgPoll.config && _bgPoll.config.messageNotificationsUrl;
    if (!messageNotificationsUrl) return;

    const pollUrl = new URL(messageNotificationsUrl, self.location.origin);
    pollUrl.searchParams.set('since', String(_bgPoll.version || 0));
    pollUrl.searchParams.set('_', String(Date.now()));

    const res = await fetch(pollUrl.toString(), {
        cache: 'no-store',
        credentials: 'include',
    });
    if (!res.ok) return;

    const data = await res.json();
    if (data && data.version) {
        _bgPoll.version = Math.max(0, Number(data.version || 0));
    }
    if (data && data.unchanged) {
        return;
    }

    const threads = _normalizeRecentThreads(data);
    const next = {};

    threads.forEach(function(thread) {
        next[String(thread.threadId)] = thread;
    });

    const prev = _bgPoll.snapshot;
    _bgPoll.snapshot = next;

    // Show a system notification for each newly-arrived unread thread.
    // The OS delivers its own notification sound and vibration — no Web Audio needed here.
    Object.keys(next).forEach(function(id) {
        const n = next[id];
        const p = prev[id] || {};
        const prevTime = Math.max(0, Number(p.latestUnreadAt || 0));
        if (n.unread <= 0 || n.latestUnreadAt <= prevTime) return;

        const sender = n.notificationSenderLabel.trim();
        const preview = (n.notificationPreview || 'پیام جدید').trim();
        const title = n.threadType === 'group'
            ? 'پیام جدید در ' + (n.label || 'گروه')
            : (sender ? 'پیام جدید از ' + sender : 'پیام جدید');
        const body = (n.threadType === 'group' && sender) ? sender + ': ' + preview : preview;

        _shouldSuppressVisibleThreadNotification(n.url).then(function(shouldSuppress) {
            if (shouldSuppress) {
                return;
            }

            self.registration.showNotification(title, {
            body: body,
            icon: '/icon.png',
            tag: id,
            data: { url: n.url },
        });
        }).catch(function() {});
    });
}

self.addEventListener('notificationclick', function(event) {
    event.notification.close();

    const data = event.notification && event.notification.data ? event.notification.data : {};
    const targetUrl = new URL(String(data.url || '/'), self.location.origin).href;
    const targetOrigin = new URL(targetUrl).origin;

    event.waitUntil((async function() {
        const clientList = await self.clients.matchAll({
            type: 'window',
            includeUncontrolled: true,
        });

        for (const client of clientList) {
            if (!client || typeof client.focus !== 'function') {
                continue;
            }

            try {
                if (client.url === targetUrl) {
                    await client.focus();
                    return;
                }
            } catch (error) {
            }
        }

        for (const client of clientList) {
            if (!client || typeof client.focus !== 'function') {
                continue;
            }

            try {
                const clientUrl = new URL(client.url);
                if (clientUrl.origin !== targetOrigin) {
                    continue;
                }
                if (typeof client.navigate === 'function' && client.url !== targetUrl) {
                    await client.navigate(targetUrl);
                }
                await client.focus();
                if (typeof client.postMessage === 'function') {
                    client.postMessage({
                        type: 'site-notification-navigate',
                        url: targetUrl,
                    });
                }
                return;
            } catch (error) {
            }
        }

        if (self.clients.openWindow) {
            await self.clients.openWindow(targetUrl);
        }
    })());
});
