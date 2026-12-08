// Service worker básico para habilitar instalação (PWA) no Google Chrome
self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(clients.claim());
});

self.addEventListener('fetch', (event) => {
  // Pass-through padrão para satisfazer os critérios do PWA sem criar cache que possa travar código novo
  event.respondWith(fetch(event.request));
});