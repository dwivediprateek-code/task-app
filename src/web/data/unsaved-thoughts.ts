import { useSyncExternalStore } from "react";
import {
  compareThoughtOrder,
  createMemoryStore,
  type DeviceStore,
  type StoredThought,
} from "./device-store.ts";

export type Thought = { id: string; words: string; note: string };
export type ThoughtStatus = "waiting" | "refused";

export type Unsaved = Thought & {
  status: ThoughtStatus;
  addedAt: Date;
  /** When the last try began, so a screen can say "Saving" only when it is slow. */
  attemptedAt: Date;
};

export type SaveOutcome = "saved" | "unreachable" | "refused" | "signed-out" | "other-account";

export type Snapshot = {
  /** Matching the page's account, oldest first. */
  queue: readonly Unsaved[];
  /** The half-typed box, kept in memory so it isn't lost between screens. */
  draft: string;
  /** Every thought not yet saved, waiting and refused together (AC-001.7, AC-010.3). */
  waiting: number;
  refused: number;
  paused: boolean;
  /** The account these thoughts belong to. It outlives signing out, so they can wait for it. */
  owner: string | null;
  /** AC-010.8: true when this browser could not keep thoughts on the device. */
  heldInMemory: boolean;
};

/** One tab at a time sends: `navigator.locks.request("taskapp-send")` in the browser. */
export type SendLock = <T>(run: () => Promise<T>) => Promise<T>;

export type ChangeKind = "changed" | "saved";

/** Other tabs hear every change, so marks drop everywhere (AC-010.2). */
export type ChangesChannel = {
  post: (kind: ChangeKind) => void;
  listen: (listener: (kind: ChangeKind) => void) => () => void;
};

export type UnsavedThoughts = {
  getSnapshot: () => Snapshot;
  subscribe: (listener: () => void) => () => void;
  /** Accepts a thought at once, writes it to the device, then sends it (AC-010.1). */
  add: (thought: Thought) => void;
  /** Sends refused thoughts again, or every refused one when no ID is given. */
  retry: (id?: string) => void;
  /** Refused thoughts only: forgets one on the device. Works offline (AC-010.3). */
  remove: (id: string) => void;
  /** A thought the list or a saved answer already holds is not shown twice. */
  dropSaved: (ids: readonly string[]) => void;
  setDraft: (text: string) => void;
  /** A session that ended, or a browser that changed account, stops sending until it is safe. */
  pause: () => void;
  /** The page's own account, once known. Later sign-ins compare against it. */
  belongTo: (accountId: string) => void;
  /** AC-001.11 and AC-010.5: the same account resumes; another account forgets the old one. */
  resumeFor: (accountId: string) => void;
  /** AC-001.12 and AC-010.4: deletes every thought on the device and clears the box. */
  discard: () => void;
  /** Tries a sending round now: a connection answer, the page coming back, or the browser online. */
  start: () => void;
};

const silentChannel: ChangesChannel = {
  post: () => undefined,
  listen: () => () => undefined,
};

/**
 * Unsent thoughts stay on the device until the server has them, for one account at a time.
 * `send`, the store, the lock and the channel are passed in, so the queue can be tested alone.
 */
