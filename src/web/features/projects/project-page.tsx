import { type FormEvent, useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { bringBackWords } from "../../../shared/dates.ts";
import { messages } from "../../../shared/messages.ts";
import {
  checkProject,
  deleteQuestion,
  finishQuestion,
  isStuck,
  projectLine,
} from "../../../shared/projects.ts";
import { useConnection } from "../../data/connection.ts";
import { projectChanges } from "../../data/project-changes.ts";
import type { ProjectState, ProjectTask } from "../../data/projects.ts";
import { ticking, useTicked } from "../../data/ticking.ts";
import { useToday } from "../../data/today.ts";
import { useProject } from "../../data/use-project.ts";
import { Button } from "../../ui/button.tsx";
import { ChoiceDialog } from "../../ui/choice-dialog.tsx";
import { DueWords } from "../../ui/date-words.tsx";
import { TickRow } from "../../ui/tick-row.tsx";
import { useFocusOnce } from "../../ui/use-focus-once.ts";
import { AddStep } from "./add-step.tsx";
import {
  focusFirstProblem,
  ProjectFields,
  type ProjectProblems,
  problemsFor,
} from "./project-fields.tsx";

function dayWords(day: string | null): string {
  if (!day) return "";
  return new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(`${day}T00:00:00.000Z`));
}

function TaskWords({ task, from }: { task: ProjectTask; from: string }) {
  return (
    <Link className="project-task-words" to={`/tasks/${task.id}`} state={{ from }}>
      {task.words}
    </Link>
  );
}

/** AC-004.3: a task that isn't ready still belongs on its project's page, with where it is. */
function TaskMeta({ task, today }: { task: ProjectTask; today: string }) {
  if (task.group === "coming_back" && task.bringBackOn) {
    return (
      <span className="project-task-meta">
        {bringBackWords(task.bringBackOn, today)},{" "}
        {task.state === "ready" ? "in Ready" : "to sort again"}
      </span>
    );
  }
  if (task.state === "with_others") {
    return (
      <span className="project-task-meta">
        With {task.withWhom}
        {task.handedOverOn ? ` since ${dayWords(task.handedOverOn)}` : ""}
      </span>
    );
  }
  if (task.state === "later") {
    return (
      <span className="project-task-meta">
        Later
        {task.bringBackOn ? ` · ${bringBackWords(task.bringBackOn, today)}` : ""}
      </span>
    );
  }
  return null;
}

