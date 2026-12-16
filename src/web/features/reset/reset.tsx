import { type ReactNode, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { messages } from "../../../shared/messages.ts";
import { type StepResult, stepTitles } from "../../../shared/reset-steps.ts";
import { weekdayDay } from "../../../shared/reset-weeks.ts";
import { useConnection } from "../../data/connection.ts";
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
type AnswerNotice = { text: string; id: string; kind: "task" | "project" };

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
  hideStart = false,
}: {
  view: ResetView;
  start: () => void;
  carryOn: () => void;
  hideStart?: boolean;
}) {
  const reset = view.reset;

  return (
    <section className="reset-list" aria-labelledby="reset-title">
      <h1 id="reset-title">Weekly reset</h1>

      {reset === null ? (
        <StartWords view={view} onStart={start} hideStart={hideStart} />
      ) : (
        <>
          <p className="reset-place">
            {reset.at === "skipped"
              ? "No steps left to do. Your place is saved."
              : `Step ${reset.at} of 5. Your place is saved.`}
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

function StartWords({
  view,
  onStart,
  hideStart = false,
}: {
  view: ResetView;
  onStart: () => void;
  hideStart?: boolean;
}) {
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
      {hideStart ? null : (
        <div className="reset-actions">
          <Button type="button" onClick={onStart}>
            {view.week.counted ? "Start another" : "Start"}
          </Button>
        </div>
      )}
    </div>
  );
}

/**
 * AC-006.13: 7 days ran out while the screen was open. The next answer still did what it said to
 * the task; here the screen says the reset ran out and offers Start.
 */
function ResetRanOut({ onStart }: { onStart: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);
  return (
    <section className="reset-step" aria-labelledby="reset-ran-out-title">
      <h2 id="reset-ran-out-title" ref={heading} tabIndex={-1}>
        This reset ran out
      </h2>
      <p>This reset ran out, because it started more than 7 days ago.</p>
      <div className="reset-actions">
        <Button type="button" onClick={onStart}>
          Start
        </Button>
      </div>
    </section>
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
  const online = useConnection().online;
  const fine = useMedia("(hover: hover) and (pointer: fine)");
  const navigate = useNavigate();
  const [ending, setEnding] = useState<Ending | null>(null);
  const [answerNotice, setAnswerNotice] = useState<AnswerNotice | null>(null);
  const lastStep = useRef<{ resetId: string; step: string } | null>(null);
  const skippedTitles = useRef<string[]>([]);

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

  // AC-006.12: one line, kept until the next answer, says what happened to the task or project.
  // The last card of step 1 is read from the sort snapshot here before the session is closed.
  const stepNow = view.data?.reset?.at ?? null;
  const openResetId = view.data?.reset?.id ?? null;
  const resetResults = view.data?.reset?.results;
  useEffect(() => {
    const last = lastStep.current;
    if (openResetId === null) {
      // Filing the last loose end can finish the whole reset at once; its line still shows.
      if (last?.step === "1") {
        const filed = sorting.getSnapshot().lastFiled;
        if (filed) {
          setAnswerNotice({ text: `${filed.words} was filed.`, id: filed.id, kind: "task" });
        }
      }
      lastStep.current = null;
      return;
    }
    skippedTitles.current = (resetResults ?? []).flatMap((result, index) =>
      result === "skipped" ? [stepTitles[index] as string] : [],
    );
    const key = { resetId: openResetId, step: String(stepNow) };
    if (!last || last.resetId !== openResetId) {
      lastStep.current = key;
      setAnswerNotice(null);
      return;
    }
    if (last.step === "1" && key.step !== "1") {
      const filed = sorting.getSnapshot().lastFiled;
      if (filed) {
        setAnswerNotice({ text: `${filed.words} was filed.`, id: filed.id, kind: "task" });
      }
    }
    lastStep.current = key;
  }, [openResetId, stepNow, resetResults]);

  if (!online) {
    return (
      <section className="reset">
        <h1>Weekly reset</h1>
        <p role="status">{messages.weeklyResetNeedsConnection}</p>
        <p className="reset-back">
          <Link to="/ready">Go to Ready</Link>
        </p>
      </section>
    );
  }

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
      setAnswerNotice(null);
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

  const ranOut = data.reset === null && ending === null && (atStep || resetSeenHere() !== null);
  const list = <StepList view={data} start={start} carryOn={carryOn} hideStart={fine && ranOut} />;
  const step =
    data.reset !== null ? (
      <ResetStep
        accountId={accountId}
        view={data}
        reload={() => void view.refetch()}
        onAnswered={setAnswerNotice}
        sortCard={resetHandlers && renderSort ? renderSort(resetHandlers) : null}
      />
    ) : ending ? (
      <ResetFinish view={data} ending={ending} skipped={skippedTitles.current} />
    ) : ranOut ? (
      <ResetRanOut onStart={start} />
    ) : null;

  const filing = answerNotice ? (
    <p className="reset-filed" role="status">
      {answerNotice.text}{" "}
      <Link
        to={
          answerNotice.kind === "project"
            ? `/projects/${answerNotice.id}`
            : `/tasks/${answerNotice.id}`
        }
        state={{ from: fine ? "/reset" : "/reset/step" }}
      >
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
