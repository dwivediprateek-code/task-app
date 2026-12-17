import { Link } from "react-router";
import { orderProjects } from "../../../shared/projects.ts";
import { ProjectRow, type ProjectRowData } from "../../ui/project-row.tsx";

export function ReadyEmpty({
  loose,
  active,
}: {
  loose: number;
  active: readonly ProjectRowData[];
}) {
  return (
    <>
      <div className="ready-empty">
        <p>Nothing is ready</p>
        {loose > 0 ? (
          // AC-002.10: sorting is the most useful next move when there are loose ends.
          <Link className="button button-primary" to="/sort">
            Start sorting
          </Link>
        ) : (
          <>
            <p>Add whatever is on your mind</p>
            <Link className="button button-primary" to="/unsorted">
              Catch a thought
            </Link>
          </>
        )}
      </div>
      {active.length > 0 ? (
        // AC-004.7: with nothing ready, the projects that need a next step lead the way.
        // A label rather than aria-labelledby: Firefox's screen-reader tree crashes on the
        // IDREF when this section appears with nothing else on the page.
        <section className="ready-projects" aria-label="Projects">
          <h2>Projects</h2>
          <ul className="projects-items">
            {orderProjects(active).map((project) => (
              <ProjectRow key={project.id} project={project} />
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}
