import { type FormEvent, useEffect, useState } from "react";
import { Link, useLocation } from "react-router";
import { checkProject } from "../../../shared/projects.ts";
import { projectChanges } from "../../data/project-changes.ts";
import type { ProjectTask } from "../../data/projects.ts";
import { ticking, useTicked } from "../../data/ticking.ts";
import { useProject } from "../../data/use-project.ts";
import { Button } from "../../ui/button.tsx";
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
function TaskMeta({ task }: { task: ProjectTask }) {
  if (task.state === "with_others") {
    return (
      <span className="project-task-meta">
        With {task.withWhom}
        {task.handedOverOn ? ` since ${dayWords(task.handedOverOn)}` : ""}
      </span>
    );
  }
  if (task.state === "later") return <span className="project-task-meta">Later</span>;
  return null;
}

/** AC-004.1: one project's name and "Done when", and the way to change them. */
export function ProjectPage({ accountId, id }: { accountId: string; id: string }) {
  const project = useProject(accountId, id);
  const at = useLocation();
  const focusTask = (at.state as { focusTask?: string } | null)?.focusTask;
  const ticked = useTicked();
  const from = `/projects/${id}`;
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const [doneWhen, setDoneWhen] = useState("");
  const [problems, setProblems] = useState<ProjectProblems>({});
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");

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
        lastChangeId: null,
      });
    }
  }

  return (
    <section className="project-page">
      <p className="visually-hidden" role="status" aria-live="polite">
        {announcement}
      </p>
      <Link className="project-back" to="/projects">
        Projects
      </Link>

      {project.isPending && !project.data ? <p role="status">Loading this project…</p> : null}
      {project.isError && project.data ? (
        <p className="projects-stale" role="status">
          This project may be out of date.
        </p>
      ) : null}
      {project.isError && !project.data ? (
        <div className="projects-problem" role="alert">
          <p>{gone ? "That project is gone." : "Couldn't load this project."}</p>
          {gone ? null : (
            <Button type="button" onClick={() => void project.refetch()}>
              Try again
            </Button>
          )}
        </div>
      ) : null}

      {project.data ? (
        <>
          <div className="project-head">
            <h1>{project.data.name}</h1>
            {editing ? null : (
              <Button type="button" variant="quiet" onClick={startEditing}>
                Edit
              </Button>
            )}
          </div>
          {project.data.doneWhen ? (
            <p className="project-done-when">Done when: {project.data.doneWhen}</p>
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
              />
              <div className="project-form-actions">
                <Button type="submit" disabled={saving}>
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

          {shown.length > 0 ? (
            <ul className="ready-tasks project-tasks">
              {shown.map((task) => {
                if (task.state !== "ready") {
                  return (
                    <li className="project-task" data-project-task={task.id} key={task.id}>
                      <TaskWords task={task} from={from} />
                      <TaskMeta task={task} />
                    </li>
                  );
                }
                const entry = tickMap.get(task.id);
                return (
                  <TickRow
                    key={task.id}
                    task={task}
                    done={done.has(task.id)}
                    entry={entry}
                    linkState={{ from }}
                    dataName="project-task"
                    onTick={() => {
                      setAnnouncement("Done");
                      void ticking.tick({
                        id: task.id,
                        words: task.words,
                        placeId: task.placeId ?? "",
                        readySince: task.readySince ?? new Date().toISOString(),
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
                  />
                );
              })}
            </ul>
          ) : null}

          {project.data.state === "active" ? (
            <AddStep accountId={accountId} projectId={id} />
          ) : null}

          {doneTasks.length > 0 ? (
            <details className="project-done">
              <summary>Done ({doneTasks.length})</summary>
              <ul className="project-tasks">
                {doneTasks.map((task) => (
                  <li className="project-task" data-project-task={task.id} key={task.id}>
                    <TaskWords task={task} from={from} />
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </>
      ) : null}
    </section>
  );
}
