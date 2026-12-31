import { QueryClient } from "@tanstack/react-query";
import { afterEach, describe, expect, test, vi } from "vitest";
import { createMemoryStore, type DeviceStore } from "./device-store.ts";
import { type CopiesChannel, createSavedCopies, keptKeyOf, keptKeys } from "./saved-copies.ts";
import { fetchSession, whenSessionEnds } from "./session.ts";

const day = 24 * 60 * 60 * 1000;
const baseNow = Date.UTC(2026, 11, 16, 10, 42);

function setup(
  options: {
    store?: DeviceStore;
    now?: () => number;
    client?: QueryClient;
    page?: { id: string; email: string } | null;
    channel?: CopiesChannel;
  } = {},
) {
  const store = options.store ?? createMemoryStore();
  const client =
    options.client ??
    new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Number.POSITIVE_INFINITY } },
    });
  let page = options.page ?? null;
  let today = "2026-12-16";
  let now = baseNow;
  const saved = createSavedCopies({
    store,
    client,
    now: options.now ?? (() => now),
    pageAccount: () => page,
    setPageAccount: (account) => {
      page = account;
    },
    today: () => today,
    setToday: (next) => {
      today = next;
    },
    deviceTimeZone: () => "UTC",
    ...(options.channel ? { channel: options.channel } : {}),
  });
  return {
    store,
    client,
    saved,
    get page() {
      return page;
    },
    setPage(next: { id: string; email: string } | null) {
      page = next;
    },
    get today() {
      return today;
    },
    setNow(next: number) {
      now = next;
    },
  };
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 5));

/** A fake BroadcastChannel shared by two tabs: a post reaches every other tab. */
function createCopiesHub() {
  const listeners = new Set<(account: string | null) => void>();
  return {
    connect(): CopiesChannel {
      let mine: ((account: string | null) => void) | null = null;
      return {
        post(account) {
          for (const listener of listeners) if (listener !== mine) listener(account);
        },
        listen(listener) {
          mine = listener;
          listeners.add(listener);
          return () => listeners.delete(listener);
        },
      };
    },
  };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  whenSessionEnds(async () => undefined);
});

describe("AC-010.6 and AC-010.7 kept keys", () => {
  test("every real screen key is in the one list, and a key not in it is never kept", () => {
    for (const key of [
      ["session"],
      ["tasks", "ready", "a"],
      ["tasks", "unsorted", "a"],
      ["places", "a"],
      ["settings", "a"],
      ["projects", "a"],
      ["resets", "a", "summary"],
      ["task", "a", "t1"],
      ["project", "a", "p1"],
      ["thought", "a", "t1"],
    ]) {
      expect(keptKeyOf(key), JSON.stringify(key)).not.toBeNull();
    }
    expect(keptKeyOf(["resets", "a", "view"])).toBeNull();
    expect(keptKeyOf(["sort"])).toBeNull();
    expect(keptKeyOf(["tasks", "ready"])).toBeNull();
    expect(keptKeyOf(["settings"])).toBeNull();
    expect(keptKeyOf(["surprise", "a"])).toBeNull();
    expect(keptKeys.length).toBe(5);
  });

  test("the rule test checks the real keys in use-*.ts", () => {
    const sources = import.meta.glob("./use-*.ts", {
      eager: true,
      query: "?raw",
      import: "default",
    }) as Record<string, string>;
    expect(Object.keys(sources).length).toBeGreaterThanOrEqual(8);
    const found: unknown[][] = [];
    for (const source of Object.values(sources)) {
      const arrays = source.matchAll(/queryKey:\s*(\[[^\]]*\])/g);
      for (const match of arrays) {
        const expression = match[1] ?? "[]";
        const key = new Function("accountId", "id", "state", `return ${expression}`)(
          "account-a",
          "item-1",
          "later",
        ) as unknown[];
        found.push(key);
      }
      const named = source.matchAll(/queryKey:\s*([A-Za-z]+\(accountId\))/g);
      for (const match of named) {
        const call = match[1] ?? "";
        const key = call.startsWith("projectsKey")
          ? ["projects", "account-a"]
          : call.startsWith("resetViewKey")
            ? ["resets", "account-a", "view"]
            : ["resets", "account-a", "summary"];
        found.push(key);
      }
    }
    expect(found.length).toBeGreaterThanOrEqual(8);
    for (const key of found) {
      const resetView = key[0] === "resets" && key[2] === "view";
      expect(keptKeyOf(key) !== null || resetView, JSON.stringify(key)).toBe(true);
    }
  });

  test("a successful answer for this account is written, and another account or unsaved key is not", async () => {
    const h = setup();
    h.setPage({ id: "a", email: "a@example.com" });
    h.saved.start();
    h.client.setQueryData(["tasks", "ready", "a"], [{ id: "t1" }], { updatedAt: 111 });
    h.client.setQueryData(["resets", "a", "view"], { reset: null }, { updatedAt: 112 });
    h.client.setQueryData(["tasks", "ready", "b"], [{ id: "b1" }], { updatedAt: 113 });
    h.client.setQueryData(["surprise"], { nope: true }, { updatedAt: 114 });
    await vi.waitFor(async () => {
      expect((await h.store.allCopies()).length).toBe(1);
    });
    const [copy] = await h.store.allCopies();
    expect(copy?.account).toBe("a");
    expect(copy?.key).toBe('["tasks","ready","a"]');
    expect(copy?.loadedAt).toBe(111);
    expect(await h.store.getMeta("newestCopy")).toBe(baseNow);
    expect(h.saved.accountNow()).toEqual({ id: "a", email: "a@example.com", timeZone: "UTC" });
    h.saved.stop();
  });

  test("the session copy and settings copy keep the account and its time zone", async () => {
    const h = setup();
    h.setPage({ id: "a", email: "a@example.com" });
    h.saved.start();
    h.client.setQueryData(["session"], { id: "a", email: "a@example.com" }, { updatedAt: 100 });
    await vi.waitFor(async () => {
      expect((await h.store.allCopies()).length).toBe(1);
    });
    h.setNow(baseNow + 1000);
    h.client.setQueryData(
      ["settings", "a"],
      { timeZone: "Asia/Kolkata", today: "2026-12-16", resetDay: { day: 1, change: null } },
      { updatedAt: 200 },
    );
    await vi.waitFor(async () => {
      expect((await h.store.allCopies()).length).toBe(2);
    });
    expect(await h.store.getMeta("account")).toEqual({
      id: "a",
      email: "a@example.com",
      timeZone: "Asia/Kolkata",
    });
    h.saved.stop();
  });
});

