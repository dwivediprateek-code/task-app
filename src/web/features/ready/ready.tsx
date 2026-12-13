import { type RefObject, useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router";
import { compareReady, groupByPlace } from "../../../shared/ready.ts";
import type { ReadyItem } from "../../data/tasks.ts";
import { ticking, useTicked } from "../../data/ticking.ts";
import type { UnsavedThoughts } from "../../data/unsaved-thoughts.ts";
import { useUnsavedThoughts } from "../../data/unsaved-thoughts.ts";
import { usePlaces } from "../../data/use-places.ts";
import { useReady } from "../../data/use-ready.ts";
import { useUnsorted } from "../../data/use-unsorted.ts";
import { Button } from "../../ui/button.tsx";
import { useFocusOnce } from "../../ui/use-focus-once.ts";
import { useMedia } from "../../ui/use-media.ts";
import "./ready.css";

const rememberedKey = "taskapp-open-place";

/** AC-002.8: the phone remembers which place was open, per account, and forgets nothing else. */
function rememberedPlace(accountId: string): string | null {
  try {
    const stored = JSON.parse(localStorage.getItem(rememberedKey) ?? "{}") as Record<
      string,
      string
    >;
    return stored[accountId] ?? null;
  } catch {
    return null;
  }
}

function rememberPlace(accountId: string, placeId: string): void {
  try {
    const stored = JSON.parse(localStorage.getItem(rememberedKey) ?? "{}") as Record<
      string,
      string
    >;
    stored[accountId] = placeId;
    localStorage.setItem(rememberedKey, JSON.stringify(stored));
  } catch {
    // A browser that refuses storage simply forgets, and shows the first place.
  }
}

function Tasks({
  tasks,
  focusMemory,
  announce,
}: {
  tasks: ReadyItem[];
  focusMemory: RefObject<{ taskId: string; ids: string[] } | null>;
  announce: (text: string) => void;
}) {
  const ticked = useTicked();
  const tickMap = new Map(ticked.tasks.map((entry) => [entry.task.id, entry]));
  const done = new Map(
    ticked.tasks
      .filter((entry) => !(entry.status === "not-saved" && entry.retry === "finish"))
      .map((entry) => [entry.task.id, entry]),
  );
  const ids = tasks.map((task) => task.id);

  return (
    <ul className="ready-tasks">
      {tasks.map((task) => {
        const entry = tickMap.get(task.id);
        const shownDone = done.get(task.id);
        return (
          <li
            className={`ready-task${shownDone ? " ready-task-done" : ""}`}
            key={task.id}
            data-ready-task={task.id}
          >
            <label className="ready-task-label">
              <input
                className="ready-tick"
                type="checkbox"
                checked={shownDone !== undefined}
                onChange={() => {
                  if (shownDone) {
                    announce("Undone");
                    void ticking.undo(task.id);
                  } else if (entry) {
                    // A tick that failed untickes itself; trying again uses the same change ID.
                    void ticking.retry(task.id);
                  } else {
                    announce("Done");
                    void ticking.tick(task);
                  }
                }}
                onFocus={() => {
                  focusMemory.current = { taskId: task.id, ids };
                }}
                aria-label={`${shownDone ? "Undo" : "Tick"} ${task.words}`}
              />
              <Link className="ready-words" to={`/tasks/${task.id}`}>
                {task.words}
              </Link>
            </label>
            {entry ? (
              <div className="ready-tick-state">
                {entry.status === "not-saved" ? (
                  <>
                    <span className="ready-not-saved" role="alert">
                      Not saved
                    </span>
                    <Button
                      type="button"
                      variant="quiet"
                      onClick={() => void ticking.retry(task.id)}
                    >
                      Try again
                    </Button>
                  </>
                ) : (
                  <Button
                    type="button"
                    variant="quiet"
                    className="ready-undo"
                    onFocus={() => ticking.hold(task.id, "focus", true)}
                    onBlur={() => ticking.hold(task.id, "focus", false)}
                    onPointerEnter={() => ticking.hold(task.id, "pointer", true)}
                    onPointerLeave={() => ticking.hold(task.id, "pointer", false)}
                    onClick={() => void ticking.undo(task.id)}
                  >
                    Undo
                  </Button>
                )}
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

export function Ready({ accountId, unsaved }: { accountId: string; unsaved: UnsavedThoughts }) {
  const ready = useReady(accountId);
  const places = usePlaces(accountId);
  const unsorted = useUnsorted(accountId);
  const queue = useUnsavedThoughts(unsaved);
  const ticked = useTicked();
  const wide = useMedia("(min-width: 720px)");
  const at = useLocation();
  const focusTask = (at.state as { focusTask?: string } | null)?.focusTask;
  const [openPlace, setOpenPlace] = useState(() => rememberedPlace(accountId));
  const heading = useRef<HTMLHeadingElement>(null);
  const focusMemory = useRef<{ taskId: string; ids: string[] } | null>(null);
  const [announcement, setAnnouncement] = useState("");

  // AC-002.9: leaving Ready ends the chance to undo; a save in flight carries on.
  useEffect(() => () => ticking.leave(), []);

  // AC-003.8: closing a task returns focus to its row, once for that visit.
  useFocusOnce(at.key, !!focusTask && !!ready.data, () => {
    if (!focusTask) return;
    document.querySelector<HTMLElement>(`[data-ready-task="${focusTask}"] .ready-words`)?.focus();
  });

  // A fresh list settles anything it no longer holds, and anything it now holds.
  useEffect(() => {
    if (!ready.data) return;
    ticking.dropGone(ready.data.map((task) => task.id));
  }, [ready.data]);

  // AC-002.9: when the task focus is on goes, focus moves to the next one, never the top.
  // biome-ignore lint/correctness/useExhaustiveDependencies: a tick leaving is the trigger; the effect reads the DOM.
  useEffect(() => {
    const memory = focusMemory.current;
    if (!memory) return;
    const stillShown = document.querySelector(`[data-ready-task="${memory.taskId}"]`);
    if (stillShown) return;
    const active = document.activeElement;
    const lostFocus = active === document.body || active === null;
    const remaining = memory.ids.filter((id) =>
      document.querySelector(`[data-ready-task="${id}"]`),
    );
    const index = memory.ids.indexOf(memory.taskId);
    const nextId = remaining[index] ?? remaining[index - 1];
    const next = nextId
      ? document.querySelector<HTMLInputElement>(`[data-ready-task="${nextId}"] .ready-tick`)
      : null;
    focusMemory.current = null;
    if (next && lostFocus) next.focus();
    else if (!next && lostFocus) heading.current?.focus();
    else if (!lostFocus) return;
  }, [ticked.tasks]);

  const done = new Set(
    ticked.tasks
      .filter((entry) => !(entry.status === "not-saved" && entry.retry === "finish"))
      .map((entry) => entry.task.id),
  );
  const saved = ready.data ?? [];
  const shown = [...saved];
  for (const entry of ticked.tasks) {
    if (!shown.some((task) => task.id === entry.task.id)) shown.push(entry.task);
  }
  shown.sort(compareReady);

  const groups = ready.data && places.data ? groupByPlace(places.data, shown) : [];
  const shownOpen = groups.some((group) => group.place.id === openPlace)
    ? openPlace
    : (groups[0]?.place.id ?? null);

  function choose(groupPlaceId: string) {
    if (groupPlaceId === shownOpen) return;
    setOpenPlace(groupPlaceId);
    rememberPlace(accountId, groupPlaceId);
  }

  const queued = new Set(queue.queue.map((thought) => thought.id));
  const savedLoose = (unsorted.data ?? []).filter((thought) => !queued.has(thought.id)).length;
  const loose = savedLoose + queue.waiting;
  const loading = ready.isPending || places.isPending;
  const nothing = groups.length === 0;

  return (
    <section className="ready">
      <h1 ref={heading} tabIndex={-1}>
        Ready
      </h1>
      <p className="visually-hidden" role="status" aria-live="polite">
        {announcement}
      </p>

      {loading && !ready.data ? <p role="status">Loading what's ready…</p> : null}

      {ready.isError && ready.data ? (
        <p className="ready-stale" role="status">
          This list may be out of date.
        </p>
      ) : null}

      {ready.isError && !ready.data ? (
        <div className="ready-problem" role="alert">
          <p>Couldn't load what's ready.</p>
          <Button type="button" onClick={() => void ready.refetch()}>
            Try again
          </Button>
        </div>
      ) : null}

      {ready.data && places.data && nothing ? (
        <div className="ready-empty">
          <p>Nothing is ready</p>
          {loose > 0 ? (
            // AC-002.10: sorting is the most useful next move when there are loose ends.
            <Link className="ready-start" to="/sort">
              Start sorting
            </Link>
          ) : (
            <>
              <p>Add whatever is on your mind</p>
              <Link className="ready-start" to="/unsorted">
                Catch a thought
              </Link>
            </>
          )}
        </div>
      ) : null}

      {groups.length > 0 && wide ? (
        // biome-ignore lint/a11y/noNoninteractiveTabindex: AC-002.7 scrolls sideways by keyboard.
        <section className="ready-columns" aria-label="Ready by place" tabIndex={0}>
          {groups.map((group) => (
            <section className="ready-place" key={group.place.id}>
              <h2 className="ready-place-heading">
                <span
                  className="place-swatch"
                  data-colour={group.place.colour}
                  aria-hidden="true"
                />
                <span>{group.place.name}</span>
                <span className="ready-count">
                  {group.tasks.filter((task) => !done.has(task.id)).length}
                </span>
              </h2>
              <Tasks tasks={group.tasks} focusMemory={focusMemory} announce={setAnnouncement} />
            </section>
          ))}
        </section>
      ) : null}

      {groups.length > 0 && !wide ? (
        <div className="ready-bands">
          {groups.map((group) => {
            const isOpen = group.place.id === shownOpen;
            return (
              <section className="ready-band" key={group.place.id}>
                <h2 className="ready-band-heading">
                  <button
                    className="ready-band-button"
                    type="button"
                    aria-expanded={isOpen}
                    aria-disabled={isOpen}
                    onClick={() => choose(group.place.id)}
                  >
                    <span
                      className="place-swatch"
                      data-colour={group.place.colour}
                      aria-hidden="true"
                    />
                    <span>{group.place.name}</span>
                    <span className="ready-count">
                      {group.tasks.filter((task) => !done.has(task.id)).length}
                    </span>
                  </button>
                </h2>
                {isOpen ? (
                  <Tasks tasks={group.tasks} focusMemory={focusMemory} announce={setAnnouncement} />
                ) : null}
              </section>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}
