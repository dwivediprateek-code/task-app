import { dueWords } from "../../shared/dates.ts";
import "./date-words.css";

/**
 * AC-005.1: a row's due words. Overdue is bold in the red already used for "Stuck", and always
 * says "overdue", so colour is never the only sign.
 */
export function DueWords({ dueOn, today }: { dueOn: string | null; today: string }) {
  if (!dueOn) return null;
  const said = dueWords(dueOn, today);
  return (
    <span className={`date-words${said.kind === "overdue" ? " date-overdue" : ""}`}>
      {said.text}
    </span>
  );
}
