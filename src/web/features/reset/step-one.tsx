import type { ReactNode } from "react";
import type { ResetView } from "../../data/resets.ts";

/** AC-006.3: step 1 puts the sort card here. Filled in with Sorting by app.tsx. */
export function ResetStepOne({ view, sortCard }: { view: ResetView; sortCard?: ReactNode }) {
  const reset = view.reset;
  return (
    <div className="reset-step-body">
      {sortCard ?? (
        <p>
          {reset?.left === 1 ? "1 loose end is left." : `${reset?.left ?? 0} loose ends are left.`}
        </p>
      )}
    </div>
  );
}
