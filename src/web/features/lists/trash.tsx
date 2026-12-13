import { taskChanges } from "../../data/changes.ts";
import type { ListItem } from "../../data/tasks.ts";
import { dayWords, type ListAction, ListScreen } from "./list-screen.tsx";

export function Trash({ accountId }: { accountId: string }) {
  function actionsFor(task: ListItem): ListAction[] {
    return [
      {
        label: "Restore",
        async run() {
          if (!task.lastChangeId) return { ok: false, code: "changed" };
          const answer = await taskChanges.restore({ id: task.id, undoes: task.lastChangeId });
          if (!answer.ok) return { ok: false, code: answer.code };
          return {
            ok: true,
            ...(answer.data.placeReplaced
              ? { notice: "Its place was gone, so it is in Anywhere." }
              : {}),
          };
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
      metaFor={(task) => `Deleted ${dayWords(task.trashedAt)}`}
      actionsFor={actionsFor}
    />
  );
}
