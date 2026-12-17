import { memo, useState } from "react";
import { Link, useLocation } from "react-router";
import { messages } from "../../../shared/messages.ts";
import { useConnection } from "../../data/connection.ts";
import { useUnsavedThoughts } from "../../data/unsaved-thoughts.ts";
import { useNote } from "../../data/use-note.ts";
import { useUnsorted } from "../../data/use-unsorted.ts";
import { Button } from "../../ui/button.tsx";
import { Note } from "../../ui/note.tsx";
import { useFocusOnce } from "../../ui/use-focus-once.ts";
import type { TasksProps } from "./types.ts";
import "./tasks.css";

const SavedThought = memo(function SavedThought({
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
      <Link className="thought-words row-link" to={`/tasks/${thought.id}`}>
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
});

export function Unsorted({ accountId, unsaved }: TasksProps) {
  const { queue } = useUnsavedThoughts(unsaved);
  const list = useUnsorted(accountId);
  const online = useConnection().online;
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
  // AC-010.1: newest first, marked waiting until the server has it.
  const waiting = queue
    .filter((thought) => thought.status === "waiting")
    .slice()
    .reverse();
  const saved = (list.data ?? []).filter((thought) => !queued.has(thought.id));
  const nothing = queue.length === 0 && saved.length === 0;

  return (
    <section className="unsorted">
      <h1>Unsorted</h1>

      {saved.length > 0 ? (
        <Link className="button button-primary unsorted-start" to="/sort">
          Start sorting
        </Link>
      ) : null}

      {list.isPending && nothing ? <p role="status">Loading your thoughts…</p> : null}

      {online && list.isError && list.data ? (
        <p className="thoughts-stale" role="status">
          This list may be out of date.
        </p>
      ) : null}

      {list.isError && !list.data ? (
        !online ? (
          <div className="thoughts-problem">
            <p role="status">{messages.notSavedOnDevice}</p>
            <Button type="button" onClick={() => void list.refetch()}>
              Try again
            </Button>
          </div>
        ) : (
          <div className="thoughts-problem" role="alert">
            <p>Couldn't load your thoughts.</p>
            <Button type="button" onClick={() => void list.refetch()}>
              Try again
            </Button>
          </div>
        )
      ) : null}

      <ul className="thoughts">
        {waiting.map((thought) => (
          <li className="thought" key={thought.id}>
            <span className="thought-words row-link">{thought.words}</span>
            <span className="thought-state">Waiting to send</span>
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
