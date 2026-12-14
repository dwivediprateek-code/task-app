import { useState } from "react";
import { Link, useLocation } from "react-router";
import { shortDay } from "../../../shared/dates.ts";
import type { WeekTask } from "../../../shared/reset-steps.ts";
import { weekdayDay } from "../../../shared/reset-weeks.ts";
import { resetChanges } from "../../data/reset-changes.ts";
import type { ResetView } from "../../data/resets.ts";
import { useToday } from "../../data/today.ts";
import { Button } from "../../ui/button.tsx";

function stateWords(task: WeekTask): string | null {
  if (task.state === "with_others") {
    return task.withWhom ? `With ${task.withWhom}` : "With others";
  }
  if (task.state === "later") return "Later";
  if (task.state === "ready") return "Ready";
  return null;
}

function datesOf(task: WeekTask, today: string): string {
  const parts: string[] = [];
  if (task.dueOn) parts.push(`Due ${shortDay(task.dueOn, today)}`);
  if (task.bringBackOn) parts.push(`Back ${shortDay(task.bringBackOn, today)}`);
  return parts.join(" · ");
}

function Row({ task, from }: { task: WeekTask; from: string }) {
  const today = useToday();
  const state = stateWords(task);
  return (
    <li className="reset-week-task">
      <Link to={`/tasks/${task.id}`} state={{ from }}>
        <span className="reset-week-title">{task.words}</span>
        <span className="reset-week-words">
          {state ? <span className="reset-week-state">{state}</span> : null}
          {task.projectName ? <span className="reset-week-project">{task.projectName}</span> : null}
          <span>{datesOf(task, today)}</span>
        </span>
      </Link>
    </li>
  );
}

/**
 * AC-006.4: last week and next week. Overdue first, then the week ahead by day, with Done closed
 * until pressed. A task that is due and coming back shows once, with both dates.
 */
export function ResetStepTwo({ view, reload }: { view: ResetView; reload: () => void }) {
  const reset = view.reset;
  const today = useToday();
  const from = useLocation().pathname;
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState(false);
  const [doneOpen, setDoneOpen] = useState(false);
  if (!reset) return null;
  const weeks = reset.weeks ?? { overdue: [], ahead: [], done: [] };

  const aheadByDay = new Map<string, WeekTask[]>();
  for (const task of weeks.ahead) {
    const day = aheadByDay.get(task.day) ?? [];
    day.push(task);
    aheadByDay.set(task.day, day);
  }

  function looksRight() {
    if (!reset) return;
    setSaving(true);
    setProblem(false);
    void resetChanges.clear({ id: reset.id, step: 2, result: "clear" }).then((answer) => {
      if (!answer.ok) {
        if (answer.code === "ran_out" || answer.code === "ended") reload();
        else setProblem(true);
      }
      setSaving(false);
    });
  }

  return (
    <div className="reset-step-body">
      <section aria-labelledby="reset-overdue">
        <h3 id="reset-overdue">Overdue</h3>
        {weeks.overdue.length === 0 ? (
          <p className="reset-hint">Nothing overdue.</p>
        ) : (
          <ul className="reset-week-tasks">
            {weeks.overdue.map((task) => (
              <Row key={task.id} task={task} from={from} />
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="reset-ahead">
        <h3 id="reset-ahead">The week ahead</h3>
        {aheadByDay.size === 0 ? (
          <p className="reset-hint">Nothing in the next week.</p>
        ) : (
          [...aheadByDay.entries()].map(([day, tasks]) => (
            <div key={day} className="reset-ahead-day">
              <h4>{weekdayDay(day, today)}</h4>
              <ul className="reset-week-tasks">
                {tasks.map((task) => (
                  <Row key={task.id} task={task} from={from} />
                ))}
              </ul>
            </div>
          ))
        )}
      </section>

      <section aria-labelledby="reset-done" className="reset-week-done">
        <h3 id="reset-done">Done</h3>
        <Button
          type="button"
          variant="quiet"
          aria-expanded={doneOpen}
          onClick={() => setDoneOpen((open) => !open)}
        >
          Done last week ({weeks.done.length})
        </Button>
        {doneOpen ? (
          weeks.done.length === 0 ? (
            <p className="reset-hint">Nothing done last week.</p>
          ) : (
            <ul className="reset-week-tasks">
              {weeks.done.map((task) => (
                <Row key={task.id} task={task} from={from} />
              ))}
            </ul>
          )
        ) : null}
      </section>

      <div className="reset-actions">
        <Button type="button" onClick={looksRight} disabled={saving}>
          Looks right
        </Button>
      </div>
      {problem ? (
        <div className="reset-problem" role="alert">
          <p>Not saved. Nothing has changed.</p>
          <Button type="button" onClick={looksRight}>
            Try again
          </Button>
        </div>
      ) : null}
    </div>
  );
}
