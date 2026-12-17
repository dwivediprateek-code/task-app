import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { messages } from "../../../shared/messages.ts";
import { type StepResult, stepTitles } from "../../../shared/reset-steps.ts";
import { weekdayDay } from "../../../shared/reset-weeks.ts";
import { useConnection } from "../../data/connection.ts";
import { queryClient } from "../../data/query-client.ts";
import { refreshAfterChange } from "../../data/refresh.ts";
import { resetChanges } from "../../data/reset-changes.ts";
import {
  askedToLeave,
  forgetLeaving,
  noteResetSeen,
  resetSeenHere,
  type StepPlace,
} from "../../data/reset-session.ts";
import type { ResetView } from "../../data/resets.ts";
import { sorting } from "../../data/sorting.ts";
import { useToday } from "../../data/today.ts";
import { useResetView } from "../../data/use-reset.ts";
import { Button } from "../../ui/button.tsx";
import { useMedia } from "../../ui/use-media.ts";
import { ResetFinish } from "./finish.tsx";
import { movedOnElsewhere, type ResetNotice } from "./notice.ts";
import { ResetStep } from "./step.tsx";
import "./reset.css";

type Ending = NonNullable<ResetView["ended"]>;

/** AC-006.12: what happened to the last card of step 1, however it was answered. */
const sortedWords = {
  filed: "was filed",
  later: "is kept for later",
  done: "is done",
  trashed: "is in Trash",
} as const;

function lastCardNotice(): ResetNotice | null {
  const last = sorting.getSnapshot().lastFiled;
  return last
    ? { text: `${last.words} ${sortedWords[last.how]}.`, id: last.id, kind: "task" }
    : null;
}

const stepMarks: Record<StepResult, string> = {
  to_do: "",
  clear: "Done",
  nothing: "Nothing to do",
  skipped: "Skipped",
};

