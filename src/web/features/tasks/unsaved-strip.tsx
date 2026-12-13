import { type UnsavedThoughts, useUnsavedThoughts } from "../../data/unsaved-thoughts.ts";
import { Button } from "../../ui/button.tsx";

/** AC-001.7: thoughts that didn't save stay beside the box, still counted, on both screens. */
export function UnsavedStrip({ unsaved }: { unsaved: UnsavedThoughts }) {
  const { queue } = useUnsavedThoughts(unsaved);
  const notSaved = queue.filter((thought) => thought.status === "not-saved");
  if (notSaved.length === 0) return null;

  return (
    <section className="unsaved-strip" aria-label="Thoughts not saved">
      <p className="unsaved-count" role="status" aria-live="polite">
        {notSaved.length === 1
          ? "1 thought is not saved."
          : `${notSaved.length} thoughts are not saved.`}
      </p>
      <ul>
        {notSaved.map((thought) => (
          <li key={thought.id}>
            <span className="unsaved-words">{thought.words}</span>
            <span className="unsaved-state">Not saved</span>
            <Button type="button" variant="quiet" onClick={() => unsaved.retry(thought.id)}>
              Try again
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
