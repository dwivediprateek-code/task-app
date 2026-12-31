import { describe, expect, test } from "vitest";
import {
  compareThoughtOrder,
  createMemoryStore,
  createResilientDeviceStore,
  type DeviceStore,
  type StoredThought,
  upgradeSchema,
} from "./device-store.ts";

const thought = (id: string, order: number, account = "account-a"): StoredThought => ({
  id,
  account,
  words: id,
  note: "",
  status: "waiting",
  addedAt: order,
  order,
});

describe("the memory device store behaves like the browser's database", () => {
  test("thoughts come back oldest first, with the ID breaking a tie", async () => {
    const store = createMemoryStore();
    await store.putThought(thought("b", 100));
    await store.putThought(thought("a", 100));
    await store.putThought(thought("c", 50));
    const all = await store.allThoughts();
    expect(all.map((entry) => entry.id)).toEqual(["c", "a", "b"]);
    const sorted = [...all].sort(compareThoughtOrder);
    expect(sorted.map((entry) => entry.id)).toEqual(["c", "a", "b"]);
  });

  test("a thought is replaced by its own ID, and deleting removes it", async () => {
    const store = createMemoryStore();
    await store.putThought(thought("one", 1));
    await store.putThought({ ...thought("one", 1), status: "refused" });
    expect(await store.allThoughts()).toHaveLength(1);
    expect((await store.allThoughts())[0]?.status).toBe("refused");
    await store.deleteThought("one");
    expect(await store.allThoughts()).toEqual([]);
  });

  test("clearing by account keeps another account's thoughts", async () => {
    const store = createMemoryStore();
    await store.putThought(thought("a1", 1, "account-a"));
    await store.putThought(thought("b1", 2, "account-b"));
    await store.deleteThoughtsFor("account-a");
    expect((await store.allThoughts()).map((entry) => entry.id)).toEqual(["b1"]);
    await store.putThought(thought("a2", 3, "account-a"));
    await store.deleteThoughtsNotFor("account-b");
    expect((await store.allThoughts()).map((entry) => entry.id)).toEqual(["b1"]);
  });

  test("copies are keyed by account and query key, and meta by name", async () => {
    const store = createMemoryStore();
    await store.putCopy({
      account: "account-a",
      key: '["session"]',
      data: null,
      loadedAt: 1,
      usedAt: 1,
    });
    await store.putCopy({
      account: "account-b",
      key: '["session"]',
      data: { id: "account-b" },
      loadedAt: 2,
      usedAt: 2,
    });
    expect(await store.allCopies()).toHaveLength(2);
    await store.deleteCopy("account-a", '["session"]');
    expect((await store.allCopies()).map((copy) => copy.account)).toEqual(["account-b"]);
    await store.setMeta("today", "2026-12-16");
    expect(await store.getMeta("today")).toBe("2026-12-16");
    await store.deleteMeta("today");
    expect(await store.getMeta("today")).toBeUndefined();
    await store.putThought(thought("kept", 1));
    await store.clearAll();
    expect(await store.allThoughts()).toEqual([]);
    expect(await store.allCopies()).toEqual([]);
  });

  test("clearing saved copies keeps one account's copies and meta, and every thought", async () => {
    const store = createMemoryStore();
    const copy = (account: string) => ({
      account,
      key: '["session"]',
      data: null,
      loadedAt: 1,
      usedAt: 1,
    });
    await store.putCopy(copy("account-a"));
    await store.putCopy(copy("account-b"));
    await store.putThought(thought("waiting", 1));
    await store.setMeta("account", { id: "account-b", email: "b@example.com", timeZone: "UTC" });
    await store.setMeta("today", "2026-12-16");
    await store.clearSaved("account-b");
    expect((await store.allCopies()).map((each) => each.account)).toEqual(["account-b"]);
    expect(await store.getMeta("account")).toMatchObject({ id: "account-b" });
    expect(await store.getMeta("today")).toBe("2026-12-16");
    await store.clearSaved("account-a");
    expect(await store.allCopies()).toEqual([]);
    expect(await store.getMeta("account")).toBeUndefined();
    expect(await store.getMeta("today")).toBeUndefined();
    expect((await store.allThoughts()).map((each) => each.id)).toEqual(["waiting"]);
    await store.putCopy(copy("account-a"));
    await store.clearSaved(null);
    expect(await store.allCopies()).toEqual([]);
  });
});

