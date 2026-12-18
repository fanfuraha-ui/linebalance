// Service worker: the app shell is cached so the tablet opens with no network.
// Bump VERSION whenever app files change.
const VERSION = 'lbl-v1';
const SHELL = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'js/app.js', 'js/engine.js', 'js/seed.js', 'js/store.js', 'js/sync.js', 'js/scanner.js', 'js/codes.js',
  'js/i18n.js', 'js/config.js', 'js/report-image.js', 'vendor/qrcode.js', 'vendor/jsQR.js',
  'icons/icon-192.png', 'icons/favicon-32.png',
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// App files: cache first. Supabase calls are never cached (they go straight to the network).
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request)));
});
