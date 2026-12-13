import { hiddenInLater, leftProject } from "../../../shared/projects.ts";
import { taskChanges } from "../../data/changes.ts";
import { projectChanges } from "../../data/project-changes.ts";
import type { ListItem } from "../../data/tasks.ts";
import { type ListAction, ListScreen } from "./list-screen.tsx";

export function Trash({ accountId }: { accountId: string }) {
  function actionsFor(task: ListItem): ListAction[] {
    if (task.kind === "project") {
      return [
        {
          label: "Restore",
          async run() {
            const answer = await projectChanges.restore({ id: task.id });
            if (!answer.ok) return { ok: false, code: answer.code };
            if (answer.data.placesReplaced > 0) {
              return {
                ok: true,
                notice: "Restored. Some places were gone, so those tasks are in Anywhere.",
              };
            }
            return { ok: true, notice: "Restored." };
          },
        },
      ];
    }
    return [
      {
        label: "Restore",
        async run() {
          if (!task.lastChangeId) return { ok: false, code: "changed" };
          const answer = await taskChanges.restore({ id: task.id, undoes: task.lastChangeId });
          if (!answer.ok) return { ok: false, code: answer.code };

          const notices: string[] = [];
          if (answer.data.leftProject)
            notices.push(leftProject(answer.data.leftProject, "trashed"));
          if (answer.data.hiddenIn) notices.push(hiddenInLater(answer.data.hiddenIn));
          if (answer.data.placeReplaced) {
            notices.push("Its place was gone, so it is in Anywhere.");
          }
          return { ok: true, notice: notices.length > 0 ? notices.join(" ") : "Restored." };
        },
      },
    ];
  }

  return (
    <ListScreen
      accountId={accountId}
      state="trashed"
      title="Trash"
      empty="Trash is empty."
      emptyLink={{ to: "/unsorted", label: "Go to Unsorted" }}
      metaFor={(task) =>
        task.kind === "project"
          ? "Project"
          : task.trashedWithProject && task.projectName
            ? `Deleted with ${task.projectName}`
            : ""
      }
      actionsFor={actionsFor}
    />
  );
}
