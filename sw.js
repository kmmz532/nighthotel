// Night Hotel の同一オリジン資産は毎回サーバーで再検証し、更新の取りこぼしを防ぐ。
// no-cache はキャッシュを無条件に捨てず、ETag / Last-Modified による 304 を利用する。
const BUILD_VERSION = '2a0652bc7440f8a6e01ac505c6e556ff957a90af';
self.addEventListener('install', (event) => {
  console.info('Night Hotel Service Worker:', BUILD_VERSION);
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(fetch(new Request(request, { cache: 'no-cache' })));
});
