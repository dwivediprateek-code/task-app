import { type IDBPDatabase, openDB } from "idb";
import { useSyncExternalStore } from "react";

/** One unsent thought as the device keeps it, before the server has it (AC-010.1). */
export type StoredThought = {
  id: string;
  account: string;
  words: string;
  note: string;
  status: "waiting" | "refused";
  addedAt: number;
  /** Older first: addedAt, then id to break ties. */
  order: number;
};

/** One saved answer for a screen, labelled with its account (AC-010.6, AC-010.7). */
export type StoredCopy = {
  account: string;
  /** The query key as JSON. */
  key: string;
  data: unknown;
  loadedAt: number;
  usedAt: number;
};

export type StoredAccount = { id: string; email: string; timeZone: string };

/**
 * The one door to the browser's own database. Everything is plain async functions, so the queue
 * and saved copies can be tested with the memory store and only this file touches IndexedDB.
 */
export type DeviceStore = {
  allThoughts: () => Promise<StoredThought[]>;
  putThought: (thought: StoredThought) => Promise<void>;
  deleteThought: (id: string) => Promise<void>;
  deleteThoughts: (ids: readonly string[]) => Promise<void>;
  clearThoughts: () => Promise<void>;
  deleteThoughtsFor: (account: string) => Promise<void>;
  deleteThoughtsNotFor: (account: string) => Promise<void>;
  allCopies: () => Promise<StoredCopy[]>;
  putCopy: (copy: StoredCopy) => Promise<void>;
  deleteCopy: (account: string, key: string) => Promise<void>;
  clearCopies: () => Promise<void>;
  /**
   * AC-010.7: removes the saved copies, the saved account and its day in one step, so a page that
   * closes halfway can't leave some behind. With `keep`, that account's own stay.
   */
  clearSaved: (keep: string | null) => Promise<void>;
  getMeta: (name: string) => Promise<unknown>;
  setMeta: (name: string, value: unknown) => Promise<void>;
  deleteMeta: (name: string) => Promise<void>;
  clearAll: () => Promise<void>;
};

/** AC-010.2: oldest first, with the ID breaking a tie inside one millisecond. */
export function compareThoughtOrder(a: StoredThought, b: StoredThought): number {
  return a.order - b.order || a.id.localeCompare(b.id);
}

const savedMeta = ["account", "today", "newestCopy"] as const;

function isMetaFor(account: unknown, keep: string | null): boolean {
  return keep !== null && (account as { id?: unknown } | null | undefined)?.id === keep;
}

function copyKey(account: string, key: string): string {
  return `${account}\u0000${key}`;
}

/** AC-010.8: when storage can't be opened or written, the app keeps running from memory. */
export function createMemoryStore(): DeviceStore {
  const thoughts = new Map<string, StoredThought>();
  const copies = new Map<string, StoredCopy>();
  const meta = new Map<string, unknown>();

  return {
    async allThoughts() {
      return [...thoughts.values()].sort(compareThoughtOrder);
    },
    async putThought(thought) {
      thoughts.set(thought.id, { ...thought });
    },
    async deleteThought(id) {
      thoughts.delete(id);
    },
    async deleteThoughts(ids) {
      for (const id of ids) thoughts.delete(id);
    },
    async clearThoughts() {
      thoughts.clear();
    },
    async deleteThoughtsFor(account) {
      for (const [id, thought] of thoughts) {
        if (thought.account === account) thoughts.delete(id);
      }
    },
    async deleteThoughtsNotFor(account) {
      for (const [id, thought] of thoughts) {
        if (thought.account !== account) thoughts.delete(id);
      }
    },
    async allCopies() {
      return [...copies.values()].map((copy) => ({ ...copy }));
    },
    async putCopy(copy) {
      copies.set(copyKey(copy.account, copy.key), { ...copy });
    },
    async deleteCopy(account, key) {
      copies.delete(copyKey(account, key));
    },
    async clearCopies() {
      copies.clear();
    },
    async clearSaved(keep) {
      for (const [id, copy] of copies) if (copy.account !== keep) copies.delete(id);
      if (isMetaFor(meta.get("account"), keep)) return;
      for (const name of savedMeta) meta.delete(name);
    },
    async getMeta(name) {
      return meta.get(name);
    },
    async setMeta(name, value) {
      meta.set(name, value);
    },
    async deleteMeta(name) {
      meta.delete(name);
    },
    async clearAll() {
      thoughts.clear();
      copies.clear();
      meta.clear();
    },
  };
}