describe("AC-010.8 when the browser's storage fails", () => {
  test("a full disk clears saved copies and tries the write once more", async () => {
    const base = createMemoryStore();
    await base.putCopy({ account: "a", key: "[]", data: {}, loadedAt: 1, usedAt: 1 });
    let puts = 0;
    let cleared = false;
    const persistent: DeviceStore = {
      ...base,
      async putCopy(copy) {
        await base.putCopy(copy);
      },
      async allCopies() {
        return base.allCopies();
      },
      async clearCopies() {
        cleared = true;
        await base.clearCopies();
      },
      async putThought(value) {
        puts += 1;
        if (puts === 1) throw new DOMException("full", "QuotaExceededError");
        await base.putThought(value);
      },
    };
    const store = createResilientDeviceStore(async () => persistent);
    await store.putThought(thought("one", 1));
    expect(cleared).toBe(true);
    expect(store.isPersistent()).toBe(true);
    expect(puts).toBe(2);
    expect(await base.allCopies()).toEqual([]);
    expect((await store.allThoughts()).map((entry) => entry.id)).toEqual(["one"]);
  });

  test("when the disk stays full the page falls back to memory and keeps its thoughts", async () => {
    const saved = createMemoryStore();
    await saved.putThought(thought("earlier", 1));
    const persistent: DeviceStore = {
      ...saved,
      async allThoughts() {
        return saved.allThoughts();
      },
      async putThought() {
        throw new DOMException("full", "QuotaExceededError");
      },
      async clearCopies() {
        throw new DOMException("full", "QuotaExceededError");
      },
    };
    const store = createResilientDeviceStore(async () => persistent);
    await store.putThought(thought("now", 2));
    expect(store.isPersistent()).toBe(false);
    expect((await store.allThoughts()).map((entry) => entry.id)).toEqual(["earlier", "now"]);
  });

  test("a saved copy too big for a full disk is dropped, and thoughts stay on the device", async () => {
    const base = createMemoryStore();
    await base.putCopy({ account: "a", key: "[1]", data: {}, loadedAt: 1, usedAt: 1 });
    const persistent: DeviceStore = {
      ...base,
      async allCopies() {
        return base.allCopies();
      },
      async clearCopies() {
        await base.clearCopies();
      },
      async putCopy() {
        throw new DOMException("full", "QuotaExceededError");
      },
      async putThought(value) {
        await base.putThought(value);
      },
      async allThoughts() {
        return base.allThoughts();
      },
    };
    const store = createResilientDeviceStore(async () => persistent);
    await store.putCopy({ account: "a", key: "[2]", data: {}, loadedAt: 2, usedAt: 2 });
    expect(store.isPersistent()).toBe(true);
    expect(await base.allCopies()).toEqual([]);
    await store.putThought(thought("one", 1));
    expect((await base.allThoughts()).map((entry) => entry.id)).toEqual(["one"]);
  });

  test("a browser that refuses to open the database runs on memory from the start", async () => {
    const store = createResilientDeviceStore(async () => {
      throw new DOMException("blocked", "SecurityError");
    });
    await store.start();
    expect(store.isPersistent()).toBe(false);
    await store.putThought(thought("one", 1));
    expect((await store.allThoughts()).map((entry) => entry.id)).toEqual(["one"]);
  });
});

describe("AC-010.10 a later version keeps version 1's thoughts", () => {
  test("opening version 1 under a later upgrade creates nothing and leaves every thought alone", () => {
    const stores = new Map<string, unknown>([
      ["thoughts", new Map([["one", thought("one", 1)]])],
      ["copies", new Map()],
      ["meta", new Map()],
    ]);
    const fake = {
      objectStoreNames: { contains: (name: string) => stores.has(name) },
      createObjectStore: (name: string) => {
        stores.set(name, new Map());
        return {};
      },
    };
    upgradeSchema(fake as unknown as Parameters<typeof upgradeSchema>[0], 1);
    const thoughts = stores.get("thoughts") as Map<string, StoredThought>;
    expect(thoughts.get("one")).toEqual(thought("one", 1));

    const empty = new Map<string, unknown>();
    const fresh = {
      objectStoreNames: { contains: (name: string) => empty.has(name) },
      createObjectStore: (name: string) => {
        empty.set(name, new Map());
        return {};
      },
    };
    upgradeSchema(fresh as unknown as Parameters<typeof upgradeSchema>[0], 0);
    expect([...empty.keys()].sort()).toEqual(["copies", "meta", "thoughts"]);
  });
});
