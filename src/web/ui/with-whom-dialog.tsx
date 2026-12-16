import { type FormEvent, useEffect, useRef, useState } from "react";
import { checkWithWhom, withWhomLimit } from "../../shared/with-whom.ts";
import { Button } from "./button.tsx";
import "./with-whom-dialog.css";

/** AC-003.1 and AC-003.8: asking who has it, with the same name rules as the card. */
export function WithWhomDialog({
  open,
  onChoose,
  onCancel,
  needsConnection = false,
}: {
  open: boolean;
  onChoose: (name: string) => void;
  onCancel: () => void;
  needsConnection?: boolean;
}) {
  const box = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState("");
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setName("");
      setProblem(null);
    }
  }, [open]);

  useEffect(() => {
    const dialog = box.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  function submit(event: FormEvent) {
    event.preventDefault();
    const found = checkWithWhom(name);
    if (found === "missing") {
      setProblem("Write who has it.");
      return;
    }
    if (found === "too_long") {
      setProblem(`Use ${withWhomLimit} characters or fewer.`);
      return;
    }
    onChoose(name.trim());
  }

  return (
    <dialog
      ref={box}
      className="with-whom-dialog"
      aria-labelledby="with-whom-title"
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
    >
      <form className="with-whom-form" onSubmit={submit} noValidate>
        <h2 id="with-whom-title">Who has it?</h2>
        <label className="field-label" htmlFor="with-whom-name">
          Name
        </label>
        <input
          id="with-whom-name"
          className="field-input"
          value={name}
          maxLength={withWhomLimit + 10}
          readOnly={needsConnection}
          onChange={(event) => {
            if (!needsConnection) setName(event.target.value);
          }}
          aria-invalid={problem ? true : undefined}
          aria-describedby={problem ? "with-whom-error" : undefined}
        />
        {problem ? (
          <p className="field-error" id="with-whom-error" role="alert">
            {problem}
          </p>
        ) : null}
        <div className="with-whom-row">
          <Button type="submit" needsConnection={needsConnection}>
            Hand it over
          </Button>
          <Button type="button" variant="quiet" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </form>
    </dialog>
  );
}
