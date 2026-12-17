import { useState } from "react";
import { Link, useLocation } from "react-router";
import { messages } from "../../../shared/messages.ts";
import { useConnection } from "../../data/connection.ts";
import type { ComingBackItem, ListItem, ListState } from "../../data/tasks.ts";
import { useComingBack } from "../../data/use-coming-back.ts";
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

/** A row that also says where a task will return, for Coming back (AC-005.5). */
export function isComingBackRow(task: ListItem): task is ComingBackItem & { bringBackOn: string } {
  return "state" in task;
}

/** AC-003.4 to AC-003.7 and AC-005.5: the lists share their states, rows and place question. */
export function ListScreen({
  accountId,
  state,
  title,
  empty,
  emptyLink,
  metaFor,
  actionsFor,
  /** Kept when a task page opens, so Close can come back here. */
  linkState,
}: {
  accountId: string;
  state: ListState | "coming_back";
  title: string;
  empty: string;
  emptyLink: { to: string; label: string };
  metaFor: (task: ListItem, placeName: string | null) => string;
  actionsFor: (task: ListItem) => ListAction[];
  linkState?: unknown;
}) {
  const list = useTaskList(
    accountId,
    state === "coming_back" ? "later" : state,
    state !== "coming_back",
  );
  const comingBack = useComingBack(accountId, state === "coming_back");
  const listData = state === "coming_back" ? comingBack : list;
  const places = usePlaces(accountId);
  const online = useConnection().online;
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
  useFocusOnce(at.key, !!focusTask && !!listData.data, () => {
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
      void listData.refetch();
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
      void listData.refetch();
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
      {listData.isPending && !listData.data ? <p role="status">Loading this list…</p> : null}
      {online && listData.isError && listData.data ? (
        <p className="list-stale" role="status">
          This list may be out of date.
        </p>
      ) : null}
      {listData.isError && !listData.data ? (
        !online ? (
          <div className="list-problem">
            <p role="status">{messages.notSavedOnDevice}</p>
            <Button type="button" onClick={() => void listData.refetch()}>
              Try again
            </Button>
          </div>
        ) : (
          <div className="list-problem" role="alert">
            <p>Couldn't load this list.</p>
            <Button type="button" onClick={() => void listData.refetch()}>
              Try again
            </Button>
          </div>
        )
      ) : null}

      {listData.data && listData.data.length === 0 ? (
        <div className="list-empty">
          <p>{empty}</p>
          <Link className="button button-quiet list-empty-link" to={emptyLink.to}>
            {emptyLink.label}
          </Link>
        </div>
      ) : null}

      <ul className="list-items">
        {(listData.data ?? []).map((task) => {
          const actions = actionsFor(task);
          const name = placeName(task.placeId);
          return (
            <li className="list-item" key={task.id} data-list-task={task.id}>
              <div className="list-row row-area">
                <Link
                  className="list-words"
                  to={task.kind === "project" ? `/projects/${task.id}` : `/tasks/${task.id}`}
                  state={linkState}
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
                    needsConnection={!online}
                    onClick={() => start(task, action)}
                  >
                    {busy === task.id ? "Saving" : action.label}
                  </Button>
                ))}
                {task.kind === "task" ? (
                  <Link
                    className="button button-quiet list-edit"
                    to={`/tasks/${task.id}`}
                    state={linkState}
                  >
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
        needsConnection={!online}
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
        needsConnection={!online}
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
