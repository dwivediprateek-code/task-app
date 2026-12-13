import { useState } from "react";
import { Link } from "react-router";
import { groupByPlace } from "../../../shared/ready.ts";
import type { ReadyItem } from "../../data/tasks.ts";
import type { UnsavedThoughts } from "../../data/unsaved-thoughts.ts";
import { useUnsavedThoughts } from "../../data/unsaved-thoughts.ts";
import { usePlaces } from "../../data/use-places.ts";
import { useReady } from "../../data/use-ready.ts";
import { useUnsorted } from "../../data/use-unsorted.ts";
import { Button } from "../../ui/button.tsx";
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

function Tasks({ tasks }: { tasks: ReadyItem[] }) {
  return (
    <ul className="ready-tasks">
      {tasks.map((task) => (
        <li className="ready-task" key={task.id}>
          <label className="ready-task-label">
            <input
              className="ready-tick"
              type="checkbox"
              checked={false}
              disabled
              readOnly
              aria-label={`Tick ${task.words}`}
            />
            <span className="ready-words">{task.words}</span>
          </label>
        </li>
      ))}
    </ul>
  );
}

export function Ready({ accountId, unsaved }: { accountId: string; unsaved: UnsavedThoughts }) {
  const ready = useReady(accountId);
  const places = usePlaces(accountId);
  const unsorted = useUnsorted(accountId);
  const queue = useUnsavedThoughts(unsaved);
  const wide = useMedia("(min-width: 720px)");
  const [openPlace, setOpenPlace] = useState(() => rememberedPlace(accountId));

  const groups = ready.data && places.data ? groupByPlace(places.data, ready.data) : [];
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
      <h1>Ready</h1>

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
                <span className="ready-count">{group.tasks.length}</span>
              </h2>
              <Tasks tasks={group.tasks} />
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
                    <span className="ready-count">{group.tasks.length}</span>
                  </button>
                </h2>
                {isOpen ? <Tasks tasks={group.tasks} /> : null}
              </section>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}
