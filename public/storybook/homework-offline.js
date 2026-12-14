const cachePrefix = `storybook-homework:${self.registration.scope}:`;
const cacheName = `${cachePrefix}v3`;
const files = [
  "homework.html",
  "homework.js",
  "homework.js?v=pwa",
  "paper-world.css?v=pop-up",
  "paper-world.js?v=pop-up",
  "papercraft-motion.js?v=visible",
  "paper-scenes.css?v=pop-up",
  "paper-scenes.js?v=pop-up",
  "art/paper-school.webp",
  "./worksheets/grade-1-storybook-math-01.pdf",
  "./worksheets/grade-1-korean-find-the-wrong-letter.pdf",
  "./worksheets/grade-1-korean-correction.pdf",
  "./worksheets/grade-1-korean-correction-02.pdf",
].map(path => new URL(path, self.location.href).href);

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll(files.map(url => new Request(url, { cache: "reload" })));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith(cachePrefix) && name !== cacheName)
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const { request } = event;
  if (request.method !== "GET" || !files.includes(request.url)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    return await cache.match(request) ?? fetch(request);
  })());
});
