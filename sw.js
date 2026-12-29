/* FitLab service worker.
   Keeps the app shell on the device so the app opens offline and qualifies for
   the real install prompt. Everything the app needs is inside index.html, so the
   shell list is short. Bump CACHE when index.html changes. */

const CACHE = 'fitlab-shell-v3';

const SHELL = [
    './',
    './index.html',
    './manifest.json',
    './icon-192.png',
    './icon-512.png',
    './icon-512-maskable.png',
    './apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        (async () => {
            const cache = await caches.open(CACHE);
            // One bad entry must not fail the whole install.
            await Promise.all(
                SHELL.map((url) => cache.add(new Request(url, { cache: 'reload' })).catch(() => {}))
            );
            await self.skipWaiting();
        })()
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        (async () => {
            const keys = await caches.keys();
            await Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)));
            await self.clients.claim();
        })()
    );
});

self.addEventListener('fetch', (event) => {
    const request = event.request;
    if (request.method !== 'GET') return;

    const url = new URL(request.url);
    if (url.origin !== self.location.origin) return;

    // Pages: network first, so a new upload shows up, with the cached shell as
    // the offline fallback.
    if (request.mode === 'navigate') {
        event.respondWith(
            (async () => {
                try {
                    const fresh = await fetch(request);
                    const cache = await caches.open(CACHE);
                    cache.put('./index.html', fresh.clone()).catch(() => {});
                    return fresh;
                } catch (error) {
                    const cache = await caches.open(CACHE);
                    const cached = (await cache.match('./index.html')) || (await cache.match('./'));
                    if (cached) return cached;
                    throw error;
                }
            })()
        );
        return;
    }

    // Icons and manifest: cache first, then network.
    event.respondWith(
        (async () => {
            const cache = await caches.open(CACHE);
            const cached = await cache.match(request);
            if (cached) return cached;
            const fresh = await fetch(request);
            if (fresh && fresh.ok) cache.put(request, fresh.clone()).catch(() => {});
            return fresh;
        })()
    );
});
