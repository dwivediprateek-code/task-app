import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { Link, useBlocker, useNavigate } from "react-router";
import { messages } from "../../../shared/messages.ts";
import { shortcutsEnabled } from "../../../shared/shortcuts.ts";
import { sorting, useSorting } from "../../data/sorting.ts";
import type { UnsavedThoughts } from "../../data/unsaved-thoughts.ts";
import { useUnsavedThoughts } from "../../data/unsaved-thoughts.ts";
import { useNote } from "../../data/use-note.ts";
import { usePlaces } from "../../data/use-places.ts";
import { useUnsorted } from "../../data/use-unsorted.ts";
import { AskDialog } from "../../ui/ask-dialog.tsx";
import { Button } from "../../ui/button.tsx";
import { isTyping } from "../../ui/is-typing.ts";
import { Note } from "../../ui/note.tsx";
import { useMedia } from "../../ui/use-media.ts";
import { useVisibleHeight } from "../../ui/visible-height.ts";
import "./sorting.css";

export function Sorting({ accountId, unsaved }: { accountId: string; unsaved: UnsavedThoughts }) {
  const snapshot = useSorting();
  const unsorted = useUnsorted(accountId);
  const places = usePlaces(accountId);
  const queue = useUnsavedThoughts(unsaved);
  const fine = useMedia("(hover: hover) and (pointer: fine)");
  useVisibleHeight();
  const navigate = useNavigate();
  const heading = useRef<HTMLHeadingElement>(null);
  const words = useRef<HTMLTextAreaElement>(null);
  const placeInputs = useRef<(HTMLInputElement | null)[]>([]);
  const [noteOpen, setNoteOpen] = useState(false);
  const [asking, setAsking] = useState<"skip" | "stop" | "undo" | null>(null);
  const allowLeave = useRef(false);
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      sorting.getSnapshot().hasChanges &&
      !allowLeave.current &&
      currentLocation.pathname !== nextLocation.pathname,
  );
  const card = snapshot.card;
  const cardTaskId = card?.taskId ?? null;
  const cardOriginal = card?.original ?? "";
  const wordsProblem = snapshot.fields.words;
  const placeProblem = snapshot.fields.placeId;
  const note = useNote(accountId, card?.taskId ?? "", noteOpen && (card?.hasNote ?? false));

  const loaded = unsorted.data !== undefined;
  useEffect(() => {
    sorting.sync({
      thoughts: unsorted.data ?? [],
      places: places.data ?? [],
      waiting: queue.waiting,
      loaded,
    });
  }, [unsorted.data, places.data, queue.waiting, loaded]);

  useAskBeforeLeaving(snapshot.hasChanges, "Your card has changes that will be lost.");

  // AC-002.13: 1 to 8 chooses a place when not typing, and Ctrl or Cmd with Enter files it.
  useEffect(() => {
    function keyDown(event: globalThis.KeyboardEvent) {
      if (!sorting.getSnapshot().card) return;
      if (document.querySelector("dialog[open]")) return;
      if (event.isComposing || event.keyCode === 229 || event.repeat) return;
      if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
        event.preventDefault();
        void sorting.file();
        return;
      }
      if (isTyping(event.target) || !shortcutsEnabled()) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const which = Number(event.key);
      if (!Number.isInteger(which) || which < 1 || which > 8) return;
      const place = places.data?.[which - 1];
      if (!place) return;
      event.preventDefault();
      sorting.choosePlace(place.id);
    }
    window.addEventListener("keydown", keyDown);
    return () => window.removeEventListener("keydown", keyDown);
  }, [places.data]);

  useEffect(() => {
    if (snapshot.placesOutOfDate) {
      void places.refetch();
      sorting.clearPlacesOutOfDate();
    }
  }, [snapshot.placesOutOfDate, places]);

  // AC-002.1: the desktop selects the first step at once; a phone focuses the heading.
  useEffect(() => {
    if (!cardTaskId) return;
    setNoteOpen(false);
    if (fine) {
      const field = words.current;
      field?.focus();
      if (field && field.value === cardOriginal) {
        field.setSelectionRange(0, field.value.length);
      }
    } else {
      heading.current?.focus();
    }
  }, [cardTaskId, cardOriginal, fine]);

  // AC-002.2: after File it says what is wrong, focus moves to the first of them.
  useEffect(() => {
    if (snapshot.focusToken === 0) return;
    if (wordsProblem) words.current?.focus();
    else if (placeProblem) placeInputs.current[0]?.focus();
    else if (fine) words.current?.focus();
    else heading.current?.focus();
  }, [snapshot.focusToken, wordsProblem, placeProblem, fine]);

  function moveToPlaces() {
    placeInputs.current[0]?.focus();
  }

  function onWordsKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.shiftKey) return;
    if (event.nativeEvent.isComposing || event.keyCode === 229 || event.repeat) return;
    event.preventDefault();
    if (event.metaKey || event.ctrlKey) {
      void sorting.file();
      return;
    }
    moveToPlaces();
  }

  function stop() {
    if (sorting.getSnapshot().hasChanges) setAsking("stop");
    else void navigate("/unsorted");
  }

  function skip() {
    if (sorting.getSnapshot().hasChanges) setAsking("skip");
    else sorting.skip();
  }

  const notice =
    snapshot.notice === "filed" && snapshot.filedIn
      ? `Filed in ${snapshot.filedIn}`
      : snapshot.notice === "already-sorted"
        ? "That thought was already sorted elsewhere."
        : snapshot.notice === "undo-changed"
          ? "That thought changed on another device, so undo did nothing."
          : "";

  return (
    <section className={`sorting${fine ? "" : " sorting-phone"}`}>
      <header className="sort-top">
        <h1 ref={heading} tabIndex={-1}>
          Sort
        </h1>
        <div className="sort-controls">
          {snapshot.canUndo ? (
            <Button
              type="button"
              variant="quiet"
              onClick={() => {
                if (sorting.getSnapshot().hasChanges) setAsking("undo");
                else void sorting.undo();
              }}
            >
              Undo
            </Button>
          ) : null}
          <Button type="button" variant="quiet" onClick={stop}>
            Stop
          </Button>
        </div>
      </header>

      <p className="sort-notice" role="status" aria-live="polite">
        {notice}
        {snapshot.notice === "filed" && snapshot.left > 0
          ? ` ${snapshot.left} more after this.`
          : ""}
      </p>

      {snapshot.undoProblem === "not-saved" ? (
        <div className="sort-problem" role="alert">
          <p>The undo didn't save.</p>
          <Button type="button" onClick={() => void sorting.undo()}>
            Try again
          </Button>
        </div>
      ) : null}

      {card ? (
        <form
          className="sort-card"
          onSubmit={(event) => {
            event.preventDefault();
            void sorting.file();
          }}
        >
          <div className="sort-body">
            <p className="sort-original">{card.original}</p>
            <p className="sort-left">
              {snapshot.left === 0 ? "The last one" : `${snapshot.left} more after this`}
            </p>

            {card.hasNote ? (
              <div className="sort-note">
                <Note
                  open={noteOpen}
                  onOpen={() => setNoteOpen(true)}
                  isPending={note.isPending}
                  isError={note.isError}
                  {...(note.data ? { note: note.data.note } : {})}
                  onRetry={() => void note.refetch()}
                />
              </div>
            ) : null}

            <div className="field sort-field">
              <label className="field-label" htmlFor="first-step">
                First step
              </label>
              <textarea
                id="first-step"
                ref={words}
                className="sort-words"
                rows={1}
                value={card.words}
                onChange={(event) => sorting.setWords(event.target.value.replace(/\r?\n/g, " "))}
                onKeyDown={onWordsKeyDown}
                onFocus={(event) => {
                  const field = event.currentTarget;
                  if (field.value === card.original) {
                    requestAnimationFrame(() => field.setSelectionRange(0, field.value.length));
                  }
                }}
                aria-invalid={snapshot.fields.words ? true : undefined}
                aria-describedby={snapshot.fields.words ? "first-step-error" : undefined}
              />
              {snapshot.fields.words ? (
                <p className="field-error" id="first-step-error" role="alert">
                  {snapshot.fields.words === "missing"
                    ? messages.wordsMissing
                    : messages.wordsTooLong(snapshot.remove)}
                </p>
              ) : null}
            </div>

            <fieldset className="sort-places" aria-describedby="place-error">
              <legend className="field-label">Place</legend>
              <div className="sort-place-list">
                {(places.data ?? []).map((place, index) => (
                  <label
                    className="sort-place"
                    key={place.id}
                    data-colour={place.colour}
                    data-chosen={card.placeId === place.id ? "true" : undefined}
                  >
                    <input
                      ref={(element) => {
                        placeInputs.current[index] = element;
                      }}
                      type="radio"
                      name="place"
                      value={place.id}
                      checked={card.placeId === place.id}
                      onChange={() => sorting.choosePlace(place.id)}
                      aria-invalid={snapshot.fields.placeId ? true : undefined}
                    />
                    <span className="sort-place-name">{place.name}</span>
                    {card.placeId === place.id ? (
                      <span className="sort-place-tick" aria-hidden="true">
                        ✓
                      </span>
                    ) : null}
                  </label>
                ))}
              </div>
              {snapshot.fields.placeId ? (
                <p className="field-error" id="place-error" role="alert">
                  {messages.placeMissing}
                </p>
              ) : null}
            </fieldset>

            {snapshot.problem === "not-saved" ? (
              <div className="sort-problem" role="alert">
                <p>Not saved. Your card is still filled in.</p>
                <Button type="button" onClick={() => void sorting.retryFile()}>
                  Try again
                </Button>
              </div>
            ) : null}

            {snapshot.problem === "place-not-found" ? (
              <p className="sort-problem" role="alert">
                That place is no longer there. Choose another.
              </p>
            ) : null}

            {snapshot.noteTooLong ? (
              <div className="sort-problem" role="alert">
                <p>{messages.noteOriginalTooLong}</p>
                <Button type="button" variant="quiet" onClick={sorting.useOriginalWords}>
                  {messages.useOriginalWords}
                </Button>
              </div>
            ) : null}
          </div>

          <div className="sort-actions">
            <Button type="button" variant="quiet" onClick={skip} disabled={snapshot.saving}>
              Skip
            </Button>
            <Button type="submit" disabled={snapshot.saving}>
              {snapshot.saving ? messages.saving : "File it"}
            </Button>
          </div>
        </form>
      ) : null}

      {!card && snapshot.ending ? (
        <div className="sort-ending">
          {snapshot.waiting > 0 ? (
            <p>
              {snapshot.waiting === 1
                ? "1 thought is still waiting to save."
                : `${snapshot.waiting} thoughts are still waiting to save.`}
            </p>
          ) : snapshot.skipped > 0 ? (
            <p>
              {snapshot.skipped === 1
                ? "1 skipped. It's back in Unsorted."
                : `${snapshot.skipped} skipped. They're back in Unsorted.`}
            </p>
          ) : (
            <p>All sorted</p>
          )}
          <p>{snapshot.left > 0 ? `${snapshot.left} more to sort.` : null}</p>
          <div className="sort-ending-actions">
            {snapshot.left > 0 ? (
              <Button type="button" onClick={sorting.sortMore}>
                {snapshot.left === 1 ? "Sort 1 more" : `Sort ${snapshot.left} more`}
              </Button>
            ) : null}
            <Link className="sort-ready" to="/ready">
              Go to Ready
            </Link>
          </div>
        </div>
      ) : null}

      {!card && !snapshot.ending && !loaded && !unsorted.isError ? (
        <p role="status">Loading your loose ends…</p>
      ) : null}

      {unsorted.isError && !unsorted.data ? (
        <div className="sort-problem" role="alert">
          <p>Couldn't load your loose ends.</p>
          <Button type="button" onClick={() => void unsorted.refetch()}>
            Try again
          </Button>
        </div>
      ) : null}

      {unsorted.isError && unsorted.data ? (
        <p className="sort-stale" role="status">
          This list may be out of date.
        </p>
      ) : null}

      <AskDialog
        open={asking !== null || blocker.state === "blocked"}
        title="Discard what you changed?"
        onKeep={() => {
          setAsking(null);
          if (blocker.state === "blocked") blocker.reset();
        }}
        onDiscard={() => {
          const answer = asking;
          setAsking(null);
          if (blocker.state === "blocked") {
            blocker.proceed();
            return;
          }
          if (answer === "stop") {
            allowLeave.current = true;
            sorting.close();
            void navigate("/unsorted");
          } else if (answer === "skip") {
            sorting.skip();
          } else if (answer === "undo") {
            void sorting.undo();
          }
        }}
      >
        <p>The card's first step and place will be lost.</p>
      </AskDialog>
    </section>
  );
}

/** The browser's own Back and closing the page ask where they can (AC-002.4). */
export function useAskBeforeLeaving(changed: boolean, message: string): void {
  useEffect(() => {
    if (!changed) return;
    function askFirst(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = message;
    }
    window.addEventListener("beforeunload", askFirst);
    return () => window.removeEventListener("beforeunload", askFirst);
  }, [changed, message]);
}
