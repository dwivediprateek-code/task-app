import type { QueryClient } from "@tanstack/react-query";
import {
  type DeviceStore,
  deviceStore,
  type StoredAccount,
  type StoredCopy,
} from "./device-store.ts";
import { queryClient } from "./query-client.ts";
import { type Account, pageAccountNow, restorePageAccount, whenSessionEnds } from "./session.ts";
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
  /** Other tabs hear a sign-out, an ended session or a new account, so none writes the old one back. */
  channel?: CopiesChannel | undefined;
};

/**
 * `BroadcastChannel("taskapp-copies")` in the browser; a fake in tests. The message is the account
 * the browser now has, or null when it has none.
 */
export type CopiesChannel = {
  post: (account: string | null) => void;
  listen: (listener: (account: string | null) => void) => () => void;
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
   * After a sign-out, an ended session or a switch in another tab, nothing is saved until the
   * server names this page's account again (AC-010.7).
   */
  let held = false;
  /** The account last named to or by the other tabs; undefined until anything is known. */
  let lastSession: string | null | undefined;
  const sessionFilter = { queryKey: ["session"], exact: true };

  function cancelTimers(): void {
    for (const timer of timers.values()) clearTimeout(timer);
    timers.clear();
  }

  /** Cancels every write asked for so far. One already running ends before the next serial task. */
  function dropWrites(): void {
    generation += 1;
    savedAccountId = null;
    savedAccount = null;
    lastWritten.clear();
    cancelTimers();
  }

  /**
   * At once, not in turn: a clear queued behind this may only start after somebody has signed in
   * again, and must not cancel what that sign-in saves (AC-010.7).
   */
  function endAccount(): void {
    held = true;
    dropWrites();
  }

  /** Takes its turn after any write already running, so nothing that write leaves stays. */
  function clearStore(keep: string | null = null): Promise<void> {
    return serial(() => store.clearSaved(keep));
  }

  function removeSavedQueries(keep: string | null = null): void {
    for (const query of [...client.getQueryCache().getAll()]) {
      const kept = keptKeyOf(query.queryKey);
      if (!kept || kept.account === "session") continue;
      if (keep !== null && query.queryKey[kept.account] === keep) continue;
      client.removeQueries({ queryKey: query.queryKey, exact: true });
    }
  }

  /** True once per change of account, so a signed-out page's minute checks say nothing. */
  function isNewSession(account: string | null): boolean {
    if (lastSession === account) return false;
    lastSession = account;
    return true;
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
      if (!account || !isString(account.id) || !isString(account.email)) return;
      if (held) return;
      // A tab still showing another account neither saves nor clears: the tab that became this
      // account already cleared the old one's copies, and these may now be its (AC-010.7).
      if (page && page.id !== account.id) return;
      // Another tab may have left an account's copies here that this one never loaded.
      if (savedAccountId !== account.id) await store.clearSaved(account.id);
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
      await store.clearSaved(account);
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
        dropWrites();
        await store.clearSaved(null);
      }
      return null;
    }

    // AC-010.7: the server answered before this load finished. An ended session or another
    // account means these copies are no longer this browser's to show, so they go.
    const answered = client.getQueryState<Account | null>(["session"]);
    if (answered && answered.dataUpdatedAt > 0) {
      const live = answered.data;
      if (!live || live.id !== account.id) {
        dropWrites();
        await store.clearSaved(null);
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
      const updatedAt = newestLoadedAt || newest;
      client.setQueryData(["session"], { id: account.id, email: account.email }, { updatedAt });
      // Made here, so it must never pass for the server naming this account.
      loadedStamps.set('["session"]', updatedAt);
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
        endAccount();
        // A check sent before this answer may still name the account. Without `revert: false`,
        // cancelling it would itself put that account back.
        if (client.getQueryState(queryKey)?.fetchStatus === "fetching") {
          void client.cancelQueries(sessionFilter, { revert: false });
        }
        removeSavedQueries();
        const tell = isNewSession(null);
        void clearStore()
          .then(() => {
            if (tell) channel?.post(null);
          })
          .catch(() => undefined);
        return;
      }
      if (loadedStamps.get(noted) === dataUpdatedAt) return;
      if (!account || !isString(account.id)) return;
      const page = pageAccount();
      if (page && page.id !== account.id) return;
      // Released here and not by the write below, which a clear can cancel.
      held = false;
      if (savedAccountId !== null && savedAccountId !== account.id) {
        dropWrites();
        removeSavedQueries(account.id);
      }
      if (isNewSession(account.id)) channel?.post(account.id);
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
        channel?.listen((account) => {
          lastSession = account;
          if (account === null || pageAccount()?.id !== account) {
            // Save nothing more until a new session answer names this page's account. A check
            // already on its way may name the old one, so it is asked again.
            endAccount();
            if (client.getQueryState(["session"])?.fetchStatus === "fetching") {
              void client
                .cancelQueries(sessionFilter)
                .then(() => client.invalidateQueries(sessionFilter));
            }
          }
          // A write of this tab's may have landed after the other tab cleared.
          void clearStore(account).catch(() => undefined);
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
      endAccount();
      lastSession = null;
      // A check sent before the sign-out may still name the account.
      void client.cancelQueries(sessionFilter);
      await clearStore();
      if (held) removeSavedQueries();
      channel?.post(null);
    },
    /**
     * AC-010.7: the server says the session ended. Resolves once the device is clear. The screens'
     * queries go later, with the null answer: removed now, mounted screens would ask again.
     */
    async ended(): Promise<void> {
      endAccount();
      const tell = isNewSession(null);
      // A device that can't be cleared must still be able to reach sign-in.
      await clearStore().catch(() => undefined);
      if (tell) channel?.post(null);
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
    post: (account) => bus.postMessage({ account }),
    listen(listener) {
      // Anything unreadable, such as an older tab's message, counts as signed out.
      const heard = (event: MessageEvent) => {
        const account = (event.data as { account?: unknown } | null)?.account;
        listener(isString(account) ? account : null);
      };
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
  whenSessionEnds(() => savedCopies.ended());
  savedCopies.start();
}

export function clearSavedCopies(): Promise<void> {
  return savedCopies.clear();
}

export function savedAccountNow(): StoredAccount | null {
  return savedCopies.accountNow();
}
