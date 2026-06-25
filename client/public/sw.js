/**
 * Tebrazi Service Worker
 * Network-first for pages AND JS/CSS bundles to prevent stale deploy errors.
 * Cache-first only for truly immutable assets (images, fonts).
 */
const CACHE_NAME = 'tebrazi-v3';

// Install: skip waiting immediately to activate new SW
self.addEventListener('install', (event) => {
    self.skipWaiting();
});

// Activate: clean ALL old caches
self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keys) =>
            Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
        )
    );
    self.clients.claim();
});

// Fetch handler
self.addEventListener('fetch', (event) => {
    const url = new URL(event.request.url);

    // API calls: always network (don't intercept)
    if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/uploads/')) {
        return;
    }

    // Navigation requests (page loads): NETWORK-FIRST
    if (event.request.mode === 'navigate') {
        event.respondWith(
            fetch(event.request)
                .then((response) => {
                    const clone = response.clone();
                    caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
                    return response;
                })
                .catch(() => caches.match('/index.html'))
        );
        return;
    }

    // JS and CSS bundles: NETWORK-FIRST (prevents stale chunk errors after deploy)
    if (event.request.method === 'GET' && (url.pathname.endsWith('.js') || url.pathname.endsWith('.css'))) {
        event.respondWith(
            fetch(event.request)
                .then((response) => {
                    if (response.ok) {
                        const clone = response.clone();
                        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
                    }
                    return response;
                })
                .catch(() => caches.match(event.request).then((cached) => cached || new Response('', { status: 503 })))
        );
        return;
    }

    // Other static assets (images, fonts, etc.): cache-first
    if (event.request.method === 'GET') {
        event.respondWith(
            caches.match(event.request).then((cached) => {
                return cached || fetch(event.request).then((response) => {
                    if (response.ok) {
                        const clone = response.clone();
                        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
                    }
                    return response;
                });
            }).catch(() => {})
        );
    }
});
