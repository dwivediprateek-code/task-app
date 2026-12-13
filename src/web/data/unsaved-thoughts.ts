import { useSyncExternalStore } from "react";

export type Thought = { id: string; words: string; note: string };
export type ThoughtStatus = "sending" | "not-saved";

export type Unsaved = Thought & {
  status: ThoughtStatus;
  /** When the last try began, so a screen can say "Saving" only when it is slow. */
  attemptedAt: Date;
};

export type SaveOutcome = "saved" | "not-saved" | "signed-out" | "other-account";

export type Snapshot = {
  /** Oldest first. While sending, the thought shows at the top of Unsorted. */
  queue: readonly Unsaved[];
  /** The half-typed box, kept in memory so it isn't lost between screens. */
  draft: string;
  /** Every thought not yet saved, which the Unsorted count includes (AC-001.7). */
  waiting: number;
  paused: boolean;
  /** The account these thoughts belong to. It outlives signing out, so they can wait for it. */
  owner: string | null;
};

export type UnsavedThoughts = {
  getSnapshot: () => Snapshot;
  subscribe: (listener: () => void) => () => void;
  /** Sends in the order things were added, one at a time (AC-001.5, AC-001.7). */
  add: (thought: Thought) => void;
  retry: (id?: string) => void;
  /** A thought the list or a saved answer already holds is not shown twice. */
  dropSaved: (ids: readonly string[]) => void;
  setDraft: (text: string) => void;
  /** A session that ended, or a browser that changed account, stops sending until it is safe. */
  pause: () => void;
  /** The page's own account, once known. Later sign-ins compare against it. */
  belongTo: (accountId: string) => void;
  /** AC-001.11: the same account resumes the queue; another account empties it. */
  resumeFor: (accountId: string) => void;
  /** AC-001.12: "Continue" as the account the browser now has. */
  discard: () => void;
};

/**
 * Unsent thoughts live in memory, never on disk, because the device may be shared (R-003).
 * `send` and the clock are passed in, so this has no DOM and can be tested on its own.
 */
export function createUnsavedThoughts({
  send,
  now,
  onSaved,
}: {
  send: (thought: Thought) => Promise<SaveOutcome>;
  now: () => Date;
  onSaved?: (thought: Thought) => void;
}): UnsavedThoughts {
  let queue: Unsaved[] = [];
  let draft = "";
  let paused = false;
  let owner: string | null = null;
  let running = false;
  const listeners = new Set<() => void>();
  let snapshot: Snapshot;

  const makeSnapshot = (): Snapshot => ({
    queue,
    draft,
    waiting: queue.length,
    paused,
    owner,
  });
  snapshot = makeSnapshot();

  function notify(): void {
    snapshot = makeSnapshot();
    for (const listener of listeners) listener();
  }

  async function run(): Promise<void> {
    if (running) return;
    running = true;
    try {
      while (!paused) {
        const next = queue.find((thought) => thought.status === "sending");
        if (!next) break;

        next.attemptedAt = now();
        notify();

        const outcome = await send({ id: next.id, words: next.words, note: next.note });

        // The list may have shown this ID while it was away, so it is already saved.
        if (!queue.includes(next)) continue;

        if (outcome === "saved") {
          onSaved?.({ id: next.id, words: next.words, note: next.note });
          queue = queue.filter((thought) => thought !== next);
        } else if (outcome === "not-saved") {
          next.status = "not-saved";
        } else {
          // Signing out or another account: keep every thought, and stop until it is safe.
          paused = true;
        }
        notify();
      }
    } finally {
      running = false;
    }
  }

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    add(thought) {
      if (queue.some((queued) => queued.id === thought.id)) return;
      queue = [...queue, { ...thought, status: "sending", attemptedAt: now() }];
      notify();
      void run();
    },
    retry(id) {
      let changed = false;
      queue = queue.map((thought) => {
        if (thought.status !== "not-saved" || (id !== undefined && thought.id !== id))
          return thought;
        changed = true;
        return { ...thought, status: "sending", attemptedAt: now() };
      });
      if (changed) {
        notify();
        void run();
      }
    },
    dropSaved(ids) {
      if (ids.length === 0) return;
      const saved = new Set(ids);
      const fewer = queue.filter((thought) => !saved.has(thought.id));
      if (fewer.length !== queue.length) {
        queue = fewer;
        notify();
      }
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
      if (owner !== null && owner !== accountId) {
        queue = [];
        draft = "";
      }
      owner = accountId;
      paused = false;
      notify();
      void run();
    },
    discard() {
      queue = [];
      draft = "";
      paused = false;
      notify();
    },
  };
}

/** Screens read the queue through this, so every screen sees the same unsent thoughts. */
export function useUnsavedThoughts(store: UnsavedThoughts): Snapshot {
  return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
}
