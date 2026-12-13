import { useEffect, useState } from "react";
import { useUnsavedThoughts } from "../../data/unsaved-thoughts.ts";
import { Button } from "../../ui/button.tsx";
import { Note } from "./note.tsx";
import type { TasksProps } from "./types.ts";
import { useUnsorted } from "./use-unsorted.ts";
import "./tasks.css";

/** Says "Saving" only when the save takes over a second (AC-001.5). */
function Saving({ since }: { since: Date }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const left = 1000 - (Date.now() - since.getTime());
    if (left <= 0) {
      setSlow(true);
      return;
    }
    const timer = setTimeout(() => setSlow(true), left);
    return () => clearTimeout(timer);
  }, [since]);

  return slow ? <span className="thought-state">Saving</span> : null;
}

export function Unsorted({ accountId, unsaved }: TasksProps) {
  const { queue } = useUnsavedThoughts(unsaved);
  const list = useUnsorted(accountId);

  const queued = new Set(queue.map((thought) => thought.id));
  const sending = queue
    .filter((thought) => thought.status === "sending")
    .slice()
    .reverse();
  const saved = (list.data ?? []).filter((thought) => !queued.has(thought.id));
  const nothing = sending.length === 0 && saved.length === 0;

  return (
    <section className="unsorted">
      <h1>Unsorted</h1>

      {list.isPending && nothing ? <p role="status">Loading your thoughts…</p> : null}

      {list.isError && list.data ? (
        <p className="thoughts-stale" role="status">
          This list may be out of date.
        </p>
      ) : null}

      {list.isError && !list.data ? (
        <div className="thoughts-problem" role="alert">
          <p>Couldn't load your thoughts.</p>
          <Button type="button" onClick={() => void list.refetch()}>
            Try again
          </Button>
        </div>
      ) : null}

      <ul className="thoughts">
        {sending.map((thought) => (
          <li className="thought" key={thought.id}>
            <span className="thought-words">{thought.words}</span>
            <Saving since={thought.attemptedAt} />
          </li>
        ))}
        {saved.map((thought) => (
          <li className="thought" key={thought.id}>
            <span className="thought-words">{thought.words}</span>
            {thought.hasNote ? <Note accountId={accountId} id={thought.id} /> : null}
          </li>
        ))}
      </ul>

      {nothing && !list.isPending && !list.isError ? (
        <p className="thoughts-empty">No thoughts yet. Type one above.</p>
      ) : null}
    </section>
  );
}
