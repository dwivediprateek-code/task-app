import { type ReactNode, useEffect, useRef } from "react";
import { Button } from "./button.tsx";
import "./ask-dialog.css";

/** AC-002.4 and AC-002.5: the same two answers everywhere a changed card would be lost. */
export function AskDialog({
  open,
  title,
  children,
  keepLabel = "Keep editing",
  discardLabel = "Discard",
  onKeep,
  onDiscard,
  needsConnection = false,
}: {
  open: boolean;
  title: string;
  children?: ReactNode;
  keepLabel?: string;
  discardLabel?: string;
  onKeep: () => void;
  onDiscard: () => void;
  needsConnection?: boolean;
}) {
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
      className="ask-dialog"
      aria-labelledby="ask-dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        onKeep();
      }}
    >
      <h2 id="ask-dialog-title">{title}</h2>
      {children}
      <div className="ask-dialog-row">
        <Button type="button" onClick={onKeep}>
          {keepLabel}
        </Button>
        <Button type="button" variant="quiet" needsConnection={needsConnection} onClick={onDiscard}>
          {discardLabel}
        </Button>
      </div>
    </dialog>
  );
}
