/** Pure geometry for pointer-based row dragging in Settings (AC-009.4). */

export type RowBox = { top: number; bottom: number };
export type ListBox = { left: number; right: number; top: number; bottom: number };

/**
 * Returns the 0-based landing index for the dragged row, or null when the pointer is more than
 * one row's height outside the list (which cancels the drag and puts the row back).
 */
export function landingIndex({
  pointerY,
  pointerX,
  rows,
  listBox,
  fromIndex,
}: {
  pointerY: number;
  pointerX: number;
  rows: readonly RowBox[];
  listBox: ListBox;
  fromIndex: number;
}): number | null {
  if (rows.length === 0) return null;
  const dragged = rows[fromIndex] ?? rows[0];
  const rowHeight = dragged ? Math.max(1, dragged.bottom - dragged.top) : 48;

  if (
    pointerY < listBox.top - rowHeight ||
    pointerY > listBox.bottom + rowHeight ||
    pointerX < listBox.left - rowHeight ||
    pointerX > listBox.right + rowHeight
  ) {
    return null;
  }

  let index = 0;
  for (let i = 0; i < rows.length; i += 1) {
    if (i === fromIndex) continue;
    const row = rows[i];
    if (!row) continue;
    const mid = (row.top + row.bottom) / 2;
    if (mid < pointerY) index += 1;
  }
  return index;
}

/** The slot index (0..n) between rows where the visual drop indicator line should sit. */
export function dropLineSlot(fromIndex: number, targetIndex: number): number {
  return targetIndex < fromIndex ? targetIndex : targetIndex + 1;
}

/** Returns a new list with the item at `fromIndex` moved to `toIndex`. */
export function reorderItems<T>(items: readonly T[], fromIndex: number, toIndex: number): T[] {
  if (fromIndex === toIndex || fromIndex < 0 || fromIndex >= items.length) return [...items];
  const clamped = Math.max(0, Math.min(items.length - 1, toIndex));
  const next = [...items];
  const [moved] = next.splice(fromIndex, 1);
  if (moved === undefined) return [...items];
  next.splice(clamped, 0, moved);
  return next;
}
