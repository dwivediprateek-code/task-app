import { useParams } from "react-router";
import { ProjectPage } from "./project-page.tsx";
import { ProjectsList } from "./projects-list.tsx";
import "./projects.css";

/** AC-004.1: the Projects list, and beside it on a desktop the project you chose. */
export function Projects({ accountId }: { accountId: string }) {
  const { id } = useParams();
  const selectedId = id ?? null;

  return (
    <div className="projects" data-showing={selectedId ? "project" : "list"}>
      <div className="projects-split">
        <ProjectsList accountId={accountId} selectedId={selectedId} />
        {selectedId ? (
          <ProjectPage key={selectedId} accountId={accountId} id={selectedId} />
        ) : (
          <section className="project-page projects-choose">
            <p>Choose a project.</p>
          </section>
        )}
      </div>
    </div>
  );
}
