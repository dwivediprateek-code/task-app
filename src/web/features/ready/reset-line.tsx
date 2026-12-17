import { useState } from "react";
import { Link } from "react-router";
import { useConnection } from "../../data/connection.ts";
import { resetChanges } from "../../data/reset-changes.ts";
import { useResetSummary } from "../../data/use-reset.ts";
import { Button } from "../../ui/button.tsx";
import "./reset-line.css";

/**
 * AC-006.9: one line above the places, also when nothing is ready. It shows nothing while loading
 * or if its own request fails, and dismissal hides it on every device until the next reset day.
 */
export function ResetLine({ accountId }: { accountId: string }) {
  const summary = useResetSummary(accountId);
  const online = useConnection().online;
  const line = summary.data?.line ?? null;
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  if (line === null) return null;

  async function dismiss() {
    if (saving) return;
    setSaving(true);
    setFailed(false);
    const answer = await resetChanges.dismiss();
    setSaving(false);
    if (!answer.ok) setFailed(true);
  }

  return (
    <div className="ready-reset">
      <Link className="button button-primary ready-reset-link" to="/reset">
        {line === "carry_on" ? "Carry on with your weekly reset" : "Time for your weekly reset"}
      </Link>
      <Button
        type="button"
        variant="quiet"
        disabled={saving}
        needsConnection={!online}
        onClick={() => void dismiss()}
      >
        Not this week
      </Button>
      {failed ? (
        <div className="ready-reset-problem" role="alert">
          <p>Not saved. The line is still here.</p>
          <Button
            type="button"
            disabled={saving}
            needsConnection={!online}
            onClick={() => void dismiss()}
          >
            Try again
          </Button>
        </div>
      ) : null}
    </div>
  );
}
