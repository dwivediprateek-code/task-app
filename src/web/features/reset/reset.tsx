import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { type StepResult, stepTitles } from "../../../shared/reset-steps.ts";
import { weekdayDay } from "../../../shared/reset-weeks.ts";
import { resetChanges } from "../../data/reset-changes.ts";
import type { ResetView } from "../../data/resets.ts";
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
export function Reset({ accountId, atStep }: { accountId: string; atStep: boolean }) {
  const view = useResetView(accountId);
  const fine = useMedia("(hover: hover) and (pointer: fine)");
  const navigate = useNavigate();
  const previous = useRef<string | null>(null);
  const [ending, setEnding] = useState<Ending | null>(null);

  useEffect(() => {
    const current = view.data?.reset?.id ?? null;
    if (previous.current !== null && current === null) {
      const ended = view.data?.ended;
      if (ended && ended.id === previous.current) setEnding(ended);
    }
    if (current !== null) {
      previous.current = current;
      setEnding(null);
    }
  }, [view.data]);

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
      if (answer.ok && !fine) void navigate("/reset/step");
    });
  }

  function carryOn() {
    if (!fine) void navigate("/reset/step");
  }

  const list = <StepList view={data} start={start} carryOn={carryOn} />;
  const step =
    data.reset !== null ? (
      <ResetStep view={data} />
    ) : ending ? (
      <ResetFinish view={data} ending={ending} />
    ) : null;

  if (fine) {
    return (
      <section className="reset reset-wide">
        <div className="reset-columns">
          {list}
          <div className="reset-current">{step}</div>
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
          {step}
        </div>
      ) : (
        list
      )}
    </section>
  );
}
