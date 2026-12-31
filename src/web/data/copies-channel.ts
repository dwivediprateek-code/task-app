import { isString } from "./kept-keys.ts";

/**
 * `BroadcastChannel("taskapp-copies")` in the browser; a fake in tests. The message is the account
 * the browser now has, or null when it has none.
 */
export type CopiesChannel = {
  post: (account: string | null) => void;
  listen: (listener: (account: string | null) => void) => () => void;
};

export function browserCopiesChannel(): CopiesChannel | undefined {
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