describe("AC-010.6 saved copies at most once a second", () => {
  test("a second answer in the same second waits for the next write", async () => {
    const h = setup();
    h.setPage({ id: "a", email: "a@example.com" });
    h.saved.start();
    const key = ["tasks", "ready", "a"];
    h.client.setQueryData(key, [{ id: "one" }], { updatedAt: 100 });
    await vi.waitFor(async () => {
      expect((await h.store.allCopies()).length).toBe(1);
    });
    h.client.setQueryData(key, [{ id: "two" }], { updatedAt: 200 });
    await tick();
    expect((await h.store.allCopies())[0]?.data).toEqual([{ id: "one" }]);
    h.setNow(baseNow + 2000);
    h.client.setQueryData(key, [{ id: "three" }], { updatedAt: 300 });
    await vi.waitFor(async () => {
      expect((await h.store.allCopies())[0]?.data).toEqual([{ id: "three" }]);
    });
    h.saved.stop();
  });
});

describe("AC-010.6 saved copies load before a screen opens", () => {
  test("the copies come back into the query client with their loaded times, account and day", async () => {
    const home = setup();
    home.setPage({ id: "a", email: "a@example.com" });
    home.saved.start();
    home.client.setQueryData(["session"], { id: "a", email: "a@example.com" }, { updatedAt: 50 });
    await vi.waitFor(async () => {
      expect((await home.store.allCopies()).length).toBe(1);
    });
    home.client.setQueryData(["tasks", "ready", "a"], [{ id: "t1" }], { updatedAt: 60 });
    home.client.setQueryData(["task", "a", "t1"], { id: "t1", words: "One" }, { updatedAt: 70 });
    await vi.waitFor(async () => {
      expect((await home.store.allCopies()).length).toBe(3);
    });
    home.saved.stop();

    const fresh = setup({ store: home.store });
    const account = await fresh.saved.load();
    expect(account).toEqual({ id: "a", email: "a@example.com", timeZone: "UTC" });
    expect(fresh.page).toEqual({ id: "a", email: "a@example.com" });
    expect(fresh.client.getQueryData(["tasks", "ready", "a"])).toEqual([{ id: "t1" }]);
    expect(fresh.client.getQueryState(["task", "a", "t1"])?.dataUpdatedAt).toBe(70);
    expect(fresh.client.getQueryData(["session"])).toEqual({ id: "a", email: "a@example.com" });
  });

  test("a load slower than the server's answer never replaces it, and an ended session clears the copies", async () => {
    async function seeded() {
      const store = createMemoryStore();
      await store.putCopy({
        account: "a",
        key: '["tasks","ready","a"]',
        data: [{ id: "old" }],
        loadedAt: 20,
        usedAt: 20,
      });
      await store.setMeta("account", { id: "a", email: "a@example.com", timeZone: "UTC" });
      await store.setMeta("newestCopy", baseNow);
      return store;
    }

    const ended = setup({ store: await seeded() });
    ended.client.setQueryData(["session"], null, { updatedAt: 100 });
    expect(await ended.saved.load()).toBeNull();
    expect(ended.client.getQueryData(["session"])).toBeNull();
    expect(ended.client.getQueryData(["tasks", "ready", "a"])).toBeUndefined();
    expect(await ended.store.allCopies()).toEqual([]);
    expect(await ended.store.getMeta("account")).toBeUndefined();

    const same = setup({ store: await seeded() });
    same.client.setQueryData(["session"], { id: "a", email: "a@example.com" }, { updatedAt: 100 });
    same.client.setQueryData(["tasks", "ready", "a"], [{ id: "fresh" }], { updatedAt: 90 });
    await same.saved.load();
    expect(same.client.getQueryData(["tasks", "ready", "a"])).toEqual([{ id: "fresh" }]);
  });

  test("copies for another account never load, and a missing session copy is made from the saved account", async () => {
    const store = createMemoryStore();
    await store.putCopy({
      account: "other",
      key: '["tasks","ready","other"]',
      data: [{ id: "secret" }],
      loadedAt: 10,
      usedAt: 10,
    });
    await store.putCopy({
      account: "a",
      key: '["tasks","ready","a"]',
      data: [{ id: "mine" }],
      loadedAt: 20,
      usedAt: 20,
    });
    await store.setMeta("account", { id: "a", email: "a@example.com", timeZone: "UTC" });
    await store.setMeta("today", "2026-12-16");
    await store.setMeta("newestCopy", baseNow);
    const fresh = setup({ store });
    await fresh.saved.load();
    expect(fresh.client.getQueryData(["tasks", "ready", "a"])).toEqual([{ id: "mine" }]);
    expect(fresh.client.getQueryData(["tasks", "ready", "other"])).toBeUndefined();
    expect(fresh.client.getQueryData(["session"])).toEqual({ id: "a", email: "a@example.com" });
    expect(fresh.today).toBe("2026-12-16");
  });
});

