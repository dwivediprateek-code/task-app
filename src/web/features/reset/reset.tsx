import { type ReactNode, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import { type StepResult, stepTitles } from "../../../shared/reset-steps.ts";
import { weekdayDay } from "../../../shared/reset-weeks.ts";
import { resetChanges } from "../../data/reset-changes.ts";
import { noteResetSeen, resetSeenHere } from "../../data/reset-session.ts";
import type { ResetView } from "../../data/resets.ts";
import { sorting } from "../../data/sorting.ts";
import { useToday } from "../../data/today.ts";
import { useResetView } from "../../data/use-reset.ts";
import { Button } from "../../ui/button.tsx";
import { useMedia } from "../../ui/use-media.ts";
import { ResetFinish } from "./finish.tsx";
import { ResetStep } from "./step.tsx";
import "./reset.css";

type Ending = NonNullable<ResetView["ended"]>;

const stepMarks: Record<StepResult, string> = {
  to_do: "",
  clear: "Done",
  nothing: "Nothing to do",
  skipped: "Skipped",
};

function StepList({
  view,
  start,
  carryOn,
}: {
  view: ResetView;
  start: () => void;
  carryOn: () => void;
}) {
  const reset = view.reset;

  return (
    <section className="reset-list" aria-labelledby="reset-title">
      <h1 id="reset-title">Weekly reset</h1>

      {reset === null ? (
        <StartWords view={view} onStart={start} />
      ) : (
        <>
          <p className="reset-place">
            Step {reset.at === "skipped" ? "5" : reset.at} of 5. Your place is saved.
          </p>
          <ol className="reset-steps">
            {stepTitles.map((title, index) => {
              const step = index + 1;
              const result = reset.results[index] ?? "to_do";
              const current = reset.at === step;
              const mark = current ? "Now" : stepMarks[result];
              return (
                <li
                  key={title}
                  className={`reset-step-row${current ? " reset-step-now" : ""}`}
                  aria-current={current ? "step" : undefined}
                >
                  <span className="reset-step-number">{step}</span>
                  <span className="reset-step-title">{title}</span>
                  {mark ? <span className="reset-step-mark">{mark}</span> : null}
                </li>
              );
            })}
          </ol>
          <div className="reset-actions">
            <Button type="button" onClick={carryOn}>
              Carry on
            </Button>
          </div>
        </>
      )}
    </section>
  );
}

function StartWords({ view, onStart }: { view: ResetView; onStart: () => void }) {
  const today = useToday();
  return (
    <div className="reset-start">
      {view.week.counted ? (
        <p>
          This week's reset is done. The next one is {weekdayDay(view.week.nextStartsOn, today)}.
        </p>
      ) : (
        <p>Five short steps. You can stop at any point and carry on within 7 days.</p>
      )}
      <div className="reset-actions">
        <Button type="button" onClick={onStart}>
          {view.week.counted ? "Start another" : "Start"}
        </Button>
      </div>
    </div>
  );
}

/**
 * AC-006.1 and AC-006.2: the list of five steps, and on a phone one step at a time. On a desktop
 * the steps sit beside the current one. Opening the screen starts nothing; only Start does.
 */
export function Reset({
  accountId,
  atStep,
  renderSort,
}: {
  accountId: string;
  atStep: boolean;
  /** app.tsx passes the sort card in: screens can't import each other. */
  renderSort?: (reset: {
    onStop: () => void;
    onSkipStep: () => void;
    onAllSorted: () => void;
  }) => ReactNode;
}) {
  const view = useResetView(accountId);
  const fine = useMedia("(hover: hover) and (pointer: fine)");
  const navigate = useNavigate();
  const [ending, setEnding] = useState<Ending | null>(null);
  const [filed, setFiled] = useState<{ id: string; words: string } | null>(null);

  useEffect(() => {
    const current = view.data?.reset?.id ?? null;
    const ended = view.data?.ended ?? null;
    if (current !== null) {
      noteResetSeen(current);
      setEnding(null);
      return;
    }
    if (ended && ended.id === resetSeenHere()) setEnding(ended);
  }, [view.data]);

  // AC-006.12: the last card of step 1 leaves a line about what happened, with Open, until the
  // next answer. The snapshot is read here before the session is closed.
  const stepNow = view.data?.reset?.at ?? null;
  useEffect(() => {
    if (stepNow === null || stepNow === 1) return;
    const last = sorting.getSnapshot().lastFiled;
    if (last) setFiled(last);
  }, [stepNow]);

  if (view.isPending && !view.data) {
    return (
      <section className="reset">
        <h1 className="visually-hidden">Weekly reset</h1>
        <p role="status">Loading your reset…</p>
      </section>
    );
  }

  if (view.isError && !view.data) {
    return (
      <section className="reset">
        <h1>Weekly reset</h1>
        <div className="reset-problem" role="alert">
          <p>Couldn't load your reset.</p>
          <Button type="button" onClick={() => void view.refetch()}>
            Try again
          </Button>
        </div>
      </section>
    );
  }

  if (!view.data) return null;
  const data = view.data;

  function start() {
    void resetChanges.start().then((answer) => {
      if (!answer.ok) return;
      // A reset with nothing to do ends at once; its week still gets its finish screen.
      if (answer.data.reset === null && answer.data.ended) {
        noteResetSeen(answer.data.ended.id);
        setEnding(answer.data.ended);
      } else if (!fine) void navigate("/reset/step");
    });
  }

  function carryOn() {
    if (!fine) void navigate("/reset/step");
  }

  const resetId = data.reset?.at === 1 ? data.reset.id : null;
  const resetHandlers =
    resetId === null
      ? null
      : {
          onStop: () => void navigate("/reset"),
          onSkipStep: () => void resetChanges.clear({ id: resetId, step: 1, result: "skipped" }),
          onAllSorted: () => void resetChanges.clear({ id: resetId, step: 1, result: "clear" }),
        };

  const list = <StepList view={data} start={start} carryOn={carryOn} />;
  const step =
    data.reset !== null ? (
      <ResetStep
        accountId={accountId}
        view={data}
        reload={() => void view.refetch()}
        sortCard={resetHandlers && renderSort ? renderSort(resetHandlers) : null}
      />
    ) : ending ? (
      <ResetFinish view={data} ending={ending} />
    ) : null;

  const filing = filed ? (
    <p className="reset-filed" role="status">
      {filed.words} was filed.{" "}
      <Link to={`/tasks/${filed.id}`} state={{ from: fine ? "/reset" : "/reset/step" }}>
        Open
      </Link>
    </p>
  ) : null;

  if (fine) {
    return (
      <section className="reset reset-wide">
        <div className="reset-columns">
          {list}
          <div className="reset-current">
            {filing}
            {step}
          </div>
        </div>
        {data.reset === null && !ending ? (
          <p className="reset-back">
            <Link to="/ready">Back to Ready</Link>
          </p>
        ) : null}
      </section>
    );
  }

  return (
    <section className="reset">
      {atStep ? (
        <div className="reset-current">
          <p className="reset-back">
            <Link to="/reset">Back</Link>
          </p>
          {filing}
          {step}
        </div>
      ) : ending ? (
        step
      ) : (
        list
      )}
    </section>
  );
}