type Schema = {
  thoughts: { key: string; value: StoredThought };
  copies: { key: [string, string]; value: StoredCopy };
  meta: { key: string; value: unknown };
};

export type SchemaDatabase = Pick<IDBPDatabase<Schema>, "objectStoreNames" | "createObjectStore">;

/**
 * ADR 0010 and AC-010.10: creates version 1's stores only for a new database. A later version's
 * upgrade opens version 1 and leaves the thoughts in place, never recreating or clearing them.
 */
export function upgradeSchema(db: SchemaDatabase, oldVersion: number): void {
  if (oldVersion < 1) {
    db.createObjectStore("thoughts", { keyPath: "id" });
    db.createObjectStore("copies", { keyPath: ["account", "key"] });
    db.createObjectStore("meta");
  }
}

/** ADR 0010: the database `taskapp` version 1. Every later version must open and carry it forward. */
export async function openIdbStore(): Promise<DeviceStore> {
  const database = await openDB<Schema>("taskapp", 1, {
    upgrade(db, oldVersion) {
      upgradeSchema(db, oldVersion);
    },
  });

  return {
    async allThoughts() {
      const list = await database.getAll("thoughts");
      return list.sort(compareThoughtOrder);
    },
    async putThought(thought) {
      // AC-010.1: committed at once rather than when the page next idles, so a thought is on the
      // device as early as the browser allows.
      const tx = database.transaction("thoughts", "readwrite", { durability: "strict" });
      const written = tx.store.put({ ...thought });
      // Older browsers without commit() still finish the write when the page idles.
      if (typeof tx.commit === "function") tx.commit();
      await Promise.all([written, tx.done]);
    },
    async deleteThought(id) {
      await database.delete("thoughts", id);
    },
    async deleteThoughts(ids) {
      const tx = database.transaction("thoughts", "readwrite");
      await Promise.all([...ids.map((id) => tx.store.delete(id)), tx.done]);
    },
    async clearThoughts() {
      await database.clear("thoughts");
    },
    async deleteThoughtsFor(account) {
      const tx = database.transaction("thoughts", "readwrite");
      for (const thought of await tx.store.getAll()) {
        if (thought.account === account) await tx.store.delete(thought.id);
      }
      await tx.done;
    },
    async deleteThoughtsNotFor(account) {
      const tx = database.transaction("thoughts", "readwrite");
      for (const thought of await tx.store.getAll()) {
        if (thought.account !== account) await tx.store.delete(thought.id);
      }
      await tx.done;
    },
    async allCopies() {
      return database.getAll("copies");
    },
    async putCopy(copy) {
      await database.put("copies", { ...copy });
    },
    async deleteCopy(account, key) {
      await database.delete("copies", [account, key]);
    },
    async clearCopies() {
      await database.clear("copies");
    },
    async clearSaved(keep) {
      const tx = database.transaction(["copies", "meta"], "readwrite");
      const copies = tx.objectStore("copies");
      const meta = tx.objectStore("meta");
      if (keep === null) await copies.clear();
      else {
        for (const key of await copies.getAllKeys()) {
          if (key[0] !== keep) await copies.delete(key);
        }
      }
      if (!isMetaFor(await meta.get("account"), keep)) {
        for (const name of savedMeta) await meta.delete(name);
      }
      await tx.done;
    },
    async getMeta(name) {
      return database.get("meta", name);
    },
    async setMeta(name, value) {
      await database.put("meta", value, name);
    },
    async deleteMeta(name) {
      await database.delete("meta", name);
    },
    async clearAll() {
      const tx = database.transaction(["thoughts", "copies", "meta"], "readwrite");
      await Promise.all([
        tx.objectStore("thoughts").clear(),
        tx.objectStore("copies").clear(),
        tx.objectStore("meta").clear(),
        tx.done,
      ]);
    },
  };
}

/** A full disk has its own rule: make room by dropping saved copies, then try once more. */
function isFullDisk(error: unknown): boolean {
  const name = (error as { name?: unknown } | null)?.name;
  return name === "QuotaExceededError" || name === "NS_ERROR_DOM_QUOTA_REACHED";
}

