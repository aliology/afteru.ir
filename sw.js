self.addEventListener('install', function(event) {
    event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', function(event) {
    event.waitUntil(self.clients.claim());
});

// Bump version when caching strategy changes so stale entries are evicted.
const STATIC_CACHE = 'afteru-static-v3';

function isCacheableStaticRequest(url) {
    if (url.origin === self.location.origin) {
        if (url.pathname === '/api' || url.pathname === '/api.php' || url.pathname.startsWith('/api/')) {
            return false;
        }

        // styles.css is intentionally never cached — the app always fetches it
        // fresh so non-tech users automatically see UI updates without clearing cache.
        if (url.pathname === '/assets/styles.css') {
            return false;
        }

        return url.pathname.startsWith('/assets/') || url.pathname === '/icon.png';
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
