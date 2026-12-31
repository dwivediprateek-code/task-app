import { isString, keptKeyOf, recentCopyLimit } from "./kept-keys.ts";

/**
 * The records the device keeps and the helpers both stores share (memory and IndexedDB).
 * Split out of device-store.ts so each file stays reviewable.
 */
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

export function isStoredAccount(value: unknown): value is StoredAccount {
  if (typeof value !== "object" || value === null) return false;
  const account = value as Record<string, unknown>;
  return isString(account["id"]) && isString(account["email"]) && isString(account["timeZone"]);
}

/**
 * The one door to the browser's own database. Everything is plain async functions, so the queue
 * and saved copies can be tested with the memory store and only device-store.ts touches IndexedDB.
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

export const savedMeta = ["account", "today", "newestCopy"] as const;

export function isMetaFor(account: unknown, keep: string | null): boolean {
  return keep !== null && (account as { id?: unknown } | null | undefined)?.id === keep;
}

export function copyKey(account: string, key: string): string {
  return `${account}\u0000${key}`;
}

/** An account's recent-page copies past the newest 50, least recently used first (AC-010.7). */
export function oldRecentCopies(copies: StoredCopy[], account: string): StoredCopy[] {
  const recent = copies
    .filter((copy) => {
      if (copy.account !== account) return false;
      try {
        return keptKeyOf(JSON.parse(copy.key) as unknown[])?.kind === "recent";
      } catch {
        return false;
      }
    })
    .sort((a, b) => a.usedAt - b.usedAt || a.key.localeCompare(b.key));
  return recent.slice(0, Math.max(0, recent.length - recentCopyLimit));
}
