import { dueWords, shortDay } from "../../shared/dates.ts";
import "./date-words.css";

/**
 * AC-005.1: a row's due words. Overdue is bold in the red already used for "Stuck", and always
 * says "overdue", so colour is never the only sign.
 */
/** The words for a list's meta line. Done and Trash never call a task overdue (AC-005.8). */
export function dueText(
  dueOn: string | null,
  today: string,
  { allowOverdue }: { allowOverdue: boolean },
): string {
  if (!dueOn) return "";
  return allowOverdue ? dueWords(dueOn, today).text : `due ${shortDay(dueOn, today)}`;
}

export function DueWords({ dueOn, today }: { dueOn: string | null; today: string }) {
  if (!dueOn) return null;
  const said = dueWords(dueOn, today);
  return (
    <span className={`date-words${said.kind === "overdue" ? " date-overdue" : ""}`}>
      {said.text}
    </span>
  );
}
