// Minimal service worker: registered so the app installs and can later grow
// offline or push support. No fetch handler or caching yet, so a deploy is
// always picked up on the next load.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
