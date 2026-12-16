import { useSyncExternalStore } from "react";
import { taskChanges } from "./changes.ts";
import { placeChanges } from "./places.ts";
import { projectChanges } from "./project-changes.ts";
import { resetChanges } from "./reset-changes.ts";
import { onServerVersion } from "./server-version.ts";
import { sorting } from "./sorting.ts";
import { stepDrafts } from "./step-drafts.ts";
import { ticking } from "./ticking.ts";
import { unsaved } from "./unsaved.ts";

/** AC-010.10: the version this page's files belong to, replaced by the build. */
export function appVersion(): string {
  return typeof __APP_VERSION__ === "string" ? __APP_VERSION__ : "dev";
}

declare global {
  interface Window {
    __APP_VERSION__?: string;
  }
}
if (typeof window !== "undefined") window.__APP_VERSION__ = appVersion();

export type AppUpdateState = { ready: boolean };
let updateState: AppUpdateState = { ready: false };
const updateListeners = new Set<() => void>();

function setUpdateReady(ready: boolean): void {
  if (updateState.ready === ready) return;
  updateState = { ready };
  for (const listener of updateListeners) listener();
}

/** "A new version is ready" with Reload when a tab has unsaved changes (AC-010.10). */
export function useAppUpdate(): AppUpdateState {
  return useSyncExternalStore(
    (listener) => {
      updateListeners.add(listener);
      return () => updateListeners.delete(listener);
    },
    () => updateState,
    () => updateState,
  );
}

/**
 * AC-010.10: every field a person has touched, with its value when they first reached it. A
 * field whose value now differs, and is still on the screen, is a form with changes.
 */
const touchedFields = new Map<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, string>();

function fieldValue(field: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement): string {
  if (field instanceof HTMLInputElement && (field.type === "checkbox" || field.type === "radio")) {
    return String(field.checked);
  }
  return field.value;
}

function hasChangedFields(): boolean {
  for (const [field, first] of touchedFields) {
    if (!field.isConnected) {
      touchedFields.delete(field);
      continue;
    }
    if (fieldValue(field) !== first) return true;
  }
  return false;
}

if (typeof document !== "undefined") {
  document.addEventListener(
    "focusin",
    (event) => {
      const field = event.target;
      if (
        (field instanceof HTMLInputElement ||
          field instanceof HTMLTextAreaElement ||
          field instanceof HTMLSelectElement) &&
        !touchedFields.has(field)
      ) {
        touchedFields.set(field, fieldValue(field));
      }
    },
    true,
  );
}

/** A tab a person has used since it loaded is never reloaded under them; see `handleWaiting`. */
let usedSinceLoad = false;
if (typeof window !== "undefined") {
  const used = () => {
    usedSinceLoad = true;
  };
  window.addEventListener("pointerdown", used, { capture: true, once: true });
  window.addEventListener("keydown", used, { capture: true, once: true });
}

/** AC-010.10: a tab is unsaved if it holds typed words or unsaved work anywhere. */
export function tabHasUnsavedWork(): boolean {
  if (typeof document === "undefined") return false;
  if (document.querySelector("dialog[open]") !== null) return true;
  const queue = unsaved.getSnapshot();
  if (queue.draft !== "" || queue.heldInMemory) return true;
  if (hasChangedFields()) return true;
  const sort = sorting.getSnapshot();
  if (sort.hasChanges || sort.canUndo) return true;
  if (ticking.getSnapshot().tasks.length > 0) return true;
  if (taskChanges.hasChanges() || projectChanges.hasChanges()) return true;
  if (placeChanges.hasChanges() || resetChanges.hasChanges()) return true;
  if (stepDrafts.hasChanges()) return true;
  return false;
}

