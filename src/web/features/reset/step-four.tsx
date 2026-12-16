import { useEffect, useRef, useState } from "react";
import { shortDay } from "../../../shared/dates.ts";
import { deleteQuestion } from "../../../shared/projects.ts";
import { becameStuck } from "../../../shared/reset-steps.ts";
import { taskChanges } from "../../data/changes.ts";
import { projectChanges } from "../../data/project-changes.ts";
import { listProjects } from "../../data/projects.ts";
import { mayHaveSaved } from "../../data/request.ts";
import { resetChanges } from "../../data/reset-changes.ts";
import type { ResetItem, ResetView } from "../../data/resets.ts";
import { useToday } from "../../data/today.ts";
import { usePlaces } from "../../data/use-places.ts";
import { Button } from "../../ui/button.tsx";
import { ChoiceDialog } from "../../ui/choice-dialog.tsx";
import { PlacePicker } from "../../ui/place-picker.tsx";
import { answeredElsewhere, type ResetNotice } from "./notice.ts";
import { ProjectQuestion } from "./project-question.tsx";
import "./reset.css";

/** One answer, whole, so Try again can only ever send the same one. */
type Action =
  | { act: "answer" }
  | { act: "task"; to: "done" | "trashed" }
  | { act: "task"; to: "ready"; placeId: string }
  | { act: "project"; to: "active" }
  | { act: "project"; to: "trashed"; tasks?: "delete" | "keep" };

function keyOf(item: ResetItem): string {
  return `${item.kind}:${item.id}`;
}

function askWords(item: ResetItem, today: string): string {
  if (item.kind === "project") return "A project";
  if (item.withWhom) {
    return item.handedOverOn
      ? `With ${item.withWhom} since ${shortDay(item.handedOverOn, today)}`
      : `With ${item.withWhom}`;
  }
  return "Later";
}

/**
 * AC-006.6 and AC-006.7: one item at a time, with its answers. Still waiting and Keep are the two
 * that change nothing on the task, so the reset saves them; the rest use the same changes as their
 * own lists. An item answered on another screen counts as answered here too.
 */