export type ResilientDeviceStore = DeviceStore & {
  /** False once this page has fallen back to memory, until it opens again. */
  isPersistent: () => boolean;
  subscribe: (listener: () => void) => () => void;
  /** Opens the database now, so a browser that refuses it falls back before the first write. */
  start: () => Promise<void>;
};

/**
 * Opens the real store, and falls back to memory for this page when it can't be opened or written.
 * AC-010.8: a full disk clears saved copies and tries once more before giving up.
 */
export function createResilientDeviceStore(
  openPersistent: () => Promise<DeviceStore>,
): ResilientDeviceStore {
  const memory = createMemoryStore();
  let persistent: DeviceStore | undefined;
  let opening: Promise<DeviceStore | null> | null = null;
  let fallback = false;
  const listeners = new Set<() => void>();

  function fallBack(): void {
    if (fallback) return;
    fallback = true;
    persistent = undefined;
    for (const listener of listeners) listener();
  }

  async function target(): Promise<DeviceStore> {
    if (fallback) return memory;
    if (persistent) return persistent;
    if (!opening) {
      opening = openPersistent()
        .then((store) => {
          if (fallback) return null;
          persistent = store;
          return store;
        })
        .catch(() => {
          fallBack();
          return null;
        });
    }
    const store = await opening;
    return store && !fallback ? store : memory;
  }

  async function run<T>(operation: (store: DeviceStore) => Promise<T>): Promise<T> {
    if (fallback) return operation(memory);
    const store = await target();
    if (store === memory) return operation(memory);
    try {
      return await operation(store);
    } catch (error) {
      if (isFullDisk(error)) {
        try {
          await store.clearCopies();
          return await operation(store);
        } catch {
          // Still full or broken: keep what this page already has in memory and fall back.
        }
      }
      // Keep the thoughts this page can still read, so nothing waiting disappears with the store.
      try {
        for (const thought of await store.allThoughts()) await memory.putThought(thought);
      } catch {
        // The store is unreadable, so memory starts with what this page writes next.
      }
      fallBack();
      return operation(memory);
    }
  }

  /**
   * AC-010.8: a saved copy is only a convenience. If it can't be written, even after clearing the
   * others to make room, it is dropped, and thoughts keep using the device.
   */
  async function runCopyWrite(operation: (store: DeviceStore) => Promise<void>): Promise<void> {
    if (fallback) return operation(memory);
    const store = await target();
    if (store === memory) return operation(memory);
    try {
      await operation(store);
    } catch (error) {
      if (!isFullDisk(error)) return;
      try {
        await store.clearCopies();
        await operation(store);
      } catch {
        // Still no room: this copy is left out.
      }
    }
  }

  const store: DeviceStore = {
    allThoughts: () => run((inner) => inner.allThoughts()),
    putThought: (thought) => run((inner) => inner.putThought(thought)),
    deleteThought: (id) => run((inner) => inner.deleteThought(id)),
    deleteThoughts: (ids) => run((inner) => inner.deleteThoughts(ids)),
    clearThoughts: () => run((inner) => inner.clearThoughts()),
    deleteThoughtsFor: (account) => run((inner) => inner.deleteThoughtsFor(account)),
    deleteThoughtsNotFor: (account) => run((inner) => inner.deleteThoughtsNotFor(account)),
    allCopies: () => run((inner) => inner.allCopies()),
    putCopy: (copy) => runCopyWrite((inner) => inner.putCopy(copy)),
    deleteCopy: (account, key) => run((inner) => inner.deleteCopy(account, key)),
    clearCopies: () => run((inner) => inner.clearCopies()),
    clearSaved: (keep) => run((inner) => inner.clearSaved(keep)),
    getMeta: (name) => run((inner) => inner.getMeta(name)),
    setMeta: (name, value) => run((inner) => inner.setMeta(name, value)),
    deleteMeta: (name) => run((inner) => inner.deleteMeta(name)),
    clearAll: () => run((inner) => inner.clearAll()),
  };

  return {
    ...store,
    isPersistent: () => !fallback,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    async start() {
      await target();
    },
  };
}

/** The page's one store. Opening starts before the first screen asks for saved copies. */
export const deviceStore = createResilientDeviceStore(openIdbStore);

/** AC-010.8: the screens show one warning when this browser can't keep thoughts. */
export function useDeviceStoreFallback(): boolean {
  return useSyncExternalStore(
    deviceStore.subscribe,
    () => !deviceStore.isPersistent(),
    () => false,
  );
}
