import { noteRuns } from "../../shared/note-links.ts";
import "./note-text.css";

/** AC-003.8: a note is plain text, and only http and https become links in a new tab. */
export function NoteText({ note }: { note: string }) {
  return (
    <p className="note-text">
      {noteRuns(note).map((run) =>
        run.kind === "link" ? (
          <a key={run.at} href={run.href} target="_blank" rel="noopener noreferrer">
            {run.text}
          </a>
        ) : (
          <span key={run.at}>{run.text}</span>
        ),
      )}
    </p>
  );
}
