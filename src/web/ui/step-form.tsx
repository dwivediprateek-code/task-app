import { useEffect, useRef } from "react";
import { Button } from "./button.tsx";
import { TextField } from "./field.tsx";
import { PlaceButtons, type PlaceOption } from "./place-buttons.tsx";
import "./step-form.css";

export type StepProblems = { words?: string | undefined; placeId?: string | undefined };

/**
 * AC-004.2: a step and a place, side by side with the rest of a project's page. It only shows;
 * the project's screen decides what is saved.
 */
export function StepForm({
  words,
  placeId,
  places,
  problems,
  saving,
  problem,
  onWords,
  onPlace,
  onSubmit,
  onRetry,
  onCancel,
}: {
  words: string;
  placeId: string | null;
  places: readonly PlaceOption[];
  problems: StepProblems;
  saving: boolean;
  problem: string | null;
  onWords: (value: string) => void;
  onPlace: (placeId: string) => void;
  onSubmit: () => void;
  onRetry: () => void;
  onCancel?: () => void;
}) {
  const firstPlace = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (problems.words) document.getElementById("step-words")?.focus();
    else if (problems.placeId) firstPlace.current?.focus();
  }, [problems]);

  return (
    <form
      className="step-form"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <TextField
        id="step-words"
        label="Step"
        value={words}
        onChange={onWords}
        {...(problems.words ? { error: problems.words } : {})}
      />
      <PlaceButtons
        places={places}
        value={placeId}
        onChange={onPlace}
        legend="Place"
        name="step-place"
        {...(problems.placeId ? { error: problems.placeId, errorId: "step-place-error" } : {})}
        firstInputRef={firstPlace}
      />
      <div className="step-form-actions">
        <Button type="submit" disabled={saving}>
          {saving ? "Adding…" : "Add step"}
        </Button>
        {onCancel ? (
          <Button type="button" variant="quiet" disabled={saving} onClick={onCancel}>
            Cancel
          </Button>
        ) : null}
      </div>
      {problem ? (
        <div className="step-problem" role="alert">
          <p>{problem}</p>
          <Button type="button" variant="quiet" disabled={saving} onClick={onRetry}>
            Try again
          </Button>
        </div>
      ) : null}
    </form>
  );
}
