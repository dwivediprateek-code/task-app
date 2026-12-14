import { bringBackWords } from "../../../shared/dates.ts";
import {
  deleteQuestion,
  hiddenInLater,
  leftProject,
  returnedWords,
} from "../../../shared/projects.ts";
import { taskChanges } from "../../data/changes.ts";
import { projectChanges } from "../../data/project-changes.ts";
import type { ListItem } from "../../data/tasks.ts";
import { useToday } from "../../data/today.ts";
import { dueText } from "../../ui/date-words.tsx";
import { type ListAction, ListScreen } from "./list-screen.tsx";

export function Later({ accountId }: { accountId: string }) {
  const today = useToday();
  function actionsFor(task: ListItem): ListAction[] {
    if (task.kind === "project") {
      return [
        {
          label: "Make active",
          async run() {
            const answer = await projectChanges.move({ id: task.id, from: "later", to: "active" });
            if (!answer.ok) return { ok: false, code: answer.code };
            // AC-005.10: it says how many tasks' days had come while the project waited.
            return {
              ok: true,
              notice:
                answer.data.returned > 0
                  ? `Made active. ${returnedWords(answer.data.returned)}`
                  : "Made active.",
            };
          },
        },
        {
          label: "Delete",
          ask: {
            title: "Delete this project?",
            question: (counts) => deleteQuestion(counts.tasks, counts.done),
            answers: [
              { value: "delete", label: "Delete them too" },
              { value: "keep", label: "Keep them without a project" },
            ],
          },
          async run(_task, _placeId, chosen) {
            const answer = await projectChanges.move({
              id: task.id,
              from: "later",
              to: "trashed",
              ...(chosen === "delete" ? { tasks: "delete" as const } : {}),
              ...(chosen === "keep" ? { tasks: "keep" as const } : {}),
            });
            if (!answer.ok) {
              return {
                ok: false,
                code: answer.code,
                ...("counts" in answer && answer.counts ? { counts: answer.counts } : {}),
              };
            }
            return { ok: true };
          },
        },
      ];
    }
    return [
      {
        label: "Make ready",
        needsPlace: true,
        async run(_task, placeId) {
          if (!placeId) return { ok: false, code: "place_not_found" };
          const answer = await taskChanges.move({ id: task.id, to: "ready", placeId });
          if (!answer.ok) return { ok: false, code: answer.code };
          if (answer.data.hiddenIn)
            return { ok: true, notice: hiddenInLater(answer.data.hiddenIn) };
          if (answer.data.leftProject) {
            return { ok: true, notice: leftProject(answer.data.leftProject, "done") };
          }
          return { ok: true };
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
      metaFor={(task, placeName) => {
        if (task.kind === "project") return "Project";
        // AC-005.8: a Later task says the day it comes back, and keeps its due words.
        const parts: string[] = [];
        if (task.bringBackOn) parts.push(bringBackWords(task.bringBackOn, today));
        const due = dueText(task.dueOn, today, { allowOverdue: true });
        if (due) parts.push(due);
        parts.push(placeName ?? "No place yet");
        return parts.join(" · ");
      }}
      actionsFor={actionsFor}
    />
  );
}
