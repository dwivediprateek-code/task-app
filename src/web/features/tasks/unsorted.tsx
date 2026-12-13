import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router";
import { useUnsavedThoughts } from "../../data/unsaved-thoughts.ts";
import { useNote } from "../../data/use-note.ts";
import { useUnsorted } from "../../data/use-unsorted.ts";
import { Button } from "../../ui/button.tsx";
import { Note } from "../../ui/note.tsx";
import { useFocusOnce } from "../../ui/use-focus-once.ts";
import type { TasksProps } from "./types.ts";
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

function SavedThought({
  accountId,
  thought,
}: {
  accountId: string;
  thought: { id: string; words: string; hasNote: boolean };
}) {
  const [wanted, setWanted] = useState(false);
  const note = useNote(accountId, thought.id, wanted);

  return (
    <li className="thought" data-unsorted-task={thought.id}>
      <Link className="thought-words" to={`/tasks/${thought.id}`}>
        {thought.words}
      </Link>
      {thought.hasNote ? (
        <Note
          open={wanted}
          onOpen={() => setWanted(true)}
          isPending={note.isPending}
          isError={note.isError}
          {...(note.data ? { note: note.data.note } : {})}
          onRetry={() => void note.refetch()}
        />
      ) : null}
    </li>
  );
}

export function Unsorted({ accountId, unsaved }: TasksProps) {
  const { queue } = useUnsavedThoughts(unsaved);
  const list = useUnsorted(accountId);
  const at = useLocation();
  const focusTask = (at.state as { focusTask?: string } | null)?.focusTask;

  // AC-003.8: closing a task returns focus to its row, once for that visit.
  useFocusOnce(at.key, !!focusTask && !!list.data, () => {
    if (!focusTask) return;
    document
      .querySelector<HTMLElement>(`[data-unsorted-task="${focusTask}"] .thought-words`)
      ?.focus();
  });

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

      {saved.length > 0 ? (
        <Link className="unsorted-start" to="/sort">
          Start sorting
        </Link>
      ) : null}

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
          <SavedThought accountId={accountId} thought={thought} key={thought.id} />
        ))}
      </ul>

      {nothing && !list.isPending && !list.isError ? (
        <p className="thoughts-empty">No thoughts yet. Type one above.</p>
      ) : null}
    </section>
  );
}