export function ResetStepFour({
  accountId,
  view,
  last = false,
  reload,
  onNotice,
}: {
  accountId: string;
  view: ResetView;
  last?: boolean;
  reload: () => void;
  onNotice: (notice: ResetNotice) => void;
}) {
  const reset = view.reset;
  const step = last ? 5 : 4;
  const item = reset?.items?.[0] ?? null;
  const places = usePlaces(accountId);
  const today = useToday();
  const [saving, setSaving] = useState(false);
  // Each of these keeps the item it was opened for, because a refresh can put another one in front.
  const [failure, setFailure] = useState<{ target: ResetItem; action: Action } | null>(null);
  const [askPlace, setAskPlace] = useState<{ target: ResetItem; problem: string | null } | null>(
    null,
  );
  const [asking, setAsking] = useState<{
    target: ResetItem;
    counts: { tasks: number; done: number };
  } | null>(null);
  const [askingProject, setAskingProject] = useState<{ id: string; name: string } | null>(null);
  const [checking, setChecking] = useState(false);
  const clearing = useRef(false);
  const busy = useRef(false);
  const shownKey = useRef<string | null>(null);
  const answeredKey = useRef<string | null>(null);
  const itemHeading = useRef<HTMLHeadingElement>(null);
  const retriedNotClear = useRef(false);
  const [clearProblem, setClearProblem] = useState(false);

  // AC-006.2: when the last item has an answer, the screen tells the server.
  useEffect(() => {
    if (reset?.left !== 0 || clearing.current || clearProblem) return;
    if (saving || checking || askingProject !== null) return;
    clearing.current = true;
    void resetChanges
      .clear({ id: reset.id, step, result: "clear" })
      .then((answer) => {
        if (answer.ok) return;
        if (answer.code === "not_clear" && !retriedNotClear.current) {
          retriedNotClear.current = true;
          reload();
          return;
        }
        if (answer.code === "ran_out" || answer.code === "ended") {
          reload();
          return;
        }
        setClearProblem(true);
      })
      .finally(() => {
        clearing.current = false;
      });
  }, [reset, saving, checking, askingProject, step, clearProblem, reload]);

  const itemKey = item ? keyOf(item) : null;

  // AC-006.13: the item in front went without an answer from here, so another device answered it.
  useEffect(() => {
    const before = shownKey.current;
    shownKey.current = itemKey;
    if (before === null || before === itemKey) return;
    if (before !== answeredKey.current) onNotice({ text: answeredElsewhere });
  }, [itemKey, onNotice]);

  useEffect(() => {
    if (itemKey !== null && askingProject === null) itemHeading.current?.focus();
  }, [itemKey, askingProject]);

  if (!reset) return null;
  const resetId = reset.id;
  const left = reset.left;

  // Anything open about an item goes when that item does, however it went.
  function inFront<T extends { target: ResetItem }>(about: T | null): T | null {
    return about !== null && keyOf(about.target) === itemKey ? about : null;
  }
  const failed = inFront(failure);
  const placeFor = inFront(askPlace);
  const question = inFront(asking);

  /** AC-006.11: after an answer, ask whether an active project just lost its last next step. False when it couldn't check. */
  async function maybeAsk(projectId: string | null, beforeStuck: boolean): Promise<boolean> {
    if (!projectId) return true;
    const answer = await listProjects();
    if (!answer.ok) return false;
    const after = answer.data.find((project) => project.id === projectId);
    if (!after) return true;
    const before = {
      state: "active" as const,
      ready: beforeStuck ? 0 : 1,
      withOthers: 0,
      comingBack: 0,
    };
    if (
      becameStuck({
        before,
        after: {
          state: "active",
          ready: after.ready,
          withOthers: after.withOthers,
          comingBack: after.comingBack,
        },
      })
    ) {
      setAskingProject({ id: after.id, name: after.name });
    }
    return true;
  }

  function elsewhere() {
    onNotice({ text: answeredElsewhere });
    reload();
  }

  function send(target: ResetItem, action: Action) {
    if (action.act === "answer") {
      return resetChanges.answer({ id: resetId, step, itemId: target.id, lastOne: left === 1 });
    }
    if (action.act === "task") {
      return taskChanges.move({
        id: target.id,
        to: action.to,
        ...(action.to === "ready" ? { placeId: action.placeId } : {}),
      });
    }
    return projectChanges.move({
      id: target.id,
      from: "later",
      to: action.to,
      ...(action.to === "trashed" && action.tasks ? { tasks: action.tasks } : {}),
    });
  }

  function savedWords(target: ResetItem, action: Action): string {
    if (action.act === "answer") {
      return last
        ? `${target.words} is kept for later.`
        : `${target.words} is still with ${target.withWhom ?? "them"}.`;
    }
    if (action.to === "trashed") return `${target.words} is in Trash.`;
    if (action.to === "done") return `${target.words} is done.`;
    return action.act === "project"
      ? `${target.words} is active.`
      : `${target.words} is ready again.`;
  }

  /** Every answer goes through here, with the item it was asked about, never the one in front now. */
  async function act(target: ResetItem, action: Action) {
    if (busy.current) return;
    busy.current = true;
    answeredKey.current = keyOf(target);
    setSaving(true);
    setChecking(true);
    setFailure(null);
    try {
      const answer = await send(target, action);
      setSaving(false);
      if (answer.ok) {
        setAsking(null);
        onNotice({ text: savedWords(target, action), id: target.id, kind: target.kind });
        const asked =
          action.act === "task"
            ? await maybeAsk(target.projectId, target.projectStuck)
            : action.act === "project" && action.to === "active"
              ? await maybeAsk(target.id, false)
              : true;
        if (!asked) {
          onNotice({
            text: `${savedWords(target, action)} Couldn't check whether its project still has a next step.`,
            id: target.id,
            kind: target.kind,
          });
        }
        return;
      }

      // A lost answer may have been saved, so only a refusal makes the item unanswered again.
      if (!mayHaveSaved(answer)) answeredKey.current = null;
      if (answer.code === "ran_out" || answer.code === "ended") {
        reload();
        return;
      }
      if (answer.code === "choose" && answer.counts) {
        setAsking({ target, counts: answer.counts });
        return;
      }
      if (answer.code === "place_not_found") {
        void places.refetch();
        setAskPlace({ target, problem: "That place is no longer there. Choose another." });
        return;
      }
      if (
        answer.code === "changed" ||
        answer.code === "not_found" ||
        answer.code === "wrong_state"
      ) {
        setAsking(null);
        answeredKey.current = keyOf(target);
        elsewhere();
        return;
      }
      setFailure({ target, action });
    } finally {
      busy.current = false;
      setSaving(false);
      setChecking(false);
    }
  }

  function makeReady(target: ResetItem) {
    if (target.kind === "project") void act(target, { act: "project", to: "active" });
    else if (target.placeId) {
      void act(target, { act: "task", to: "ready", placeId: target.placeId });
    } else choosePlace(target);
  }

  function choosePlace(target: ResetItem) {
    setFailure(null);
    setAskPlace({ target, problem: null });
  }

  function remove(target: ResetItem) {
    void act(target, { act: target.kind, to: "trashed" });
  }

  function retry() {
    if (failed) void act(failed.target, failed.action);
  }

  return (
    <div className="reset-step-body">
      {failed && question === null ? (
        <div className="reset-problem" role="alert">
          <p>Not saved. Nothing has changed.</p>
          <Button type="button" onClick={retry} disabled={saving}>
            Try again
          </Button>
        </div>
      ) : null}

      {askingProject ? (
        <ProjectQuestion
          accountId={accountId}
          project={askingProject}
          onNotice={onNotice}
          onDone={() => {
            setAskingProject(null);
            reload();
          }}
        />
      ) : null}

      {!askingProject && item ? (
        <article className="reset-item" aria-label={item.words}>
          <h3 ref={itemHeading} tabIndex={-1}>
            {item.words}
          </h3>
          <p className="reset-hint">{reset.left === 1 ? "1 left" : `${reset.left} left`}</p>
          <p className="reset-hint">
            {item.kind === "project"
              ? "Project"
              : last
                ? (item.projectName ?? "Later")
                : askWords(item, today)}
          </p>
          {last && item.dueOn ? (
            <p className="reset-hint">Due {shortDay(item.dueOn, today)}</p>
          ) : null}

          <div className="reset-step-actions">
            {(last
              ? ([
                  ["Keep", () => void act(item, { act: "answer" })],
                  ["Make ready", () => makeReady(item)],
                  ["Delete", () => remove(item)],
                ] as const)
              : ([
                  ["Still waiting", () => void act(item, { act: "answer" })],
                  ["Done", () => void act(item, { act: "task", to: "done" })],
                  ["Take it back", () => choosePlace(item)],
                ] as const)
            ).map(([label, press], index) => (
              <Button
                key={label}
                type="button"
                variant={index === 0 ? "primary" : "quiet"}
                aria-label={`${label}, ${item.words}`}
                disabled={saving || checking}
                onClick={press}
              >
                {label}
              </Button>
            ))}
          </div>
        </article>
      ) : !askingProject ? (
        <p className="reset-hint">Nothing left here.</p>
      ) : null}

      <PlacePicker
        open={placeFor !== null}
        places={places.data ?? []}
        problem={placeFor?.problem ?? null}
        onChoose={(placeId) => {
          if (!placeFor) return;
          setAskPlace(null);
          void act(placeFor.target, { act: "task", to: "ready", placeId });
        }}
        onCancel={() => setAskPlace(null)}
      />

      <ChoiceDialog
        open={question !== null}
        title="Delete this project?"
        question={question ? deleteQuestion(question.counts.tasks, question.counts.done) : ""}
        answers={[
          { value: "delete", label: "Delete them too" },
          { value: "keep", label: "Keep them without a project" },
        ]}
        busy={saving}
        problem={question !== null && failed ? "Not saved. Nothing has changed." : null}
        onChoose={(value) => {
          if (!question) return;
          const tasks = value === "keep" ? "keep" : "delete";
          void act(question.target, { act: "project", to: "trashed", tasks });
        }}
        onRetry={retry}
        onCancel={() => {
          setAsking(null);
          setFailure(null);
        }}
      />

      {clearProblem ? (
        <div className="reset-problem" role="alert">
          <p>Not saved. Nothing has changed.</p>
          <Button
            type="button"
            onClick={() => {
              retriedNotClear.current = false;
              setClearProblem(false);
            }}
          >
            Try again
          </Button>
        </div>
      ) : null}
    </div>
  );
}
