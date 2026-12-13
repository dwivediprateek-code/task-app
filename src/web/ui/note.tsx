import { Button } from "./button.tsx";

/** The look of a note that opens. Loading and its requests belong to the screen (data/use-note). */
export function Note({
  open,
  onOpen,
  isPending,
  note,
  isError,
  onRetry,
}: {
  open: boolean;
  onOpen: () => void;
  isPending: boolean;
  note?: string;
  isError: boolean;
  onRetry: () => void;
}) {
  return (
    <details
      className="thought-note"
      open={open}
      onToggle={(event) => {
        if (event.currentTarget.open) onOpen();
      }}
    >
      <summary>Note</summary>
      {open && isPending ? <p>Loading the note…</p> : null}
      {note ? <p className="thought-note-words">{note}</p> : null}
      {isError ? (
        <p>
          Couldn't load the note.{" "}
          <Button type="button" variant="quiet" onClick={onRetry}>
            Try again
          </Button>
        </p>
      ) : null}
    </details>
  );
}