describe("AC-010.7 saved copies stay private", () => {
  test("only the last 50 task, project and thought pages stay", async () => {
    const h = setup();
    h.setPage({ id: "a", email: "a@example.com" });
    h.saved.start();
    h.client.setQueryData(["session"], { id: "a", email: "a@example.com" }, { updatedAt: 1 });
    await vi.waitFor(async () => {
      expect((await h.store.allCopies()).length).toBe(1);
    });
    for (let i = 0; i < 55; i += 1) {
      h.setNow(baseNow + (i + 1) * 1000);
      h.client.setQueryData(["task", "a", `t${i}`], { id: `t${i}` }, { updatedAt: 100 + i });
      await h.saved.idle();
      await tick();
    }
    await vi.waitFor(async () => {
      expect((await h.store.allCopies()).length).toBe(51);
    });
    const keys = (await h.store.allCopies()).map((copy) => JSON.parse(copy.key) as unknown[]);
    const recent = keys.filter((key) => key[0] === "task").map((key) => key[2]);
    expect(recent).toHaveLength(50);
    expect(recent).not.toContain("t0");
    expect(recent).not.toContain("t4");
    expect(recent).toContain("t5");
    expect(recent).toContain("t54");
    h.saved.stop();
  });

  test("the newest copy over 30 days old removes every copy and the saved account but keeps thoughts", async () => {
    const store = createMemoryStore();
    await store.putCopy({
      account: "a",
      key: '["tasks","ready","a"]',
      data: [],
      loadedAt: baseNow - 31 * day,
      usedAt: baseNow - 31 * day,
    });
    await store.setMeta("account", { id: "a", email: "a@example.com", timeZone: "UTC" });
    await store.setMeta("today", "2026-11-15");
    await store.setMeta("newestCopy", baseNow - 31 * day);
    await store.putThought({
      id: "waiting",
      account: "a",
      words: "Keep me",
      note: "",
      status: "waiting",
      addedAt: 1,
      order: 1,
    });
    const h = setup({ store });
    expect(await h.saved.load()).toBeNull();
    expect(await store.allCopies()).toEqual([]);
    expect(await store.getMeta("account")).toBeUndefined();
    expect(await store.getMeta("today")).toBeUndefined();
    expect(await store.getMeta("newestCopy")).toBeUndefined();
    expect((await store.allThoughts()).map((thought) => thought.id)).toEqual(["waiting"]);
  });

  test("another account signing in clears the first account's copies from the device first", async () => {
    const h = setup();
    h.setPage({ id: "a", email: "a@example.com" });
    h.saved.start();
    h.client.setQueryData(["session"], { id: "a", email: "a@example.com" }, { updatedAt: 1 });
    await vi.waitFor(async () => {
      expect((await h.store.allCopies()).length).toBe(1);
    });
    h.setNow(baseNow + 2000);
    h.client.setQueryData(["tasks", "ready", "a"], [{ id: "secret" }], { updatedAt: 20 });
    await vi.waitFor(async () => {
      expect((await h.store.allCopies()).length).toBe(2);
    });

    h.setPage({ id: "b", email: "b@example.com" });
    h.setNow(baseNow + 3000);
    h.client.setQueryData(["session"], { id: "b", email: "b@example.com" }, { updatedAt: 30 });
    await vi.waitFor(async () => {
      const copies = await h.store.allCopies();
      expect(copies.length).toBe(1);
      expect(copies[0]?.account).toBe("b");
    });
    expect(await h.store.getMeta("account")).toMatchObject({ id: "b" });
    expect(h.client.getQueryData(["tasks", "ready", "a"])).toBeUndefined();
    h.saved.stop();
  });

  test("signing out in one tab stops another tab writing that account's copies back", async () => {
    const store = createMemoryStore();
    const hub = createCopiesHub();
    const signingOut = setup({ store, channel: hub.connect() });
    const other = setup({ store, channel: hub.connect() });
    for (const tab of [signingOut, other]) {
      tab.setPage({ id: "a", email: "a@example.com" });
      tab.saved.start();
      tab.client.setQueryData(["session"], { id: "a", email: "a@example.com" }, { updatedAt: 1 });
    }
    await vi.waitFor(async () => {
      expect((await store.allCopies()).length).toBe(1);
    });

    await signingOut.saved.idle();
    await other.saved.idle();
    await signingOut.saved.clear();
    expect(await store.allCopies()).toEqual([]);
    // The other tab's answer for the old account arrives after the sign-out.
    other.setNow(baseNow + 2000);
    other.client.setQueryData(["tasks", "ready", "a"], [{ id: "secret" }], { updatedAt: 20 });
    await tick();
    await other.saved.idle();
    expect(await store.allCopies()).toEqual([]);
    expect(await store.getMeta("account")).toBeUndefined();
    signingOut.saved.stop();
    other.saved.stop();
  });

  test("a switch to another account is written at once, not a second later", async () => {
    const h = setup();
    h.setPage({ id: "a", email: "a@example.com" });
    h.saved.start();
    h.client.setQueryData(["session"], { id: "a", email: "a@example.com" }, { updatedAt: 1 });
    await vi.waitFor(async () => {
      expect((await h.store.allCopies()).length).toBe(1);
    });
    h.setPage({ id: "b", email: "b@example.com" });
    h.setNow(baseNow + 100);
    h.client.setQueryData(["session"], { id: "b", email: "b@example.com" }, { updatedAt: 2 });
    await tick();
    await h.saved.idle();
    expect(await h.store.getMeta("account")).toMatchObject({ id: "b" });
    expect((await h.store.allCopies()).map((copy) => copy.account)).toEqual(["b"]);
    h.saved.stop();
  });

  test("a tab left on another account never clears the account the browser now has", async () => {
    const store = createMemoryStore();
    const left = setup({ store });
    left.setPage({ id: "a", email: "a@example.com" });
    left.saved.start();
    left.client.setQueryData(["session"], { id: "a", email: "a@example.com" }, { updatedAt: 1 });
    await vi.waitFor(async () => {
      expect((await store.allCopies()).length).toBe(1);
    });

    // Another tab signs in to B, which clears A's copies and saves B's.
    const now = setup({ store });
    await now.saved.load();
    now.setPage({ id: "b", email: "b@example.com" });
    now.saved.start();
    now.client.setQueryData(["session"], { id: "b", email: "b@example.com" }, { updatedAt: 2 });
    await tick();
    await now.saved.idle();
    now.setNow(baseNow + 2000);
    now.client.setQueryData(["tasks", "ready", "b"], [{ id: "mine" }], { updatedAt: 3 });
    await vi.waitFor(async () => {
      expect((await store.allCopies()).map((copy) => copy.account)).toEqual(["b", "b"]);
    });

    // The first tab's check now sees B, signed in from the other tab.
    left.setNow(baseNow + 3000);
    left.client.setQueryData(["session"], { id: "b", email: "b@example.com" }, { updatedAt: 4 });
    await tick();
    await left.saved.idle();
    expect((await store.allCopies()).length).toBe(2);
    expect(await store.getMeta("account")).toMatchObject({ id: "b" });
    now.saved.stop();
    left.saved.stop();
  });

  test("a screen that starts loading while an ended session is being cleared writes nothing back", async () => {
    const memory = createMemoryStore();
    const key = ["tasks", "ready", "a"];
    await memory.putCopy({
      account: "a",
      key: JSON.stringify(key),
      data: [{ id: "secret" }],
      loadedAt: 20,
      usedAt: 20,
    });
    await memory.setMeta("account", { id: "a", email: "a@example.com", timeZone: "UTC" });
    await memory.setMeta("newestCopy", baseNow);
    let clearing: () => void = () => undefined;
    const started = new Promise<void>((resolve) => {
      clearing = resolve;
    });
    let finish: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const store: DeviceStore = {
      ...memory,
      async clearSaved(keep) {
        clearing();
        await held;
        await memory.clearSaved(keep);
      },
    };
    const h = setup({ store });
    await h.saved.load();
    h.saved.start();
    h.client.setQueryData(["session"], null, { updatedAt: baseNow });
    await started;
    // The screen mounts now and its fetch starts: an update to the loaded copy, not an answer.
    await h.client.invalidateQueries({ queryKey: key, refetchType: "none" });
    finish();
    await h.saved.idle();
    await tick();
    await h.saved.idle();
    expect(await store.allCopies()).toEqual([]);
    expect(await store.getMeta("account")).toBeUndefined();

    // The same account signing in again is saved as before.
    h.setNow(baseNow + 2000);
    h.client.setQueryData(
      ["session"],
      { id: "a", email: "a@example.com" },
      { updatedAt: baseNow + 1 },
    );
    h.client.setQueryData(key, [{ id: "again" }], { updatedAt: baseNow + 2 });
    await vi.waitFor(async () => {
      expect((await store.allCopies()).map((copy) => copy.key).sort()).toEqual(
        ['["session"]', JSON.stringify(key)].sort(),
      );
    });
    h.saved.stop();
  });

  test("an ended session clears every copy and the saved account", async () => {
    const h = setup();
    h.setPage({ id: "a", email: "a@example.com" });
    h.saved.start();
    h.client.setQueryData(["session"], { id: "a", email: "a@example.com" }, { updatedAt: 1 });
    await vi.waitFor(async () => {
      expect((await h.store.allCopies()).length).toBe(1);
    });
    h.setNow(baseNow + 2000);
    h.client.setQueryData(["session"], null, { updatedAt: 2 });
    await vi.waitFor(async () => {
      expect(await h.store.allCopies()).toEqual([]);
      expect(await h.store.getMeta("account")).toBeUndefined();
    });
    h.saved.stop();
  });
});

