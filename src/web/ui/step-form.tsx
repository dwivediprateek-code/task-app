import { useEffect, useRef } from "react";
import { Button } from "./button.tsx";
import { TextField } from "./field.tsx";
import { PlaceButtons, type PlaceOption } from "./place-buttons.tsx";
import "./step-form.css";

export type StepProblems = {
  words?: string | undefined;
  placeId?: string | undefined;
  withWhom?: string | undefined;
};

/** AC-006.5: "Me" adds a step with a place; "Someone else" hands it over with a name. */
export type StepWho = {
  mode: "me" | "someone";
  withWhom: string;
  onMode: (mode: "me" | "someone") => void;
  onWithWhom: (value: string) => void;
};

/**
 * AC-004.2 and AC-006.5: a step and a place, side by side with the rest of a project's page, or
 * the same step handed to someone when a Who is given. It only shows; the screen saves.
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
  who,
  needsConnection = false,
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
  who?: StepWho;
  needsConnection?: boolean;
}) {
  const firstPlace = useRef<HTMLInputElement | null>(null);
  const nameField = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (problems.words) document.getElementById("step-words")?.focus();
    else if (problems.placeId) firstPlace.current?.focus();
    else if (problems.withWhom) nameField.current?.querySelector("input")?.focus();
  }, [problems]);

  const someone = who?.mode === "someone";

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
        label={someone ? "What you're waiting for" : "Step"}
        value={words}
        onChange={onWords}
        readOnly={needsConnection}
        {...(problems.words ? { error: problems.words } : {})}
      />
      {who ? (
        <fieldset className="step-who">
          <legend className="field-label">Who</legend>
          <div className="step-who-list">
            <label className="step-who-option">
              <input
                type="radio"
                name="step-who"
                checked={who.mode === "me"}
                onChange={() => who.onMode("me")}
              />
              <span>Me</span>
            </label>
            <label className="step-who-option">
              <input
                type="radio"
                name="step-who"
                checked={someone}
                onChange={() => who.onMode("someone")}
              />
              <span>Someone else</span>
            </label>
          </div>
        </fieldset>
      ) : null}
      {someone && who ? (
        <div ref={nameField}>
          <TextField
            id="step-with-whom"
            label="Name"
            value={who.withWhom}
            onChange={who.onWithWhom}
            readOnly={needsConnection}
            {...(problems.withWhom ? { error: problems.withWhom } : {})}
          />
          <p className="field-hint">Who has it.</p>
        </div>
      ) : (
        <PlaceButtons
          places={places}
          value={placeId}
          onChange={onPlace}
          legend="Place"
          name="step-place"
          needsConnection={needsConnection}
          {...(problems.placeId ? { error: problems.placeId, errorId: "step-place-error" } : {})}
          firstInputRef={firstPlace}
        />
      )}
      <div className="step-form-actions">
        <Button type="submit" disabled={saving} needsConnection={needsConnection}>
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
