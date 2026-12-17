import { Link } from "react-router";
import { bringBackWords } from "../../../shared/dates.ts";
import type { ProjectTask } from "../../data/projects.ts";

function dayWords(day: string | null): string {
  if (!day) return "";
  return new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(`${day}T00:00:00.000Z`));
}

export function TaskWords({ task, from }: { task: ProjectTask; from: string }) {
  return (
    <Link className="project-task-words" to={`/tasks/${task.id}`} state={{ from }}>
      {task.words}
    </Link>
  );
}

/** AC-004.3: a task that isn't ready still belongs on its project's page, with where it is. */
export function TaskMeta({ task, today }: { task: ProjectTask; today: string }) {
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