function StepList({
  view,
  starting,
  carryOn,
}: {
  view: ResetView;
  /** Null beside a panel that already offers Start. */
  starting: Starting | null;
  /** Null when the step is already open beside the list. */
  carryOn: (() => void) | null;
}) {
  const reset = view.reset;

  return (
    <section className="reset-list" aria-label="Weekly reset">
      <h1>Weekly reset</h1>

      {reset === null ? (
        <StartWords view={view} starting={starting} />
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
          {carryOn ? (
            <div className="reset-actions">
              <Button type="button" onClick={carryOn}>
                Carry on
              </Button>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}

type Starting = { start: () => void; busy: boolean; failed: boolean };

/** AC-006.13: Start, and what a Start that wasn't saved says. */
function StartButton({ starting, children }: { starting: Starting; children: ReactNode }) {
  return starting.failed ? (
    <div className="reset-problem" role="alert">
      <p>Not started. Nothing has changed.</p>
      <Button type="button" disabled={starting.busy} onClick={starting.start}>
        Try again
      </Button>
    </div>
  ) : (
    <div className="reset-actions">
      <Button type="button" disabled={starting.busy} onClick={starting.start}>
        {children}
      </Button>
    </div>
  );
}

function StartWords({ view, starting }: { view: ResetView; starting: Starting | null }) {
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
      {starting ? (
        <StartButton starting={starting}>
          {view.week.counted ? "Start another" : "Start"}
        </StartButton>
      ) : null}
    </div>
  );
}

/**
 * AC-006.13: 7 days ran out while the screen was open. The next answer still did what it said to
 * the task; here the screen says the reset ran out and offers Start.
 */
function ResetRanOut({ starting }: { starting: Starting }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);
  return (
    <section className="reset-step" aria-label="This reset ran out">
      <h2 ref={heading} tabIndex={-1}>
        This reset ran out
      </h2>
      <p>This reset ran out, because it started more than 7 days ago.</p>
      <StartButton starting={starting}>Start</StartButton>
    </section>
  );
}

/**
 * Sections here are named with aria-label, not aria-labelledby: the reference crashed Firefox's
 * screen-reader tree when a step changed.
 *
 * AC-006.1 and AC-006.2: the list of five steps at /reset, and the step that is now at /reset/step,
 * which fills a phone and sits beside the list on a desktop. Stop and Carry on move between the two
 * on both. Opening the screen starts nothing; only Start does.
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
  const [kept, setKept] = useState<Ending | null>(null);
  const [answerNotice, setAnswerNotice] = useState<ResetNotice | null>(null);
  const [starting, setStarting] = useState<"busy" | "failed" | null>(null);
  const [stepOneProblem, setStepOneProblem] = useState<"clear" | "skipped" | null>(null);
  const clearingStepOne = useRef(false);
  const lastStep = useRef<{ resetId: string; step: StepPlace } | null>(null);
  const skippedTitles = useRef<string[]>([]);

  // Worked out while drawing, so the finish never flashes "This reset ran out" first.
  const endedHere =
    view.data?.reset === null && view.data.ended?.id === resetSeenHere() ? view.data.ended : null;
  const ending = endedHere ?? kept;

  useEffect(() => {
    const current = view.data?.reset?.id ?? null;
    const ended = view.data?.ended ?? null;
    if (current !== null) {
      noteResetSeen(current);
      setKept(null);
      return;
    }
    if (ended && ended.id === resetSeenHere()) setKept(ended);
  }, [view.data]);

  // AC-006.12: one line, kept until the next answer, says what happened to the task or project.
  // The last card of step 1 is read from the sort snapshot here, and then the session is closed, so
  // coming back to step 1 starts with a fresh card.
  const stepNow = view.data?.reset?.at ?? null;
  const openResetId = view.data?.reset?.id ?? null;
  const resetResults = view.data?.reset?.results;
  useEffect(() => {
    const last = lastStep.current;
    if (last?.resetId !== openResetId) setStepOneProblem(null);
    if (openResetId === null || stepNow === null) {
      // Filing the last loose end can finish the whole reset at once; its line still shows.
      if (last?.step === 1) {
        const filed = lastCardNotice();
        if (filed) setAnswerNotice(filed);
        sorting.close();
      }
      lastStep.current = null;
      return;
    }
    skippedTitles.current = (resetResults ?? []).flatMap((result, index) =>
      result === "skipped" ? [stepTitles[index] as string] : [],
    );
    lastStep.current = { resetId: openResetId, step: stepNow };
    if (!last || last.resetId !== openResetId) {
      setAnswerNotice(null);
      return;
    }
    if (last.step === stepNow) return;
    setStepOneProblem(null);
    // A skip sent before leaving the screen may have left its mark on a step now being redone.
    forgetLeaving(openResetId, stepNow);
    // AC-006.13: a step this device didn't ask to leave was moved by another one.
    const asked = askedToLeave(openResetId, last.step);
    forgetLeaving(openResetId, last.step);
    const filed = last.step === 1 ? lastCardNotice() : null;
    if (last.step === 1) sorting.close();
    if (!asked) setAnswerNotice({ text: movedOnElsewhere, movedOn: true });
    else if (filed) setAnswerNotice(filed);
    else setAnswerNotice((now) => (now?.movedOn ? null : now));
  }, [openResetId, stepNow, resetResults]);

  // An answer can be saved for a step another device has just left. Both things are then said.
  const noteAnswer = useCallback(
    (notice: ResetNotice) =>
      setAnswerNotice((now) =>
        now?.movedOn && now.id === undefined && lastStep.current?.step !== stepNow
          ? { ...notice, text: `${notice.text} ${movedOnElsewhere}`, movedOn: true }
          : notice,
      ),
    [stepNow],
  );

  if (!online) {
    return (
      <section className="reset">
        <h1>Weekly reset</h1>
        <p role="status">{messages.weeklyResetNeedsConnection}</p>
        <p className="reset-back">
          <Link className="button button-quiet" to="/ready">
            Go to Ready
          </Link>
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

  async function start() {
    if (starting === "busy") return;
    setStarting("busy");
    const answer = await resetChanges.start();
    if (!answer.ok) {
      setStarting("failed");
      return;
    }
    setStarting(null);
    setAnswerNotice(null);
    // A reset with nothing to do ends at once; its week still gets its finish screen.
    if (answer.data.reset === null && answer.data.ended) {
      noteResetSeen(answer.data.ended.id);
      setKept(answer.data.ended);
    } else void navigate("/reset/step");
  }

  /** Step 1 is cleared from here, because the sort card knows nothing of the reset. */
  async function leaveStepOne(id: string, result: "clear" | "skipped") {
    if (clearingStepOne.current) return;
    clearingStepOne.current = true;
    setStepOneProblem(null);
    try {
      const answer = await resetChanges.clear({ id, step: 1, result });
      if (answer.ok) return;
      if (answer.code === "ran_out" || answer.code === "ended") {
        if (!(await view.refetch()).isError) return;
      } else if (answer.code === "not_clear") {
        // Something new was caught elsewhere. With the list fresh, its card opens.
        await refreshAfterChange(queryClient, accountId);
        const loose = queryClient.getQueryState<unknown[]>(["tasks", "unsorted", accountId]);
        if (loose?.status === "success" && (loose.data?.length ?? 0) > 0) return;
      }
      setStepOneProblem(result);
    } finally {
      clearingStepOne.current = false;
    }
  }

  const resetId = data.reset?.at === 1 ? data.reset.id : null;
  const resetHandlers =
    resetId === null
      ? null
      : {
          onStop: () => void navigate("/reset"),
          onSkipStep: () => void leaveStepOne(resetId, "skipped"),
          // The card asks again each time the screen draws, so a failure waits for Try again. A
          // failed skip doesn't: sorting everything since then is the better answer.
          onAllSorted: () => {
            if (stepOneProblem !== "clear") void leaveStepOne(resetId, "clear");
          },
        };

  const ranOut = data.reset === null && ending === null && (atStep || resetSeenHere() !== null);
  const startingNow: Starting = {
    start: () => void start(),
    busy: starting === "busy",
    failed: starting === "failed",
  };
  const beside = fine && (atStep || ending !== null);
  const list = (
    <StepList
      view={data}
      starting={beside && ranOut ? null : startingNow}
      carryOn={beside ? null : () => void navigate("/reset/step")}
    />
  );
  const step =
    data.reset !== null ? (
      <ResetStep
        accountId={accountId}
        view={data}
        reload={() => void view.refetch()}
        onNotice={noteAnswer}
        sortCard={resetHandlers && renderSort ? renderSort(resetHandlers) : null}
      />
    ) : ending ? (
      <ResetFinish view={data} ending={ending} skipped={skippedTitles.current} />
    ) : ranOut ? (
      <ResetRanOut starting={startingNow} />
    ) : null;

  const filing = answerNotice ? (
    <p className="reset-filed" role="status">
      {answerNotice.text}{" "}
      {answerNotice.id === undefined ? null : (
        <Link
          className="button button-quiet"
          to={
            answerNotice.kind === "project"
              ? `/projects/${answerNotice.id}`
              : `/tasks/${answerNotice.id}`
          }
          state={{ from: "/reset/step" }}
        >
          Open
        </Link>
      )}
    </p>
  ) : null;

  const stepOneFailed =
    stepOneProblem !== null && resetId !== null ? (
      <div className="reset-problem" role="alert">
        <p>Not saved. Your place is still here.</p>
        <Button type="button" onClick={() => void leaveStepOne(resetId, stepOneProblem)}>
          Try again
        </Button>
      </div>
    ) : null;

  if (fine) {
    return (
      <section className="reset reset-wide">
        <div className="reset-columns">
          {list}
          {beside ? (
            <div className="reset-current">
              {filing}
              {stepOneFailed}
              {step}
            </div>
          ) : null}
        </div>
        {data.reset === null && !ending ? (
          <p className="reset-back">
            <Link className="button button-quiet" to="/ready">
              Back to Ready
            </Link>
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
            <Link className="button button-quiet" to="/reset">
              Back
            </Link>
          </p>
          {filing}
          {stepOneFailed}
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
