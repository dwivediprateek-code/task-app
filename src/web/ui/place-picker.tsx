import { useEffect, useRef } from "react";
import { Button } from "./button.tsx";
import { PlaceButtons, type PlaceOption } from "./place-buttons.tsx";
import "./place-picker.css";

/** AC-003.4 to AC-003.8: asking for a place without leaving the list or task. */
export function PlacePicker({
  open,
  places,
  title = "Choose a place",
  problem = null,
  onChoose,
  onCancel,
  needsConnection = false,
}: {
  open: boolean;
  places: readonly PlaceOption[];
  title?: string;
  /** Said beside the places, such as when the chosen one has gone. */
  problem?: string | null;
  onChoose: (placeId: string) => void;
  onCancel: () => void;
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
      className="place-picker"
      aria-labelledby="place-picker-title"
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
    >
      <h2 id="place-picker-title">{title}</h2>
      <PlaceButtons
        places={places}
        value={null}
        onChange={onChoose}
        name="place-picker"
        error={problem ?? undefined}
        errorId="place-picker-error"
        needsConnection={needsConnection}
      />
      <div className="place-picker-row">
        <Button type="button" variant="quiet" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </dialog>
  );
}
