import { useSyncExternalStore } from "react";

/**
 * AC-010.6: "offline" is a connection problem, not the browser's own online flag: a request that
 * didn't arrive, got no answer in 10 seconds, got an answer that isn't this app's, or got a 5xx.
 * D-104 and D-112: it is one state every screen reads.
 */
export type ConnectionState = {
  online: boolean;
  /** When the current state began, in milliseconds. */
  since: number;
};

export type Connection = {
  getSnapshot: () => ConnectionState;
  subscribe: (listener: () => void) => () => void;
  /** An answer arrived: only our app's own answer, and not a server error, means connected. */
  reportAnswer: (status: number, version: string | null) => void;
  /** `fetch` threw or timed out. */
  reportUnreachable: () => void;
};

export function createConnection(now: () => number = () => Date.now()): Connection {
  let state: ConnectionState = { online: true, since: now() };
  const listeners = new Set<() => void>();

  function set(online: boolean): void {
    if (state.online === online) return;
    state = { online, since: now() };
    for (const listener of listeners) listener();
  }

  return {
    getSnapshot: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    reportAnswer(status, version) {
      const serverError = status >= 500 && status <= 599;
      if (version === null || serverError || status === 0) {
        set(false);
        return;
      }
      set(true);
    },
    reportUnreachable() {
      set(false);
    },
  };
}

export const connection = createConnection();

/** Every screen reads this one state, so "Offline" means the same thing everywhere. */
export function useConnection(): ConnectionState {
  return useSyncExternalStore(connection.subscribe, connection.getSnapshot, connection.getSnapshot);
}
