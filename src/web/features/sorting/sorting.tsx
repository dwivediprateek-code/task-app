import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { Link, useBlocker, useNavigate } from "react-router";
import { bringBackWords, shortDay } from "../../../shared/dates.ts";
import { messages } from "../../../shared/messages.ts";
import { shortcutsEnabled } from "../../../shared/shortcuts.ts";
import { useConnection } from "../../data/connection.ts";
import { sorting, useSorting } from "../../data/sorting.ts";
import { useToday } from "../../data/today.ts";
import type { UnsavedThoughts } from "../../data/unsaved-thoughts.ts";
import { useUnsavedThoughts } from "../../data/unsaved-thoughts.ts";
import { useNote } from "../../data/use-note.ts";
import { usePlaces } from "../../data/use-places.ts";
import { useProjects } from "../../data/use-projects.ts";
import { useUnsorted } from "../../data/use-unsorted.ts";
import { AskDialog } from "../../ui/ask-dialog.tsx";
import { Button } from "../../ui/button.tsx";
import { DateFields } from "../../ui/date-fields.tsx";
import { isTyping } from "../../ui/is-typing.ts";
import { Note } from "../../ui/note.tsx";
import { PlaceButtons } from "../../ui/place-buttons.tsx";
import { newProjectValue, ProjectSelect } from "../../ui/project-select.tsx";
import { useMedia } from "../../ui/use-media.ts";
import { useVisibleHeight } from "../../ui/visible-height.ts";
import "./sorting.css";

