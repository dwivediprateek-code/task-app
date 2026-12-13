import { taskChanges } from "../../data/changes.ts";
import type { ListItem } from "../../data/tasks.ts";
import { type ListAction, ListScreen } from "./list-screen.tsx";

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
            notice: answer.data.placeReplaced
              ? "Its place was gone, so it is in Anywhere."
              : "Restored.",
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
      metaFor={() => ""}
      actionsFor={actionsFor}
    />
  );
}
