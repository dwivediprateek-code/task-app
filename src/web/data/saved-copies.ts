import type { QueryClient } from "@tanstack/react-query";
import {
  type DeviceStore,
  deviceStore,
  type StoredAccount,
  type StoredCopy,
} from "./device-store.ts";
import { queryClient } from "./query-client.ts";
import { type Account, pageAccountNow, restorePageAccount } from "./session.ts";
import { setToday, todayNow } from "./today.ts";

/**
 * AC-010.6 and AC-010.7 (D-114): the data behind the main screens, kept in the browser's own
 * database for one account, loaded before the first screen draws and cleared when privacy says.
 */
export type KeptKind = "always" | "recent";

type KeptKey = {
  kind: KeptKind;
  /** Where the account ID sits in the key, or `"session"` when it is the answer's account. */
  account: number | "session";
  matches: (key: readonly unknown[]) => boolean;
};

const isString = (value: unknown): value is string => typeof value === "string";

/** The one list of query keys that may be saved. Anything not here is never written. */
export const keptKeys: readonly KeptKey[] = [
  {
    kind: "always",
    account: "session",
    matches: (key) => key.length === 1 && key[0] === "session",
  },
  {
    kind: "always",
    account: 2,
    matches: (key) =>
      key[0] === "tasks" && key.length === 3 && isString(key[1]) && isString(key[2]),
  },
  {
    kind: "always",
    account: 1,
    matches: (key) =>
      ["places", "settings", "projects"].includes(String(key[0])) &&
      key.length === 2 &&
      isString(key[1]),
  },
  {
    kind: "always",
    account: 1,
    matches: (key) =>
      key[0] === "resets" && key.length === 3 && key[2] === "summary" && isString(key[1]),
  },
  {
    kind: "recent",
    account: 1,
    matches: (key) =>
      ["task", "project", "thought"].includes(String(key[0])) &&
      key.length === 3 &&
      isString(key[1]) &&
      isString(key[2]),
  },
];

export function keptKeyOf(key: readonly unknown[]): KeptKey | null {
  return keptKeys.find((entry) => entry.matches(key)) ?? null;
}

export const recentCopyLimit = 50;
export const copyAgeLimitMs = 30 * 24 * 60 * 60 * 1000;

type PageAccount = { id: string; email: string };

export type SavedCopiesOptions = {
  store: DeviceStore;
  client: QueryClient;
  now?: () => number;
  pageAccount?: () => PageAccount | null;
  setPageAccount?: (account: PageAccount) => void;
  today?: () => string;
  setToday?: (today: string) => void;
  deviceTimeZone?: () => string;
  /** Other tabs hear a confirmed sign-out, so none writes the old account back (AC-010.7). */
  channel?: CopiesChannel | undefined;
};

/** `BroadcastChannel("taskapp-copies")` in the browser; a fake in tests. */
export type CopiesChannel = {
  post: () => void;
  listen: (listener: () => void) => () => void;
};

function isStoredAccount(value: unknown): value is StoredAccount {
  if (typeof value !== "object" || value === null) return false;
  const account = value as Record<string, unknown>;
  return isString(account["id"]) && isString(account["email"]) && isString(account["timeZone"]);
}

function deviceTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone ?? "UTC";
  } catch {
    return "UTC";
  }
}

