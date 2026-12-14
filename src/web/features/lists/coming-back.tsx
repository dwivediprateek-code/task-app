import { bringBackWords, dueWords } from "../../../shared/dates.ts";
import { useToday } from "../../data/today.ts";
import { isComingBackRow, ListScreen } from "./list-screen.tsx";

/** AC-005.5: everything waiting for a day, soonest first, and where each will return. */
export function ComingBack({ accountId }: { accountId: string }) {
  const today = useToday();

  return (
    <ListScreen
      accountId={accountId}
      state="coming_back"
      title="Coming back"
      empty="Nothing is coming back."
      emptyLink={{ to: "/unsorted", label: "Go to Unsorted" }}
      linkState={{ from: "/coming-back" }}
      metaFor={(task) => {
        if (!isComingBackRow(task)) return "";
        const parts = [
          bringBackWords(task.bringBackOn, today),
          task.state === "ready" ? "in Ready" : "to sort again",
        ];
        if (task.dueOn) parts.push(dueWords(task.dueOn, today).text);
        if (task.projectName) parts.push(task.projectName);
        return parts.join(" · ");
      }}
      actionsFor={() => []}
    />
  );
}