export function Sorting({
  accountId,
  unsaved,
  reset,
}: {
  accountId: string;
  unsaved: UnsavedThoughts;
  /** AC-006.3: inside step 1 the card belongs to the reset, and its ending changes. */
  reset?: { onStop: () => void; onSkipStep: () => void; onAllSorted: () => void };
}) {
  const snapshot = useSorting();
  const online = useConnection().online;
  const unsorted = useUnsorted(accountId);
  const places = usePlaces(accountId);
  const projects = useProjects(accountId);
  const queue = useUnsavedThoughts(unsaved);
  const today = useToday();
  const fine = useMedia("(hover: hover) and (pointer: fine)");
  useVisibleHeight();
  const navigate = useNavigate();
  const heading = useRef<HTMLHeadingElement>(null);
  const words = useRef<HTMLTextAreaElement>(null);
  const placeFirst = useRef<HTMLInputElement>(null);
  const nameField = useRef<HTMLInputElement>(null);
  const projectField = useRef<HTMLSelectElement>(null);
  const projectNameField = useRef<HTMLInputElement>(null);
  const dueField = useRef<HTMLInputElement>(null);
  const bringBackField = useRef<HTMLInputElement>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [asking, setAsking] = useState<"skip" | "skip-step" | "stop" | "undo" | null>(null);
  const allowLeave = useRef(false);
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      sorting.getSnapshot().hasChanges &&
      !allowLeave.current &&
      currentLocation.pathname !== nextLocation.pathname,
  );
  const card = snapshot.card;
  const cardTaskId = card?.taskId ?? null;
  // AC-011.5: the bar is how far through this run of cards we are. The words beside it say it too.
  const run = useRef(0);
  run.current = card ? Math.max(run.current, snapshot.left + 1) : 0;
  const progress = run.current > 0 ? ((run.current - snapshot.left) / run.current) * 100 : 0;
  // AC-005.2: the fields stay open while either has something in it, and the next card starts closed.
  const showDates =
    snapshot.datesOpen ||
    snapshot.dates.due !== "" ||
    snapshot.dates.bringBack !== "" ||
    snapshot.dates.dueBad ||
    snapshot.dates.bringBackBad;
  const cardOriginal = card?.original ?? "";
  const wordsProblem = snapshot.fields.words;
  const placeProblem = snapshot.fields.placeId;
  const withWhomProblem = snapshot.fields.withWhom;
  const projectNameProblem = snapshot.fields.projectName;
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

  // AC-006.3: step 1 always shows a card while loose ends are left. A list that was empty when the
  // screen opened may have been a cached answer; a new loose end opens now rather than waiting.
  useEffect(() => {
    if (!reset) return;
    if (snapshot.card || snapshot.left === 0) return;
    if (snapshot.ending !== "all-sorted") return;
    sorting.sortMore();
  }, [reset, snapshot.card, snapshot.left, snapshot.ending]);

  // AC-006.3: step 1 clears itself only with no card, nothing left, nothing waiting and nothing
  // saving. The server checks the list once more before it agrees.
  useEffect(() => {
    if (!reset) return;
    if (snapshot.card || snapshot.left > 0 || snapshot.waiting > 0 || snapshot.saving) return;
    if (snapshot.ending !== "all-sorted" || snapshot.skipped > 0) return;
    reset.onAllSorted();
  }, [
    reset,
    snapshot.card,
    snapshot.left,
    snapshot.waiting,
    snapshot.saving,
    snapshot.ending,
    snapshot.skipped,
  ]);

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
      if (sorting.getSnapshot().card?.mode !== "me") return;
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

  // AC-004.4: when a chosen project is gone or no longer active, the list behind it is refreshed.
  const refreshedGoneProject = useRef(false);
  const refetchProjects = projects.refetch;
  useEffect(() => {
    if (snapshot.problem !== "project-gone") {
      refreshedGoneProject.current = false;
      return;
    }
    if (refreshedGoneProject.current) return;
    refreshedGoneProject.current = true;
    void refetchProjects();
  }, [snapshot.problem, refetchProjects]);

  // AC-002.1: the desktop selects the first step at once; a phone focuses the heading.
  useEffect(() => {
    if (!cardTaskId) return;
    setNoteOpen(false);
    setMoreOpen(false);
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
    else if (placeProblem) placeFirst.current?.focus();
    else if (withWhomProblem) nameField.current?.focus();
    else if (projectNameProblem) projectNameField.current?.focus();
    else if (snapshot.dateFields.dueOn) dueField.current?.focus();
    else if (snapshot.dateFields.bringBackOn) bringBackField.current?.focus();
    else if (snapshot.problem === "project-gone") projectField.current?.focus();
    else if (fine) words.current?.focus();
    else heading.current?.focus();
  }, [
    snapshot.focusToken,
    snapshot.problem,
    wordsProblem,
    placeProblem,
    withWhomProblem,
    projectNameProblem,
    snapshot.dateFields.dueOn,
    snapshot.dateFields.bringBackOn,
    fine,
  ]);

  function moveToPlaces() {
    placeFirst.current?.focus();
  }

  function onWordsKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.shiftKey) return;
    if (event.nativeEvent.isComposing || event.keyCode === 229 || event.repeat) return;
    event.preventDefault();
    if (event.metaKey || event.ctrlKey) {
      void sorting.file();
      return;
    }
    if (card?.mode === "someone") nameField.current?.focus();
    else moveToPlaces();
  }

  function finishStop() {
    if (reset) reset.onStop();
    else void navigate("/unsorted");
  }

  function stop() {
    if (sorting.getSnapshot().hasChanges) setAsking("stop");
    else finishStop();
  }

  function skip() {
    if (sorting.getSnapshot().hasChanges) setAsking("skip");
    else sorting.skip();
  }

  /** AC-006.3: leaving the step with a changed card asks first, like Stop. */
  function skipStep() {
    if (sorting.getSnapshot().hasChanges) setAsking("skip-step");
    else reset?.onSkipStep();
  }

  // The same words as everywhere else: "back tomorrow", "back Friday", "back 12 Jan".
  const backWords = snapshot.filedBackOn ? `, ${bringBackWords(snapshot.filedBackOn, today)}` : "";
  const notice =
    snapshot.notice === "filed" && snapshot.filedIn
      ? `Filed ${snapshot.filedWith ? "with" : "in"} ${snapshot.filedIn}${backWords}.`
      : snapshot.notice === "later"
        ? `Kept for later${backWords}.`
        : snapshot.notice === "done"
          ? "Marked done."
          : snapshot.notice === "trashed"
            ? "Moved to Trash."
            : snapshot.notice === "already-sorted"
              ? "That thought was already sorted elsewhere."
              : snapshot.notice === "undo-changed"
                ? "That thought changed on another device, so undo did nothing."
                : "";

  if (!online) {
    return (
      <section className="sorting">
        <h1>Sort</h1>
        <p role="status">{messages.sortingNeedsConnection}</p>
        <Link className="button button-quiet sort-ready" to="/ready">
          Go to Ready
        </Link>
      </section>
    );
  }

  return (
    <section className={`sorting${fine ? "" : " sorting-phone"}`}>
      <header className="sort-top">
        <h1 ref={heading} tabIndex={-1}>
          {reset ? "Sort every loose end" : "Sort"}
        </h1>
        <div className="sort-controls">
          {snapshot.canUndo ? (
            <Button
              type="button"
              variant="quiet"
              disabled={snapshot.saving || snapshot.undoing}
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

      <p
        className="sort-notice"
        role="status"
        aria-live="polite"
        data-attention={
          snapshot.notice === "already-sorted" || snapshot.notice === "undo-changed" || undefined
        }
      >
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
            <div className="sort-progress">
              <span className="sort-progress-track" aria-hidden="true">
                <span className="sort-progress-fill" style={{ width: `${progress}%` }} />
              </span>
              <p className="sort-left">
                {snapshot.left === 0 ? "The last one" : `${snapshot.left} more after this`}
              </p>
            </div>
            <p className="sort-original">{card.original}</p>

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
                {card.mode === "someone" ? "What you're waiting for" : "First step"}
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
                    // AC-002.1: select all, unless typing has already begun this frame.
                    requestAnimationFrame(() => {
                      if (field.value === card.original) {
                        field.setSelectionRange(0, field.value.length);
                      }
                    });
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

            <fieldset className="sort-who">
              <legend className="field-label">Who</legend>
              <div className="segmented">
                <label className="segmented-option">
                  <input
                    type="radio"
                    name="who"
                    checked={card.mode === "me"}
                    onChange={() => sorting.setMode("me")}
                  />
                  <span>Me</span>
                </label>
                <label className="segmented-option">
                  <input
                    type="radio"
                    name="who"
                    checked={card.mode === "someone"}
                    onChange={() => sorting.setMode("someone")}
                  />
                  <span>Someone else</span>
                </label>
              </div>
            </fieldset>

            {card.mode === "someone" ? (
              <div className="field sort-field">
                <label className="field-label" htmlFor="with-whom">
                  Name
                </label>
                <input
                  id="with-whom"
                  ref={nameField}
                  className="field-input"
                  value={card.withWhom}
                  onChange={(event) => sorting.setWithWhom(event.target.value)}
                  aria-invalid={snapshot.fields.withWhom ? true : undefined}
                  aria-describedby={snapshot.fields.withWhom ? "with-whom-error" : "with-whom-hint"}
                />
                <p className="field-hint" id="with-whom-hint">
                  Who has it.
                </p>
                {snapshot.fields.withWhom ? (
                  <p className="field-error" id="with-whom-error" role="alert">
                    {snapshot.fields.withWhom === "missing"
                      ? "Write who has it."
                      : "Use 60 characters or fewer."}
                  </p>
                ) : null}
              </div>
            ) : (
              <PlaceButtons
                places={places.data ?? []}
                value={card.placeId}
                onChange={sorting.choosePlace}
                error={snapshot.fields.placeId ? messages.placeMissing : undefined}
                firstInputRef={placeFirst}
              />
            )}

            <div className="sort-project">
              <ProjectSelect
                id="card-project"
                projects={projects.data ?? []}
                value={
                  snapshot.project.kind === "existing"
                    ? snapshot.project.id
                    : snapshot.project.kind === "new"
                      ? newProjectValue
                      : null
                }
                onChange={(value) => {
                  if (value === null) sorting.chooseProject(null);
                  else if (value === newProjectValue) sorting.chooseNewProject();
                  else sorting.chooseProject(value);
                }}
                selectRef={projectField}
                allowNew
              />
              {snapshot.project.kind === "new" ? (
                <div className="field sort-field">
                  <label className="field-label" htmlFor="new-project-name">
                    New project's name
                  </label>
                  <input
                    id="new-project-name"
                    ref={projectNameField}
                    className="field-input"
                    value={snapshot.project.name}
                    onChange={(event) => sorting.setProjectName(event.target.value)}
                    aria-invalid={projectNameProblem ? true : undefined}
                    aria-describedby={projectNameProblem ? "new-project-name-error" : undefined}
                  />
                  {projectNameProblem ? (
                    <p className="field-error" id="new-project-name-error" role="alert">
                      {projectNameProblem === "missing"
                        ? "Write a name for the new project."
                        : "Use 120 characters or fewer."}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </div>

            <div className="sort-dates">
              <Button
                type="button"
                variant="quiet"
                aria-expanded={showDates}
                onClick={() => sorting.setDatesOpen(!showDates)}
                disabled={snapshot.saving}
              >
                Add a date
              </Button>
              {showDates ? (
                <div className="sort-date-fields">
                  <DateFields
                    due={snapshot.dates.due}
                    bringBack={snapshot.dates.bringBack}
                    dueBad={snapshot.dates.dueBad}
                    bringBackBad={snapshot.dates.bringBackBad}
                    droppedBringBack={snapshot.dates.droppedBringBack}
                    onDue={sorting.setDue}
                    onBringBack={sorting.setBringBack}
                    onDueBlur={sorting.dueBlur}
                    onRemoveDue={sorting.removeDue}
                    onRemoveBringBack={sorting.removeBringBack}
                    dueRef={dueField}
                    bringBackRef={bringBackField}
                    today={today}
                    allowDue
                    allowBringBack={card.mode === "me"}
                    bringBackHint="It stays out of sight until that day."
                    errors={snapshot.dateFields}
                    idPrefix="card"
                  />
                  {snapshot.someoneDrops ? (
                    <p className="field-hint" role="status">
                      Someone else will have it, so it won't come back on{" "}
                      {shortDay(snapshot.someoneDrops, today)}.
                    </p>
                  ) : null}
                </div>
              ) : null}
            </div>

            {snapshot.problem === "not-saved" ? (
              <div className="sort-problem" role="alert">
                <p>Not saved. Your card is still filled in.</p>
                <Button type="button" onClick={() => void sorting.retry()}>
                  Try again
                </Button>
              </div>
            ) : null}

            {snapshot.problem === "place-not-found" ? (
              <p className="sort-problem" role="alert">
                That place is no longer there. Choose another.
              </p>
            ) : null}

            {snapshot.problem === "project-gone" ? (
              <div className="sort-problem" role="alert">
                <p>That project is gone or is no longer active. Choose another.</p>
              </div>
            ) : null}

            {snapshot.noteTooLong ? (
              <div className="sort-problem" role="alert">
                <p>{messages.noteOriginalTooLong}</p>
                <Button type="button" variant="quiet" onClick={sorting.useOriginalWords}>
                  {messages.useOriginalWords}
                </Button>
              </div>
            ) : null}

            {reset ? (
              <div className="sort-skip-step">
                <Button
                  type="button"
                  variant="quiet"
                  onClick={skipStep}
                  disabled={snapshot.saving || snapshot.undoing}
                >
                  Skip this step
                </Button>
                <p>It won't count unless you come back to it.</p>
              </div>
            ) : null}
          </div>

          {moreOpen ? (
            <div className="sort-more-actions">
              <Button
                type="button"
                variant="quiet"
                disabled={snapshot.saving}
                onClick={() => void sorting.quick("later")}
              >
                Keep for later
              </Button>
              <Button
                type="button"
                variant="quiet"
                disabled={snapshot.saving}
                onClick={() => void sorting.quick("done")}
              >
                Already done
              </Button>
              <Button
                type="button"
                variant="quiet"
                disabled={snapshot.saving}
                onClick={() => void sorting.quick("trashed")}
              >
                Delete
              </Button>
            </div>
          ) : null}

          <div className="sort-actions">
            <Button type="button" variant="quiet" onClick={skip} disabled={snapshot.saving}>
              Skip
            </Button>
            <Button
              type="button"
              variant="quiet"
              aria-expanded={moreOpen}
              onClick={() => setMoreOpen((open) => !open)}
              disabled={snapshot.saving}
            >
              More actions
            </Button>
            <Button type="submit" className="sort-file" disabled={snapshot.saving}>
              {snapshot.saving ? messages.saving : "File it"}
            </Button>
          </div>
        </form>
      ) : null}

      {!card && snapshot.ending ? (
        <div
          className="sort-ending"
          data-complete={(snapshot.waiting === 0 && snapshot.skipped === 0) || undefined}
        >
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
            {reset ? (
              snapshot.left > 0 || snapshot.skipped > 0 ? (
                <Button type="button" onClick={sorting.sortRest}>
                  Sort the rest
                </Button>
              ) : null
            ) : snapshot.left > 0 ? (
              <Button type="button" onClick={sorting.sortMore}>
                {snapshot.left === 1 ? "Sort 1 more" : `Sort ${snapshot.left} more`}
              </Button>
            ) : null}
            {reset ? (
              <Button type="button" variant="quiet" onClick={reset.onSkipStep}>
                Skip this step
              </Button>
            ) : (
              <Link className="button button-quiet sort-ready" to="/ready">
                Go to Ready
              </Link>
            )}
          </div>
          {reset ? <p>It won't count unless you come back to it.</p> : null}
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
            // The step can be opened again without leaving the reset, so the card goes now.
            sorting.close();
            return;
          }
          if (answer === "stop") {
            allowLeave.current = true;
            sorting.close();
            finishStop();
          } else if (answer === "skip-step") {
            // The changed card goes back to Unsorted first, so a step that fails to skip carries on.
            sorting.skip();
            reset?.onSkipStep();
          } else if (answer === "skip") {
            sorting.skip();
          } else if (answer === "undo") {
            void sorting.undo();
          }
        }}
      >
        <p>The card's first step, place, project or date will be lost.</p>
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
