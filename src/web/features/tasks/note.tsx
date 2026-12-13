import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { getThought } from "../../data/tasks.ts";
import { Button } from "../../ui/button.tsx";

/** The note loads only when it is opened, so a long list stays quick. */
export function Note({ accountId, id }: { accountId: string; id: string }) {
  const [wanted, setWanted] = useState(false);
  const note = useQuery({
    queryKey: ["thought", accountId, id],
    queryFn: async ({ signal }) => {
      const answer = await getThought(id, signal);
      if (!answer.ok) throw new Error(answer.code);
      return answer.data;
    },
    enabled: wanted,
  });

  return (
    <details
      className="thought-note"
      onToggle={(event) => {
        if (event.currentTarget.open) setWanted(true);
      }}
    >
      <summary>Note</summary>
      {wanted && note.isPending ? <p>Loading the note…</p> : null}
      {note.data ? <p className="thought-note-words">{note.data.note}</p> : null}
      {note.isError ? (
        <p>
          Couldn't load the note.{" "}
          <Button type="button" variant="quiet" onClick={() => void note.refetch()}>
            Try again
          </Button>
        </p>
      ) : null}
    </details>
  );
}
