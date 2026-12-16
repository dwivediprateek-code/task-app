import { type DateFields, isRealDay } from "../../shared/dates.ts";
import { checkProject, suggestedName } from "../../shared/projects.ts";
import { type CardFields, checkCard, oneLine } from "../../shared/sort-card.ts";
import { checkWithWhom, withWhomName } from "../../shared/with-whom.ts";
import {
  checkDraft,
  type DateDraft,
  emptyDraft,
  setBringBack,
  setDue,
  settle,
} from "./date-draft.ts";
import type { PlaceItem } from "./places.ts";
import type { ReadyItem, ThoughtItem } from "./tasks.ts";

export type QuickAction = "later" | "done" | "trashed";

export type SortFields = CardFields & {
  withWhom?: "missing" | "too_long";
  projectName?: "missing" | "too_long";
};

/** AC-004.4: None, an active project, or one this card makes. */
export type CardProjectChoice =
  | { kind: "none" }
  | { kind: "existing"; id: string }
  | { kind: "new"; name: string };

export type SavedCard =
  | ReadyItem
  | {
      state: "with_others";
      id: string;
      words: string;
      withWhom: string;
      handedOverOn: string;
    };

export type SortOutcome =
  | { kind: "saved"; task: SavedCard }
  | { kind: "already_sorted" }
  | { kind: "not_found" }
  | { kind: "place_not_found" }
  | { kind: "project_gone" }
  | { kind: "note_too_long" }
  | { kind: "invalid"; fields: SortFields }
  | { kind: "failed" };

export type MoveOutcome =
  | { kind: "saved" }
  | { kind: "place_not_found" }
  | { kind: "not_found" }
  | { kind: "project_gone" }
  | { kind: "wrong_state" }
  | { kind: "invalid"; fields: SortFields }
  | { kind: "failed" };

export type UndoSortOutcome =
  | {
      kind: "saved";
      task: { id: string; words: string };
      /** AC-004.4: the project the card made or joined, if it is still there. */
      project: { id: string; name: string } | null;
      projectKept: boolean;
    }
  | { kind: "changed" }
  | { kind: "not_found" }
  | { kind: "failed" };

export type SortNotice = "filed" | "already-sorted" | "undo-changed" | QuickAction;

export type SortCard = {
  taskId: string;
  original: string;
  words: string;
  mode: "me" | "someone";
  placeId: string | null;
  withWhom: string;
  hasNote: boolean;
};

export type SortSnapshot = {
  card: SortCard | null;
  /** Null while there is still a card, or before the list has loaded. */
  ending: "all-sorted" | "skipped" | null;
  skipped: number;
  /** Loose ends left besides the card. */
  left: number;
  waiting: number;
  saving: boolean;
  undoing: boolean;
  fields: SortFields;
  /** AC-004.4: the project chosen for this card. */
  project: CardProjectChoice;
  /** AC-005.2: the dates as typed, and whether their fields are open. */
  dates: DateDraft;
  datesOpen: boolean;
  dateFields: DateFields;
  /** AC-005.2: a day that won't come back because someone else will have it. */
  someoneDrops: string | null;
  remove: number;
  noteTooLong: boolean;
  problem: "not-saved" | "place-not-found" | "project-gone" | null;
  undoProblem: "not-saved" | null;
  notice: SortNotice | null;
  /** AC-006.12: the last card filed, so the reset can say what happened after the step moves. */
  lastFiled: { id: string; words: string; how: "filed" | QuickAction } | null;
  filedWith: boolean;
  filedIn: string | null;
  /** AC-005.2: the day it will come back, for the notice after filing. */
  filedBackOn: string | null;
  canUndo: boolean;
  hasChanges: boolean;
  placesOutOfDate: boolean;
  /** Goes up whenever the screen should move focus, such as to the first missing field. */
  focusToken: number;
};

