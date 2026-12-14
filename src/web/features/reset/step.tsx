import { type ReactNode, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { stepTitles } from "../../../shared/reset-steps.ts";
import { resetChanges } from "../../data/reset-changes.ts";
import type { ResetView } from "../../data/resets.ts";
import { Button } from "../../ui/button.tsx";
import { ResetStepFour } from "./step-four.tsx";
import { ResetStepOne } from "./step-one.tsx";
import { ResetStepThree } from "./step-three.tsx";
import { ResetStepTwo } from "./step-two.tsx";
import "./reset.css";

/**
 * AC-006.2: the step that is now. Each step's title takes focus when it becomes current, and its
 * Skip is always here, with what skipping costs. A step with nothing to show clears itself on the
 * server; the panel below says what is left.
 */
export function ResetStep({
  accountId,
  view,
  sortCard,
  reload,
  onAnswered,
}: {
  accountId: string;
  view: ResetView;
  sortCard?: ReactNode;
  reload: () => void;
  onAnswered: (notice: { text: string; id: string; kind: "task" | "project" }) => void;
}) {
  const reset = view.reset;
  const heading = useRef<HTMLHeadingElement>(null);
  const navigate = useNavigate();
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState(false);
  const stepKey = reset ? `${reset.id}:${reset.at}` : null;

  useEffect(() => {
    if (stepKey !== null) heading.current?.focus();
  }, [stepKey]);

  if (!reset) return null;

  // Step 1 is the sorting card itself: its heading is the step's title and its Stop is the step's
  // Stop, so the card keeps the screens and keys it has outside the reset (AC-006.3).
  if (reset.at === 1 && sortCard) {
    return <ResetStepOne view={view} sortCard={sortCard} />;
  }

  function skip() {
    if (!reset || reset.at === "skipped") return;
    setSaving(true);
    setProblem(false);
    void resetChanges.clear({ id: reset.id, step: reset.at, result: "skipped" }).then((answer) => {
      if (!answer.ok) setProblem(true);
      setSaving(false);
    });
  }

  if (reset.at === "skipped") {
    return <SkippedQuestion view={view} />;
  }

  const step = reset.at;
  return (
    <section className="reset-step" aria-labelledby="reset-step-title">
      <p className="reset-step-top">
        <Button type="button" variant="quiet" onClick={() => void navigate("/reset")}>
          Stop
        </Button>
      </p>
      <h2 id="reset-step-title" ref={heading} tabIndex={-1}>
        {stepTitles[step - 1]}
      </h2>

      {step === 1 ? <ResetStepOne view={view} sortCard={sortCard} /> : null}
      {step === 2 ? <ResetStepTwo view={view} reload={reload} /> : null}
      {step === 3 ? (
        <ResetStepThree accountId={accountId} view={view} reload={reload} onAnswered={onAnswered} />
      ) : null}
      {step === 4 ? (
        <ResetStepFour accountId={accountId} view={view} reload={reload} onAnswered={onAnswered} />
      ) : null}
      {step === 5 ? (
        <ResetStepFour
          accountId={accountId}
          view={view}
          last
          reload={reload}
          onAnswered={onAnswered}
        />
      ) : null}

      {problem ? (
        <div className="reset-problem" role="alert">
          <p>Not saved. Your place is still here.</p>
          <Button type="button" onClick={skip}>
            Try again
          </Button>
        </div>
      ) : null}

      <div className="reset-step-actions">
        <Button type="button" variant="quiet" onClick={skip} disabled={saving}>
          Skip this step
        </Button>
        <p className="reset-hint">It won't count unless you come back to it.</p>
      </div>
    </section>
  );
}

/** AC-006.8: only skipped steps remain, so it asks whether to do them or end without counting. */
function SkippedQuestion({ view }: { view: ResetView }) {
  const reset = view.reset;
  const heading = useRef<HTMLHeadingElement>(null);
  const [saving, setSaving] = useState<"redo" | "end" | null>(null);
  const [problem, setProblem] = useState(false);
  useEffect(() => {
    heading.current?.focus();
  }, []);
  if (!reset) return null;

  const titles = reset.results.flatMap((result, index) =>
    result === "skipped" ? [stepTitles[index] as string] : [],
  );

  function redo() {
    if (!reset) return;
    setSaving("redo");
    setProblem(false);
    void resetChanges.redo({ id: reset.id }).then((answer) => {
      if (!answer.ok) setProblem(true);
      setSaving(null);
    });
  }

  function end() {
    if (!reset) return;
    setSaving("end");
    setProblem(false);
    void resetChanges.end({ id: reset.id }).then((answer) => {
      if (!answer.ok) setProblem(true);
      setSaving(null);
    });
  }

  return (
    <section className="reset-step" aria-labelledby="reset-step-title">
      <h2 id="reset-step-title" ref={heading} tabIndex={-1}>
        {view.week.counted ? "This week is counted" : "The steps you skipped"}
      </h2>
      <p>
        You skipped {titles.length === 1 ? "1 step" : `${titles.length} steps`}: {titles.join(", ")}
        . Do them now and this reset counts.
      </p>
      <div className="reset-actions">
        <Button type="button" onClick={redo} disabled={saving !== null}>
          Do them now
        </Button>
        <Button type="button" variant="quiet" onClick={end} disabled={saving !== null}>
          End without counting
        </Button>
      </div>
      {problem ? (
        <div className="reset-problem" role="alert">
          <p>Not saved. Nothing has changed.</p>
        </div>
      ) : null}
    </section>
  );
}
