import { type FormEvent, type KeyboardEvent, useRef, useState } from "react";
import { uuidv7 } from "uuidv7";
import { messages } from "../../../shared/messages.ts";
import { splitThought } from "../../../shared/split-thought.ts";
import { type UnsavedThoughts, useUnsavedThoughts } from "../../data/unsaved-thoughts.ts";
import { Button } from "../../ui/button.tsx";

/**
 * AC-001.5 and AC-001.6: the box clears and keeps focus at once, and the thought is sent behind
 * the scenes. Enter adds; Shift with Enter starts a new line.
 */
export function ThoughtBox({ unsaved }: { unsaved: UnsavedThoughts }) {
  const { draft } = useUnsavedThoughts(unsaved);
  const [problem, setProblem] = useState<string | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);

  function add() {
    // The live draft, so a double Enter after the box clears has nothing left to add.
    const split = splitThought(unsaved.getSnapshot().draft);
    if (split.kind === "empty") return;
    if (split.kind === "too_long") {
      setProblem(messages.tooLongNote(split.remove));
      return;
    }
    setProblem(null);
    unsaved.add({ id: uuidv7(), words: split.words, note: split.note });
    unsaved.setDraft("");
    box.current?.focus();
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    add();
  }

  function keyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.shiftKey) return;
    // A Japanese or Chinese keyboard finishing a word sends Enter too (AC-001.5).
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    add();
  }

  return (
    <form className="thought-box" onSubmit={submit}>
      <label className="visually-hidden" htmlFor="catch-a-thought">
        Catch a thought
      </label>
      <textarea
        id="catch-a-thought"
        ref={box}
        className="thought-input"
        rows={1}
        placeholder="What's on your mind?"
        enterKeyHint="send"
        value={draft}
        onChange={(event) => unsaved.setDraft(event.target.value)}
        onKeyDown={keyDown}
        aria-describedby={problem ? "thought-problem" : "thought-hint"}
      />
      <Button type="submit">Add</Button>
      <p className="thought-hint thought-hint-touch" id="thought-hint">
        Type, then tap Add.
      </p>
      <p className="thought-hint thought-hint-keyboard">
        Enter to add. Shift with Enter for a new line.
      </p>
      {problem ? (
        <p className="thought-problem" id="thought-problem" role="alert">
          {problem}
        </p>
      ) : null}
    </form>
  );
}
