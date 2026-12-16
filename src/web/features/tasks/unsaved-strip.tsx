import { useState } from "react";
import { messages } from "../../../shared/messages.ts";
import { useConnection } from "../../data/connection.ts";
import { type UnsavedThoughts, useUnsavedThoughts } from "../../data/unsaved-thoughts.ts";
import { AskDialog } from "../../ui/ask-dialog.tsx";
import { Button } from "../../ui/button.tsx";

/**
 * AC-010.3 and AC-010.8: waiting thoughts are counted beside the box, refused ones say Not saved
 * with Try again or Remove, and a browser that can't keep thoughts says so once here.
 */
export function UnsavedStrip({ unsaved }: { unsaved: UnsavedThoughts }) {
  const { queue, waiting, refused, heldInMemory } = useUnsavedThoughts(unsaved);
  const online = useConnection().online;
  const [removing, setRemoving] = useState<string | null>(null);
  const waitingOnly = waiting - refused;
  const refusedThoughts = queue.filter((thought) => thought.status === "refused");
  if (waitingOnly === 0 && refusedThoughts.length === 0 && !heldInMemory) return null;

  return (
    <section className="unsaved-strip" aria-label="Unsent thoughts">
      {heldInMemory ? (
        <p className="unsaved-memory" role="status">
          {messages.browserCannotKeep}
        </p>
      ) : null}
      {waitingOnly > 0 ? (
        <p className="unsaved-count" role="status" aria-live="polite">
          {messages.thoughtsWaiting(waitingOnly)}
        </p>
      ) : null}
      {refusedThoughts.length > 0 ? (
        <ul>
          {refusedThoughts.map((thought) => (
            <li key={thought.id}>
              <span className="unsaved-words">{thought.words}</span>
              <span className="unsaved-state">{messages.notSaved}</span>
              <Button
                type="button"
                variant="quiet"
                needsConnection={!online}
                onClick={() => unsaved.retry(thought.id)}
              >
                {messages.tryAgain}
              </Button>
              <Button type="button" variant="quiet" onClick={() => setRemoving(thought.id)}>
                Remove
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      <AskDialog
        open={removing !== null}
        title="Remove this thought?"
        keepLabel="Keep it"
        discardLabel="Remove"
        onKeep={() => setRemoving(null)}
        onDiscard={() => {
          const id = removing;
          setRemoving(null);
          if (id !== null) unsaved.remove(id);
        }}
      >
        <p>It hasn't been saved anywhere else.</p>
      </AskDialog>
    </section>
  );
}
