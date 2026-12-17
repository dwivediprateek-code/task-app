import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import { shortDay } from "../../../shared/dates.ts";
import { messages } from "../../../shared/messages.ts";
import { noteRuns } from "../../../shared/note-links.ts";
import { hiddenInLater, leftProject } from "../../../shared/projects.ts";
import { taskChanges } from "../../data/changes.ts";
import { useConnection } from "../../data/connection.ts";
import {
  checkDraft,
  type DateDraft,
  emptyDraft,
  setBringBack,
  setDue,
  settle,
} from "../../data/date-draft.ts";
import type { TaskDetail, TaskState } from "../../data/tasks.ts";
import { useToday } from "../../data/today.ts";
import { useComingBack } from "../../data/use-coming-back.ts";
import { usePlaces } from "../../data/use-places.ts";
import { useProject } from "../../data/use-project.ts";
import { useProjects } from "../../data/use-projects.ts";
import { useReady } from "../../data/use-ready.ts";
import { useTask } from "../../data/use-task.ts";
import { useTaskList } from "../../data/use-task-list.ts";
import { useUnsorted } from "../../data/use-unsorted.ts";
import { Button } from "../../ui/button.tsx";
import { type DateErrors, DateFields } from "../../ui/date-fields.tsx";
import { NoteText } from "../../ui/note-text.tsx";
import { PlaceButtons } from "../../ui/place-buttons.tsx";
import { PlacePicker } from "../../ui/place-picker.tsx";
import { ProjectSelect } from "../../ui/project-select.tsx";
import { useMedia } from "../../ui/use-media.ts";
import { WithWhomDialog } from "../../ui/with-whom-dialog.tsx";
import "./task-page.css";

const listPath: Record<TaskState, string> = {
  unsorted: "/unsorted",
  ready: "/ready",
  with_others: "/with-others",
  later: "/later",
  done: "/done",
  trashed: "/trash",
};

const listTitle: Record<TaskState, string> = {
  unsorted: "Unsorted",
  ready: "Ready",
  with_others: "With others",
  later: "Later",
  done: "Done",
  trashed: "Trash",
};

function plainDayWords(day: string | null): string {
  if (!day) return "";
  return new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(`${day}T00:00:00.000Z`));
}

/** Only the date fields that have something to say, so no empty error is ever shown. */
function dateErrorsOf(fields: { dueOn?: string; bringBackOn?: string }): DateErrors {
  return {
    ...(fields.dueOn ? { dueOn: fields.dueOn } : {}),
    ...(fields.bringBackOn ? { bringBackOn: fields.bringBackOn } : {}),
  };
}

/** Server field codes never reach the screen as they are. */
function errorWords(fields: Record<string, string>): Record<string, string> {
  const words: Record<string, string> = {};
  for (const [field, code] of Object.entries(fields)) {
    if (field === "words" || field === "note") {
      words[field] = code;
      continue;
    }
    if (field === "placeId") {
      words[field] = code === "not_allowed" ? "This task can't have a place yet." : "Pick a place.";
      continue;
    }
    if (field === "withWhom") {
      words[field] = code === "too_long" ? "Use 60 characters or fewer." : "Write who has it.";
      continue;
    }
    if (field === "projectId") {
      words[field] =
        code === "not_allowed" ? "This task can't have a project yet." : "Pick a project.";
    }
  }
  return words;
}

function SiblingLinks({
  title,
  items,
  currentId,
  from,
}: {
  title: string;
  items: readonly { id: string; words: string }[];
  currentId: string;
  from?: string | undefined;
}) {
  return (
    <aside className="task-siblings" aria-label={`${title} tasks`}>
      <h2>{title}</h2>
      <ul>
        {items.map((item) => (
          <li key={item.id}>
            <Link
              className="row-link"
              to={`/tasks/${item.id}`}
              state={from ? { from } : undefined}
              aria-current={item.id === currentId ? "page" : undefined}
              data-task-link={item.id}
            >
              {item.words}
            </Link>
          </li>
        ))}
      </ul>
    </aside>
  );
}

