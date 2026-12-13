import { type ReactNode, useEffect, useRef } from "react";
import { Button } from "./button.tsx";
import "./choice-dialog.css";

export type ChoiceAnswer = { value: string; label: string };

/**
 * AC-004.8 and AC-004.10: a question with up to three answers, the counts that make it worth
 * asking, and the same Try again a failed save gets anywhere else.
 */
export function ChoiceDialog({
  open,
  title,
  question,
  answers,
  busy,
  problem,
  onChoose,
  onRetry,
  onCancel,
}: {
  open: boolean;
  title: string;
  question: ReactNode;
  answers: readonly ChoiceAnswer[];
  busy: boolean;
  problem: string | null;
  onChoose: (value: string) => void;
  onRetry: () => void;
  onCancel: () => void;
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
      className="choice-dialog"
      aria-labelledby="choice-title"
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
    >
      <h2 id="choice-title">{title}</h2>
      <div className="choice-question">{question}</div>
      <div className="choice-answers">
        {answers.map((answer, index) => (
          <Button
            key={answer.value}
            type="button"
            variant={index === 0 ? "primary" : "quiet"}
            disabled={busy}
            onClick={() => onChoose(answer.value)}
          >
            {answer.label}
          </Button>
        ))}
        <Button type="button" variant="quiet" disabled={busy} onClick={onCancel}>
          Cancel
        </Button>
      </div>
      {problem ? (
        <div className="choice-problem" role="alert">
          <p>{problem}</p>
          <Button type="button" disabled={busy} onClick={onRetry}>
            Try again
          </Button>
        </div>
      ) : null}
    </dialog>
  );
}