export function createUnsavedThoughts({
  send,
  now,
  onSaved,
  store = createMemoryStore(),
  lock = (run) => run(),
  channel = silentChannel,
  isPersistent = () => true,
}: {
  send: (thought: Thought) => Promise<SaveOutcome>;
  now: () => Date;
  onSaved?: (thought: Thought) => void;
  store?: DeviceStore;
  lock?: SendLock;
  channel?: ChangesChannel;
  /** AC-010.8: false when the browser fell back to memory for this page. */
  isPersistent?: () => boolean;
}): UnsavedThoughts {
  let records: StoredThought[] = [];
  const pendingWrites = new Set<string>();
  let draft = "";
  let paused = false;
  let owner: string | null = null;
  let running: Promise<void> | null = null;
  let runAgain = false;
  let wokenDuringRound = false;
  const listeners = new Set<() => void>();
  let snapshot: Snapshot;

  // Every read and write of the device goes through this, so a reload can never see half a step.
  let tail: Promise<unknown> = Promise.resolve();
  function serial<T>(task: () => Promise<T>): Promise<T> {
    const next = tail.then(task, task);
    tail = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }

  function visible(): StoredThought[] {
    const shown = owner === null ? records : records.filter((entry) => entry.account === owner);
    return [...shown].sort(compareThoughtOrder);
  }

  function makeSnapshot(): Snapshot {
    const shown = visible();
    const queue: Unsaved[] = shown.map((entry) => ({
      id: entry.id,
      words: entry.words,
      note: entry.note,
      status: entry.status,
      addedAt: new Date(entry.addedAt),
      attemptedAt: new Date(entry.addedAt),
    }));
    return {
      queue,
      draft,
      waiting: queue.length,
      refused: queue.filter((entry) => entry.status === "refused").length,
      paused,
      owner,
      heldInMemory: !isPersistent() && queue.length > 0,
    };
  }
  snapshot = makeSnapshot();

  function notify(): void {
    snapshot = makeSnapshot();
    for (const listener of listeners) listener();
  }

  function announce(kind: ChangeKind = "changed"): void {
    channel.post(kind);
  }

  async function reloadFromStore(): Promise<void> {
    const stored = await store.allThoughts();
    const byId = new Map(stored.map((entry) => [entry.id, entry]));
    for (const entry of records) {
      if (pendingWrites.has(entry.id)) byId.set(entry.id, entry);
    }
    records = [...byId.values()].sort(compareThoughtOrder);
  }

  function oldestWaiting(): StoredThought | null {
    if (owner === null) return null;
    return (
      visible().find(
        (entry) =>
          entry.status === "waiting" && entry.account === owner && !pendingWrites.has(entry.id),
      ) ?? null
    );
  }

  type RoundEnd = "done" | "unreachable" | "paused";

  async function runRound(): Promise<RoundEnd> {
    return await lock(async (): Promise<RoundEnd> => {
      if (paused) return "paused";
      while (!paused) {
        const next = await serial(async () => {
          await reloadFromStore();
          return oldestWaiting();
        });
        if (!next) {
          notify();
          return "done";
        }
        const outcome = await send({ id: next.id, words: next.words, note: next.note });
        const present = () =>
          records.some(
            (entry) =>
              entry.id === next.id &&
              (owner === null || entry.account === owner) &&
              entry.status === "waiting",
          );
        if (outcome === "saved") {
          const keepNotice = present();
          await serial(async () => {
            try {
              await store.deleteThought(next.id);
            } catch {
              // The device failed; the thought is gone from this page's memory either way.
            }
            records = records.filter((entry) => entry.id !== next.id);
            pendingWrites.delete(next.id);
            if (keepNotice) announce("saved");
          });
          if (keepNotice) onSaved?.({ id: next.id, words: next.words, note: next.note });
          notify();
        } else if (outcome === "refused") {
          if (present()) {
            await serial(async () => {
              try {
                await store.putThought({ ...next, status: "refused" });
              } catch {
                // Kept in memory as refused.
              }
              records = records.map((entry) =>
                entry.id === next.id ? { ...entry, status: "refused" } : entry,
              );
              announce();
            });
            notify();
          }
        } else if (outcome === "unreachable") {
          // Keep it waiting and stop this round; the next trigger tries again (AC-010.2).
          return "unreachable";
        } else {
          // Signing out or another account: keep every thought, and stop until it is safe.
          paused = true;
          notify();
          return "paused";
        }
      }
      return paused ? "paused" : "done";
    });
  }

  /**
   * `woken` is true for a reason to believe the app can be reached: an answer, the page coming
   * back to the front, the browser saying it's online, or Try again. A new catch is not one.
   */
  function begin(woken: boolean): void {
    if (paused) return;
    if (running !== null) {
      runAgain = true;
      if (woken) wokenDuringRound = true;
      return;
    }
    running = (async () => {
      for (;;) {
        runAgain = false;
        wokenDuringRound = false;
        const stop: RoundEnd = await runRound();
        if (paused || stop === "paused") break;
        // A wake-up that came while a send was failing tries again at once (AC-010.2).
        if (stop === "unreachable" ? !wokenDuringRound : !runAgain) break;
      }
    })()
      .catch(() => undefined)
      .finally(() => {
        running = null;
      });
  }

  function start(): void {
    begin(true);
  }

  channel.listen(() => {
    void serial(async () => {
      await reloadFromStore();
    })
      .then(() => notify())
      .catch(() => undefined);
  });

  // AC-010.1: load what this device kept from before, then let the page resume it when known.
  void serial(async () => {
    try {
      await reloadFromStore();
    } catch {
      // A store that can't be read leaves the queue empty; new thoughts still live in memory.
    }
  })
    .then(() => {
      notify();
      if (owner !== null) start();
    })
    .catch(() => undefined);

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    add(thought) {
      if (records.some((entry) => entry.id === thought.id)) return;
      const account = owner ?? "";
      const stamp = now().getTime();
      const record: StoredThought = {
        id: thought.id,
        account,
        words: thought.words,
        note: thought.note,
        status: "waiting",
        addedAt: stamp,
        order: stamp,
      };
      records = [...records, record].sort(compareThoughtOrder);
      pendingWrites.add(record.id);
      // AC-010.1: the write starts now, in the same moment as the catch, not after other device
      // work, so a reload or close straight after can't beat it. Writing the same record twice is
      // harmless, and the queue below waits for this one.
      const early = store.putThought(record).then(
        () => true,
        () => false,
      );
      notify();
      const written = serial(async () => {
        try {
          if (!(await early)) await store.putThought(record);
        } catch {
          // The thought stays in memory; a browser that can't keep it says so (AC-010.8).
        }
        pendingWrites.delete(record.id);
        announce();
      });
      void written
        .then(() => {
          notify();
          begin(false);
        })
        .catch(() => undefined);
    },
    retry(id) {
      const targets = visible().filter(
        (entry) => entry.status === "refused" && (id === undefined || entry.id === id),
      );
      if (targets.length === 0) {
        start();
        return;
      }
      const ids = new Set(targets.map((entry) => entry.id));
      records = records.map((entry) =>
        ids.has(entry.id) ? { ...entry, status: "waiting" } : entry,
      );
      for (const entry of targets) pendingWrites.add(entry.id);
      notify();
      const saved = serial(async () => {
        for (const entry of targets) {
          try {
            await store.putThought({ ...entry, status: "waiting" });
          } catch {
            // It is waiting in memory and will be tried once more.
          }
          pendingWrites.delete(entry.id);
        }
        announce();
      });
      void saved.then(() => start()).catch(() => undefined);
    },
    remove(id) {
      const found = records.find(
        (entry) => entry.id === id && (owner === null || entry.account === owner),
      );
      if (found?.status !== "refused") return;
      records = records.filter((entry) => entry.id !== id);
      pendingWrites.delete(id);
      notify();
      void serial(async () => {
        try {
          await store.deleteThought(id);
        } catch {
          // It is already gone from this page.
        }
        announce();
      }).catch(() => undefined);
    },
    dropSaved(ids) {
      if (ids.length === 0) return;
      const saved = new Set(ids);
      const present = records.filter((entry) => saved.has(entry.id));
      if (present.length === 0) return;
      records = records.filter((entry) => !saved.has(entry.id));
      for (const entry of present) pendingWrites.delete(entry.id);
      notify();
      void serial(async () => {
        try {
          await store.deleteThoughts([...saved]);
        } catch {
          // It is already gone from this page.
        }
        announce();
      }).catch(() => undefined);
    },
    setDraft(text) {
      if (text === draft) return;
      draft = text;
      notify();
    },
    pause() {
      if (paused) return;
      paused = true;
      notify();
    },
    belongTo(accountId) {
      if (owner === accountId) return;
      if (owner === null) {
        owner = accountId;
        notify();
      }
    },
    resumeFor(accountId) {
      const changed = owner !== null && owner !== accountId;
      const cleanup = owner === null || changed;
      if (changed) {
        draft = "";
        records = records.filter((entry) => entry.account === accountId);
        pendingWrites.clear();
      }
      owner = accountId;
      if (cleanup) paused = true;
      notify();
      if (!cleanup) {
        paused = false;
        notify();
        start();
        return;
      }
      void serial(async () => {
        try {
          // AC-010.5: another account's thoughts leave the device before this account uses it.
          await store.deleteThoughtsNotFor(accountId);
        } catch {
          // The device may already be gone.
        }
        announce();
        await reloadFromStore();
      })
        .then(() => {
          if (owner !== accountId) return;
          paused = false;
          notify();
          start();
        })
        .catch(() => {
          if (owner !== accountId) return;
          paused = false;
          notify();
          start();
        });
    },
    discard() {
      // AC-010.4: the thoughts the person was asked about go; another tab's account keeps its own,
      // which wait for that account as in AC-010.5.
      const leaving = owner;
      records = leaving === null ? [] : records.filter((entry) => entry.account !== leaving);
      pendingWrites.clear();
      draft = "";
      paused = false;
      // The next sign-in screen counts whatever any tab keeps, not only this account's (AC-010.5).
      owner = null;
      notify();
      void serial(async () => {
        try {
          if (leaving === null) await store.clearThoughts();
          else await store.deleteThoughtsFor(leaving);
        } catch {
          // Nothing is left on this page, and the next account starts clean.
        }
        announce();
      }).catch(() => undefined);
    },
    start,
  };
}

export type WakeupSources = {
  /** Connection turns online after a problem. */
  whenConnected: (listener: () => void) => () => void;
  /** The page comes back to the front. */
  whenFront: (listener: () => void) => () => void;
  /** The browser says it is online again. */
  whenBrowserOnline: (listener: () => void) => () => void;
};

/** AC-010.2: every start trigger wakes the queue; tested with fake sources in Vitest. */
export function listenForWakeups(queue: { start: () => void }, sources: WakeupSources): () => void {
  const offs = [
    sources.whenConnected(() => queue.start()),
    sources.whenFront(() => queue.start()),
    sources.whenBrowserOnline(() => queue.start()),
  ];
  return () => {
    for (const off of offs) off();
  };
}

/** Screens read the queue through this, so every screen sees the same unsent thoughts. */
export function useUnsavedThoughts(store: UnsavedThoughts): Snapshot {
  return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
}
