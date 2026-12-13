import { taskChanges } from "../../data/changes.ts";
import type { ListItem } from "../../data/tasks.ts";
import { dayWords, type ListAction, ListScreen } from "./list-screen.tsx";

export function Done({ accountId }: { accountId: string }) {
  function actionsFor(task: ListItem): ListAction[] {
    return [
      {
        label: "Reopen",
        needsPlace: true,
        async run(_task, placeId) {
          if (!placeId) return { ok: false, code: "place_not_found" };
          const answer = await taskChanges.move({ id: task.id, to: "ready", placeId });
          return answer.ok ? { ok: true } : { ok: false, code: answer.code };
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
      metaFor={(task) => `Done ${dayWords(task.doneAt)}`}
      actionsFor={actionsFor}
    />
  );
}
