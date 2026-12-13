import { useCallback, useEffect } from "react";
import { useNavigate } from "react-router";
import { shortcutsEnabled } from "../../shared/shortcuts.ts";
import { isTyping } from "../ui/is-typing.ts";

const gMemoryMs = 1500;

/**
 * AC-001.9: N catches, G then U goes to Unsorted, and ? shows the list. None of them work while
 * typing, in a dialog, or when the switch is off on this device.
 */
export function useShortcutKeys({ onHelp }: { onHelp: () => void }): void {
  const navigate = useNavigate();

  const focusBox = useCallback(() => {
    const box = document.getElementById("catch-a-thought");
    if (box instanceof HTMLTextAreaElement) box.focus();
  }, []);

  useEffect(() => {
    let gAt = -Infinity;

    function keyDown(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isTyping(event.target)) return;
      if (document.querySelector("dialog[open]")) return;
      if (!shortcutsEnabled()) return;

      const key = event.key.toLowerCase();
      if (key === "n") {
        event.preventDefault();
        focusBox();
        return;
      }
      if (key === "g") {
        gAt = performance.now();
        return;
      }
      const afterG = performance.now() - gAt < gMemoryMs;
      gAt = -Infinity;
      if (key === "u" && afterG) {
        event.preventDefault();
        void navigate("/unsorted");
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
