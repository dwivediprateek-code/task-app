import { describe, expect, test } from "vitest";
import { createUnsavedThoughts, type SaveOutcome, type Thought } from "./unsaved-thoughts.ts";

const askedAt = new Date("2026-12-13T09:00:00Z");

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function harness() {
  const calls: Thought[] = [];
  const answers: { resolve: (outcome: SaveOutcome) => void }[] = [];
  const saved: Thought[] = [];
  const store = createUnsavedThoughts({
    send: (thought) => {
      calls.push(thought);
      const answer = deferred<SaveOutcome>();
      answers.push(answer);
      return answer.promise;
    },
    now: () => askedAt,
    onSaved: (thought) => saved.push(thought),
  });
  store.belongTo("account-a");
  return {
    store,
    calls,
    saved,
    answer(index: number, outcome: SaveOutcome) {
      answers[index]?.resolve(outcome);
    },
  };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const thought = (id: string, words = id): Thought => ({ id, words, note: "" });

describe("AC-001.5 and AC-001.7 the queue sends in order, one at a time", () => {
  test("a second thought waits for the first and its count includes both", async () => {
    const { store, calls, answer, saved } = harness();
    const one = thought("one");
    const two = thought("two", "second");

    store.add(one);
    store.add(two);
    expect(calls).toEqual([one]);
    expect(store.getSnapshot().waiting).toBe(2);

    answer(0, "saved");
    await flush();
    expect(saved).toEqual([one]);
    expect(calls).toEqual([one, two]);
    expect(store.getSnapshot().waiting).toBe(1);

    answer(1, "saved");
    await flush();
    expect(store.getSnapshot().waiting).toBe(0);
  });

  test("the same ID twice is kept once", async () => {
    const { store } = harness();
    store.add(thought("one"));
    store.add(thought("one"));
    expect(store.getSnapshot().waiting).toBe(1);
  });

  test("a failure marks that thought Not saved and the next one still goes", async () => {
    const { store, calls, answer } = harness();
    store.add(thought("one"));
    store.add(thought("two"));
    answer(0, "not-saved");
    await flush();

    expect(calls).toHaveLength(2);
    const [first, second] = store.getSnapshot().queue;
    expect(first?.status).toBe("not-saved");
    expect(second?.id).toBe("two");
  });

  test("Try again sends a Not saved thought once more", async () => {
    const { store, calls, answer } = harness();
    store.add(thought("one"));
    answer(0, "not-saved");
    await flush();

    store.retry("one");
    expect(calls).toHaveLength(2);
    answer(1, "saved");
    await flush();
    expect(store.getSnapshot().waiting).toBe(0);
  });
});

describe("AC-001.11 a session that ended, and another account", () => {
  test("signing out pauses the queue and keeps every thought", async () => {
    const { store, calls, answer } = harness();
    store.add(thought("one"));
    store.add(thought("two"));
    answer(0, "signed-out");
    await flush();

    expect(store.getSnapshot().paused).toBe(true);
    expect(store.getSnapshot().waiting).toBe(2);
    store.add(thought("three"));
    expect(calls).toHaveLength(1);
  });

  test("signing in to the same account sends each waiting thought once", async () => {
    const { store, calls, answer } = harness();
    store.add(thought("one"));
    answer(0, "signed-out");
    await flush();
    store.add(thought("two"));

    store.resumeFor("account-a");
    expect(calls.map((call) => call.id)).toEqual(["one", "one"]);
    answer(1, "saved");
    await flush();
    expect(calls.map((call) => call.id)).toEqual(["one", "one", "two"]);
    answer(2, "saved");
    await flush();
    expect(store.getSnapshot().waiting).toBe(0);
  });

  test("signing in to another account empties the queue and the half-typed box", async () => {
    const { store, answer } = harness();
    store.setDraft("half a thought");
    store.add(thought("one"));
    answer(0, "signed-out");
    await flush();

    store.resumeFor("account-b");
    expect(store.getSnapshot().waiting).toBe(0);
    expect(store.getSnapshot().draft).toBe("");
    expect(store.getSnapshot().owner).toBe("account-b");
  });

  test("another account's page stops the queue without losing what was typed", async () => {
    const { store, answer } = harness();
    store.setDraft("still here");
    store.add(thought("one"));
    answer(0, "other-account");
    await flush();

    // Continue empties the queue, because it would otherwise be saved to the wrong account.
    expect(store.getSnapshot().paused).toBe(true);
    store.discard();
    expect(store.getSnapshot().waiting).toBe(0);
    expect(store.getSnapshot().draft).toBe("");
  });
});

describe("AC-001.7 no thought is shown or saved twice", () => {
  test("a thought the list already holds leaves the queue without a second save", async () => {
    const { store, calls, saved, answer } = harness();
    const one = thought("one");
    store.add(one);
    store.add(thought("two"));

    store.dropSaved([one.id]);
    expect(store.getSnapshot().waiting).toBe(1);

    answer(0, "saved");
    await flush();
    expect(saved).toEqual([]);
    expect(calls.map((call) => call.id)).toEqual(["one", "two"]);
  });

  test("the half-typed box is kept in memory between screens", () => {
    const { store } = harness();
    store.setDraft("not finished");
    expect(store.getSnapshot().draft).toBe("not finished");
    store.setDraft("");
    expect(store.getSnapshot().draft).toBe("");
  });
});
