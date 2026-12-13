import { useCallback, useSyncExternalStore } from "react";

/** The same answer on the server and in a browser that can't ask, so a render never jumps. */
function neverMatches(): boolean {
  return false;
}

/** AC-002.7 and AC-002.8: 720 pixels chooses columns or bands; a fine pointer chooses focus. */
export function useMedia(query: string): boolean {
  const subscribe = useCallback(
    (listener: () => void) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", listener);
      return () => list.removeEventListener("change", listener);
    },
    [query],
  );
  const matches = useCallback(() => window.matchMedia(query).matches, [query]);
  return useSyncExternalStore(subscribe, matches, neverMatches);
}
