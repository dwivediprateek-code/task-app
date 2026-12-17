import { type RefObject, useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router";
import { dueMark } from "../../../shared/dates.ts";
import { messages } from "../../../shared/messages.ts";
import { hiddenInLater, leftProject, orderProjects } from "../../../shared/projects.ts";
import { compareReady, groupByPlace } from "../../../shared/ready.ts";
import { useConnection } from "../../data/connection.ts";
import type { ReadyItem } from "../../data/tasks.ts";
import type { TickNotice } from "../../data/tick-list.ts";
import { ticking, useTicked } from "../../data/ticking.ts";
import { useToday } from "../../data/today.ts";
import type { UnsavedThoughts } from "../../data/unsaved-thoughts.ts";
import { useUnsavedThoughts } from "../../data/unsaved-thoughts.ts";
import { usePlaces } from "../../data/use-places.ts";
import { useProjects } from "../../data/use-projects.ts";
import { useReady } from "../../data/use-ready.ts";
import { useUnsorted } from "../../data/use-unsorted.ts";
import { whatsNext } from "../../data/whats-next.ts";
import { Button } from "../../ui/button.tsx";
import { DueWords } from "../../ui/date-words.tsx";
import { ProjectRow } from "../../ui/project-row.tsx";
import { TickRow } from "../../ui/tick-row.tsx";
import "../../ui/count-pill.css";
import { useFocusOnce } from "../../ui/use-focus-once.ts";
import { useMedia } from "../../ui/use-media.ts";
import { ResetLine } from "./reset-line.tsx";
import { WhatsNext } from "./whats-next.tsx";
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

/** AC-004.9: an undo says when the task went somewhere a person can't see in Ready. */
function undoWords(notice: TickNotice | null): string {
  if (!notice) return "Undone";
  if (notice.hiddenIn) return hiddenInLater(notice.hiddenIn);
  if (notice.leftProject) return leftProject(notice.leftProject, "done");
  return "Undone";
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
  const today = useToday();
  const online = useConnection().online;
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
        const shownDone = done.get(task.id) !== undefined;
        return (
          <TickRow
            key={task.id}
            task={task}
            done={shownDone}
            entry={entry}
            under={
              task.projectName || task.dueOn ? (
                <span className="ready-meta">
                  {task.projectName ? (
                    <span className="ready-project">{task.projectName}</span>
                  ) : null}
                  <DueWords dueOn={task.dueOn} today={today} />
                </span>
              ) : null
            }
            onFocus={() => {
              focusMemory.current = { taskId: task.id, ids };
            }}
            onTick={() => {
              announce("Done");
              void ticking.tick(task);
            }}
            onUndo={() => {
              void ticking.undo(task.id).then((notice) => announce(undoWords(notice)));
            }}
            // A tick that failed untickes itself; trying again uses the same change ID.
            onRetry={() => {
              void ticking.retry(task.id).then((notice) => {
                if (notice) announce(undoWords(notice));
              });
            }}
            onHold={(held, kind) => ticking.hold(task.id, kind, held)}
            needsConnection={!online}
          />
        );
      })}
    </ul>
  );
}

