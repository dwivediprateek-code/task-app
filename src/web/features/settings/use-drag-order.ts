import {
  type PointerEvent as ReactPointerEvent,
  type RefObject,
  useEffect,
  useRef,
  useState,
} from "react";
import { dropLineSlot, type ListBox, landingIndex, type RowBox } from "../../data/drag-order.ts";

export type DragState = {
  fromIndex: number;
  offsetY: number;
  targetIndex: number | null;
  dropSlot: number | null;
};

/**
 * AC-009.4: Pointer Events drag reordering for up to 8 places.
 * Uses only pointerdown/pointermove/pointerup/pointercancel so mouse, finger and pen behave the
 * same way, with touch-action: none on the handle so dragging never scrolls the page.
 */
export function useDragOrder({
  listRef,
  rowRefs,
  disabled,
  onDrop,
}: {
  listRef: RefObject<HTMLUListElement | null>;
  rowRefs: RefObject<Array<HTMLLIElement | null>>;
  disabled: boolean;
  onDrop: (fromIndex: number, toIndex: number) => void;
}) {
  const [drag, setDrag] = useState<DragState | null>(null);
  const cleanupRef = useRef<(() => void) | null>(null);
  const onDropRef = useRef(onDrop);
  onDropRef.current = onDrop;

  useEffect(() => {
    return () => {
      cleanupRef.current?.();
    };
  }, []);

  function start(fromIndex: number, event: ReactPointerEvent<HTMLElement>) {
    if (disabled) return;
    // One drag at a time: a second finger, or a second pointer, starts nothing.
    if (!event.isPrimary || cleanupRef.current !== null) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;

    const listEl = listRef.current;
    if (!listEl) return;

    const rows: RowBox[] = [];
    for (const el of rowRefs.current) {
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      rows.push({ top: rect.top, bottom: rect.bottom });
    }
    if (rows.length < 2 || fromIndex < 0 || fromIndex >= rows.length) return;

    event.preventDefault();
    const listRect = listEl.getBoundingClientRect();
    const listBox: ListBox = {
      left: listRect.left,
      right: listRect.right,
      top: listRect.top,
      bottom: listRect.bottom,
    };

    const pointerId = event.pointerId;
    const startY = event.clientY;
    const handle = event.currentTarget;
    try {
      handle.setPointerCapture(pointerId);
    } catch {
      // Synthetic pointer events in tests may not be capturable; window listeners still track them.
    }

    setDrag({ fromIndex, offsetY: 0, targetIndex: fromIndex, dropSlot: null });

    function finish() {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      window.removeEventListener("keydown", onKeyDown);
      cleanupRef.current = null;
      try {
        if (handle.hasPointerCapture(pointerId)) handle.releasePointerCapture(pointerId);
      } catch {
        // Ignore if already released.
      }
      setDrag(null);
    }

    function onMove(moveEvent: PointerEvent) {
      if (moveEvent.pointerId !== pointerId) return;
      const target = landingIndex({
        pointerY: moveEvent.clientY,
        pointerX: moveEvent.clientX,
        rows,
        listBox,
        fromIndex,
      });
      setDrag({
        fromIndex,
        offsetY: moveEvent.clientY - startY,
        targetIndex: target,
        dropSlot: target !== null && target !== fromIndex ? dropLineSlot(fromIndex, target) : null,
      });
    }

    function onUp(upEvent: PointerEvent) {
      if (upEvent.pointerId !== pointerId) return;
      const target = landingIndex({
        pointerY: upEvent.clientY,
        pointerX: upEvent.clientX,
        rows,
        listBox,
        fromIndex,
      });
      finish();
      if (target !== null && target !== fromIndex) {
        onDropRef.current(fromIndex, target);
      }
    }

    function onCancel(cancelEvent: PointerEvent) {
      if (cancelEvent.pointerId !== pointerId) return;
      finish();
    }

    function onKeyDown(keyEvent: KeyboardEvent) {
      if (keyEvent.key === "Escape") {
        keyEvent.preventDefault();
        finish();
      }
    }

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    window.addEventListener("keydown", onKeyDown);
    cleanupRef.current = finish;
  }

  return { drag, start };
}