function ReadySiblings({ accountId, task }: { accountId: string; task: TaskDetail }) {
  const ready = useReady(accountId);
  return <SiblingLinks title="Ready" items={ready.data ?? []} currentId={task.id} />;
}

function UnsortedSiblings({ accountId, task }: { accountId: string; task: TaskDetail }) {
  const unsorted = useUnsorted(accountId);
  return <SiblingLinks title="Unsorted" items={unsorted.data ?? []} currentId={task.id} />;
}

function OtherSiblings({ accountId, task }: { accountId: string; task: TaskDetail }) {
  const others = useTaskList(accountId, task.state as "with_others" | "later" | "done" | "trashed");
  return (
    <SiblingLinks title={listTitle[task.state]} items={others.data ?? []} currentId={task.id} />
  );
}

function ComingBackSiblings({ accountId, task }: { accountId: string; task: TaskDetail }) {
  const coming = useComingBack(accountId);
  return (
    <SiblingLinks
      title="Coming back"
      items={coming.data ?? []}
      currentId={task.id}
      from="/coming-back"
    />
  );
}

function ProjectSiblings({
  accountId,
  task,
  projectId,
  from,
}: {
  accountId: string;
  task: TaskDetail;
  projectId: string;
  from: string;
}) {
  const project = useProject(accountId, projectId);
  return (
    <SiblingLinks
      title={project.data?.name ?? "Project"}
      items={project.data?.tasks ?? []}
      currentId={task.id}
      from={from}
    />
  );
}

function Siblings({
  accountId,
  task,
  from,
}: {
  accountId: string;
  task: TaskDetail;
  from?: string | undefined;
}) {
  // AC-005.5: a task opened from Coming back closes to it, and lists its own side there.
  if (from === "/coming-back") return <ComingBackSiblings accountId={accountId} task={task} />;
  // A Ready task waiting for a day isn't in Ready, so its side list is Coming back instead.
  if (task.state === "ready" && task.bringBackOn !== null) {
    return <ComingBackSiblings accountId={accountId} task={task} />;
  }
  const prefix = "/projects/";
  if (from?.startsWith(prefix)) {
    return (
      <ProjectSiblings
        accountId={accountId}
        task={task}
        projectId={from.slice(prefix.length)}
        from={from}
      />
    );
  }
  if (task.state === "ready") return <ReadySiblings accountId={accountId} task={task} />;
  if (task.state === "unsorted") return <UnsortedSiblings accountId={accountId} task={task} />;
  return <OtherSiblings accountId={accountId} task={task} />;
}