export function createSavedCopies({
  store,
  client,
  now = () => Date.now(),
  pageAccount = () => null,
  setPageAccount = () => undefined,
  today = () => todayNow(),
  setToday: setDay = () => undefined,
  deviceTimeZone: localZone = deviceTimeZone,
  channel,
}: SavedCopiesOptions) {
  let tail: Promise<unknown> = Promise.resolve();
  function serial<T>(task: () => Promise<T>): Promise<T> {
    const next = tail.then(task, task);
    tail = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }

  let savedAccountId: string | null = null;
  let savedAccount: StoredAccount | null = null;
  const lastWritten = new Map<string, number>();
  const loadedStamps = new Map<string, number>();
  const notedStamps = new Map<string, number>();
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  let generation = 0;
  let unsubscribe: (() => void) | null = null;
  let stopListening: (() => void) | null = null;
  /**
   * After another tab signs out, or the server says the session ended, nothing is saved until the
   * server names an account again (AC-010.7).
   */
  let held = false;

  function cancelTimers(): void {
    for (const timer of timers.values()) clearTimeout(timer);
    timers.clear();
  }

  async function clearStore(): Promise<void> {
    generation += 1;
    savedAccountId = null;
    savedAccount = null;
    lastWritten.clear();
    loadedStamps.clear();
    cancelTimers();
    await store.clearCopies();
    await store.deleteMeta("account");
    await store.deleteMeta("today");
    await store.deleteMeta("newestCopy");
  }

  async function removeSavedQueries(): Promise<void> {
    for (const query of [...client.getQueryCache().getAll()]) {
      if (query.queryKey.length === 1 && query.queryKey[0] === "session") continue;
      if (keptKeyOf(query.queryKey))
        client.removeQueries({ queryKey: query.queryKey, exact: true });
    }
  }

  async function clearData(removeQueries: boolean): Promise<void> {
    await clearStore();
    if (removeQueries) await removeSavedQueries();
  }

  function pruneRecent(copies: StoredCopy[], account: string): StoredCopy[] {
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

  async function writeCopy(
    queryKey: readonly unknown[],
    data: unknown,
    dataUpdatedAt: number,
    writtenAt: number,
  ): Promise<void> {
    const kept = keptKeyOf(queryKey);
    if (!kept) return;
    const serialized = JSON.stringify(queryKey);
    const page = pageAccount();

    if (kept.account === "session") {
      const account = data as Account | null;
      if (account === null) {
        await clearData(true);
        return;
      }
      if (!account || !isString(account.id) || !isString(account.email)) return;
      // A tab still showing another account neither saves nor clears: the tab that became this
      // account already cleared the old one's copies, and these may now be its (AC-010.7).
      if (page && page.id !== account.id) return;
      if (savedAccountId !== null && savedAccountId !== account.id) await clearData(true);
      held = false;
      savedAccountId = account.id;
      const zone = savedAccount?.id === account.id ? savedAccount.timeZone : localZone();
      savedAccount = { id: account.id, email: account.email, timeZone: zone };
      await store.putCopy({
        account: account.id,
        key: serialized,
        data: account,
        loadedAt: dataUpdatedAt,
        usedAt: writtenAt,
      });
      await store.setMeta("account", savedAccount);
      await store.setMeta("today", today());
      await store.setMeta("newestCopy", writtenAt);
      return;
    }

    const account = queryKey[kept.account];
    if (!isString(account)) return;
    if (held) return;
    // Only this page's own account is saved (AC-010.7).
    if (!page || page.id !== account) return;
    if (savedAccountId !== null && savedAccountId !== account) return;
    if (savedAccountId === null) {
      savedAccountId = account;
      savedAccount = { id: account, email: page.email, timeZone: localZone() };
      await store.setMeta("account", savedAccount);
    }

    await store.putCopy({
      account,
      key: serialized,
      data,
      loadedAt: dataUpdatedAt,
      usedAt: writtenAt,
    });
    await store.setMeta("today", today());
    await store.setMeta("newestCopy", writtenAt);

    // Keep the account's time zone with the saved account, for the offline "As of" line.
    if (queryKey[0] === "settings") {
      const zone = (data as { timeZone?: unknown } | undefined)?.timeZone;
      if (isString(zone)) {
        const storedAccount = await store.getMeta("account");
        const base = savedAccount ?? (isStoredAccount(storedAccount) ? storedAccount : null);
        if (base && base.id === account) {
          savedAccount = { ...base, timeZone: zone };
          await store.setMeta("account", savedAccount);
        }
      }
    }

    if (kept.kind === "recent") {
      const remove = pruneRecent(await store.allCopies(), account);
      for (const copy of remove) await store.deleteCopy(copy.account, copy.key);
    }
  }

  function writeWhenAllowed(
    queryKey: readonly unknown[],
    data: unknown,
    dataUpdatedAt: number,
  ): void {
    const serialized = JSON.stringify(queryKey);
    const timestamp = now();
    const last = lastWritten.get(serialized);
    // A different account in the session is never left waiting a second (AC-010.7).
    const switched =
      serialized === '["session"]' &&
      isString((data as Account | null)?.id) &&
      (data as Account).id !== savedAccountId;
    if (switched) {
      const pending = timers.get(serialized);
      if (pending !== undefined) clearTimeout(pending);
      timers.delete(serialized);
    }
    if (switched || last === undefined || timestamp - last >= 1000) {
      lastWritten.set(serialized, timestamp);
      const token = generation;
      const writtenAt = timestamp;
      void serial(async () => {
        if (token !== generation) return;
        await writeCopy(queryKey, data, dataUpdatedAt, writtenAt);
      }).catch(() => undefined);
      return;
    }
    if (timers.has(serialized)) return;
    const timer = setTimeout(
      () => {
        timers.delete(serialized);
        const query = client.getQueryCache().find({ queryKey, exact: true });
        if (query?.state.status !== "success") return;
        const writtenAt = now();
        lastWritten.set(serialized, writtenAt);
        const token = generation;
        void serial(async () => {
          if (token !== generation) return;
          await writeCopy(queryKey, query.state.data, query.state.dataUpdatedAt, writtenAt);
        }).catch(() => undefined);
      },
      1000 - (timestamp - last),
    );
    timers.set(serialized, timer);
  }

  async function loadNow(): Promise<StoredAccount | null> {
    const [copies, accountRaw, todayRaw, newestRaw] = await Promise.all([
      store.allCopies(),
      store.getMeta("account"),
      store.getMeta("today"),
      store.getMeta("newestCopy"),
    ]);
    const account = isStoredAccount(accountRaw) ? accountRaw : null;
    const newest =
      typeof newestRaw === "number"
        ? newestRaw
        : copies.reduce((latest, copy) => Math.max(latest, copy.usedAt), 0);
    const tooOld = newest > 0 && now() - newest > copyAgeLimitMs;
    if (!account || tooOld || copies.length === 0) {
      if (
        copies.length > 0 ||
        accountRaw !== undefined ||
        todayRaw !== undefined ||
        newestRaw !== undefined
      ) {
        await clearData(false);
      }
      return null;
    }

    // AC-010.7: the server answered before this load finished. An ended session or another
    // account means these copies are no longer this browser's to show, so they go.
    const answered = client.getQueryState<Account | null>(["session"]);
    if (answered && answered.dataUpdatedAt > 0) {
      const live = answered.data;
      if (!live || live.id !== account.id) {
        await clearData(false);
        return null;
      }
    }

    // Copies for another account never load (AC-010.7).
    const mine = copies.filter((copy) => copy.account === account.id);
    let newestLoadedAt = 0;
    for (const copy of mine) {
      let key: unknown[];
      try {
        key = JSON.parse(copy.key) as unknown[];
      } catch {
        continue;
      }
      if (!Array.isArray(key) || !keptKeyOf(key)) {
        await store.deleteCopy(copy.account, copy.key);
        continue;
      }
      // A fresher answer that arrived during a slow load is never replaced by an older copy.
      if ((client.getQueryState(key)?.dataUpdatedAt ?? 0) > 0) continue;
      client.setQueryData(key, copy.data, { updatedAt: copy.loadedAt });
      loadedStamps.set(JSON.stringify(key), copy.loadedAt);
      newestLoadedAt = Math.max(newestLoadedAt, copy.loadedAt);
    }

    savedAccountId = account.id;
    savedAccount = account;
    setPageAccount({ id: account.id, email: account.email });
    if (isString(todayRaw)) setDay(todayRaw);

    const session = client.getQueryData<Account | null>(["session"]);
    if (!session || session.id !== account.id) {
      client.setQueryData(
        ["session"],
        { id: account.id, email: account.email },
        {
          updatedAt: newestLoadedAt || newest,
        },
      );
    }
    return account;
  }

  function noteQuery(queryKey: readonly unknown[], data: unknown, dataUpdatedAt: number): void {
    // Only a fresh answer counts; a query marked stale or refetching keeps its old stamp.
    const noted = JSON.stringify(queryKey);
    if (notedStamps.get(noted) === dataUpdatedAt) return;
    notedStamps.set(noted, dataUpdatedAt);
    if (queryKey.length === 1 && queryKey[0] === "session") {
      const account = data as Account | null;
      if (account === null) {
        // Held from now, not from when the clearing ends: a screen's query that starts loading
        // meanwhile would otherwise look like a fresh answer and put its copy back.
        held = true;
        const token = generation;
        void serial(async () => {
          if (token !== generation) return;
          await clearData(true);
        }).catch(() => undefined);
        return;
      }
    }
    const kept = keptKeyOf(queryKey);
    if (!kept) return;
    // Loading a saved copy into the query client is not a fresh answer from the server.
    if (loadedStamps.get(JSON.stringify(queryKey)) === dataUpdatedAt) return;
    writeWhenAllowed(queryKey, data, dataUpdatedAt);
  }

  return {
    /** AC-010.6: puts saved copies into the query client before the first screen draws. */
    async load(): Promise<StoredAccount | null> {
      return await serial(loadNow);
    },
    /** Starts listening to successful answers. Call after `load`. */
    start(): void {
      if (unsubscribe) return;
      stopListening =
        channel?.listen(() => {
          // Another tab confirmed a sign-out and cleared the device: save nothing more until a
          // session answer names an account. This tab learns of it at its next request (AC-001.12).
          held = true;
          generation += 1;
          savedAccountId = null;
          savedAccount = null;
          lastWritten.clear();
          cancelTimers();
        }) ?? null;
      unsubscribe = client.getQueryCache().subscribe((event) => {
        if (event.type !== "updated" && event.type !== "added") return;
        if (event.query.state.status !== "success") return;
        noteQuery(event.query.queryKey, event.query.state.data, event.query.state.dataUpdatedAt);
      });
    },
    stop(): void {
      unsubscribe?.();
      unsubscribe = null;
      stopListening?.();
      stopListening = null;
      cancelTimers();
    },
    /** AC-010.4 and AC-010.7: removes every saved copy and the saved account from the device. */
    async clear(): Promise<void> {
      await serial(() => clearData(true));
      channel?.post();
    },
    /** The saved account loaded at start or written since, for the offline screens. */
    accountNow: (): StoredAccount | null => savedAccount,
    idle: async (): Promise<void> => {
      await serial(async () => undefined);
    },
  };
}

function browserCopiesChannel(): CopiesChannel | undefined {
  if (typeof BroadcastChannel === "undefined") return undefined;
  const bus = new BroadcastChannel("taskapp-copies");
  return {
    post: () => bus.postMessage("signed-out"),
    listen(listener) {
      const heard = () => listener();
      bus.addEventListener("message", heard);
      return () => bus.removeEventListener("message", heard);
    },
  };
}

export const savedCopies = createSavedCopies({
  channel: browserCopiesChannel(),
  store: deviceStore,
  client: queryClient,
  pageAccount: pageAccountNow,
  setPageAccount: restorePageAccount,
  today: todayNow,
  setToday,
  deviceTimeZone,
});

/** AC-010.6: awaited before the first render, with a 300 ms limit set by main.tsx. */
export function loadSavedCopies(): Promise<StoredAccount | null> {
  return savedCopies.load();
}

export function startSavedCopies(): void {
  savedCopies.start();
}

export function clearSavedCopies(): Promise<void> {
  return savedCopies.clear();
}

export function savedAccountNow(): StoredAccount | null {
  return savedCopies.accountNow();
}
