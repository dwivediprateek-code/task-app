import { type FormEvent, useState } from "react";
import { Link } from "react-router";
import { checkProject } from "../../../shared/projects.ts";
import { projectChanges } from "../../data/project-changes.ts";
import { useProject } from "../../data/use-project.ts";
import { Button } from "../../ui/button.tsx";
import {
  focusFirstProblem,
  ProjectFields,
  type ProjectProblems,
  problemsFor,
} from "./project-fields.tsx";

/** AC-004.1: one project's name and "Done when", and the way to change them. */
export function ProjectPage({ accountId, id }: { accountId: string; id: string }) {
  const project = useProject(accountId, id);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const [doneWhen, setDoneWhen] = useState("");
  const [problems, setProblems] = useState<ProjectProblems>({});
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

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

  return (
    <section className="project-page">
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
        </>
      ) : null}
    </section>
  );
}