let registration: Promise<ServiceWorkerRegistration | null> | null = null;
let registered: ServiceWorkerRegistration | null = null;
let channel: BroadcastChannel | null = null;
const tabId =
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Math.random()}`;
let checking = false;
let reloadWhenControlled = false;
let hadController = false;
let requestedVersion: string | null = null;
let lastSeenVersion: string | null = null;
const waiters = new Map<string, (unsaved: boolean) => void>();

type TabMessage =
  | { type: "ask"; from: string; id: string }
  | { type: "state"; from: string; to: string; id: string; unsaved: boolean };

function channelNow(): BroadcastChannel | null {
  if (channel) return channel;
  if (typeof BroadcastChannel === "undefined") return null;
  channel = new BroadcastChannel("taskapp-tabs");
  channel.addEventListener("message", (event: MessageEvent) => {
    const message = event.data as TabMessage | null;
    if (!message) return;
    if (message.type === "ask") {
      channel?.postMessage({
        type: "state",
        from: tabId,
        to: message.from,
        id: message.id,
        unsaved: tabHasUnsavedWork(),
      } satisfies TabMessage);
      return;
    }
    if (message.type === "state" && message.to === tabId) {
      waiters.get(message.id)?.(message.unsaved);
    }
  });
  return channel;
}

/**
 * AC-010.10: asks every other tab whether it holds unsaved work, and listens for 300 ms. Any one
 * saying yes stops the switch; a tab too busy to answer in time doesn't.
 */
function askOtherTabs(): Promise<boolean> {
  const bus = channelNow();
  if (!bus) return Promise.resolve(false);
  const id = `${tabId}-${Date.now()}-${Math.random()}`;
  return new Promise<boolean>((resolve) => {
    const done = (unsaved: boolean) => {
      waiters.delete(id);
      clearTimeout(timer);
      resolve(unsaved);
    };
    waiters.set(id, (unsaved) => {
      if (unsaved) done(true);
    });
    const timer = setTimeout(() => done(false), 300);
    bus.postMessage({ type: "ask", from: tabId, id } satisfies TabMessage);
  });
}

function requestSwitch(): void {
  const worker = registered?.waiting;
  if (!worker) return;
  reloadWhenControlled = true;
  worker.postMessage({ type: "SKIP_WAITING" });
}

/**
 * AC-010.10: switches only when the tab loads, or comes back to the front. A worker that
 * finishes installing while someone is using a clean tab waits for that, rather than reloading
 * the screen they're reading.
 */
async function handleWaiting(when: "start" | "front" | "installed"): Promise<void> {
  if (checking) return;
  if (!registered?.waiting) return;
  if (document.visibilityState === "hidden") return;
  checking = true;
  try {
    if (tabHasUnsavedWork()) {
      setUpdateReady(true);
      return;
    }
    if (when === "installed" && usedSinceLoad) return;
    const otherUnsaved = await askOtherTabs();
    if (registered?.waiting && !otherUnsaved && !tabHasUnsavedWork()) {
      setUpdateReady(false);
      requestSwitch();
    } else if (registered?.waiting) {
      setUpdateReady(true);
    }
  } finally {
    checking = false;
  }
}

/** AC-010.10: told by the update line's Reload button. */
export function reloadForUpdate(): void {
  reloadWhenControlled = true;
  const worker = registered?.waiting;
  if (worker) worker.postMessage({ type: "SKIP_WAITING" });
  else if (typeof window !== "undefined") window.location.reload();
}

function inspect(reg: ServiceWorkerRegistration): void {
  registered = reg;
  hadController = typeof navigator !== "undefined" && navigator.serviceWorker.controller !== null;
  reg.addEventListener("updatefound", () => {
    const worker = reg.installing;
    if (!worker) return;
    worker.addEventListener("statechange", () => {
      // Only a tab already run by an earlier version has an update. On a first visit WebKit can
      // report the first worker as the controller before its "installed" event arrives, which
      // would otherwise look like an update and ask a person signing up to reload.
      if (worker.state === "installed" && hadController && navigator.serviceWorker.controller) {
        // The registration's `waiting` slot is filled just after this event in some browsers.
        const notice = (tries: number): void => {
          if (reg.waiting) {
            void handleWaiting("installed");
            return;
          }
          if (tries < 40) setTimeout(() => notice(tries + 1), 25);
        };
        notice(0);
      }
    });
  });
  if (reg.waiting && navigator.serviceWorker.controller) void handleWaiting("start");
}

function requestUpdate(version: string): void {
  if (!registration) return;
  void registration.then((reg) => {
    if (!reg) return;
    // A check lost to a dropped connection is asked again on the next answer.
    void reg.update().catch(() => {
      if (requestedVersion === version) requestedVersion = null;
    });
  });
}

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
    if (typeof window !== "undefined") {
      channelNow();
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (!hadController) {
          hadController = true;
          return;
        }
        if (reloadWhenControlled || !tabHasUnsavedWork()) {
          window.location.reload();
          return;
        }
        // AC-010.10: another tab switched while this one has unsaved work. It keeps its old
        // files from the worker's previous cache, and says a new version is ready.
        setUpdateReady(true);
      });
      const onFront = () => {
        if (document.visibilityState === "visible") void handleWaiting("front");
      };
      document.addEventListener("visibilitychange", onFront);
      window.addEventListener("focus", onFront);
      window.addEventListener("pageshow", onFront);
    }
    registration = navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .then((reg) => {
        inspect(reg);
        if (lastSeenVersion !== null && lastSeenVersion !== appVersion()) {
          void reg.update().catch(() => undefined);
        }
        return reg;
      })
      .catch(() => null);
  }
  return registration;
}

onServerVersion((version) => {
  lastSeenVersion = version;
  if (version === appVersion()) return;
  if (requestedVersion === version) return;
  requestedVersion = version;
  requestUpdate(version);
});
