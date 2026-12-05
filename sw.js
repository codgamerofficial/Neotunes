// Legacy root stub neutralized — NeoTunes is 100% open-source & ad-free.
// Production offline & background PWA service worker lives at /public/sw.js.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
