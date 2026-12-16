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
// The saved files are one fixed version, so a server's Vary header (Origin, say) must not hide
// them from a module script's request, which carries an Origin the install didn't (AC-010.6).
const matching: CacheQueryOptions = { ignoreVary: true };

scope.addEventListener("install", (event) => {
  // A worker that finishes installing waits until no tab has anything unsaved (AC-010.10).
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll(self.__APP_FILES__)));
});

scope.addEventListener("activate", (event) => {
  // Started while the activate event is still dispatching: some browsers only allow it then.
  const claiming = scope.clients.claim().catch(() => undefined);
  event.waitUntil(
    (async () => {
      const names = (await caches.keys()).filter((name) => name.startsWith(appCachePrefix));
      // Keep this version, always, and the newest other one, so a tab still on the old files
      // keeps working (AC-010.10).
      const others = names.filter((name) => name !== cacheName);
      const keep = new Set([cacheName, ...others.slice(-1)]);
      await Promise.all(names.filter((name) => !keep.has(name)).map((name) => caches.delete(name)));
      await claiming;
    })(),
  );
});

scope.addEventListener("message", (event) => {
  const data = (event as ExtendableMessageEvent).data as { type?: string } | null;
  // AC-010.10: only when every tab is clean, or after a person presses Reload.
  if (data?.type === "SKIP_WAITING") void scope.skipWaiting();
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
      // Always this version's own cache, never the older version's copy of the same address.
      const cache = await caches.open(cacheName);
      if (request.mode === "navigate") {
        const shell = await cache.match("/index.html", matching);
        if (shell) return shell;
        return fetch(request);
      }
      const cached = await cache.match(request, matching);
      if (cached) return cached;
      // A tab still running the version before asks for its own files, kept until it reloads.
      for (const name of await caches.keys()) {
        if (name === cacheName || !name.startsWith(appCachePrefix)) continue;
        const older = await (await caches.open(name)).match(request, matching);
        if (older) return older;
      }
      return fetch(request);
    })(),
  );
});
