import { taskChanges } from "../../data/changes.ts";
import type { ListItem } from "../../data/tasks.ts";
import { type ListAction, ListScreen } from "./list-screen.tsx";

export function Later({ accountId }: { accountId: string }) {
  function actionsFor(task: ListItem): ListAction[] {
    return [
      {
        label: "Make ready",
        needsPlace: true,
        async run(_task, placeId) {
          if (!placeId) return { ok: false, code: "place_not_found" };
          const answer = await taskChanges.move({ id: task.id, to: "ready", placeId });
          return answer.ok ? { ok: true } : { ok: false, code: answer.code };
        },
      },
      {
        label: "Delete",
        async run() {
          const answer = await taskChanges.move({ id: task.id, to: "trashed" });
          return answer.ok ? { ok: true } : { ok: false, code: answer.code };
        },
      },
    ];
  }

  return (
    <ListScreen
      accountId={accountId}
      state="later"
      title="Later"
      empty="Nothing is kept for later."
      emptyLink={{ to: "/unsorted", label: "Go to Unsorted" }}
      metaFor={(_task, placeName) => placeName ?? "No place yet"}
      actionsFor={actionsFor}
    />
  );
}