export function Ready({ accountId, unsaved }: { accountId: string; unsaved: UnsavedThoughts }) {
  const ready = useReady(accountId);
  const places = usePlaces(accountId);
  const unsorted = useUnsorted(accountId);
  const projects = useProjects(accountId);
  const queue = useUnsavedThoughts(unsaved);
  const online = useConnection().online;
  const ticked = useTicked();
  const wide = useMedia("(min-width: 720px)");
  const today = useToday();
  const at = useLocation();
  const focusTask = (at.state as { focusTask?: string } | null)?.focusTask;
  const [openPlace, setOpenPlace] = useState(() => rememberedPlace(accountId));
  const heading = useRef<HTMLHeadingElement>(null);
  const focusMemory = useRef<{ taskId: string; ids: string[] } | null>(null);
  const [announcement, setAnnouncement] = useState("");

  // AC-002.9: leaving Ready ends the chance to undo; a save in flight carries on.
  useEffect(() => () => ticking.leave(), []);

  // AC-004.6: a question belongs to this visit of Ready; leaving it ends the queue too.
  useEffect(() => {
    whatsNext.start(accountId);
    return () => whatsNext.stop();
  }, [accountId]);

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
  // AC-010.3: "Start sorting" counts only thoughts the server has.
  const loose = (unsorted.data ?? []).filter((thought) => !queued.has(thought.id)).length;
  const loading = ready.isPending || places.isPending;
  const nothing = groups.length === 0;
  const active = projects.data ?? [];

  return (
    <section className="ready">
      <h1 ref={heading} tabIndex={-1}>
        Ready
      </h1>
      <ResetLine accountId={accountId} />
      <p className="visually-hidden" role="status" aria-live="polite">
        {announcement}
      </p>

      {/* "What's next for…?" sticks to the bottom of this box, so it can never slide up over the
          reset line and its buttons. */}
      <div className="ready-below">
        {loading && !ready.data ? <p role="status">Loading what's ready…</p> : null}

        {online && ready.isError && ready.data ? (
          <p className="ready-stale" role="status">
            This list may be out of date.
          </p>
        ) : null}

        {ready.isError && !ready.data ? (
          !online ? (
            <div className="ready-problem">
              <p role="status">{messages.notSavedOnDevice}</p>
              <Button type="button" onClick={() => void ready.refetch()}>
                Try again
              </Button>
            </div>
          ) : (
            <div className="ready-problem" role="alert">
              <p>Couldn't load what's ready.</p>
              <Button type="button" onClick={() => void ready.refetch()}>
                Try again
              </Button>
            </div>
          )
        ) : null}

        {ready.data && places.data && nothing ? (
          <>
            <div className="ready-empty">
              <p>Nothing is ready</p>
              {loose > 0 ? (
                // AC-002.10: sorting is the most useful next move when there are loose ends.
                <Link className="button button-primary" to="/sort">
                  Start sorting
                </Link>
              ) : (
                <>
                  <p>Add whatever is on your mind</p>
                  <Link className="button button-primary" to="/unsorted">
                    Catch a thought
                  </Link>
                </>
              )}
            </div>
            {active.length > 0 ? (
              // AC-004.7: with nothing ready, the projects that need a next step lead the way.
              // A label rather than aria-labelledby: Firefox's screen-reader tree crashes on the
              // IDREF when this section appears with nothing else on the page.
              <section className="ready-projects" aria-label="Projects">
                <h2>Projects</h2>
                <ul className="projects-items">
                  {orderProjects(active).map((project) => (
                    <ProjectRow key={project.id} project={project} />
                  ))}
                </ul>
              </section>
            ) : null}
          </>
        ) : null}

        {groups.length > 0 && wide ? (
          // biome-ignore lint/a11y/noNoninteractiveTabindex: AC-002.7 scrolls sideways by keyboard.
          <section className="ready-columns" aria-label="Ready by place" tabIndex={0}>
            {groups.map((group) => (
              <section
                className="ready-place"
                data-colour={group.place.colour}
                key={group.place.id}
              >
                <h2 className="ready-place-heading">
                  <span className="ready-place-name">{group.place.name}</span>
                  <span className="count-pill ready-count">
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
                <section
                  className="ready-band"
                  data-colour={group.place.colour}
                  key={group.place.id}
                >
                  <h2 className="ready-band-heading">
                    <button
                      className="ready-band-button"
                      type="button"
                      aria-expanded={isOpen}
                      aria-disabled={isOpen}
                      onClick={() => choose(group.place.id)}
                    >
                      <span className="ready-place-name">{group.place.name}</span>
                      <span className="ready-mark">
                        {dueMark(
                          group.tasks
                            .filter((task) => !done.has(task.id))
                            .map((task) => ({ dueOn: task.dueOn })),
                          today,
                        )}
                      </span>
                      <span className="count-pill ready-count">
                        {group.tasks.filter((task) => !done.has(task.id)).length}
                      </span>
                    </button>
                  </h2>
                  {isOpen ? (
                    <Tasks
                      tasks={group.tasks}
                      focusMemory={focusMemory}
                      announce={setAnnouncement}
                    />
                  ) : null}
                </section>
              );
            })}
          </div>
        ) : null}

        <WhatsNext
          accountId={accountId}
          places={places.data ?? []}
          onPlacesGone={() => void places.refetch()}
          announce={setAnnouncement}
        />
      </div>
    </section>
  );
}
