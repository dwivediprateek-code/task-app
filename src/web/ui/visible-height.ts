import { useEffect } from "react";

/**
 * AC-002.1: an iPhone keyboard covers the page without resizing it, so the card follows the part
 * of the window that is still visible. Everywhere else, window.innerHeight is the same answer.
 */
export function useVisibleHeight(): void {
  useEffect(() => {
    const viewport = window.visualViewport;
    function measure() {
      const height = viewport?.height ?? window.innerHeight;
      const top = viewport?.offsetTop ?? 0;
      document.documentElement.style.setProperty("--app-visible-height", `${height}px`);
      document.documentElement.style.setProperty("--app-visible-top", `${top}px`);
    }
    measure();
    viewport?.addEventListener("resize", measure);
    viewport?.addEventListener("scroll", measure);
    window.addEventListener("resize", measure);
    return () => {
      viewport?.removeEventListener("resize", measure);
      viewport?.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
    };
  }, []);
}