/** AC-004.1: one project's name and "Done when", and the way to change them. */
export function ProjectPage({ accountId, id }: { accountId: string; id: string }) {
  const project = useProject(accountId, id);
  const at = useLocation();
  const navigate = useNavigate();
  const online = useConnection().online;
  const today = useToday();
  const focusTask = (at.state as { focusTask?: string } | null)?.focusTask;
  const ticked = useTicked();
  const from = `/projects/${id}`;
  // AC-006.12: opened from a reset, so Back and finishing return there.
  const cameFrom = (at.state as { from?: string } | null)?.from ?? "/projects";
  const fromReset = cameFrom.startsWith("/reset");
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const [doneWhen, setDoneWhen] = useState("");
  const [problems, setProblems] = useState<ProjectProblems>({});
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [ask, setAsk] = useState<{
    kind: "finish" | "trash";
    counts: { tasks: number; done: number };
  } | null>(null);
  const [choice, setChoice] = useState<"finish" | "keep" | "delete" | null>(null);
  const [choiceProblem, setChoiceProblem] = useState<string | null>(null);
  const [moving, setMoving] = useState(false);
  const [moveProblem, setMoveProblem] = useState<string | null>(null);
  const [moveRetry, setMoveRetry] = useState<{
    to: ProjectState;
    tasks?: "finish" | "keep" | "delete";
  } | null>(null);

  // AC-004.3: opening a task and closing it returns focus to that task.
  useFocusOnce(at.key, !!focusTask && !!project.data, () => {
    if (!focusTask) return;
    document
      .querySelector<HTMLElement>(
        `[data-project-task="${focusTask}"] .ready-words, [data-project-task="${focusTask}"] .project-task-words`,
      )
      ?.focus();
  });

  // AC-004.3: the tick chance belongs to this page, as it does to Ready.
  useEffect(() => () => ticking.leave(), []);

  function startEditing() {
    if (!project.data) return;
    setName(project.data.name);
    setDoneWhen(project.data.doneWhen);
    setProblems({});
    setProblem(null);
    setEditing(true);
  }

  async function save(event?: FormEvent) {
    event?.preventDefault();
    if (saving || !project.data) return;

    const check = checkProject({ name, doneWhen });
    const found = problemsFor(check);
    if (found.name || found.doneWhen) {
      setProblems(found);
      focusFirstProblem(found, "project-edit");
      return;
    }

    const changed: { name?: string; doneWhen?: string } = {};
    if (check.name !== project.data.name) changed.name = check.name;
    if (check.doneWhen !== project.data.doneWhen) changed.doneWhen = check.doneWhen;
    if (Object.keys(changed).length === 0) {
      setEditing(false);
      return;
    }

    setSaving(true);
    setProblem(null);
    const answer = await projectChanges.edit({ id, ...changed });
    setSaving(false);
    if (!answer.ok) {
      setProblem("Not saved. Your edits are still here.");
      return;
    }
    setEditing(false);
  }

  /**
   * AC-004.8 to AC-004.10 and AC-004.12: finish, Later, reopen and delete all go through here.
   * A question the server asks opens the dialog; a changed project is shown as it is now.
   */
  async function moveTo(to: ProjectState, tasks?: "finish" | "keep" | "delete") {
    if (!project.data || moving) return;
    setMoving(true);
    setMoveProblem(null);
    const answer = await projectChanges.move({
      id,
      from: project.data.state,
      to,
      ...(tasks ? { tasks } : {}),
    });
    setMoving(false);

    if (answer.ok) {
      setAsk(null);
      setChoice(null);
      setChoiceProblem(null);
      setMoveRetry(null);
      if (to === "later") {
        setAnnouncement("Moved to Later.");
        return;
      }
      if (to === "active") {
        setAnnouncement("Made active.");
        return;
      }
      void navigate(cameFrom);
      return;
    }

    if (answer.code === "choose" && answer.counts) {
      setChoice(null);
      setChoiceProblem(null);
      setAsk({ kind: to === "trashed" ? "trash" : "finish", counts: answer.counts });
      return;
    }
    if (answer.code === "changed") {
      setAsk(null);
      setChoice(null);
      setChoiceProblem(null);
      setMoveRetry(null);
      setMoveProblem("This project changed somewhere else. Here it is now.");
      void project.refetch();
      return;
    }
    if (answer.code === "not_found") {
      setAsk(null);
      setChoice(null);
      setChoiceProblem(null);
      setMoveRetry(null);
      setMoveProblem("That project is gone.");
      void project.refetch();
      return;
    }

    // A lost connection or a server error: the same choice can be tried again with the same ID.
    if (ask) setChoiceProblem("Not saved. Nothing changed.");
    else {
      setMoveRetry({ to, ...(tasks ? { tasks } : {}) });
      setMoveProblem("Not saved. Nothing changed.");
    }
  }

  const gone = project.isError && project.error.message === "not_found";
  const tickMap = new Map(ticked.tasks.map((entry) => [entry.task.id, entry]));
  const done = new Set(
    ticked.tasks
      .filter((entry) => !(entry.status === "not-saved" && entry.retry === "finish"))
      .map((entry) => entry.task.id),
  );
  const openTasks = project.data ? project.data.tasks.filter((task) => task.state !== "done") : [];
  // A task just ticked stays in the list until its Undo is gone, so it must not also sit in Done.
  const doneTasks = project.data
    ? project.data.tasks.filter((task) => task.state === "done" && !tickMap.has(task.id))
    : [];
  const shown = [...openTasks];
  for (const entry of ticked.tasks) {
    if (!shown.some((task) => task.id === entry.task.id)) {
      shown.push({
        id: entry.task.id,
        words: entry.task.words,
        state: "ready",
        placeId: entry.task.placeId,
        withWhom: null,
        handedOverOn: null,
        readySince: entry.task.readySince,
        doneAt: null,
        dueOn: entry.task.dueOn,
        bringBackOn: null,
        group: "ready",
        lastChangeId: null,
      });
    }
  }

  // AC-004.1 and AC-004.5: on a phone the list is another page, so this one says it is stuck too.
  const line = {
    state: "active" as const,
    ready: shown.filter((task) => task.state === "ready").length,
    withOthers: shown.filter((task) => task.state === "with_others").length,
    comingBack: project.data?.tasks.filter((task) => task.group === "coming_back").length ?? 0,
  };
  const stuck = project.data?.state === "active" && isStuck(line);

  return (
    <section className="project-page">
      <p className="visually-hidden" role="status" aria-live="polite">
        {announcement}
      </p>
      <Link
        className={`button button-quiet project-back${fromReset ? " project-back-reset" : ""}`}
        to={cameFrom}
      >
        {fromReset ? "Back" : "Projects"}
      </Link>

      {project.isPending && !project.data ? <p role="status">Loading this project…</p> : null}
      {online && project.isError && project.data ? (
        <p className="projects-stale" role="status">
          This project may be out of date.
        </p>
      ) : null}
      {project.isError && !project.data ? (
        !online && !gone ? (
          <div className="projects-problem">
            <p role="status">{messages.notSavedOnDevice}</p>
            <Button type="button" onClick={() => void project.refetch()}>
              Try again
            </Button>
          </div>
        ) : (
          <div className="projects-problem" role="alert">
            <p>{gone ? "That project is gone." : "Couldn't load this project."}</p>
            {gone ? null : (
              <Button type="button" onClick={() => void project.refetch()}>
                Try again
              </Button>
            )}
          </div>
        )
      ) : null}

      {project.data ? (
        <>
          <div className="project-head">
            <h1>{project.data.name}</h1>
            {editing ? null : (
              <Button
                type="button"
                variant="quiet"
                needsConnection={!online}
                onClick={startEditing}
              >
                Edit
              </Button>
            )}
          </div>
          {project.data.doneWhen ? (
            <p className="project-done-when">Done when: {project.data.doneWhen}</p>
          ) : null}
          {stuck ? <p className="project-stuck">{projectLine(line)}</p> : null}

          {editing ? null : project.data.state === "active" ? (
            <div className="project-actions">
              <Button
                type="button"
                disabled={moving}
                needsConnection={!online}
                onClick={() => void moveTo("finished")}
              >
                Finish
              </Button>
              <Button
                type="button"
                variant="quiet"
                disabled={moving}
                needsConnection={!online}
                onClick={() => void moveTo("later")}
              >
                Move to Later
              </Button>
              <Button
                type="button"
                variant="quiet"
                disabled={moving}
                needsConnection={!online}
                onClick={() => void moveTo("trashed")}
              >
                Delete
              </Button>
            </div>
          ) : project.data.state === "later" ? (
            <div className="project-actions">
              <p className="project-state">In Later.</p>
              <Button
                type="button"
                disabled={moving}
                needsConnection={!online}
                onClick={() => void moveTo("active")}
              >
                Make active
              </Button>
            </div>
          ) : project.data.state === "finished" ? (
            <p className="project-state">Finished.</p>
          ) : (
            <p className="project-state">In Trash.</p>
          )}

          {moveProblem && !editing ? (
            <div className="projects-problem" role="alert">
              <p>{moveProblem}</p>
              {moveRetry ? (
                <Button
                  type="button"
                  disabled={moving}
                  onClick={() => void moveTo(moveRetry.to, moveRetry.tasks)}
                >
                  Try again
                </Button>
              ) : null}
            </div>
          ) : null}

          {editing ? (
            <form className="project-form" onSubmit={save} noValidate>
              <ProjectFields
                prefix="project-edit"
                name={name}
                doneWhen={doneWhen}
                onName={(value) => {
                  setName(value);
                  setProblems((now) => ({ ...now, name: undefined }));
                }}
                onDoneWhen={(value) => {
                  setDoneWhen(value);
                  setProblems((now) => ({ ...now, doneWhen: undefined }));
                }}
                problems={problems}
                readOnly={!online}
              />
              <div className="project-form-actions">
                <Button type="submit" disabled={saving} needsConnection={!online}>
                  {saving ? "Saving…" : "Save"}
                </Button>
                <Button
                  type="button"
                  variant="quiet"
                  disabled={saving}
                  onClick={() => setEditing(false)}
                >
                  Cancel
                </Button>
              </div>
              {problem ? (
                <div className="projects-problem" role="alert">
                  <p>{problem}</p>
                  <Button type="button" disabled={saving} onClick={() => void save()}>
                    Try again
                  </Button>
                </div>
              ) : null}
            </form>
          ) : null}

          {(
            [
              ["ready", "Ready"],
              ["with_others", "With others"],
              ["coming_back", "Coming back"],
              ["later", "Later"],
            ] as const
          ).map(([group, title]) => {
            const inside = shown.filter((task) => task.group === group);
            if (inside.length === 0) return null;
            return (
              <section className="project-group" key={group}>
                <h2>{title}</h2>
                <ul className="ready-tasks project-tasks">
                  {inside.map((task) => {
                    if (group === "ready") {
                      const entry = tickMap.get(task.id);
                      return (
                        <TickRow
                          key={task.id}
                          task={task}
                          done={done.has(task.id)}
                          entry={entry}
                          linkState={{ from }}
                          dataName="project-task"
                          under={<DueWords dueOn={task.dueOn} today={today} />}
                          onTick={() => {
                            setAnnouncement("Done");
                            void ticking.tick({
                              id: task.id,
                              words: task.words,
                              placeId: task.placeId ?? "",
                              readySince: task.readySince ?? new Date().toISOString(),
                              dueOn: task.dueOn,
                              bringBackOn: task.bringBackOn,
                              projectId: id,
                              projectName: project.data?.name ?? null,
                            });
                          }}
                          onUndo={() => {
                            setAnnouncement("Undone");
                            void ticking.undo(task.id);
                          }}
                          onRetry={() => void ticking.retry(task.id)}
                          onHold={(held, kind) => ticking.hold(task.id, kind, held)}
                          needsConnection={!online}
                        />
                      );
                    }
                    return (
                      <li
                        className="project-task row-area"
                        data-project-task={task.id}
                        key={task.id}
                      >
                        <TaskWords task={task} from={from} />
                        <TaskMeta task={task} today={today} />
                        <DueWords dueOn={task.dueOn} today={today} />
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}

          {project.data.state === "active" ? (
            <AddStep accountId={accountId} projectId={id} />
          ) : null}

          {doneTasks.length > 0 ? (
            <details className="project-done">
              <summary>Done ({doneTasks.length})</summary>
              <ul className="project-tasks">
                {doneTasks.map((task) => (
                  <li className="project-task row-area" data-project-task={task.id} key={task.id}>
                    <TaskWords task={task} from={from} />
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </>
      ) : null}

      {ask ? (
        <ChoiceDialog
          open
          title={ask.kind === "trash" ? "Delete this project?" : "Finish this project?"}
          question={
            ask.kind === "trash"
              ? deleteQuestion(ask.counts.tasks, ask.counts.done)
              : finishQuestion(ask.counts.tasks)
          }
          answers={
            ask.kind === "trash"
              ? [
                  { value: "delete", label: "Delete them too" },
                  { value: "keep", label: "Keep them without a project" },
                ]
              : [
                  { value: "finish", label: "Mark them all done" },
                  { value: "keep", label: "Keep them without a project" },
                ]
          }
          busy={moving}
          problem={choiceProblem}
          needsConnection={!online}
          onChoose={(value) => {
            const tasks = value as "finish" | "keep" | "delete";
            setChoice(tasks);
            void moveTo(ask.kind === "trash" ? "trashed" : "finished", tasks);
          }}
          onRetry={() => {
            if (!choice) return;
            void moveTo(ask.kind === "trash" ? "trashed" : "finished", choice);
          }}
          onCancel={() => {
            setAsk(null);
            setChoice(null);
            setChoiceProblem(null);
          }}
        />
      ) : null}
    </section>
  );
}
