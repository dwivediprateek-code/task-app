import { type FormEvent, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { uuidv7 } from "uuidv7";
import { checkProject, compareProjects, isStuck, projectLine } from "../../../shared/projects.ts";
import { projectChanges } from "../../data/project-changes.ts";
import type { ProjectSummary } from "../../data/projects.ts";
import { useProjects } from "../../data/use-projects.ts";
import { Button } from "../../ui/button.tsx";
import {
  focusFirstProblem,
  ProjectFields,
  type ProjectProblems,
  problemsFor,
} from "./project-fields.tsx";

function ordered(projects: ProjectSummary[]): ProjectSummary[] {
  return [...projects].sort((a, b) =>
    compareProjects(
      { id: a.id, name: a.name, stuck: isStuck({ state: "active", ...a, comingBack: 0 }) },
      { id: b.id, name: b.name, stuck: isStuck({ state: "active", ...b, comingBack: 0 }) },
    ),
  );
}

/** AC-004.1 and AC-004.5: the active projects, with a way to add another. */
export function ProjectsList({
  accountId,
  selectedId,
}: {
  accountId: string;
  selectedId: string | null;
}) {
  const projects = useProjects(accountId);
  const navigate = useNavigate();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [doneWhen, setDoneWhen] = useState("");
  const [problems, setProblems] = useState<ProjectProblems>({});
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const newId = useRef<string | null>(null);

  function startAdding() {
    newId.current = uuidv7();
    setName("");
    setDoneWhen("");
    setProblems({});
    setProblem(null);
    setAdding(true);
  }

  function stopAdding() {
    setAdding(false);
    setProblems({});
    setProblem(null);
  }

  async function save(event?: FormEvent) {
    event?.preventDefault();
    if (saving) return;

    const check = checkProject({ name, doneWhen });
    const found = problemsFor(check);
    if (found.name || found.doneWhen) {
      setProblems(found);
      focusFirstProblem(found, "project-new");
      return;
    }

    const id = newId.current ?? uuidv7();
    newId.current = id;
    setSaving(true);
    setProblem(null);
    const answer = await projectChanges.create({ id, name: check.name, doneWhen: check.doneWhen });
    setSaving(false);

    if (!answer.ok) {
      setProblem("Not saved. Your project is still here.");
      return;
    }
    stopAdding();
    void navigate(`/projects/${answer.data.id}`);
  }

  return (
    <section className="projects-list">
      <h1>Projects</h1>

      {projects.isPending && !projects.data ? <p role="status">Loading projects…</p> : null}
      {projects.isError && projects.data ? (
        <p className="projects-stale" role="status">
          These projects may be out of date.
        </p>
      ) : null}
      {projects.isError && !projects.data ? (
        <div className="projects-problem" role="alert">
          <p>Couldn't load the projects.</p>
          <Button type="button" onClick={() => void projects.refetch()}>
            Try again
          </Button>
        </div>
      ) : null}

      {projects.data && projects.data.length === 0 ? <p>No active projects yet.</p> : null}

      {projects.data && projects.data.length > 0 ? (
        <ul className="projects-items">
          {ordered(projects.data).map((project) => {
            const stuck = isStuck({ state: "active", ...project, comingBack: 0 });
            return (
              <li className="projects-item" data-project={project.id} key={project.id}>
                <Link
                  className="project-link"
                  to={`/projects/${project.id}`}
                  aria-current={selectedId === project.id ? "page" : undefined}
                >
                  <span className="project-name">{project.name}</span>
                  <span className={`project-line${stuck ? " project-line-stuck" : ""}`}>
                    {projectLine({ state: "active", ...project, comingBack: 0 })}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : null}

      {adding ? (
        <form className="project-form" onSubmit={save} noValidate>
          <ProjectFields
            prefix="project-new"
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
              {saving ? "Adding…" : "Add project"}
            </Button>
            <Button type="button" variant="quiet" disabled={saving} onClick={stopAdding}>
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
      ) : (
        <Button type="button" onClick={startAdding}>
          Add a project
        </Button>
      )}
    </section>
  );
}