export type SortSession = {
  getSnapshot: () => SortSnapshot;
  subscribe: (listener: () => void) => () => void;
  /** The list, places and unsent count, joined to the card in progress (design, "Order"). */
  sync: (state: {
    thoughts: readonly ThoughtItem[];
    places: readonly PlaceItem[];
    waiting: number;
    loaded: boolean;
  }) => void;
  setWords: (words: string) => void;
  setMode: (mode: "me" | "someone") => void;
  setWithWhom: (name: string) => void;
  choosePlace: (placeId: string) => void;
  /** AC-004.4: join an existing active project, make one, or keep it at None. */
  chooseProject: (projectId: string | null) => void;
  chooseNewProject: () => void;
  setProjectName: (name: string) => void;
  setDatesOpen: (open: boolean) => void;
  setDue: (value: string, bad: boolean) => void;
  setBringBack: (value: string, bad: boolean) => void;
  /** Due left focus, which is when a clash is settled. */
  dueBlur: (value: string, bad: boolean) => void;
  removeDue: () => void;
  removeBringBack: () => void;
  file: () => Promise<void>;
  retryFile: () => Promise<void>;
  retry: () => Promise<void>;
  quick: (action: QuickAction) => Promise<void>;
  /** The screen asks first when hasChanges; this is the answer after "Discard". */
  skip: () => void;
  /** Sort new loose ends from the ending. */
  sortMore: () => void;
  /** AC-006.3: sort the loose ends that were skipped, from the reset's ending. */
  sortRest: () => void;
  useOriginalWords: () => void;
  clearPlacesOutOfDate: () => void;
  undo: () => Promise<void>;
  /** Closing sorting drops the card, the skipped ones and the undo (design). */
  close: () => void;
  clear: () => void;
};

type CardInternal = SortCard & {
  draft: DateDraft;
  datesOpen: boolean;
  changeId: string;
  quickChangeId: string | null;
  openedAt: number;
  /** AC-004.4: made once per card, so a retry makes no second project. */
  project: CardProjectChoice;
  newProjectId: string | null;
};

type LastFiled = {
  task: ThoughtItem;
  how: "filed" | QuickAction;
  words: string;
  mode: "me" | "someone";
  placeId: string | null;
  withWhom: string;
  changeId: string;
  /** AC-004.4: undo reopens the card with the project it had. */
  project: CardProjectChoice;
  /** AC-005.2: and with the dates it had. */
  draft: DateDraft;
  newProjectId: string | null;
  /** Made on the first Undo press and kept for every retry, like a sort's change ID. */
  undoChangeId: string | null;
  index: number;
};

/**
 * AC-002.1 to AC-002.6: the card in progress lives here, outside the screen, so a session that
 * ends and signs in again doesn't lose it. Requests, the clock and IDs are passed in.
 */
