import { shortDay } from "../../../shared/dates.ts";
import { hiddenInLater, leftProject, returnedWords } from "../../../shared/projects.ts";
import { taskChanges } from "../../data/changes.ts";
import { projectChanges } from "../../data/project-changes.ts";
import type { ListItem } from "../../data/tasks.ts";
import { useToday } from "../../data/today.ts";
import { dueText } from "../../ui/date-words.tsx";
import { type ListAction, ListScreen } from "./list-screen.tsx";

export function Trash({ accountId }: { accountId: string }) {
  const today = useToday();
  function actionsFor(task: ListItem): ListAction[] {
    if (task.kind === "project") {
      return [
        {
          label: "Restore",
          async run() {
            const answer = await projectChanges.restore({ id: task.id });
            if (!answer.ok) return { ok: false, code: answer.code };
            const notices: string[] = [];
            if (answer.data.placesReplaced > 0) {
              notices.push("Some places were gone, so those tasks are in Anywhere.");
            }
            if (answer.data.returned > 0) notices.push(returnedWords(answer.data.returned));
            return {
              ok: true,
              notice: notices.length > 0 ? `Restored. ${notices.join(" ")}` : "Restored.",
            };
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
          if (answer.data.returned) notices.push("Its day has come, so it's in Unsorted.");
          else if (answer.data.comingBackOn) {
            notices.push(`It's in Coming back until ${shortDay(answer.data.comingBackOn, today)}.`);
          }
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
      metaFor={(task) => {
        if (task.kind === "project") return "Project";
        const deleted =
          task.trashedWithProject && task.projectName ? `Deleted with ${task.projectName}` : "";
        // AC-005.8: Trash never calls a task overdue.
        const due = dueText(task.dueOn, today, { allowOverdue: false });
        return [deleted, due].filter(Boolean).join(" · ");
      }}
      actionsFor={actionsFor}
    />
  );
}
