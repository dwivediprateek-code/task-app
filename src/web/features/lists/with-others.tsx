import { shortDay } from "../../../shared/dates.ts";
import { taskChanges } from "../../data/changes.ts";
import type { ListItem } from "../../data/tasks.ts";
import { useToday } from "../../data/today.ts";
import { dueText } from "../../ui/date-words.tsx";
import { type ListAction, ListScreen } from "./list-screen.tsx";

export function WithOthers({ accountId }: { accountId: string }) {
  const today = useToday();
  function actionsFor(task: ListItem): ListAction[] {
    return [
      {
        label: "Done",
        async run() {
          const answer = await taskChanges.move({ id: task.id, to: "done" });
          return answer.ok ? { ok: true } : { ok: false, code: answer.code };
        },
      },
      {
        label: "Take it back",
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
      state="with_others"
      title="With others"
      empty="Nothing is with anyone."
      emptyLink={{ to: "/unsorted", label: "Go to Unsorted" }}
      metaFor={(task) => {
        const waiting = `${task.withWhom ?? ""} · waiting since ${task.handedOverOn ? shortDay(task.handedOverOn, today) : ""}`;
        const due = dueText(task.dueOn, today, { allowOverdue: true });
        return due ? `${waiting} · ${due}` : waiting;
      }}
      actionsFor={actionsFor}
    />
  );
}
