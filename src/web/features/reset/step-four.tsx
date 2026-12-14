import { useEffect, useRef, useState } from "react";
import { shortDay } from "../../../shared/dates.ts";
import { deleteQuestion } from "../../../shared/projects.ts";
import { becameStuck } from "../../../shared/reset-steps.ts";
import { taskChanges } from "../../data/changes.ts";
import { projectChanges } from "../../data/project-changes.ts";
import { listProjects } from "../../data/projects.ts";
import { resetChanges } from "../../data/reset-changes.ts";
import type { ResetItem, ResetView } from "../../data/resets.ts";
import { useToday } from "../../data/today.ts";
import { usePlaces } from "../../data/use-places.ts";
import { Button } from "../../ui/button.tsx";
import { ChoiceDialog } from "../../ui/choice-dialog.tsx";
import { PlacePicker } from "../../ui/place-picker.tsx";
import { ProjectQuestion } from "./project-question.tsx";
import "./reset.css";

type Retrying = {
  action: "still" | "done" | "back" | "keep" | "ready" | "delete";
  placeId?: string;
  chosen?: "delete" | "keep";
};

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
  onAnswered,
}: {
  accountId: string;
  view: ResetView;
  last?: boolean;
  reload: () => void;
  onAnswered: (notice: { text: string; id: string; kind: "task" | "project" }) => void;
}) {
  const reset = view.reset;
  const step = last ? 5 : 4;
  const item = reset?.items?.[0] ?? null;
  const places = usePlaces(accountId);
  const today = useToday();
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [askPlace, setAskPlace] = useState<Retrying | null>(null);
  const [asking, setAsking] = useState<{
    counts: { tasks: number; done: number };
    chosen: "delete" | "keep" | null;
  } | null>(null);
  const [retry, setRetry] = useState<Retrying | null>(null);
  const [askingProject, setAskingProject] = useState<{ id: string; name: string } | null>(null);
  const [checking, setChecking] = useState(false);
  const clearing = useRef(false);
  const itemHeading = useRef<HTMLHeadingElement>(null);
  const retriedNotClear = useRef(false);
  const [clearProblem, setClearProblem] = useState(false);

  // AC-006.2: when the last item has an answer, the screen tells the server.
  useEffect(() => {
    if (reset?.left !== 0 || clearing.current || clearProblem) return;
    if (saving || checking || askPlace !== null || asking !== null || askingProject !== null)
      return;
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
  }, [reset, saving, checking, askPlace, asking, askingProject, step, clearProblem, reload]);

  const itemKey = item ? `${item.kind}:${item.id}` : null;
  useEffect(() => {
    if (itemKey !== null && askingProject === null) itemHeading.current?.focus();
  }, [itemKey, askingProject]);

  if (!reset) return null;

  /** AC-006.11: after an answer, ask whether an active project just lost its last next step. */
  async function maybeAsk(projectId: string | null, beforeStuck: boolean) {
    if (!projectId) return;
    const answer = await listProjects();
    if (!answer.ok) return;
    const after = answer.data.find((project) => project.id === projectId);
    if (!after) return;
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
  }

  function elsewhere() {
    setProblem("It was answered somewhere else. Here the step is now.");
    reload();
  }

  async function keep() {
    if (!reset || !item) return;
    setSaving(true);
    setProblem(null);
    const answer = await resetChanges.answer({ id: reset.id, step, itemId: item.id });
    setSaving(false);
    if (answer.ok) {
      onAnswered({
        text: `${item.words} is kept for later.`,
        id: item.id,
        kind: item.kind,
      });
      return;
    }
    if (answer.code === "ran_out" || answer.code === "ended") {
      reload();
      return;
    }
    if (answer.code === "not_found") {
      elsewhere();
      return;
    }
    setRetry({ action: "keep" });
    setProblem("Not saved. Nothing has changed.");
  }

  async function stillWaiting() {
    if (!reset || !item) return;
    setSaving(true);
    setProblem(null);
    const answer = await resetChanges.answer({ id: reset.id, step, itemId: item.id });
    setSaving(false);
    if (answer.ok) {
      onAnswered({
        text: `Still with ${item.withWhom ?? "them"}.`,
        id: item.id,
        kind: item.kind,
      });
      return;
    }
    if (answer.code === "ran_out" || answer.code === "ended") {
      reload();
      return;
    }
    if (answer.code === "not_found") {
      elsewhere();
      return;
    }
    setRetry({ action: "still" });
    setProblem("Not saved. Nothing has changed.");
  }

  async function moveTask(to: "done" | "ready" | "trashed", placeId?: string) {
    if (!item) return;
    setChecking(true);
    try {
      setSaving(true);
      setProblem(null);
      const answer = await taskChanges.move({
        id: item.id,
        to,
        ...(placeId ? { placeId } : {}),
      });
      setSaving(false);
      if (answer.ok) {
        onAnswered({
          text:
            to === "done"
              ? `${item.words} is done.`
              : to === "ready"
                ? `${item.words} is ready again.`
                : `${item.words} is in Trash.`,
          id: item.id,
          kind: "task",
        });
        await maybeAsk(item.projectId, item.projectStuck);
        return;
      }
      if (
        answer.code === "not_found" ||
        answer.code === "wrong_state" ||
        answer.code === "place_not_found"
      ) {
        elsewhere();
        return;
      }
      setRetry({ action: to === "done" ? "done" : to === "ready" ? "back" : "delete" });
      setProblem("Not saved. Nothing has changed.");
    } finally {
      setChecking(false);
    }
  }

  async function moveProject(to: "active" | "trashed", tasks?: "delete" | "keep") {
    if (!item) return;
    setChecking(true);
    try {
      setSaving(true);
      setProblem(null);
      const answer = await projectChanges.move({
        id: item.id,
        from: "later",
        to,
        ...(tasks ? { tasks } : {}),
      });
      setSaving(false);
      if (answer.ok) {
        setAsking(null);
        setRetry(null);
        onAnswered({
          text: to === "active" ? `${item.words} is active.` : `${item.words} is in Trash.`,
          id: item.id,
          kind: "project",
        });
        if (to === "active") await maybeAsk(item.id, false);
        return;
      }
      if (answer.code === "choose" && answer.counts) {
        setAsking({ counts: answer.counts, chosen: null });
        return;
      }
      if (answer.code === "changed" || answer.code === "not_found") {
        elsewhere();
        return;
      }
      setRetry({ action: "delete" });
      setProblem("Not saved. Nothing has changed.");
    } finally {
      setChecking(false);
    }
  }

  function retryLast() {
    if (!retry) return;
    if (retry.action === "still") void stillWaiting();
    else if (retry.action === "keep") void keep();
    else if (retry.action === "done") void moveTask("done");
    else if (retry.action === "back") {
      if (retry.placeId) void moveTask("ready", retry.placeId);
      else setAskPlace({ action: "back" });
    } else if (retry.action === "ready") {
      if (retry.placeId) void moveTask("ready", retry.placeId);
      else setAskPlace({ action: "ready" });
    } else if (retry.action === "delete") {
      if (item?.kind === "project") void moveProject("trashed", retry.chosen);
      else void moveTask("trashed");
    }
  }

  return (
    <div className="reset-step-body">
      {problem ? (
        <div className="reset-problem" role="alert">
          <p>{problem}</p>
          <Button type="button" onClick={retryLast} disabled={saving}>
            Try again
          </Button>
        </div>
      ) : null}

      {askingProject ? (
        <ProjectQuestion
          accountId={accountId}
          project={askingProject}
          onAnswered={onAnswered}
          onDone={() => {
            setAskingProject(null);
            reload();
          }}
        />
      ) : null}

      {!askingProject && item ? (
        <article className="reset-item" aria-labelledby="reset-item-title">
          <h3 id="reset-item-title" ref={itemHeading} tabIndex={-1}>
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

          {last ? (
            <div className="reset-step-actions">
              <Button type="button" disabled={saving} onClick={() => void keep()}>
                Keep
              </Button>
              <Button
                type="button"
                variant="quiet"
                disabled={saving}
                onClick={() => {
                  if (item.kind === "project") void moveProject("active");
                  else if (item.placeId) void moveTask("ready", item.placeId);
                  else setAskPlace({ action: "ready" });
                }}
              >
                Make ready
              </Button>
              <Button
                type="button"
                variant="quiet"
                disabled={saving}
                onClick={() => {
                  if (item.kind === "project") void moveProject("trashed");
                  else void moveTask("trashed");
                }}
              >
                Delete
              </Button>
            </div>
          ) : (
            <div className="reset-step-actions">
              <Button type="button" disabled={saving} onClick={() => void stillWaiting()}>
                Still waiting
              </Button>
              <Button
                type="button"
                variant="quiet"
                disabled={saving}
                onClick={() => void moveTask("done")}
              >
                Done
              </Button>
              <Button
                type="button"
                variant="quiet"
                disabled={saving}
                onClick={() => setAskPlace({ action: "back" })}
              >
                Take it back
              </Button>
            </div>
          )}
        </article>
      ) : !askingProject ? (
        <p className="reset-hint">Nothing left here.</p>
      ) : null}

      <PlacePicker
        open={askPlace !== null}
        places={places.data ?? []}
        onChoose={(placeId) => {
          const asking = askPlace;
          setAskPlace(null);
          if (!asking) return;
          if (asking.action === "ready") {
            setRetry({ action: "ready", placeId });
            void moveTask("ready", placeId);
          } else {
            setRetry({ action: "back", placeId });
            void moveTask("ready", placeId);
          }
        }}
        onCancel={() => setAskPlace(null)}
      />

      <ChoiceDialog
        open={asking !== null}
        title="Delete this project?"
        question={asking ? deleteQuestion(asking.counts.tasks, asking.counts.done) : ""}
        answers={[
          { value: "delete", label: "Delete them too" },
          { value: "keep", label: "Keep them without a project" },
        ]}
        busy={saving}
        problem={null}
        onChoose={(value) => {
          const chosen = value as "delete" | "keep";
          setAsking((now) => (now ? { ...now, chosen } : now));
          void moveProject("trashed", chosen);
        }}
        onRetry={() => {
          if (asking?.chosen) void moveProject("trashed", asking.chosen);
        }}
        onCancel={() => setAsking(null)}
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
