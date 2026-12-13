import { useState } from "react";
import { Link, useLocation } from "react-router";
import type { ListItem, ListState } from "../../data/tasks.ts";
import { usePlaces } from "../../data/use-places.ts";
import { useTaskList } from "../../data/use-task-list.ts";
import { Button } from "../../ui/button.tsx";
import { ChoiceDialog } from "../../ui/choice-dialog.tsx";
import { PlacePicker } from "../../ui/place-picker.tsx";
import { useFocusOnce } from "../../ui/use-focus-once.ts";
import "./lists.css";

export type RunResult =
  | { ok: true; notice?: string }
  | { ok: false; code: string; counts?: { tasks: number; done: number } };

export type ListAction = {
  label: string;
  /** Ask for a place when the task has none. */
  needsPlace?: boolean;
  /** A project's delete asks before it takes the tasks with it. */
  ask?: {
    title: string;
    question: (counts: { tasks: number; done: number }) => string;
    answers: readonly { value: string; label: string }[];
  };
  run: (task: ListItem, placeId?: string, chosen?: string) => Promise<RunResult>;
};

type Asking = { task: ListItem; action: ListAction } | null;
type Retrying = { task: ListItem; action: ListAction; placeId?: string } | null;
type Choosing = {
  task: ListItem;
  action: ListAction;
  placeId?: string;
  counts: { tasks: number; done: number };
} | null;

export function dayWords(iso: string | null): string {
  if (!iso) return "";
  return new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(iso));
}

function daysWords(days: number | null): string {
  if (days === null) return "";
  if (days === 0) return "Less than a day left";
  return days === 1 ? "1 day left" : `${days} days left`;
}

