import { type RefObject, useLayoutEffect } from "react";

/**
 * AC-011.4: how tall the question may be and still fit between what is above it, such as the
 * reset line, and the bottom of the screen. Measured as the page is before it scrolls.
 */
export function useRoomBelow(box: RefObject<HTMLElement | null>, shown: boolean): void {
  useLayoutEffect(() => {
    const panel = box.current;
    const area = panel?.parentElement;
    if (!shown || !panel || !area) return;
    function measure() {
      if (!panel || !area) return;
      const style = getComputedStyle(panel);
      const top = area.getBoundingClientRect().top + window.scrollY;
      const around = Number.parseFloat(style.marginTop) + (Number.parseFloat(style.bottom) || 0);
      const room = document.documentElement.clientHeight - top - around;
      panel.style.setProperty("--whats-next-room", `${Math.floor(room)}px`);
    }
    measure();
    // Whatever is above can come, go or wrap: the reset line loads late and can be dismissed.
    // Measured a frame later, because a new height for the question resizes what is observed.
    let frame = 0;
    const later = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    const watcher = new ResizeObserver(later);
    if (area.parentElement) watcher.observe(area.parentElement);
    const header = area.closest(".app")?.querySelector(".app-top");
    if (header) watcher.observe(header);
    window.addEventListener("resize", measure);
    return () => {
      cancelAnimationFrame(frame);
      watcher.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [box, shown]);
}
