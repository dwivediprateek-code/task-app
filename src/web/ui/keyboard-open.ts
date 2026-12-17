import { useEffect, useState } from "react";
import { isTyping } from "./is-typing.ts";

/** A soft keyboard takes well over this much of the window, and a browser's own bars take less. */
const keyboardHeight = 120;

/**
 * AC-011.3: true while someone is typing in a text field and a keyboard has taken part of the
 * screen, so a bar fixed to the bottom can get out of the way. It is not the same as "a field has
 * focus": the catch box keeps focus after a thought is added, and with a hardware keyboard nothing
 * is covered, so the bar stays where it is.
 */
export function useKeyboardOpen(): boolean {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const viewport = window.visualViewport;
    // Pinch zoom shrinks the visual viewport too, so the height is taken back to no zoom.
    const heightNow = () => (viewport ? viewport.height * viewport.scale : window.innerHeight);
    let full = heightNow();

    function measure() {
      setOpen(isTyping(document.activeElement) && full - heightNow() > keyboardHeight);
    }
    function resized() {
      // Only a resize with nothing being typed in sets what "no keyboard" looks like. A change of
      // focus never does: between two boxes nothing is focused for a moment, keyboard still up.
      full = isTyping(document.activeElement) ? Math.max(full, heightNow()) : heightNow();
      measure();
    }

    measure();
    document.addEventListener("focusin", measure);
    document.addEventListener("focusout", measure);
    viewport?.addEventListener("resize", resized);
    window.addEventListener("resize", resized);
    return () => {
      document.removeEventListener("focusin", measure);
      document.removeEventListener("focusout", measure);
      viewport?.removeEventListener("resize", resized);
      window.removeEventListener("resize", resized);
    };
  }, []);
  return open;
}
