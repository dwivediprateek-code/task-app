/// <reference lib="webworker" />

export {};

declare global {
  interface WorkerGlobalScope {
    /** The build replaces this with every file of this version (AC-010.10). */
    __APP_FILES__: string[];
    /** The one version these files belong to. */
    __APP_VERSION__: string;
  }
}

const scope = self as unknown as ServiceWorkerGlobalScope;
const version = self.__APP_VERSION__;
const cacheName = `taskapp-app-${version}`;
const appCachePrefix = "taskapp-app-";

scope.addEventListener("install", (event) => {
  // A worker that finishes installing waits until no tab has anything unsaved (AC-010.10).
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll(self.__APP_FILES__)));
});

scope.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = (await caches.keys()).filter((name) => name.startsWith(appCachePrefix));
      // Keep this version and the one before it, so a tab still on the old files keeps working.
      const keep = new Set(names.slice(-2));
      await Promise.all(names.filter((name) => !keep.has(name)).map((name) => caches.delete(name)));
      await scope.clients.claim();
    })(),
  );
});

scope.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  // ADR 0010: /api is never answered by the worker, and only GET is served from the saved files.
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;
  if (request.method !== "GET") return;

  event.respondWith(
    (async () => {
      if (request.mode === "navigate") {
        const shell = await caches.match("/index.html");
        if (shell) return shell;
        return fetch(request);
      }
      const cached = await caches.match(request);
      if (cached) return cached;
      return fetch(request);
    })(),
  );
});