/** AC-003.4 to AC-003.7: the four lists share their states, rows and place question. */
export function ListScreen({
  accountId,
  state,
  title,
  empty,
  emptyLink,
  metaFor,
  actionsFor,
}: {
  accountId: string;
  state: ListState;
  title: string;
  empty: string;
  emptyLink: { to: string; label: string };
  metaFor: (task: ListItem, placeName: string | null) => string;
  actionsFor: (task: ListItem) => ListAction[];
}) {
  const list = useTaskList(accountId, state);
  const places = usePlaces(accountId);
  const at = useLocation();
  const focusTask = (at.state as { focusTask?: string } | null)?.focusTask;
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [asking, setAsking] = useState<Asking>(null);
  const [retrying, setRetrying] = useState<Retrying>(null);
  const [choosing, setChoosing] = useState<Choosing>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [choiceProblem, setChoiceProblem] = useState<string | null>(null);
  const placeName = (id: string | null): string | null =>
    places.data?.find((place) => place.id === id)?.name ?? null;

  // AC-003.8: closing a task returns focus to its row, once for that visit.
  useFocusOnce(at.key, !!focusTask && !!list.data, () => {
    if (!focusTask) return;
    document.querySelector<HTMLElement>(`[data-list-task="${focusTask}"] .list-words`)?.focus();
  });

  async function perform(task: ListItem, action: ListAction, placeId?: string, picked?: string) {
    if (busy) return;
    setBusy(task.id);
    setProblem((now) => {
      const { [task.id]: _gone, ...rest } = now;
      return rest;
    });
    setNotice(null);
    const answer = await action.run(task, placeId, picked);
    setBusy(null);
    if (answer.ok) {
      setRetrying(null);
      setChoosing(null);
      setChosen(null);
      setChoiceProblem(null);
      if (answer.notice) setNotice(answer.notice);
      return;
    }
    if (answer.code === "choose" && answer.counts && action.ask) {
      setRetrying(null);
      setChoosing({ task, action, ...(placeId ? { placeId } : {}), counts: answer.counts });
      setChosen(null);
      setChoiceProblem(null);
      return;
    }
    if (answer.code === "not_found") {
      setChoosing(null);
      setChoiceProblem(null);
      setProblem((now) => ({
        ...now,
        [task.id]:
          task.kind === "project"
            ? "It's gone. Trash keeps projects for 30 days."
            : "It's gone. Trash keeps things for 30 days.",
      }));
      setRetrying(null);
      void list.refetch();
      return;
    }
    if (answer.code === "changed" || answer.code === "wrong_state") {
      setChoosing(null);
      setChoiceProblem(null);
      setProblem((now) => ({
        ...now,
        [task.id]:
          task.kind === "project"
            ? "That project changed elsewhere."
            : "That task changed elsewhere.",
      }));
      setRetrying(null);
      void list.refetch();
      return;
    }
    if (picked !== undefined) {
      setChoiceProblem("Not saved. Nothing changed.");
      return;
    }
    setProblem((now) => ({ ...now, [task.id]: "Not saved." }));
    setRetrying({ task, action, ...(placeId ? { placeId } : {}) });
  }

  function start(task: ListItem, action: ListAction) {
    if (action.needsPlace && !task.placeId) {
      setAsking({ task, action });
      return;
    }
    void perform(task, action, task.placeId ?? undefined);
  }

  return (
    <section className={`list-screen list-${state}`}>
      <h1>{title}</h1>

      {notice ? (
        <p className="list-notice" role="status">
          {notice}
        </p>
      ) : null}
      {list.isPending && !list.data ? <p role="status">Loading this list…</p> : null}
      {list.isError && list.data ? (
        <p className="list-stale" role="status">
          This list may be out of date.
        </p>
      ) : null}
      {list.isError && !list.data ? (
        <div className="list-problem" role="alert">
          <p>Couldn't load this list.</p>
          <Button type="button" onClick={() => void list.refetch()}>
            Try again
          </Button>
        </div>
      ) : null}

      {list.data && list.data.length === 0 ? (
        <div className="list-empty">
          <p>{empty}</p>
          <Link className="list-empty-link" to={emptyLink.to}>
            {emptyLink.label}
          </Link>
        </div>
      ) : null}

      <ul className="list-items">
        {(list.data ?? []).map((task) => {
          const actions = actionsFor(task);
          const name = placeName(task.placeId);
          return (
            <li className="list-item" key={task.id} data-list-task={task.id}>
              <div className="list-row">
                <Link
                  className="list-words"
                  to={task.kind === "project" ? `/projects/${task.id}` : `/tasks/${task.id}`}
                >
                  {task.words}
                </Link>
                <span className="list-meta">{metaFor(task, name)}</span>
              </div>
              {state === "trashed" ? (
                <span className="list-days">{daysWords(task.daysLeft)}</span>
              ) : null}
              <div className="list-actions">
                {actions.map((action) => (
                  <Button
                    key={action.label}
                    type="button"
                    variant="quiet"
                    disabled={busy === task.id}
                    onClick={() => start(task, action)}
                  >
                    {busy === task.id ? "Saving" : action.label}
                  </Button>
                ))}
                {task.kind === "task" ? (
                  <Link className="button button-quiet list-edit" to={`/tasks/${task.id}`}>
                    Edit
                  </Link>
                ) : null}
              </div>
              {problem[task.id] ? (
                <div className="list-row-problem" role="alert">
                  <span>{problem[task.id]}</span>
                  {retrying?.task.id === task.id ? (
                    <Button
                      type="button"
                      onClick={() => void perform(retrying.task, retrying.action, retrying.placeId)}
                    >
                      Try again
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>

      <PlacePicker
        open={asking !== null}
        places={places.data ?? []}
        onChoose={(placeId) => {
          const found = asking;
          setAsking(null);
          if (found) void perform(found.task, found.action, placeId);
        }}
        onCancel={() => setAsking(null)}
      />

      <ChoiceDialog
        open={choosing !== null}
        title={choosing?.action.ask?.title ?? ""}
        question={choosing?.action.ask ? choosing.action.ask.question(choosing.counts) : ""}
        answers={choosing?.action.ask?.answers ?? []}
        busy={choosing ? busy === choosing.task.id : false}
        problem={choiceProblem}
        onChoose={(value) => {
          if (!choosing) return;
          setChosen(value);
          void perform(choosing.task, choosing.action, choosing.placeId, value);
        }}
        onRetry={() => {
          if (!choosing || !chosen) return;
          void perform(choosing.task, choosing.action, choosing.placeId, chosen);
        }}
        onCancel={() => {
          setChoosing(null);
          setChosen(null);
          setChoiceProblem(null);
        }}
      />
    </section>
  );
}
