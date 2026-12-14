import { Link } from "react-router";
import { isStuck, projectLine } from "../../shared/projects.ts";
import "./project-row.css";

/** Just what a row needs, so this basic piece knows nothing about the data layer. */
export type ProjectRowData = {
  id: string;
  name: string;
  ready: number;
  withOthers: number;
  comingBack: number;
};

/**
 * AC-004.1, AC-004.5 and AC-004.7: one line of a project list, shared by the Projects screen and
 * Ready, so a project reads the same in both.
 */
export function ProjectRow({
  project,
  current = false,
}: {
  project: ProjectRowData;
  current?: boolean;
}) {
  const line = { state: "active" as const, ...project };
  const stuck = isStuck(line);
  return (
    <li className="projects-item" data-project={project.id}>
      <Link
        className="project-link"
        to={`/projects/${project.id}`}
        aria-current={current ? "page" : undefined}
      >
        <span className="project-name">{project.name}</span>
        <span className={`project-line${stuck ? " project-line-stuck" : ""}`}>
          {projectLine(line)}
        </span>
      </Link>
    </li>
  );
}
