import { hiddenInLater, leftProject } from "../../../shared/projects.ts";
import { taskChanges } from "../../data/changes.ts";
import { projectChanges } from "../../data/project-changes.ts";
import type { ListItem } from "../../data/tasks.ts";
import { type ListAction, ListScreen } from "./list-screen.tsx";

export function Done({ accountId }: { accountId: string }) {
  function actionsFor(task: ListItem): ListAction[] {
    if (task.kind === "project") {
      return [
        {
          label: "Reopen",
          async run() {
            const answer = await projectChanges.move({
              id: task.id,
              from: "finished",
              to: "active",
            });
            if (!answer.ok) return { ok: false, code: answer.code };
            return { ok: true, notice: "Reopened." };
          },
        },
      ];
    }
    return [
      {
        label: "Reopen",
        needsPlace: true,
        async run(_task, placeId) {
          if (!placeId) return { ok: false, code: "place_not_found" };
          const answer = await taskChanges.move({ id: task.id, to: "ready", placeId });
          if (!answer.ok) return { ok: false, code: answer.code };
          if (answer.data.leftProject) {
            return { ok: true, notice: leftProject(answer.data.leftProject, "done") };
          }
          if (answer.data.hiddenIn)
            return { ok: true, notice: hiddenInLater(answer.data.hiddenIn) };
          return { ok: true };
        },
      },
    ];
  }

  return (
    <ListScreen
      accountId={accountId}
      state="done"
      title="Done"
      empty="Nothing is done in the last 90 days."
      emptyLink={{ to: "/unsorted", label: "Go to Unsorted" }}
      metaFor={(task) => (task.kind === "project" ? "Project" : "")}
      actionsFor={actionsFor}
    />
  );
}
