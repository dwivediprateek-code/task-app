import { useCallback, useEffect, useRef } from "react";
import { useNavigate } from "react-router";
import { shortcutsEnabled } from "../../shared/shortcuts.ts";
import { connection } from "../data/connection.ts";
import { sorting } from "../data/sorting.ts";
import { isTyping } from "../ui/is-typing.ts";

const gMemoryMs = 1500;

/**
 * AC-001.9 and AC-002.13: N catches, S sorts, G then R or U goes to Ready or Unsorted, and ?
 * shows the list. None work while typing, in a dialog, with a changed card, or when switched off.
 */
export function useShortcutKeys({ onHelp }: { onHelp: () => void }): void {
  const navigate = useNavigate();
  // Kept outside the listener, which re-subscribes when the page changes: a G pressed just as a
  // new page appears must still count.
  const gAtRef = useRef(Number.NEGATIVE_INFINITY);

  const focusBox = useCallback(() => {
    const box = document.getElementById("catch-a-thought");
    if (box instanceof HTMLTextAreaElement) box.focus();
  }, []);

  useEffect(() => {
    function keyDown(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isTyping(event.target)) return;
      if (document.querySelector("dialog[open]")) return;
      if (!shortcutsEnabled()) return;

      const key = event.key.toLowerCase();
      const changedCard = sorting.getSnapshot().hasChanges;
      if (key === "n" && !changedCard) {
        event.preventDefault();
        focusBox();
        return;
      }
      if (key === "s" && !changedCard) {
        event.preventDefault();
        if (!connection.getSnapshot().online) {
          document.getElementById("offline-line")?.focus();
          return;
        }
        void navigate("/sort");
        return;
      }
      if (key === "w" && !changedCard) {
        event.preventDefault();
        if (!connection.getSnapshot().online) {
          document.getElementById("offline-line")?.focus();
          return;
        }
        void navigate("/reset");
        return;
      }
      if (key === "g" && !changedCard) {
        gAtRef.current = performance.now();
        return;
      }
      const afterG = performance.now() - gAtRef.current < gMemoryMs;
      gAtRef.current = Number.NEGATIVE_INFINITY;
      if (key === "u" && afterG) {
        event.preventDefault();
        void navigate("/unsorted");
        return;
      }
      if (key === "r" && afterG) {
        event.preventDefault();
        void navigate("/ready");
        return;
      }
      if (key === "p" && afterG) {
        event.preventDefault();
        void navigate("/projects");
        return;
      }
      if (key === "l" && afterG) {
        event.preventDefault();
        void navigate("/later");
        return;
      }
      if (event.key === "?") {
        event.preventDefault();
        onHelp();
      }
    }

    window.addEventListener("keydown", keyDown);
    return () => window.removeEventListener("keydown", keyDown);
  }, [navigate, onHelp, focusBox]);
}
