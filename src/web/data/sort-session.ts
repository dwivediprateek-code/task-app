import { type CardFields, checkCard, oneLine } from "../../shared/sort-card.ts";
import type { PlaceItem } from "./places.ts";
import type { ReadyItem, ThoughtItem } from "./tasks.ts";

export type SortOutcome =
  | { kind: "saved"; task: ReadyItem }
  | { kind: "already_sorted" }
  | { kind: "not_found" }
  | { kind: "place_not_found" }
  | { kind: "note_too_long" }
  | { kind: "invalid"; fields: CardFields }
  | { kind: "failed" };

export type UndoSortOutcome =
  | { kind: "saved"; task: { id: string; words: string } }
  | { kind: "changed" }
  | { kind: "not_found" }
  | { kind: "failed" };

export type SortNotice = "filed" | "already-sorted" | "undo-changed";

export type SortCard = {
  taskId: string;
  original: string;
  words: string;
  placeId: string | null;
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
  fields: CardFields;
  remove: number;
  noteTooLong: boolean;
  problem: "not-saved" | "place-not-found" | null;
  undoProblem: "not-saved" | null;
  notice: SortNotice | null;
  filedIn: string | null;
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
  choosePlace: (placeId: string) => void;
  file: () => Promise<void>;
  retryFile: () => Promise<void>;
  /** The screen asks first when hasChanges; this is the answer after "Discard". */
  skip: () => void;
  /** Sort new loose ends from the ending. */
  sortMore: () => void;
  useOriginalWords: () => void;
  clearPlacesOutOfDate: () => void;
  undo: () => Promise<void>;
  /** Closing sorting drops the card, the skipped ones and the undo (design). */
  close: () => void;
  clear: () => void;
};

type CardInternal = SortCard & {
  changeId: string;
  openedAt: number;
  reopened: boolean;
};

type LastFiled = {
  task: ThoughtItem;
  words: string;
  placeId: string;
  changeId: string;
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
  makeId,
  sort,
  undoSort,
}: {
  now: () => Date;
  makeId: () => string;
  sort: (input: {
    id: string;
    changeId: string;
    words: string;
    placeId: string;
  }) => Promise<SortOutcome>;
  undoSort: (input: { id: string; changeId: string; undoes: string }) => Promise<UndoSortOutcome>;
}): SortSession {
  let order: ThoughtItem[] = [];
  let places: readonly PlaceItem[] = [];
  let waiting = 0;
  let loaded = false;
  let skippedIds = new Set<string>();
  let scored = new Set<string>();
  let ending: SortSnapshot["ending"] = null;
  let card: CardInternal | null = null;
  let lastFiled: LastFiled | null = null;
  let saving = false;
  let undoing = false;
  let fields: CardFields = {};
  let remove = 0;
  let noteTooLong = false;
  let problem: SortSnapshot["problem"] = null;
  let undoProblem: SortSnapshot["undoProblem"] = null;
  let notice: SortNotice | null = null;
  let filedIn: string | null = null;
  let placesOutOfDate = false;
  let focusToken = 0;
  /** Goes up when sorting closes, so an answer that arrives afterwards changes nothing. */
  let epoch = 0;
  let snapshot: SortSnapshot = blank();

  const listeners = new Set<() => void>();

  function changed(): boolean {
    if (!card) return false;
    return card.reopened || oneLine(card.words) !== oneLine(card.original) || card.placeId !== null;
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
      remove,
      noteTooLong,
      problem,
      undoProblem,
      notice,
      filedIn,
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
            placeId: card.placeId,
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
      remove,
      noteTooLong,
      problem,
      undoProblem,
      notice,
      filedIn,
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
        placeId: null,
        hasNote: next.hasNote,
        changeId: makeId(),
        openedAt: now().getTime(),
        reopened: false,
      };
      fields = {};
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
      if (!card && !ending) openNext();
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
    async file() {
      if (!card || saving || undoing) return;
      // The second half of a double press on an untouched card does nothing.
      if (card.placeId === null && !changed() && now().getTime() - card.openedAt < 500) return;

      const check = checkCard({ words: card.words, placeId: card.placeId });
      if (Object.keys(check.fields).length > 0 || !card.placeId) {
        fields = check.fields;
        remove = check.remove;
        focusToken += 1;
        notify();
        return;
      }

      const current = card;
      const currentEpoch = epoch;
      const placeId = card.placeId;
      const words = oneLine(card.words);
      saving = true;
      problem = null;
      fields = {};
      remove = 0;
      notify();

      const outcome = await sort({
        id: current.taskId,
        changeId: current.changeId,
        words,
        placeId,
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
            words,
            placeId,
            changeId: current.changeId,
            undoChangeId: null,
            index,
          };
          order = order.filter((thought) => thought.id !== current.taskId);
          scored.add(current.taskId);
          filedIn = places.find((place) => place.id === placeId)?.name ?? null;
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
    skip() {
      if (!card) return;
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
          placeId: filed.placeId,
          hasNote: filed.task.hasNote,
          changeId: makeId(),
          openedAt: now().getTime(),
          reopened: true,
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
      remove = 0;
      noteTooLong = false;
      problem = null;
      undoProblem = null;
      notice = null;
      filedIn = null;
      placesOutOfDate = false;
      focusToken = 0;
      notify();
    },
    clear() {
      this.close();
    },
  };
}