function TaskForm({
  accountId,
  task,
  from,
}: {
  accountId: string;
  task: TaskDetail;
  from?: string | undefined;
}) {
  const places = usePlaces(accountId);
  const projects = useProjects(accountId);
  const online = useConnection().online;
  const navigate = useNavigate();
  const today = useToday();
  const [words, setWords] = useState(task.words);
  const [note, setNote] = useState(task.note);
  const [placeId, setPlaceId] = useState(task.placeId);
  const [projectId, setProjectId] = useState(task.projectId);
  // AC-005.6: the dates as typed, so a refusal keeps them and a save sends only what changed.
  const [draft, setDraft] = useState<DateDraft>(() => ({
    ...emptyDraft(),
    due: task.dueOn ?? "",
    bringBack: task.bringBackOn ?? "",
  }));
  const [dateErrors, setDateErrors] = useState<DateErrors>({});
  const [openedAs, setOpenedAs] = useState<TaskState>(task.state);
  const [cameBack, setCameBack] = useState(false);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<"idle" | "saved" | "not-saved">("idle");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [askPlace, setAskPlace] = useState(false);
  const [askName, setAskName] = useState(false);
  const applied = useRef({
    words: task.words,
    note: task.note,
    placeId: task.placeId,
    projectId: task.projectId,
    due: task.dueOn ?? "",
    bringBack: task.bringBackOn ?? "",
    openedAs: task.state,
  });

  // AC-010.6: a saved copy opens at once; the server's fresh answer refreshes the form in place
  // unless the person has already typed changes here.
  useEffect(() => {
    const current = {
      words,
      note,
      placeId,
      projectId,
      due: draft.due,
      bringBack: draft.bringBack,
      openedAs,
    };
    const clean = Object.entries(current).every(
      ([name, value]) => value === applied.current[name as keyof typeof applied.current],
    );
    const next = {
      words: task.words ?? applied.current.words,
      note: task.note ?? applied.current.note,
      // A place or project cleared elsewhere comes back as null, and is taken as it is.
      placeId: task.placeId,
      projectId: task.projectId,
      due: task.dueOn ?? "",
      bringBack: task.bringBackOn ?? "",
      openedAs: task.state,
    };
    const changed = Object.entries(next).some(
      ([name, value]) => value !== applied.current[name as keyof typeof applied.current],
    );
    applied.current = next;
    if (!clean || !changed) return;
    setWords(next.words);
    setNote(next.note);
    setPlaceId(next.placeId);
    setProjectId(next.projectId);
    setOpenedAs(next.openedAs);
    setDraft((now) => {
      if (
        now.due === (task.dueOn ?? "") &&
        now.bringBack === (task.bringBackOn ?? "") &&
        !now.dueBad &&
        !now.bringBackBad
      ) {
        return now;
      }
      return { ...emptyDraft(), due: task.dueOn ?? "", bringBack: task.bringBackOn ?? "" };
    });
  }, [task, words, note, placeId, projectId, draft.due, draft.bringBack, openedAs]);

  const allowDue = task.state !== "unsorted" && task.state !== "trashed";
  const allowBringBack = task.state === "ready" || task.state === "later";
  const bringBackHint =
    task.state === "later"
      ? "It comes back to Unsorted that day, to sort again."
      : "It stays out of Ready until that day.";

  function close() {
    // A Ready task waiting for a day is not in Ready, so it goes back to where it is shown.
    const back =
      from ??
      (task.state === "ready" && task.bringBackOn !== null ? "/coming-back" : listPath[task.state]);
    void navigate(back, { state: { focusTask: task.id } });
  }

  function focusDate(fields: DateErrors) {
    const id = fields.dueOn ? "task-due" : fields.bringBackOn ? "task-bring-back" : null;
    if (id) requestAnimationFrame(() => document.getElementById(id)?.focus());
  }

  async function save() {
    if (saving) return;
    // AC-005.7: if settling now would take a bring back day away, say so and let the next press save.
    const settled = settle(draft);
    if (settled.bringBack !== draft.bringBack) {
      setDraft(settled);
      setStatus("idle");
      return;
    }
    const dateFields = checkDraft(settled, { today, allowBringBack });
    if (dateFields.dueOn || dateFields.bringBackOn) {
      setDateErrors(dateErrorsOf(dateFields));
      setStatus("idle");
      focusDate(dateFields);
      return;
    }
    setDateErrors({});

    const changed: {
      words?: string;
      note?: string;
      placeId?: string | null;
      projectId?: string | null;
      dueOn?: string | null;
      bringBackOn?: string | null;
      openedAs?: TaskState;
    } = {};
    if (words !== task.words) changed.words = words;
    if (note !== task.note) changed.note = note;
    if (placeId !== task.placeId) changed.placeId = placeId;
    if (projectId !== task.projectId) changed.projectId = projectId;
    const dueValue = settled.due === "" ? null : settled.due;
    const bringValue = settled.bringBack === "" ? null : settled.bringBack;
    if (allowDue && dueValue !== task.dueOn) changed.dueOn = dueValue;
    if (allowBringBack && bringValue !== task.bringBackOn) changed.bringBackOn = bringValue;
    if (Object.keys(changed).length === 0) {
      setStatus("saved");
      return;
    }
    changed.openedAs = openedAs;
    setSaving(true);
    setStatus("idle");
    setProblem(null);
    setFieldErrors({});
    setCameBack(false);
    const answer = await taskChanges.edit({ id: task.id, ...changed });
    setSaving(false);
    if (answer.ok) {
      setStatus("saved");
      setOpenedAs(answer.data.state);
      setDraft({
        ...emptyDraft(),
        due: answer.data.dueOn ?? "",
        bringBack: answer.data.bringBackOn ?? "",
      });
      return;
    }
    setStatus("not-saved");
    if (answer.code === "came_back") {
      setCameBack(true);
      setProblem("Its day came, so it's back in Unsorted. Nothing was saved.");
      return;
    }
    if (answer.code === "invalid" && answer.fields) {
      setFieldErrors(errorWords(answer.fields));
      setDateErrors(dateErrorsOf(answer.fields));
      focusDate(answer.fields);
    } else if (answer.code === "place_not_found") {
      setFieldErrors({ placeId: "That place is no longer there. Choose another." });
      void places.refetch();
    } else if (answer.code === "project_not_active") {
      setFieldErrors({ projectId: "That project isn't active any more." });
      setProjectId(task.projectId);
      void projects.refetch();
    } else if (answer.code === "project_not_found") {
      setFieldErrors({ projectId: "That project is gone." });
      setProjectId(task.projectId);
      void projects.refetch();
    } else {
      setProblem("Couldn't save. Your edits are still here.");
    }
  }

  async function move(
    to: "ready" | "with_others" | "later" | "done" | "trashed",
    extra: { placeId?: string; withWhom?: string } = {},
  ) {
    if (saving) return;
    setSaving(true);
    setProblem(null);
    setFieldErrors({});
    const answer = await taskChanges.move({ id: task.id, to, openedAs, ...extra });
    setSaving(false);
    if (answer.ok) {
      setOpenedAs(answer.data.state);
      setDraft({
        ...emptyDraft(),
        due: answer.data.dueOn ?? "",
        bringBack: answer.data.bringBackOn ?? "",
      });
      const dropped = answer.data.droppedBringBackOn;
      setNotice(
        dropped
          ? to === "ready"
            ? `It's ready now, so it won't come back on ${shortDay(dropped, today)}.`
            : `It's with ${answer.data.withWhom ?? task.withWhom ?? "them"}, so it won't come back on ${shortDay(dropped, today)}.`
          : answer.data.hiddenIn
            ? hiddenInLater(answer.data.hiddenIn)
            : answer.data.leftProject
              ? leftProject(answer.data.leftProject, task.state === "trashed" ? "trashed" : "done")
              : "Saved",
      );
      return;
    }
    if (answer.code === "came_back") {
      setCameBack(true);
      setProblem("Its day came, so it's back in Unsorted. Nothing was saved.");
      return;
    }
    if (answer.code === "place_not_found") {
      setFieldErrors({ placeId: "That place is no longer there. Choose another." });
      void places.refetch();
      return;
    }
    if (answer.code === "invalid" && answer.fields) {
      setFieldErrors(errorWords(answer.fields));
      return;
    }
    setProblem("Couldn't save. Try again.");
  }

  async function restore() {
    if (!task.lastChangeId) {
      setProblem("That task changed. Reload it to try again.");
      return;
    }
    setSaving(true);
    setProblem(null);
    const answer = await taskChanges.restore({ id: task.id, undoes: task.lastChangeId });
    setSaving(false);
    if (answer.ok) {
      setOpenedAs(answer.data.task.state);
      setDraft({
        ...emptyDraft(),
        due: answer.data.task.dueOn ?? "",
        bringBack: answer.data.task.bringBackOn ?? "",
      });
      const notes: string[] = [];
      if (answer.data.returned) notes.push("Its day has come, so it's in Unsorted.");
      else if (answer.data.comingBackOn) {
        notes.push(`It's in Coming back until ${shortDay(answer.data.comingBackOn, today)}.`);
      }
      if (answer.data.leftProject) notes.push(leftProject(answer.data.leftProject, "trashed"));
      if (answer.data.hiddenIn) notes.push(hiddenInLater(answer.data.hiddenIn));
      if (answer.data.placeReplaced) notes.push("Its place was gone, so it is in Anywhere.");
      setNotice(notes.length > 0 ? notes.join(" ") : "Restored");
      return;
    }
    if (answer.code === "not_found") {
      setProblem("It's gone. Trash keeps things for 30 days.");
      return;
    }
    if (answer.code === "changed") {
      setProblem("That task changed elsewhere.");
      return;
    }
    setProblem("Couldn't restore it. Try again.");
  }

  function makeReady() {
    const chosen = placeId ?? task.placeId;
    if (!chosen) {
      setAskPlace(true);
      return;
    }
    void move("ready", { placeId: chosen });
  }

  const makeReadyLabel =
    task.state === "with_others"
      ? "Take it back"
      : task.state === "done"
        ? "Reopen"
        : task.state === "unsorted"
          ? "File it"
          : "Make ready";

  return (
    <article className="task-panel" aria-labelledby="task-heading">
      <div className="task-panel-top">
        <h1 id="task-heading">{task.words}</h1>
        <Button type="button" variant="quiet" onClick={close}>
          Close
        </Button>
      </div>

      <div className="task-fields">
        <div className="field">
          <label className="field-label" htmlFor="task-words">
            {task.state === "with_others" ? "What you're waiting for" : "First step"}
          </label>
          <input
            id="task-words"
            className="field-input"
            value={words}
            readOnly={!online}
            onChange={(event) => {
              if (online) setWords(event.target.value);
            }}
            aria-invalid={fieldErrors["words"] ? true : undefined}
          />
          {fieldErrors["words"] ? (
            <p className="field-error" role="alert">
              {fieldErrors["words"] === "missing"
                ? "Write the first step."
                : "Shorten the first step."}
            </p>
          ) : null}
        </div>

        <div className="field">
          <label className="field-label" htmlFor="task-note">
            Note
          </label>
          <textarea
            id="task-note"
            className="task-note"
            rows={5}
            value={note}
            readOnly={!online}
            onChange={(event) => {
              if (online) setNote(event.target.value);
            }}
            aria-invalid={fieldErrors["note"] ? true : undefined}
          />
          {fieldErrors["note"] ? (
            <p className="field-error" role="alert">
              Shorten the note.
            </p>
          ) : null}
          {noteRuns(note).some((run) => run.kind === "link") ? (
            <div className="task-note-links">
              <span className="field-label">The note, with its links</span>
              <NoteText note={note} />
            </div>
          ) : null}
        </div>

        {task.state === "unsorted" || task.state === "with_others" ? null : (
          <PlaceButtons
            places={places.data ?? []}
            value={placeId}
            onChange={setPlaceId}
            name="task-place"
            error={fieldErrors["placeId"]}
            needsConnection={!online}
          />
        )}
        {allowDue || allowBringBack ? (
          <DateFields
            due={draft.due}
            bringBack={draft.bringBack}
            dueBad={draft.dueBad}
            bringBackBad={draft.bringBackBad}
            droppedBringBack={draft.droppedBringBack}
            onDue={(value, bad) => setDraft(setDue(draft, value, bad))}
            onBringBack={(value, bad) => setDraft(setBringBack(draft, value, bad))}
            onDueBlur={(value, bad) => {
              const typed = setDue(draft, value, bad);
              const next = typed.due === draft.due && typed.dueBad === draft.dueBad ? draft : typed;
              setDraft(settle(next));
            }}
            onRemoveDue={() => setDraft(setDue(draft, "", false))}
            onRemoveBringBack={() => setDraft(setBringBack(draft, "", false))}
            today={today}
            allowDue={allowDue}
            allowBringBack={allowBringBack}
            bringBackHint={bringBackHint}
            errors={dateErrors}
            idPrefix="task"
            needsConnection={!online}
          />
        ) : null}
        {task.state === "unsorted" || task.state === "trashed" ? null : (
          <ProjectSelect
            projects={projects.data ?? []}
            value={projectId}
            current={
              task.projectId && task.projectName
                ? { id: task.projectId, name: task.projectName }
                : null
            }
            onChange={setProjectId}
            error={fieldErrors["projectId"]}
            needsConnection={!online}
          />
        )}
        {task.state === "with_others" && task.withWhom ? (
          <p className="task-with-whom">
            With {task.withWhom}
            {task.handedOverOn ? ` since ${plainDayWords(task.handedOverOn)}` : ""}
          </p>
        ) : null}
        {fieldErrors["withWhom"] ? (
          <p className="field-error" role="alert">
            {fieldErrors["withWhom"]}
          </p>
        ) : null}

        <div className="task-save-row">
          <Button
            type="button"
            disabled={saving}
            needsConnection={!online}
            onClick={() => void save()}
          >
            {saving ? "Saving" : "Save changes"}
          </Button>
          {status === "saved" ? <span role="status">Saved</span> : null}
          {status === "not-saved" ? <span role="alert">Not saved. </span> : null}
          {status === "not-saved" ? (
            <Button type="button" variant="quiet" onClick={() => void save()}>
              Try again
            </Button>
          ) : null}
        </div>
        {problem ? (
          <p className="field-error" role="alert">
            {problem}
          </p>
        ) : null}
        {cameBack ? (
          <Link className="button button-quiet task-link" to="/unsorted">
            Go to Unsorted
          </Link>
        ) : null}
        {notice ? <p role="status">{notice}</p> : null}
      </div>

      <h2>State</h2>
      <div className="task-state-actions">
        {task.state === "trashed" ? (
          <Button
            type="button"
            variant="quiet"
            disabled={saving}
            needsConnection={!online}
            onClick={() => void restore()}
          >
            Restore
          </Button>
        ) : (
          <>
            {task.state !== "ready" ? (
              <Button
                type="button"
                variant="quiet"
                disabled={saving}
                needsConnection={!online}
                onClick={makeReady}
              >
                {makeReadyLabel}
              </Button>
            ) : null}
            {task.state !== "with_others" ? (
              <Button
                type="button"
                variant="quiet"
                disabled={saving}
                needsConnection={!online}
                onClick={() => setAskName(true)}
              >
                With someone
              </Button>
            ) : null}
            {task.state !== "later" ? (
              <Button
                type="button"
                variant="quiet"
                disabled={saving}
                needsConnection={!online}
                onClick={() => void move("later")}
              >
                Keep for later
              </Button>
            ) : null}
            {task.state !== "done" ? (
              <Button
                type="button"
                variant="quiet"
                disabled={saving}
                needsConnection={!online}
                onClick={() => void move("done")}
              >
                Mark done
              </Button>
            ) : null}
            <Button
              type="button"
              variant="quiet"
              disabled={saving}
              needsConnection={!online}
              onClick={() => void move("trashed")}
            >
              Move to Trash
            </Button>
          </>
        )}
      </div>

      <PlacePicker
        open={askPlace}
        places={places.data ?? []}
        needsConnection={!online}
        onChoose={(chosen) => {
          setAskPlace(false);
          void move("ready", { placeId: chosen });
        }}
        onCancel={() => setAskPlace(false)}
      />
      <WithWhomDialog
        open={askName}
        needsConnection={!online}
        onChoose={(name) => {
          setAskName(false);
          void move("with_others", { withWhom: name });
        }}
        onCancel={() => setAskName(false)}
      />
    </article>
  );
}