export function createSortSession({
  now,
  today,
  makeId,
  sort,
  move,
  undoSort,
}: {
  now: () => Date;
  today: () => string;
  makeId: () => string;
  sort: (input: {
    id: string;
    changeId: string;
    words: string;
    placeId?: string;
    withWhom?: string;
    project?: { id: string; name?: string };
    dueOn?: string | null;
    bringBackOn?: string | null;
  }) => Promise<SortOutcome>;
  move: (input: {
    id: string;
    changeId: string;
    to: QuickAction;
    words?: string;
    placeId?: string;
    withWhom?: string;
    project?: { id: string; name?: string };
    dueOn?: string | null;
    bringBackOn?: string | null;
  }) => Promise<MoveOutcome>;
  undoSort: (input: { id: string; changeId: string; undoes: string }) => Promise<UndoSortOutcome>;
}): SortSession {
  let order: ThoughtItem[] = [];
  let places: readonly PlaceItem[] = [];
  let waiting = 0;
  let loaded = false;
  let skippedIds = new Set<string>();
  let scored = new Set<string>();
  let previousEligible = 0;
  let ending: SortSnapshot["ending"] = null;
  let card: CardInternal | null = null;
  let lastFiled: LastFiled | null = null;
  let saving = false;
  let undoing = false;
  let fields: SortFields = {};
  let dateFields: DateFields = {};
  let remove = 0;
  let noteTooLong = false;
  let problem: SortSnapshot["problem"] = null;
  let undoProblem: SortSnapshot["undoProblem"] = null;
  let notice: SortNotice | null = null;
  let filedIn: string | null = null;
  let filedBackOn: string | null = null;
  let filedWith = false;
  let lastQuick: QuickAction | null = null;
  let placesOutOfDate = false;
  let focusToken = 0;
  /** Goes up when sorting closes, so an answer that arrives afterwards changes nothing. */
  let epoch = 0;
  let snapshot: SortSnapshot = blank();

  const listeners = new Set<() => void>();

  function changed(): boolean {
    if (!card) return false;
    return (
      oneLine(card.words) !== oneLine(card.original) ||
      card.placeId !== null ||
      card.withWhom.trim() !== "" ||
      card.project.kind !== "none" ||
      card.draft.due !== "" ||
      card.draft.bringBack !== "" ||
      card.draft.dueBad ||
      card.draft.bringBackBad
    );
  }

  function eligible(): ThoughtItem[] {
    return order.filter((thought) => !skippedIds.has(thought.id) && !scored.has(thought.id));
  }

  function blank(): SortSnapshot {
    return {
      card: null,
      ending,
      skipped: skippedIds.size,
      left: 0,
      waiting,
      saving,
      undoing,
      fields,
      project: card?.project ?? { kind: "none" },
      dates: card?.draft ?? emptyDraft(),
      datesOpen: card?.datesOpen ?? false,
      dateFields,
      someoneDrops:
        card && card.mode === "someone" && isRealDay(card.draft.bringBack)
          ? card.draft.bringBack > today()
            ? card.draft.bringBack
            : null
          : null,
      remove,
      noteTooLong,
      problem,
      undoProblem,
      notice,
      lastFiled: lastFiled
        ? { id: lastFiled.task.id, words: lastFiled.words, how: lastFiled.how }
        : null,
      filedIn,
      filedWith,
      filedBackOn,
      canUndo: lastFiled !== null,
      hasChanges: card !== null && changed(),
      placesOutOfDate,
      focusToken,
    };
  }

  function notify(): void {
    const left = eligible().filter((thought) => thought.id !== card?.taskId).length;
    snapshot = {
      card: card
        ? {
            taskId: card.taskId,
            original: card.original,
            words: card.words,
            mode: card.mode,
            placeId: card.placeId,
            withWhom: card.withWhom,
            hasNote: card.hasNote,
          }
        : null,
      ending,
      skipped: skippedIds.size,
      left,
      waiting,
      saving,
      undoing,
      fields,
      project: card?.project ?? { kind: "none" },
      dates: card?.draft ?? emptyDraft(),
      datesOpen: card?.datesOpen ?? false,
      dateFields,
      someoneDrops:
        card && card.mode === "someone" && isRealDay(card.draft.bringBack)
          ? card.draft.bringBack > today()
            ? card.draft.bringBack
            : null
          : null,
      remove,
      noteTooLong,
      problem,
      undoProblem,
      notice,
      lastFiled: lastFiled
        ? { id: lastFiled.task.id, words: lastFiled.words, how: lastFiled.how }
        : null,
      filedIn,
      filedWith,
      filedBackOn,
      canUndo: lastFiled !== null,
      hasChanges: card !== null && changed(),
      placesOutOfDate,
      focusToken,
    };
    for (const listener of listeners) listener();
  }

  function openNext(): void {
    const next = eligible()[0];
    if (next) {
      ending = null;
      card = {
        taskId: next.id,
        original: next.words,
        words: next.words,
        mode: "me",
        placeId: null,
        withWhom: "",
        hasNote: next.hasNote,
        changeId: makeId(),
        quickChangeId: null,
        openedAt: now().getTime(),
        // AC-004.4: the next card starts at None.
        project: { kind: "none" },
        newProjectId: null,
        draft: emptyDraft(),
        datesOpen: false,
      };
      fields = {};
      dateFields = {};
      remove = 0;
      noteTooLong = false;
      problem = null;
      undoProblem = null;
      return;
    }
    card = null;
    ending = skippedIds.size > 0 ? "skipped" : "all-sorted";
  }

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    sync({ thoughts, places: nextPlaces, waiting: nextWaiting, loaded: isLoaded }) {
      places = nextPlaces;
      waiting = nextWaiting;
      loaded = isLoaded;
      order = [...thoughts].reverse();
      if (!loaded) {
        notify();
        return;
      }
      if (!card) {
        if (!ending) openNext();
        else if (ending === "all-sorted" && previousEligible === 0 && eligible().length > 0) {
          openNext();
        }
      }
      previousEligible = eligible().length;
      notify();
    },
    setMode(mode) {
      if (!card || card.mode === mode) return;
      card.mode = mode;
      fields = {};
      problem = null;
      notify();
    },
    setWithWhom(name) {
      if (!card) return;
      card.withWhom = name;
      if (fields.withWhom) {
        const { withWhom: _missing, ...rest } = fields;
        fields = rest;
      }
      problem = null;
      notify();
    },
    setWords(words) {
      if (!card) return;
      card.words = words;
      if (fields.words) {
        const { words: _missing, ...rest } = fields;
        fields = rest;
      }
      noteTooLong = false;
      problem = null;
      notify();
    },
    choosePlace(placeId) {
      if (!card) return;
      card.placeId = placeId;
      if (fields.placeId) {
        const { placeId: _missing, ...rest } = fields;
        fields = rest;
      }
      problem = null;
      placesOutOfDate = false;
      notify();
    },
    setDatesOpen(open) {
      if (!card) return;
      card.datesOpen = open;
      notify();
    },
    setDue(value, bad) {
      if (!card) return;
      card.draft = setDue(card.draft, value, bad);
      if (dateFields.dueOn) {
        const { dueOn: _due, ...rest } = dateFields;
        dateFields = rest;
      }
      notify();
    },
    setBringBack(value, bad) {
      if (!card) return;
      card.draft = setBringBack(card.draft, value, bad);
      if (dateFields.bringBackOn) {
        const { bringBackOn: _back, ...rest } = dateFields;
        dateFields = rest;
      }
      notify();
    },
    dueBlur(value, bad) {
      if (!card) return;
      const typed = setDue(card.draft, value, bad);
      const next =
        typed.due === card.draft.due && typed.dueBad === card.draft.dueBad ? card.draft : typed;
      card.draft = settle(next);
      notify();
    },
    removeDue() {
      if (!card) return;
      card.draft = setDue(card.draft, "", false);
      notify();
    },
    removeBringBack() {
      if (!card) return;
      card.draft = setBringBack(card.draft, "", false);
      notify();
    },
    chooseProject(projectId) {
      if (!card) return;
      // AC-004.4: a new ID is made once per card, so leaving and returning starts a new one.
      card.project = projectId === null ? { kind: "none" } : { kind: "existing", id: projectId };
      card.newProjectId = null;
      if (fields.projectName) {
        const { projectName: _missing, ...rest } = fields;
        fields = rest;
      }
      problem = null;
      notify();
    },
    chooseNewProject() {
      if (!card || card.project.kind === "new") return;
      card.project = { kind: "new", name: suggestedName(card.original) };
      card.newProjectId = null;
      if (fields.projectName) {
        const { projectName: _missing, ...rest } = fields;
        fields = rest;
      }
      problem = null;
      notify();
    },
    setProjectName(name) {
      if (!card) return;
      if (card.project.kind !== "new") return;
      card.project = { kind: "new", name };
      if (fields.projectName) {
        const { projectName: _missing, ...rest } = fields;
        fields = rest;
      }
      problem = null;
      notify();
    },
    async file() {
      if (!card || saving || undoing) return;
      // The second half of a double press on an untouched card does nothing.
      if (
        card.mode === "me" &&
        card.placeId === null &&
        !changed() &&
        now().getTime() - card.openedAt < 500
      )
        return;

      // AC-005.7: if settling now would take a bring back day away, say so and let the next press save.
      const settled = settle(card.draft);
      if (settled.bringBack !== card.draft.bringBack) {
        card.draft = settled;
        focusToken += 1;
        notify();
        return;
      }
      const dates = checkDraft(settled, {
        today: today(),
        allowBringBack: card.mode === "me",
      });
      if (dates.dueOn || dates.bringBackOn) {
        dateFields = dates;
        focusToken += 1;
        notify();
        return;
      }
      dateFields = {};
      card.draft = settled;

      const name = card.mode === "someone" ? withWhomName(card.withWhom) : null;
      const check = checkCard({
        words: card.words,
        placeId: card.mode === "someone" ? "someone" : card.placeId,
      });
      const nameProblem = name === null ? null : checkWithWhom(card.withWhom);
      // AC-004.4: a new project needs a name before anything is saved.
      const project =
        card.project.kind === "new"
          ? checkProject({ name: card.project.name, doneWhen: "" })
          : null;
      const projectNameProblem = project?.fields.name ?? null;
      if (
        Object.keys(check.fields).length > 0 ||
        (card.mode === "me" && !card.placeId) ||
        nameProblem !== null ||
        projectNameProblem !== null
      ) {
        fields = {
          ...check.fields,
          ...(card.mode === "someone" ? {} : {}),
          ...(nameProblem ? { withWhom: nameProblem } : {}),
          ...(projectNameProblem ? { projectName: projectNameProblem } : {}),
        };
        if (card.mode === "someone") delete fields.placeId;
        remove = check.remove;
        focusToken += 1;
        notify();
        return;
      }

      const current = card;
      const currentEpoch = epoch;
      const placeId = card.placeId;
      const words = oneLine(card.words);
      // AC-004.4: the ID is made once and kept for every retry, so a repeat makes no second one.
      let projectInput: { id: string; name?: string } | undefined;
      if (current.project.kind === "existing") {
        projectInput = { id: current.project.id };
      } else if (current.project.kind === "new") {
        current.newProjectId ??= makeId();
        projectInput = {
          id: current.newProjectId,
          name: project?.name ?? current.project.name,
        };
      }
      saving = true;
      problem = null;
      fields = {};
      remove = 0;
      notify();

      const outcome = await sort({
        id: current.taskId,
        changeId: current.changeId,
        words,
        ...(current.mode === "someone"
          ? { withWhom: withWhomName(current.withWhom) }
          : { placeId: placeId as string }),
        ...(projectInput ? { project: projectInput } : {}),
        dueOn: current.draft.due === "" ? null : current.draft.due,
        ...(current.mode === "me"
          ? { bringBackOn: current.draft.bringBack === "" ? null : current.draft.bringBack }
          : {}),
      });

      if (epoch !== currentEpoch || card !== current) {
        // Sorting closed while the save was in flight, so its answer changes nothing.
        if (epoch === currentEpoch) {
          saving = false;
          notify();
        }
        return;
      }

      if (outcome.kind === "saved") {
        const index = order.findIndex((thought) => thought.id === current.taskId);
        const task = order[index];
        if (task) {
          lastFiled = {
            task,
            how: "filed",
            words,
            mode: current.mode,
            placeId: current.placeId,
            withWhom: current.withWhom,
            changeId: current.changeId,
            project:
              current.project.kind === "new"
                ? { kind: "new", name: project?.name ?? current.project.name }
                : current.project,
            draft: current.draft,
            newProjectId: current.newProjectId,
            undoChangeId: null,
            index,
          };
          order = order.filter((thought) => thought.id !== current.taskId);
          scored.add(current.taskId);
          filedWith = current.mode === "someone";
          filedIn = filedWith
            ? withWhomName(current.withWhom)
            : (places.find((place) => place.id === placeId)?.name ?? null);
          filedBackOn = current.mode === "me" ? current.draft.bringBack || null : null;
        }
        notice = "filed";
        saving = false;
        openNext();
        notify();
        return;
      }

      if (outcome.kind === "already_sorted" || outcome.kind === "not_found") {
        scored.add(current.taskId);
        notice = "already-sorted";
        saving = false;
        openNext();
        notify();
        return;
      }

      saving = false;
      if (outcome.kind === "place_not_found") {
        current.placeId = null;
        placesOutOfDate = true;
        problem = "place-not-found";
        focusToken += 1;
        notify();
        return;
      }
      if (outcome.kind === "project_gone") {
        // AC-004.4: nothing is saved, the card stays filled in, and it asks for another.
        current.project = { kind: "none" };
        current.newProjectId = null;
        problem = "project-gone";
        focusToken += 1;
        notify();
        return;
      }
      if (outcome.kind === "note_too_long") {
        noteTooLong = true;
        notify();
        return;
      }
      if (outcome.kind === "invalid") {
        fields = outcome.fields;
        notify();
        return;
      }
      problem = "not-saved";
      notify();
    },
    retryFile() {
      problem = null;
      notify();
      return this.file();
    },
    retry() {
      if (lastQuick) return this.quick(lastQuick);
      return this.retryFile();
    },
    async quick(action) {
      if (!card || saving || undoing) return;
      const current = card;
      // AC-005.2: Keep for later and Already done save the dates too, so they are checked here.
      let quickDraft = current.draft;
      if (action !== "trashed") {
        quickDraft = settle(current.draft);
        if (quickDraft.bringBack !== current.draft.bringBack) {
          current.draft = quickDraft;
          focusToken += 1;
          notify();
          return;
        }
        const dates = checkDraft(quickDraft, {
          today: today(),
          allowBringBack: current.mode === "me",
        });
        if (dates.dueOn || dates.bringBackOn) {
          dateFields = dates;
          focusToken += 1;
          notify();
          return;
        }
        dateFields = {};
        current.draft = quickDraft;
      }
      const currentEpoch = epoch;
      current.quickChangeId ??= makeId();
      lastQuick = action;
      saving = true;
      problem = null;
      notify();
      // AC-004.4: "Keep for later" and "Already done" keep the project too; Delete ignores it.
      let projectInput: { id: string; name?: string } | undefined;
      if (action !== "trashed" && current.project.kind === "existing") {
        projectInput = { id: current.project.id };
      } else if (action !== "trashed" && current.project.kind === "new") {
        current.newProjectId ??= makeId();
        projectInput = { id: current.newProjectId, name: oneLine(current.project.name) };
      }
      const outcome = await move({
        id: current.taskId,
        changeId: current.quickChangeId,
        to: action,
        ...(action === "trashed" ? {} : { words: oneLine(current.words) }),
        ...(action !== "trashed" && current.mode === "me" && current.placeId
          ? { placeId: current.placeId }
          : {}),
        ...(action === "done" && current.mode === "someone" && current.withWhom.trim()
          ? { withWhom: withWhomName(current.withWhom) }
          : {}),
        ...(projectInput ? { project: projectInput } : {}),
        ...(action === "trashed"
          ? {}
          : {
              dueOn: quickDraft.due === "" ? null : quickDraft.due,
              ...(current.mode === "me"
                ? {
                    bringBackOn: quickDraft.bringBack === "" ? null : quickDraft.bringBack,
                  }
                : {}),
            }),
      });
      if (epoch !== currentEpoch || card !== current) return;
      saving = false;
      if (outcome.kind === "saved") {
        const index = order.findIndex((thought) => thought.id === current.taskId);
        const task = order[index];
        if (task) {
          lastFiled = {
            task,
            how: action,
            words: oneLine(current.words),
            mode: current.mode,
            placeId: current.placeId,
            withWhom: current.withWhom,
            changeId: current.quickChangeId,
            project:
              current.project.kind === "new"
                ? { kind: "new", name: oneLine(current.project.name) }
                : current.project,
            draft: quickDraft,
            newProjectId: current.newProjectId,
            undoChangeId: null,
            index,
          };
          order = order.filter((thought) => thought.id !== current.taskId);
          scored.add(current.taskId);
        }
        lastQuick = null;
        notice = action;
        filedWith = false;
        filedIn = null;
        filedBackOn = action === "trashed" ? null : quickDraft.bringBack || null;
        openNext();
        notify();
        return;
      }
      if (outcome.kind === "place_not_found") {
        current.placeId = null;
        placesOutOfDate = true;
        problem = "place-not-found";
        focusToken += 1;
        notify();
        return;
      }
      if (outcome.kind === "project_gone") {
        current.project = { kind: "none" };
        current.newProjectId = null;
        problem = "project-gone";
        focusToken += 1;
        notify();
        return;
      }
      if (outcome.kind === "invalid") {
        fields = outcome.fields;
        focusToken += 1;
        notify();
        return;
      }
      if (outcome.kind === "not_found" || outcome.kind === "wrong_state") {
        scored.add(current.taskId);
        lastQuick = null;
        notice = "already-sorted";
        openNext();
        notify();
        return;
      }
      problem = "not-saved";
      notify();
    },
    skip() {
      if (!card || saving || undoing) return;
      skippedIds = new Set([...skippedIds, card.taskId]);
      card = null;
      openNext();
      notify();
    },
    sortMore() {
      ending = null;
      openNext();
      notify();
    },
    sortRest() {
      skippedIds = new Set();
      ending = null;
      openNext();
      notify();
    },
    useOriginalWords() {
      if (!card) return;
      card.words = card.original;
      noteTooLong = false;
      fields = {};
      notify();
    },
    clearPlacesOutOfDate() {
      placesOutOfDate = false;
      notify();
    },
    async undo() {
      if (!lastFiled || saving || undoing) return;
      const filed = lastFiled;
      const currentEpoch = epoch;
      filed.undoChangeId ??= makeId();
      undoing = true;
      undoProblem = null;
      notify();
      const outcome = await undoSort({
        id: filed.task.id,
        changeId: filed.undoChangeId,
        undoes: filed.changeId,
      });
      if (epoch !== currentEpoch) return;
      undoing = false;
      if (outcome.kind === "saved") {
        lastFiled = null;
        ending = null;
        scored.delete(filed.task.id);
        const at = Math.min(filed.index, order.length);
        order = [...order.slice(0, at), filed.task, ...order.slice(at)];
        card = {
          taskId: filed.task.id,
          original: filed.task.words,
          words: filed.words,
          mode: filed.mode,
          placeId: filed.placeId,
          withWhom: filed.withWhom,
          hasNote: filed.task.hasNote,
          changeId: makeId(),
          quickChangeId: null,
          openedAt: now().getTime(),
          // AC-004.4: undo reopens the card with the project it had.
          project:
            outcome.project !== null
              ? { kind: "existing", id: outcome.project.id }
              : filed.project.kind === "new"
                ? { kind: "new", name: filed.project.name }
                : { kind: "none" },
          draft: filed.draft,
          datesOpen: filed.draft.due !== "" || filed.draft.bringBack !== "",
          newProjectId: outcome.project !== null ? null : filed.newProjectId,
        };
        fields = {};
        remove = 0;
        problem = null;
        notice = null;
        focusToken += 1;
        notify();
        return;
      }
      if (outcome.kind === "changed" || outcome.kind === "not_found") {
        lastFiled = null;
        notice = "undo-changed";
        notify();
        return;
      }
      undoProblem = "not-saved";
      notify();
    },
    close() {
      epoch += 1;
      order = [];
      places = [];
      waiting = 0;
      loaded = false;
      skippedIds = new Set();
      scored = new Set();
      ending = null;
      card = null;
      lastFiled = null;
      saving = false;
      undoing = false;
      fields = {};
      dateFields = {};
      remove = 0;
      noteTooLong = false;
      problem = null;
      undoProblem = null;
      notice = null;
      filedIn = null;
      filedWith = false;
      filedBackOn = null;
      lastQuick = null;
      placesOutOfDate = false;
      focusToken = 0;
      notify();
    },
    clear() {
      this.close();
    },
  };
}
