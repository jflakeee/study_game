"use strict";

const scope = self.registration.scope;
const prefix = `storybook-pwa:${scope}:`;
const cacheName = `${prefix}v1`;
const offlinePage = new URL("offline.html", scope).href;
const homework = new URL("homework.html", scope).pathname;
const guardian = new URL("guardian/", scope).pathname;

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.add(new Request(offlinePage, { cache: "reload" }));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(prefix) && key !== cacheName).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const { request } = event;
  if (request.method !== "GET" || request.mode !== "navigate" || !request.url.startsWith(scope)) return;
  const path = new URL(request.url).pathname;
  if (path === homework || path.startsWith(guardian)) return;
  if (request.url === offlinePage) {
    event.respondWith((async () => {
      const cache = await caches.open(cacheName);
      return await cache.match(offlinePage) || fetch(request);
    })());
    return;
  }
  event.respondWith(fetch(request, { cache: "no-cache" }).catch(() => Response.redirect(offlinePage)));
});
