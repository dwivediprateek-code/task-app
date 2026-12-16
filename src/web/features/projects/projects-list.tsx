import { type FormEvent, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { uuidv7 } from "uuidv7";
import { messages } from "../../../shared/messages.ts";
import { checkProject, orderProjects } from "../../../shared/projects.ts";
import { useConnection } from "../../data/connection.ts";
import { projectChanges } from "../../data/project-changes.ts";
import { useProjects } from "../../data/use-projects.ts";
import { Button } from "../../ui/button.tsx";
import { ProjectRow } from "../../ui/project-row.tsx";
import {
  focusFirstProblem,
  ProjectFields,
  type ProjectProblems,
  problemsFor,
} from "./project-fields.tsx";

/** AC-004.1 and AC-004.5: the active projects, with a way to add another. */
export function ProjectsList({
  accountId,
  selectedId,
}: {
  accountId: string;
  selectedId: string | null;
}) {
  const projects = useProjects(accountId);
  const online = useConnection().online;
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
      {online && projects.isError && projects.data ? (
        <p className="projects-stale" role="status">
          These projects may be out of date.
        </p>
      ) : null}
      {projects.isError && !projects.data ? (
        !online ? (
          <div className="projects-problem">
            <p role="status">{messages.notSavedOnDevice}</p>
            <Button type="button" onClick={() => void projects.refetch()}>
              Try again
            </Button>
          </div>
        ) : (
          <div className="projects-problem" role="alert">
            <p>Couldn't load the projects.</p>
            <Button type="button" onClick={() => void projects.refetch()}>
              Try again
            </Button>
          </div>
        )
      ) : null}

      {projects.data && projects.data.length === 0 ? <p>No active projects yet.</p> : null}

      {projects.data && projects.data.length > 0 ? (
        <ul className="projects-items">
          {orderProjects(projects.data).map((project) => (
            <ProjectRow key={project.id} project={project} current={selectedId === project.id} />
          ))}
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
            readOnly={!online}
          />
          <div className="project-form-actions">
            <Button type="submit" disabled={saving} needsConnection={!online}>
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
        <Button type="button" needsConnection={!online} onClick={startAdding}>
          Add a project
        </Button>
      )}
    </section>
  );
}