export function TaskPage({ accountId }: { accountId: string }) {
  const { id = "" } = useParams();
  const at = useLocation();
  const from = (at.state as { from?: string } | null)?.from;
  const task = useTask(accountId, id);
  const online = useConnection().online;
  const wide = useMedia("(min-width: 720px)");

  if (task.isPending && !task.data) {
    return <p role="status">Loading the task…</p>;
  }
  if (!task.data) {
    const missing = task.error instanceof Error && task.error.message === "not_found";
    if (!online && !missing) {
      return (
        <section className="task-missing">
          <p role="status">{messages.notSavedOnDevice}</p>
          <Button type="button" onClick={() => void task.refetch()}>
            Try again
          </Button>
        </section>
      );
    }
    return (
      <section className="task-missing">
        <h1>{missing ? "Task not found" : "Couldn't load the task."}</h1>
        {missing ? (
          <Link className="button button-quiet" to="/ready">
            Go to Ready
          </Link>
        ) : null}
        {!missing ? (
          <Button type="button" onClick={() => void task.refetch()}>
            Try again
          </Button>
        ) : null}
      </section>
    );
  }

  const form = <TaskForm key={task.data.id} accountId={accountId} task={task.data} from={from} />;
  if (!wide) return <section className="task-page">{form}</section>;
  return (
    <section className="task-page task-page-wide">
      <Siblings accountId={accountId} task={task.data} from={from} />
      {form}
    </section>
  );
}
