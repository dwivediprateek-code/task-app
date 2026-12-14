import type { ResetView } from "../../data/resets.ts";

/** AC-006.5: give every stuck project a next step. Filled in with the step form. */
export function ResetStepThree({ view }: { view: ResetView }) {
  const reset = view.reset;
  return (
    <div className="reset-step-body">
      <p>{reset?.left === 1 ? "1 project is stuck." : `${reset?.left ?? 0} projects are stuck.`}</p>
    </div>
  );
}
