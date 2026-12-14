import type { ResetView } from "../../data/resets.ts";

/** AC-006.6 and AC-006.7: one item at a time, with its own answers. Filled in below. */
export function ResetStepFour({ view, last = false }: { view: ResetView; last?: boolean }) {
  const reset = view.reset;
  const item = reset?.items?.[0];
  return (
    <div className="reset-step-body">
      {item ? (
        <p>
          {item.words}
          {last ? null : " — with others"}
        </p>
      ) : (
        <p role="status">Nothing left here.</p>
      )}
    </div>
  );
}
