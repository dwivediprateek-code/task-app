import { connection } from "./connection.ts";
import { deviceStore } from "./device-store.ts";
import { queryClient } from "./query-client.ts";
import { pageAccountNow } from "./session.ts";
import { catchThought, type ThoughtItem } from "./tasks.ts";
import {
  type ChangesChannel,
  createUnsavedThoughts,
  listenForWakeups,
  type SendLock,
  type WakeupSources,
} from "./unsaved-thoughts.ts";

function listKey(accountId: string) {
  return ["tasks", "unsorted", accountId] as const;
}

const sendLock: SendLock = async (run) => {
  if (typeof navigator !== "undefined" && "locks" in navigator) {
    return await navigator.locks.request("taskapp-send", run);
  }
  return await run();
};

const broadcast =
  typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("taskapp-thoughts");
const channel: ChangesChannel = {
  post: (kind) => broadcast?.postMessage(kind),
  listen: (listener) => {
    if (!broadcast) return () => undefined;
    const onMessage = (event: MessageEvent) => {
      const kind = event.data === "saved" ? "saved" : "changed";
      listener(kind);
      // AC-010.2: when any tab sends a thought, the other tabs' Unsorted list follows the change.
      if (kind === "saved") {
        const accountId = pageAccountNow()?.id;
        if (accountId) {
          void queryClient.invalidateQueries({ queryKey: ["tasks", "unsorted", accountId] });
        }
      }
    };
    broadcast.addEventListener("message", onMessage);
    return () => broadcast.removeEventListener("message", onMessage);
  },
};

/**
 * The one queue for this tab. A save adds the thought to the list the moment the server has it,
 * and cancels a list request that started before, so it can't show the thought twice.
 */
export const unsaved = createUnsavedThoughts({
  now: () => new Date(),
  store: deviceStore,
  lock: sendLock,
  channel,
  isPersistent: () => deviceStore.isPersistent(),
  async send(thought) {
    // AC-010.5: once the server has said this browser is signed out, or on another account, a
    // send could only be refused. Stop here rather than wait for the screen to pause the queue.
    const session = queryClient.getQueryData<{ id: string } | null>(["session"]);
    const page = pageAccountNow();
    if (session === null) return "signed-out";
    if (session && page && session.id !== page.id) return "other-account";
    const answer = await catchThought(thought);
    if (answer.ok) return "saved";
    if (answer.status === 0 || answer.code === "unreachable") return "unreachable";
    if (answer.status === 401 && answer.code === "signed_out") return "signed-out";
    if (answer.status === 409 && answer.code === "other_account") return "other-account";
    return "refused";
  },
  onSaved(thought) {
    const accountId = pageAccountNow()?.id;
    if (!accountId) return;
    const key = listKey(accountId);
    const loaded = queryClient.getQueryData<ThoughtItem[]>(key);
    void queryClient.cancelQueries({ queryKey: key });
    if (!loaded) {
      // Nothing is loaded yet, so ask again now that the server has it.
      void queryClient.invalidateQueries({ queryKey: key });
      return;
    }
    queryClient.setQueryData<ThoughtItem[]>(key, (list) => {
      if (!list) return list;
      const item: ThoughtItem = {
        id: thought.id,
        words: thought.words,
        hasNote: thought.note !== "",
      };
      return [item, ...list.filter((queued) => queued.id !== item.id)];
    });
  },
});

function connectionSource(listener: () => void): () => void {
  let wasOnline = connection.getSnapshot().online;
  return connection.subscribe(() => {
    const online = connection.getSnapshot().online;
    if (!wasOnline && online) listener();
    wasOnline = online;
  });
}

function frontSource(listener: () => void): () => void {
  const onVisible = () => {
    if (document.visibilityState === "visible") listener();
  };
  document.addEventListener("visibilitychange", onVisible);
  window.addEventListener("pageshow", listener);
  return () => {
    document.removeEventListener("visibilitychange", onVisible);
    window.removeEventListener("pageshow", listener);
  };
}

function browserOnlineSource(listener: () => void): () => void {
  window.addEventListener("online", listener);
  return () => window.removeEventListener("online", listener);
}

if (typeof window !== "undefined" && typeof document !== "undefined") {
  const sources: WakeupSources = {
    whenConnected: connectionSource,
    whenFront: frontSource,
    whenBrowserOnline: browserOnlineSource,
  };
  listenForWakeups(unsaved, sources);
}
