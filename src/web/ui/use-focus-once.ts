import { useEffect, useRef } from "react";

/**
 * AC-003.8: put focus back on the task someone came back to, once per visit.
 * Each visit gets a new `location.key`, but a later refresh of the same list keeps
 * it, so the keyboard is never pulled back to that task afterwards.
 */
export function useFocusOnce(visitKey: string, ready: boolean, focus: () => void): void {
  const focusedOn = useRef<string | null>(null);
  useEffect(() => {
    if (!ready || focusedOn.current === visitKey) return;
    focusedOn.current = visitKey;
    focus();
  }, [visitKey, ready, focus]);
}
