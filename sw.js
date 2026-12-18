// Offline shell for the app.
//
// Network first, cache as a fallback: a new version on the server is picked up the
// next time the app opens, and the cached copy only serves when the network fails.
// Bump CACHE when the shell changes shape, so old copies are thrown away.
const CACHE = 'mesk-shell-v10';

const SHELL = [
    './',
    './index.html',
    './app.css',
    './manifest.webmanifest',
    './js/app.js',
    './js/config.js',
    './js/dom.js',
    './js/i18n.js',
    './js/image.js',
    './js/payments.js',
    './js/pdf.js',
    './js/pi.js',
    './js/progress.js',
    './js/review.js',
    './js/state.js',
    './js/tutor.js',
    './js/screens/ask.js',
    './js/screens/exercises.js',
    './js/screens/onboarding.js',
    './js/screens/legal.js',
    './js/screens/parent.js',
    './js/screens/placeholder.js',
    './js/screens/progress.js',
    './js/screens/review.js',
    './js/screens/settings.js',
    './js/screens/support.js',
    './i18n/ar-EG.js',
    './i18n/ar.js',
    './i18n/en.js',
    './i18n/fr.js',
    './i18n/es.js',
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches
            .open(CACHE)
            .then((cache) => cache.addAll(SHELL))
            .then(() => self.skipWaiting())
            .catch(() => self.skipWaiting()),
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches
            .keys()
            .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
            .then(() => self.clients.claim()),
    );
});

self.addEventListener('fetch', (event) => {
    const request = event.request;
    if (request.method !== 'GET') return;
    const url = new URL(request.url);
    if (url.origin !== self.location.origin) return;
    // The tutor API is never cached: an answer must be live or not at all.
    if (url.pathname.startsWith('/api/') || url.pathname.endsWith('/api/tutor')) return;
    event.respondWith(
        fetch(request)
            .then((response) => {
                if (response && response.ok && response.type === 'basic') {
                    const copy = response.clone();
                    caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
                }
                return response;
            })
            .catch(() => caches.match(request).then((cached) => cached || caches.match('./index.html'))),
    );
});
