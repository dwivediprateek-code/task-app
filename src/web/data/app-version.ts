/** AC-010.10: the version this page's files belong to, replaced by the build. */
export function appVersion(): string {
  return typeof __APP_VERSION__ === "string" ? __APP_VERSION__ : "dev";
}

let registration: Promise<ServiceWorkerRegistration | null> | null = null;

/**
 * AC-010.6 and AC-010.10: the worker lives at /sw.js with scope / (ADR 0010). It is only
 * registered in a built app, after the first screen shows, and always checked for a new version.
 */
export function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!import.meta.env.PROD) return Promise.resolve(null);
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) {
    return Promise.resolve(null);
  }
  if (!registration) {
    registration = navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .catch(() => null);
  }
  return registration;
}
