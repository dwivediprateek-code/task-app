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
  if (line === null) return null;

  return (
    <div className="ready-reset">
      <Link className="ready-reset-link" to="/reset">
        {line === "carry_on" ? "Carry on with your weekly reset" : "Time for your weekly reset"}
      </Link>
      <Button
        type="button"
        variant="quiet"
        needsConnection={!online}
        onClick={() => void resetChanges.dismiss()}
      >
        Not this week
      </Button>
    </div>
  );
}
