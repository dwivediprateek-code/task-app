import { QueryClient } from "@tanstack/react-query";
import { afterEach, describe, expect, test, vi } from "vitest";
import { createMemoryStore, type DeviceStore } from "./device-store.ts";
import { createSavedCopies, keptKeyOf, keptKeys } from "./saved-copies.ts";

const day = 24 * 60 * 60 * 1000;
const baseNow = Date.UTC(2026, 11, 16, 10, 42);

function setup(
  options: {
    store?: DeviceStore;
    now?: () => number;
    client?: QueryClient;
    page?: { id: string; email: string } | null;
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

afterEach(() => {
  vi.useRealTimers();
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
