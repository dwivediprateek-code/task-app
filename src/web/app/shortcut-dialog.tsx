import { useEffect, useRef } from "react";
import { Button } from "../ui/button.tsx";
import { ShortcutList } from "../ui/shortcut-list.tsx";
import "./shortcut-dialog.css";

/** AC-001.9: ? opens the list. The switch that turns them off is in Settings. */
export function ShortcutDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = box.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={box}
      className="shortcut-dialog"
      aria-labelledby="shortcut-heading"
      onClose={onClose}
    >
      <h2 id="shortcut-heading">Keyboard shortcuts</h2>
      <ShortcutList />
      <Button type="button" onClick={() => box.current?.close()}>
        Close
      </Button>
    </dialog>
  );
}
