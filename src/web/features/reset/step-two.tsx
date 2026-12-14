import { useState } from "react";
import { resetChanges } from "../../data/reset-changes.ts";
import type { ResetView } from "../../data/resets.ts";
import { Button } from "../../ui/button.tsx";

/** AC-006.4: last week and next week. Filled in here from the view's three groups. */
export function ResetStepTwo({ view }: { view: ResetView }) {
  const reset = view.reset;
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState(false);
  if (!reset) return null;

  function looksRight() {
    if (!reset) return;
    setSaving(true);
    setProblem(false);
    void resetChanges.clear({ id: reset.id, step: 2, result: "clear" }).then((answer) => {
      if (!answer.ok) setProblem(true);
      setSaving(false);
    });
  }

  return (
    <div className="reset-step-body">
      <p>
        {reset.weeks
          ? `${reset.weeks.overdue.length} overdue, ${reset.weeks.ahead.length} in the next week, ${reset.weeks.done.length} done last week.`
          : null}
      </p>
      <div className="reset-actions">
        <Button type="button" onClick={looksRight} disabled={saving}>
          Looks right
        </Button>
      </div>
      {problem ? (
        <div className="reset-problem" role="alert">
          <p>Not saved. Nothing has changed.</p>
        </div>
      ) : null}
    </div>
  );
}
