import { describe, expect, test, vi } from "vitest";
import { createMemoryStore, type DeviceStore, type StoredThought } from "./device-store.ts";
import {
  type ChangesChannel,
  createUnsavedThoughts,
  listenForWakeups,
  type SaveOutcome,
  type SendLock,
  type Thought,
} from "./unsaved-thoughts.ts";

const askedAt = new Date("2026-12-13T09:00:00Z");

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function createLock(): SendLock {
  let tail: Promise<unknown> = Promise.resolve();
  return function lock<T>(run: () => Promise<T>): Promise<T> {
    const next = tail.then(run, run);
    tail = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  };
}

type Hub = {
  connect: () => ChangesChannel;
  posts: number;
};

/** A fake BroadcastChannel: a post reaches every other tab, never the sender. */
function createHub(): Hub {
  const listeners = new Set<(kind: "changed" | "saved") => void>();
  const hub: Hub = {
    posts: 0,
    connect() {
      return {
        post(kind) {
          hub.posts += 1;
          for (const listener of listeners) listener(kind);
        },
        listen(listener) {
          listeners.add(listener);
          return () => listeners.delete(listener);
        },
      };
    },
  };
  return hub;
}

function harness(stored?: DeviceStore) {
  const store = stored ?? createMemoryStore();
  const calls: Thought[] = [];
  const answers: { resolve: (outcome: SaveOutcome) => void }[] = [];
  const saved: Thought[] = [];
  const queue = createUnsavedThoughts({
    store,
    lock: createLock(),
    channel: createHub().connect(),
    send: (thought) => {
      calls.push(thought);
      const answer = deferred<SaveOutcome>();
      answers.push(answer);
      return answer.promise;
    },
    now: () => askedAt,
    onSaved: (thought) => saved.push(thought),
  });
  queue.belongTo("account-a");
  return {
    queue,
    store,
    calls,
    saved,
    answer(index: number, outcome: SaveOutcome) {
      answers[index]?.resolve(outcome);
    },
  };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const thought = (id: string, words = id, note = ""): Thought => ({ id, words, note });

describe("AC-010.1 thoughts are written to the device before they are sent", () => {
  test("a thought shows at once, waits for its write, then is sent", async () => {
    const base = createMemoryStore();
    const gate = deferred<void>();
    let puts = 0;
    const store: DeviceStore = {
      ...base,
      async putThought(value) {
        puts += 1;
        await gate.promise;
        await base.putThought(value);
      },
    };
    const calls: Thought[] = [];
    const queue = createUnsavedThoughts({
      store,
      send: async (value) => {
        calls.push(value);
        return "saved";
      },
      now: () => askedAt,
    });
    queue.belongTo("account-a");
    const one = thought("one");
    queue.add(one);

    // Showing doesn't wait for the write (AC-010.1).
    expect(queue.getSnapshot().queue.map((entry) => entry.id)).toEqual(["one"]);
    expect(queue.getSnapshot().queue[0]?.status).toBe("waiting");
    expect(queue.getSnapshot().waiting).toBe(1);
    await flush();
    expect(puts).toBe(1);
    expect(calls).toEqual([]);
    expect(await base.allThoughts()).toEqual([]);

    gate.resolve();
    await flush();
    expect(calls).toEqual([one]);
    expect(queue.getSnapshot().waiting).toBe(0);
    expect(await base.allThoughts()).toEqual([]);
  });

  test("the same ID twice is kept once", async () => {
    const { queue } = harness();
    queue.add(thought("one"));
    queue.add(thought("one"));
    expect(queue.getSnapshot().waiting).toBe(1);
    await flush();
  });

  test("the half-typed box is kept in memory between screens", () => {
    const { queue } = harness();
    queue.setDraft("not finished");
    expect(queue.getSnapshot().draft).toBe("not finished");
    queue.setDraft("");
    expect(queue.getSnapshot().draft).toBe("");
  });
});

describe("AC-010.2 one thought at a time, oldest first", () => {
  test("a second thought waits for the first and the count includes both", async () => {
    const { queue, calls, answer, saved } = harness();
    const one = thought("one");
    const two = thought("two", "second");

    queue.add(one);
    queue.add(two);
    await flush();
    expect(calls).toEqual([one]);
    expect(queue.getSnapshot().waiting).toBe(2);

    answer(0, "saved");
    await flush();
    expect(saved).toEqual([one]);
    expect(calls).toEqual([one, two]);
    expect(queue.getSnapshot().waiting).toBe(1);

    answer(1, "saved");
    await flush();
    expect(queue.getSnapshot().waiting).toBe(0);
  });

  test("a connection problem stops the round and keeps the thought waiting", async () => {
    const { queue, calls, answer, store } = harness();
    queue.add(thought("one"));
    queue.add(thought("two"));
    await flush();
    expect(calls).toHaveLength(1);

    answer(0, "unreachable");
    await flush();
    expect(calls).toHaveLength(1);
    expect(queue.getSnapshot().waiting).toBe(2);
    expect(queue.getSnapshot().queue.map((entry) => entry.status)).toEqual(["waiting", "waiting"]);
    // Still on the device.
    expect((await store.allThoughts()).map((entry) => entry.id)).toEqual(["one", "two"]);

    // The next trigger sends it again, then the next one (AC-010.2).
    queue.start();
    await flush();
    expect(calls.map((entry) => entry.id)).toEqual(["one", "one"]);
    answer(1, "saved");
    await flush();
    expect(calls.map((entry) => entry.id)).toEqual(["one", "one", "two"]);
    answer(2, "saved");
    await flush();
    expect(queue.getSnapshot().waiting).toBe(0);
  });

  test("a trigger that arrives while a send is failing starts another round at once", async () => {
    const { queue, calls, answer } = harness();
    queue.add(thought("one"));
    await flush();
    expect(calls).toHaveLength(1);

    // The app answered, or came back to the front, while the old send was still hanging.
    queue.start();
    answer(0, "unreachable");
    await flush();
    await flush();
    expect(calls.map((entry) => entry.id)).toEqual(["one", "one"]);
    answer(1, "saved");
    await flush();
    expect(queue.getSnapshot().waiting).toBe(0);
  });

  test("a refused thought is marked refused and the next one still sends", async () => {
    const { queue, calls, answer, store } = harness();
    queue.add(thought("one"));
    queue.add(thought("two"));
    await flush();

    answer(0, "refused");
    await flush();
    expect(calls.map((entry) => entry.id)).toEqual(["one", "two"]);
    const snapshot = queue.getSnapshot();
    expect(snapshot.waiting).toBe(2);
    expect(snapshot.refused).toBe(1);
    expect(snapshot.queue.map((entry) => entry.status)).toEqual(["refused", "waiting"]);
    expect((await store.allThoughts())[0]?.status).toBe("refused");

    answer(1, "saved");
    await flush();
    expect(queue.getSnapshot().waiting).toBe(1);
    expect(queue.getSnapshot().refused).toBe(1);
  });

  test("Try again sends a refused thought once more", async () => {
    const { queue, calls, answer } = harness();
    queue.add(thought("one"));
    await flush();
    answer(0, "refused");
    await flush();

    queue.retry("one");
    await flush();
    expect(calls).toHaveLength(2);
    expect(queue.getSnapshot().queue[0]?.status).toBe("waiting");
    answer(1, "saved");
    await flush();
    expect(queue.getSnapshot().waiting).toBe(0);
  });

  test("Remove forgets a refused thought on the device, even with no answer", async () => {
    const { queue, answer, store } = harness();
    queue.add(thought("one"));
    await flush();
    answer(0, "refused");
    await flush();
    queue.remove("one");
    await flush();
    expect(queue.getSnapshot().waiting).toBe(0);
    expect(await store.allThoughts()).toEqual([]);
  });

  test("two tabs sharing one store send each thought once, one tab at a time", async () => {
    const store = createMemoryStore();
    const lock = createLock();
    const hub = createHub();
    const calls: Thought[] = [];
    const makeTab = () => {
      const queue = createUnsavedThoughts({
        store,
        lock,
        channel: hub.connect(),
        send: async (entry) => {
          calls.push(entry);
          await new Promise((resolve) => setTimeout(resolve, 5));
          return "saved";
        },
        now: () => askedAt,
      });
      queue.belongTo("account-a");
      return queue;
    };
    const first = makeTab();
    const second = makeTab();
    first.add(thought("one"));
    second.add(thought("two"));
    await new Promise((resolve) => setTimeout(resolve, 30));

    expect(calls.map((entry) => entry.id).sort()).toEqual(["one", "two"]);
    expect(first.getSnapshot().waiting).toBe(0);
    expect(second.getSnapshot().waiting).toBe(0);
    expect(await store.allThoughts()).toEqual([]);
  });

  test("a send whose answer is lost is sent again and kept once", async () => {
    const { queue, calls, answer, store } = harness();
    queue.add(thought("one"));
    await flush();
    answer(0, "unreachable");
    await flush();
    queue.start();
    await flush();
    expect(calls.map((entry) => entry.id)).toEqual(["one", "one"]);
    answer(1, "saved");
    await flush();
    expect(queue.getSnapshot().waiting).toBe(0);
    expect(await store.allThoughts()).toEqual([]);
  });

  test("every start trigger wakes the queue, and stopping removes the listeners", () => {
    const start = vi.fn();
    const listeners: Record<string, () => void> = {};
    const source = (name: string) => (listener: () => void) => {
      listeners[name] = listener;
      return () => delete listeners[name];
    };
    const stop = listenForWakeups(
      { start },
      {
        whenConnected: source("connected"),
        whenFront: source("front"),
        whenBrowserOnline: source("browser"),
      },
    );
    listeners["connected"]?.();
    listeners["front"]?.();
    listeners["browser"]?.();
    expect(start).toHaveBeenCalledTimes(3);
    stop();
    expect(Object.keys(listeners)).toEqual([]);
  });

  test("other tabs hear a change and re-read the store", async () => {
    const store = createMemoryStore();
    const hub = createHub();
    const tab = createUnsavedThoughts({
      store,
      channel: hub.connect(),
      send: async () => "unreachable",
      now: () => askedAt,
    });
    tab.belongTo("account-a");
    await store.putThought({
      id: "one",
      account: "account-a",
      words: "one",
      note: "",
      status: "waiting",
      addedAt: 1,
      order: 1,
    } satisfies StoredThought);
    hub.connect().post("changed");
    await flush();
    expect(tab.getSnapshot().queue.map((entry) => entry.id)).toEqual(["one"]);
    expect(hub.posts).toBe(1);
  });
});

describe("AC-001.11, AC-010.4 and AC-010.5 sessions and accounts", () => {
  test("signing out pauses the queue and keeps every thought", async () => {
    const { queue, calls, answer } = harness();
    queue.add(thought("one"));
    queue.add(thought("two"));
    await flush();
    answer(0, "signed-out");
    await flush();

    expect(queue.getSnapshot().paused).toBe(true);
    expect(queue.getSnapshot().waiting).toBe(2);
    queue.add(thought("three"));
    await flush();
    expect(calls).toHaveLength(1);
  });

  test("signing in to the same account sends each waiting thought once", async () => {
    const { queue, calls, answer } = harness();
    queue.add(thought("one"));
    await flush();
    answer(0, "signed-out");
    await flush();
    queue.add(thought("two"));
    await flush();

    queue.resumeFor("account-a");
    await flush();
    expect(calls.map((call) => call.id)).toEqual(["one", "one"]);
    answer(1, "saved");
    await flush();
    expect(calls.map((call) => call.id)).toEqual(["one", "one", "two"]);
    answer(2, "saved");
    await flush();
    expect(queue.getSnapshot().waiting).toBe(0);
  });

  test("signing in to another account empties its thoughts from the device and the box", async () => {
    const { queue, answer, store } = harness();
    queue.setDraft("half a thought");
    queue.add(thought("one"));
    await flush();
    answer(0, "signed-out");
    await flush();
    expect((await store.allThoughts()).map((entry) => entry.id)).toEqual(["one"]);

    queue.resumeFor("account-b");
    await flush();
    expect(queue.getSnapshot().waiting).toBe(0);
    expect(queue.getSnapshot().draft).toBe("");
    expect(queue.getSnapshot().owner).toBe("account-b");
    expect(await store.allThoughts()).toEqual([]);
  });

  test("another account's page stops the queue without losing what was typed", async () => {
    const { queue, answer } = harness();
    queue.setDraft("still here");
    queue.add(thought("one"));
    await flush();
    answer(0, "other-account");
    await flush();

    expect(queue.getSnapshot().paused).toBe(true);
    queue.discard();
    expect(queue.getSnapshot().waiting).toBe(0);
    expect(queue.getSnapshot().draft).toBe("");
  });

  test("discard deletes every thought on the device", async () => {
    const { queue, answer, store } = harness();
    queue.add(thought("one"));
    await flush();
    answer(0, "refused");
    await flush();
    queue.discard();
    await flush();
    expect(queue.getSnapshot().waiting).toBe(0);
    expect(await store.allThoughts()).toEqual([]);
  });

  test("discard removes only the signing-out account's thoughts, never another account's", async () => {
    const store = createMemoryStore();
    await store.putThought({
      id: "b-thought",
      account: "account-b",
      words: "B's",
      note: "",
      status: "waiting",
      addedAt: 1,
      order: 1,
    });
    const { queue } = harness(store);
    await flush();
    queue.add(thought("a-thought"));
    await flush();
    queue.discard();
    await flush();
    expect((await store.allThoughts()).map((entry) => entry.id)).toEqual(["b-thought"]);
    expect(queue.getSnapshot().queue.map((entry) => entry.id)).toEqual(["b-thought"]);
  });

  test("discard forgets the account, so the next sign-in screen sees any account's thoughts", async () => {
    const { queue } = harness();
    queue.discard();
    await flush();
    expect(queue.getSnapshot().owner).toBeNull();
  });

  test("AC-010.8 a page that fell back to memory says thoughts are held in memory", async () => {
    const queue = createUnsavedThoughts({
      store: createMemoryStore(),
      send: async () => "unreachable",
      now: () => askedAt,
      isPersistent: () => false,
    });
    queue.belongTo("account-a");
    expect(queue.getSnapshot().heldInMemory).toBe(false);
    queue.add(thought("one"));
    expect(queue.getSnapshot().heldInMemory).toBe(true);
    await flush();
  });
});

describe("AC-001.7 no thought is shown or saved twice", () => {
  test("a thought the list already holds leaves the queue without a second save", async () => {
    const { queue, calls, saved, answer } = harness();
    const one = thought("one");
    queue.add(one);
    queue.add(thought("two"));
    await flush();
    expect(calls.map((entry) => entry.id)).toEqual(["one"]);

    queue.dropSaved([one.id]);
    expect(queue.getSnapshot().waiting).toBe(1);

    answer(0, "saved");
    await flush();
    expect(saved).toEqual([]);
    expect(calls.map((entry) => entry.id)).toEqual(["one", "two"]);
  });
});
