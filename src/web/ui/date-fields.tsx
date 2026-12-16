import type { RefObject } from "react";
import { shortDay } from "../../shared/dates.ts";
import { Button } from "./button.tsx";
import "./date-fields.css";

export type DateErrors = {
  dueOn?: string;
  bringBackOn?: string;
};

/** The words beside each field, so a refusal always says what is wrong. */
function errorWords(code: string | undefined, field: "due" | "bringBack"): string | null {
  if (!code) return null;
  if (code === "not_a_day") return "Enter a real day between 2000 and 2099.";
  if (code === "not_future") return "Choose a day after today.";
  if (code === "after_due")
    return "It's due before that day. Choose an earlier day, or change the due date.";
  return field === "due"
    ? "This task can't have a due date."
    : "This task can't have a bring back day.";
}

/**
 * AC-005.6 and AC-005.7: the browser's own date fields, one set of rules for the card and the task
 * page. It knows nothing about tasks; the page says which fields apply and what the hint means.
 */
export function DateFields({
  due,
  bringBack,
  dueBad,
  bringBackBad,
  droppedBringBack,
  onDue,
  onBringBack,
  onDueBlur,
  onRemoveDue,
  onRemoveBringBack,
  dueRef,
  bringBackRef,
  today,
  allowDue = true,
  allowBringBack,
  bringBackHint,
  errors = {},
  idPrefix = "dates",
  needsConnection = false,
}: {
  due: string;
  bringBack: string;
  dueBad: boolean;
  bringBackBad: boolean;
  droppedBringBack: string | null;
  /** Typed a day, or a half-typed one. The page keeps the draft. */
  onDue: (value: string, bad: boolean) => void;
  onBringBack: (value: string, bad: boolean) => void;
  /** The field left focus, which is when a clash is settled. */
  onDueBlur: (value: string, bad: boolean) => void;
  onRemoveDue: () => void;
  onRemoveBringBack: () => void;
  dueRef?: RefObject<HTMLInputElement | null>;
  bringBackRef?: RefObject<HTMLInputElement | null>;
  today: string;
  allowDue?: boolean;
  allowBringBack: boolean;
  bringBackHint: string;
  errors?: DateErrors;
  idPrefix?: string;
  needsConnection?: boolean;
}) {
  const draft = { due, bringBack, dueBad, bringBackBad, droppedBringBack };
  const dueError = errorWords(errors.dueOn, "due");
  const bringBackError = errorWords(errors.bringBackOn, "bringBack");
  const message = draft.droppedBringBack
    ? `It's due before ${shortDay(draft.droppedBringBack, today)}, so it won't come back then.`
    : null;

  return (
    <fieldset className="date-fields">
      <legend className="field-label">Dates</legend>

      {allowDue ? (
        <div className="field">
          <label className="field-label" htmlFor={`${idPrefix}-due`}>
            Due
          </label>
          <div className="date-row">
            <input
              id={`${idPrefix}-due`}
              ref={dueRef}
              className="field-input date-input"
              type="date"
              min="2000-01-01"
              max="2099-12-31"
              value={due}
              readOnly={needsConnection}
              aria-disabled={needsConnection || undefined}
              aria-describedby={
                needsConnection ? "offline-line" : dueError ? `${idPrefix}-due-error` : undefined
              }
              onChange={(event) => {
                if (needsConnection) return;
                onDue(event.currentTarget.value, event.currentTarget.validity.badInput);
              }}
              onInput={(event) => {
                if (needsConnection) return;
                onDue(event.currentTarget.value, event.currentTarget.validity.badInput);
              }}
              onBlur={(event) => {
                if (needsConnection) return;
                onDueBlur(event.currentTarget.value, event.currentTarget.validity.badInput);
              }}
              aria-invalid={dueError ? true : undefined}
            />
            {due !== "" || dueBad ? (
              <Button
                type="button"
                variant="quiet"
                needsConnection={needsConnection}
                onClick={onRemoveDue}
              >
                Remove
              </Button>
            ) : null}
          </div>
          {dueError ? (
            <p className="field-error" id={`${idPrefix}-due-error`} role="alert">
              {dueError}
            </p>
          ) : null}
        </div>
      ) : null}

      {allowBringBack ? (
        <div className="field">
          <label className="field-label" htmlFor={`${idPrefix}-bring-back`}>
            Bring back on
          </label>
          <div className="date-row">
            <input
              id={`${idPrefix}-bring-back`}
              ref={bringBackRef}
              className="field-input date-input"
              type="date"
              min="2000-01-01"
              max="2099-12-31"
              value={bringBack}
              readOnly={needsConnection}
              aria-disabled={needsConnection || undefined}
              aria-describedby={
                needsConnection
                  ? "offline-line"
                  : bringBackError
                    ? `${idPrefix}-bring-back-error`
                    : `${idPrefix}-bring-back-hint`
              }
              onChange={(event) => {
                if (needsConnection) return;
                onBringBack(event.currentTarget.value, event.currentTarget.validity.badInput);
              }}
              onInput={(event) => {
                if (needsConnection) return;
                onBringBack(event.currentTarget.value, event.currentTarget.validity.badInput);
              }}
              aria-invalid={bringBackError ? true : undefined}
            />
            {bringBack !== "" || bringBackBad ? (
              <Button
                type="button"
                variant="quiet"
                needsConnection={needsConnection}
                onClick={onRemoveBringBack}
              >
                Remove
              </Button>
            ) : null}
          </div>
          <p className="field-hint" id={`${idPrefix}-bring-back-hint`}>
            {bringBackHint}
          </p>
          {bringBackError ? (
            <p className="field-error" id={`${idPrefix}-bring-back-error`} role="alert">
              {bringBackError}
            </p>
          ) : null}
        </div>
      ) : null}

      {message ? (
        <p className="date-message" role="status">
          {message}
        </p>
      ) : null}
    </fieldset>
  );
}
