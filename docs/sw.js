// Keeps the web viewer usable offline. The network always wins when it answers,
// so a new version shows up at once. Documents never pass through here.
const CACHE = 'markdown-viewer-v1';
const CORE = [
  './', './ko/', './style.css', './theme-init.js', './note-model.js', './i18n.js', './example.js', './markdown-engine.js', './app.js',
  './icon.svg', './manifest.webmanifest',
  './vendor/markdown-it.min.js', './vendor/purify.min.js', './vendor/highlight.min.js',
  './vendor/powershell.min.js', './vendor/dockerfile.min.js',
  './vendor/katex/katex.min.js', './vendor/katex/katex.min.css',
  './fonts/noto-serif-kr-latin-400.woff2', './fonts/noto-serif-kr-latin-700.woff2'
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  // Other pages on this origin have their own caches. Only old viewer caches go.
  event.waitUntil(caches.keys()
    .then((names) => Promise.all(names
      .filter((name) => name.startsWith('markdown-viewer-') && name !== CACHE)
      .map((name) => caches.delete(name))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const response = await fetch(request);
      if (response.ok && response.status === 200) event.waitUntil(cache.put(request.url.split(/[?#]/)[0], response.clone()));
      return response;
    } catch (error) {
      const saved = await cache.match(request, { ignoreSearch: true });
      if (saved) return saved;
      throw error;
    }
  })());
});