describe("AC-010.7 races around the end of a session", () => {
  const a = { id: "a", email: "a@example.com" };
  const b = { id: "b", email: "b@example.com" };
  const ready = (id: string) => ["tasks", "ready", id];

  function deferred<T = void>() {
    let resolve: (value: T) => void = () => undefined;
    const promise = new Promise<T>((done) => {
      resolve = done;
    });
    return { promise, resolve };
  }

  /** A store whose next `putCopy` waits until released, so a test can act in the middle of it. */
  function pausable(memory: DeviceStore = createMemoryStore()) {
    let gate: { started: () => void; wait: Promise<void> } | null = null;
    const store: DeviceStore = {
      ...memory,
      async putCopy(copy) {
        const current = gate;
        gate = null;
        if (current) {
          current.started();
          await current.wait;
        }
        await memory.putCopy(copy);
      },
    };
    return {
      store,
      pauseNextPut() {
        const started = deferred();
        const wait = deferred();
        gate = { started: started.resolve, wait: wait.promise };
        return { started: started.promise, release: wait.resolve };
      },
    };
  }

  async function settle(...tabs: Array<{ saved: { idle: () => Promise<void> } }>) {
    for (let i = 0; i < 3; i += 1) {
      await tick();
      for (const tab of tabs) await tab.saved.idle();
    }
  }

  async function signedInAsA(options: Parameters<typeof setup>[0] = {}) {
    const h = setup({ ...options, page: a });
    h.saved.start();
    h.client.setQueryData(["session"], a, { updatedAt: 1 });
    await settle(h);
    expect((await h.store.allCopies()).map((copy) => copy.key)).toContain('["session"]');
    h.setNow(baseNow + 2000);
    return h;
  }

  async function expectNothingSaved(store: DeviceStore) {
    expect(await store.allCopies()).toEqual([]);
    expect(await store.getMeta("account")).toBeUndefined();
  }

  test("signing in again before the ended session's clear has started still saves", async () => {
    const paused = pausable();
    const h = await signedInAsA({ store: paused.store });
    // A write is under way, so the clear has to wait its turn.
    const put = paused.pauseNextPut();
    h.client.setQueryData(ready("a"), [{ id: "slow" }], { updatedAt: 10 });
    await put.started;
    h.client.setQueryData(["session"], null, { updatedAt: 20 });
    h.client.setQueryData(["session"], a, { updatedAt: 30 });
    put.release();
    await settle(h);
    h.setNow(baseNow + 4000);
    h.client.setQueryData(ready("a"), [{ id: "again" }], { updatedAt: 40 });
    await settle(h);
    expect((await h.store.allCopies()).map((copy) => copy.key).sort()).toEqual(
      ['["session"]', JSON.stringify(ready("a"))].sort(),
    );
    h.saved.stop();
  });

  test("a session write queued before the signed-out answer does not release the hold", async () => {
    const paused = pausable();
    const h = await signedInAsA({ store: paused.store });
    const put = paused.pauseNextPut();
    h.client.setQueryData(ready("a"), [{ id: "slow" }], { updatedAt: 10 });
    await put.started;
    h.client.setQueryData(["session"], { ...a }, { updatedAt: 15 });
    h.client.setQueryData(["session"], null, { updatedAt: 20 });
    put.release();
    await settle(h);
    await expectNothingSaved(h.store);
    h.setNow(baseNow + 4000);
    h.client.setQueryData(ready("a"), [{ id: "late" }], { updatedAt: 30 });
    await settle(h);
    await expectNothingSaved(h.store);
    h.saved.stop();
  });

  test("a session check already on its way when null arrives cannot bring the account back", async () => {
    const h = await signedInAsA();
    const answer = deferred<typeof a>();
    const fetching = h.client
      .fetchQuery({ queryKey: ["session"], queryFn: () => answer.promise, staleTime: 0 })
      .catch(() => undefined);
    h.client.setQueryData(["session"], null, { updatedAt: baseNow + 10_000 });
    answer.resolve(a);
    await fetching;
    await settle(h);
    expect(h.client.getQueryData(["session"])).toBeNull();
    await expectNothingSaved(h.store);
    h.saved.stop();
  });

  test("a session check already on its way when sign-out clears cannot write the account back", async () => {
    const h = await signedInAsA();
    const answer = deferred<typeof a>();
    const fetching = h.client
      .fetchQuery({ queryKey: ["session"], queryFn: () => answer.promise, staleTime: 0 })
      .catch(() => undefined);
    await h.saved.clear();
    answer.resolve(a);
    await fetching;
    await settle(h);
    await expectNothingSaved(h.store);
    h.saved.stop();
  });

  test("a session that ended in one tab holds the other tab", async () => {
    const store = createMemoryStore();
    const hub = createCopiesHub();
    const one = await signedInAsA({ store, channel: hub.connect() });
    const two = await signedInAsA({ store, channel: hub.connect() });
    one.client.setQueryData(["session"], null, { updatedAt: 20 });
    await settle(one, two);
    two.setNow(baseNow + 4000);
    two.client.setQueryData(ready("a"), [{ id: "secret" }], { updatedAt: 30 });
    await settle(one, two);
    await expectNothingSaved(store);
    one.saved.stop();
    two.saved.stop();
  });

  test("a switch to another account in one tab holds a tab still on the first", async () => {
    const store = createMemoryStore();
    const hub = createCopiesHub();
    const one = await signedInAsA({ store, channel: hub.connect() });
    const two = await signedInAsA({ store, channel: hub.connect() });
    one.setPage(b);
    one.client.setQueryData(["session"], b, { updatedAt: 20 });
    await settle(one, two);
    two.setNow(baseNow + 4000);
    two.client.setQueryData(ready("a"), [{ id: "secret" }], { updatedAt: 30 });
    await settle(one, two);
    expect((await store.allCopies()).map((copy) => copy.account)).toEqual(["b"]);
    expect(await store.getMeta("account")).toMatchObject({ id: "b" });
    one.saved.stop();
    two.saved.stop();
  });

  test("another tab's write that lands after the sign-out clear is removed again", async () => {
    const memory = createMemoryStore();
    const paused = pausable(memory);
    const hub = createCopiesHub();
    const one = await signedInAsA({ store: memory, channel: hub.connect() });
    const two = await signedInAsA({ store: paused.store, channel: hub.connect() });
    const put = paused.pauseNextPut();
    two.client.setQueryData(ready("a"), [{ id: "secret" }], { updatedAt: 10 });
    await put.started;
    await one.saved.clear();
    put.release();
    await settle(one, two);
    await expectNothingSaved(memory);
    one.saved.stop();
    two.saved.stop();
  });

  test("another tab's write that lands after a switch is removed, and the new account's copy stays", async () => {
    const memory = createMemoryStore();
    const paused = pausable(memory);
    const hub = createCopiesHub();
    const one = await signedInAsA({ store: memory, channel: hub.connect() });
    const two = await signedInAsA({ store: paused.store, channel: hub.connect() });
    const put = paused.pauseNextPut();
    two.client.setQueryData(ready("a"), [{ id: "secret" }], { updatedAt: 10 });
    await put.started;
    one.setPage(b);
    one.client.setQueryData(["session"], b, { updatedAt: 20 });
    await settle(one);
    put.release();
    await settle(one, two);
    expect((await memory.allCopies()).map((copy) => copy.account)).toEqual(["b"]);
    expect(await memory.getMeta("account")).toMatchObject({ id: "b" });
    one.saved.stop();
    two.saved.stop();
  });

  test("a session check on its way in another tab cannot release that tab's hold", async () => {
    const store = createMemoryStore();
    const hub = createCopiesHub();
    const one = await signedInAsA({ store, channel: hub.connect() });
    const two = await signedInAsA({ store, channel: hub.connect() });
    const answer = deferred<typeof a>();
    const fetching = two.client
      .fetchQuery({ queryKey: ["session"], queryFn: () => answer.promise, staleTime: 0 })
      .catch(() => undefined);
    await one.saved.clear();
    answer.resolve(a);
    await fetching;
    await settle(one, two);
    await expectNothingSaved(store);
    one.saved.stop();
    two.saved.stop();
  });

  test("the signed-out answer reaches the screens only after the device is clear", async () => {
    const memory = createMemoryStore();
    const clearing = deferred();
    const finish = deferred();
    let slow = false;
    const store: DeviceStore = {
      ...memory,
      async clearSaved(keep) {
        if (slow) {
          clearing.resolve();
          await finish.promise;
        }
        await memory.clearSaved(keep);
      },
    };
    const h = await signedInAsA({ store });
    whenSessionEnds(() => h.saved.ended());
    vi.stubGlobal("fetch", async () =>
      Response.json({ account: null }, { headers: { "taskapp-version": "test" } }),
    );
    slow = true;
    let answered = false;
    const answer = fetchSession({ signal: new AbortController().signal }).then((account) => {
      answered = true;
      return account;
    });
    await Promise.race([clearing.promise, answer]);
    await tick();
    expect(answered).toBe(false);
    finish.resolve();
    expect(await answer).toBeNull();
    await expectNothingSaved(store);
    h.saved.stop();
  });

  test("a signed-out answer to a check that was cancelled clears nothing", async () => {
    const h = await signedInAsA();
    whenSessionEnds(() => h.saved.ended());
    const controller = new AbortController();
    vi.stubGlobal("fetch", async () => {
      controller.abort();
      return Response.json({ account: null }, { headers: { "taskapp-version": "test" } });
    });
    await expect(fetchSession({ signal: controller.signal })).rejects.toThrow();
    await settle(h);
    expect((await h.store.allCopies()).map((copy) => copy.key)).toEqual(['["session"]']);
    h.saved.stop();
  });

  test("the session made up from the saved account never counts as the server naming it", async () => {
    const store = createMemoryStore();
    await store.putCopy({
      account: "a",
      key: JSON.stringify(ready("a")),
      data: [{ id: "old" }],
      loadedAt: 20,
      usedAt: 20,
    });
    await store.setMeta("account", { ...a, timeZone: "UTC" });
    await store.setMeta("newestCopy", baseNow);
    const hub = createCopiesHub();
    const one = setup({ store, channel: hub.connect() });
    const two = setup({ store, channel: hub.connect() });
    await two.saved.load();
    two.saved.start();
    await one.saved.clear();
    // Offline, the check's first event carries the made-up session and its old time.
    await two.client.invalidateQueries({ queryKey: ["session"], refetchType: "none" });
    two.client.setQueryData(ready("a"), [{ id: "secret" }], { updatedAt: baseNow + 1 });
    await settle(one, two);
    await expectNothingSaved(store);
    two.saved.stop();
  });

  for (const first of ["session", "screen"] as const) {
    test(`another account's copies go when the first ${first} answer is saved by a tab that had none`, async () => {
      const store = createMemoryStore();
      const h = setup({ store, page: b });
      expect(await h.saved.load()).toBeNull();
      h.saved.start();
      // Saved by another tab after this one opened, and its session ended with nobody watching.
      await store.putCopy({
        account: "a",
        key: JSON.stringify(ready("a")),
        data: [{ id: "secret" }],
        loadedAt: 5,
        usedAt: 5,
      });
      await store.setMeta("account", { ...a, timeZone: "UTC" });
      if (first === "session") h.client.setQueryData(["session"], b, { updatedAt: 10 });
      else h.client.setQueryData(ready("b"), [{ id: "mine" }], { updatedAt: 10 });
      await settle(h);
      expect((await store.allCopies()).map((copy) => copy.account)).toEqual(["b"]);
      expect(await store.getMeta("account")).toMatchObject({ id: "b" });
      h.saved.stop();
    });
  }
  test("a session write cut short by a switch in another tab never writes over the new account", async () => {
    const memory = createMemoryStore();
    const paused = pausable(memory);
    const hub = createCopiesHub();
    const one = await signedInAsA({ store: memory, channel: hub.connect() });
    const two = await signedInAsA({ store: paused.store, channel: hub.connect() });
    const put = paused.pauseNextPut();
    two.client.setQueryData(["session"], { ...a }, { updatedAt: 10 });
    await put.started;
    one.setPage(b);
    one.client.setQueryData(["session"], b, { updatedAt: 20 });
    await settle(one);
    put.release();
    await settle(one, two);
    expect((await memory.allCopies()).map((copy) => copy.account)).toEqual(["b"]);
    expect(await memory.getMeta("account")).toMatchObject({ id: "b" });
    expect(two.saved.accountNow()).toBeNull();
    one.saved.stop();
    two.saved.stop();
  });

  test("a tab told the browser now has another account saves nothing more of its own", async () => {
    const h = await signedInAsA();
    h.client.setQueryData(["session"], b, { updatedAt: 20 });
    h.setNow(baseNow + 4000);
    h.client.setQueryData(ready("a"), [{ id: "secret" }], { updatedAt: 30 });
    await settle(h);
    expect((await h.store.allCopies()).filter((copy) => copy.account === "a")).toEqual([]);
    expect(await h.store.getMeta("account")).toBeUndefined();
    h.saved.stop();
  });

  test("a slow load that the session's end overtakes shows and saves nothing", async () => {
    const memory = createMemoryStore();
    await memory.putCopy({
      account: "a",
      key: JSON.stringify(ready("a")),
      data: [{ id: "old" }],
      loadedAt: 20,
      usedAt: 20,
    });
    await memory.setMeta("account", { ...a, timeZone: "UTC" });
    await memory.setMeta("newestCopy", baseNow);
    const reading = deferred();
    const started = deferred();
    let first = true;
    const store: DeviceStore = {
      ...memory,
      async allCopies() {
        if (first) {
          first = false;
          started.resolve();
          await reading.promise;
        }
        return memory.allCopies();
      },
    };
    const h = setup({ store });
    const loading = h.saved.load();
    await started.promise;
    // The 300 ms wait gave up: listening starts, and the server says the session ended.
    h.saved.start();
    const ending = h.saved.ended();
    reading.resolve();
    expect(await loading).toBeNull();
    await ending;
    await settle(h);
    expect(h.client.getQueryData(["session"])).toBeUndefined();
    expect(h.client.getQueryData(ready("a"))).toBeUndefined();
    await expectNothingSaved(memory);
    h.saved.stop();
  });

  test("a sign-out clear that a new sign-in overtakes never tells the other tabs nobody is signed in", async () => {
    const memory = createMemoryStore();
    const paused = pausable(memory);
    const hub = createCopiesHub();
    const posts: Array<string | null> = [];
    const channel = hub.connect();
    const told: CopiesChannel = {
      post(account) {
        posts.push(account);
        channel.post(account);
      },
      listen: (listener) => channel.listen(listener),
    };
    const one = await signedInAsA({ store: paused.store, channel: told });
    const two = await signedInAsA({ store: memory, channel: hub.connect() });
    const put = paused.pauseNextPut();
    one.client.setQueryData(ready("a"), [{ id: "slow" }], { updatedAt: 10 });
    await put.started;
    const clearing = one.saved.clear();
    one.setPage(b);
    one.client.setQueryData(["session"], b, { updatedAt: 30 });
    put.release();
    await clearing;
    await settle(one, two);
    expect(posts.at(-1)).toBe("b");
    expect((await memory.allCopies()).map((copy) => copy.account)).toEqual(["b"]);
    one.saved.stop();
    two.saved.stop();
  });
});
