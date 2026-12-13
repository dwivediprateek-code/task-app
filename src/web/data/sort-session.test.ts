import { uuidv7 } from "uuidv7";
import { beforeEach, describe, expect, test, vi } from "vitest";
import type { PlaceItem } from "./places.ts";
import { createSortSession, type SortOutcome, type UndoSortOutcome } from "./sort-session.ts";
import type { ThoughtItem } from "./tasks.ts";

const places: PlaceItem[] = [
  { id: "computer", name: "Computer", colour: "blue" },
  { id: "calls", name: "Calls", colour: "green" },
];

function thought(words: string, id = uuidv7()): ThoughtItem {
  return { id, words, hasNote: false };
}

type Sort = (input: {
  id: string;
  changeId: string;
  words: string;
  placeId: string;
}) => Promise<SortOutcome>;

type Undo = (input: { id: string; changeId: string; undoes: string }) => Promise<UndoSortOutcome>;

function sessionOf({ sort, undoSort }: { sort?: Sort; undoSort?: Undo } = {}) {
  const saved = (input: { id: string; words: string; placeId: string }): SortOutcome => ({
    kind: "saved",
    task: {
      id: input.id,
      words: input.words,
      placeId: input.placeId,
      readySince: "2026-12-13T09:00:00.000Z",
    },
  });
  const sortMock = vi.fn<Sort>(async (input) => saved(input));
  const undoMock = vi.fn<Undo>(async (input) => ({
    kind: "saved",
    task: { id: input.id, words: "original" },
  }));
  const session = createSortSession({
    now: () => new Date("2026-12-13T09:00:00Z"),
    makeId: () => uuidv7(),
    sort: sort ?? sortMock,
    undoSort: undoSort ?? undoMock,
  });
  return { session, sort: sortMock, undoSort: undoMock };
}

function sync(
  session: ReturnType<typeof createSortSession>,
  thoughts: ThoughtItem[],
  { waiting = 0, loaded = true } = {},
) {
  session.sync({ thoughts, places, waiting, loaded });
}

beforeEach(() => {
  vi.useRealTimers();
});

describe("AC-002.1 the card and the quickest path", () => {
  test("the oldest loose end comes first, with its words filled in and no place chosen", () => {
    const { session } = sessionOf();
    const older = thought("Older");
    const newer = thought("Newer");
    sync(session, [newer, older]);
    expect(session.getSnapshot().card).toEqual({
      taskId: older.id,
      original: "Older",
      words: "Older",
      placeId: null,
      hasNote: false,
    });
    expect(session.getSnapshot().left).toBe(1);
    expect(session.getSnapshot().hasChanges).toBe(false);
  });

  test("a place and File it saves once and opens the next card", async () => {
    const { session, sort } = sessionOf();
    const older = thought("Older");
    const newer = thought("Newer");
    sync(session, [newer, older]);
    session.setWords("Call the plumber");
    session.choosePlace("calls");
    await session.file();

    expect(sort).toHaveBeenCalledTimes(1);
    expect(sort.mock.calls[0]?.[0]).toMatchObject({
      id: older.id,
      words: "Call the plumber",
      placeId: "calls",
    });
    const snapshot = session.getSnapshot();
    expect(snapshot.card?.taskId).toBe(newer.id);
    expect(snapshot.notice).toBe("filed");
    expect(snapshot.filedIn).toBe("Calls");
    expect(snapshot.canUndo).toBe(true);
  });

  test("a double press, or a press while saving, files once", async () => {
    let answer!: (outcome: SortOutcome) => void;
    const sort = vi.fn<Sort>(
      () =>
        new Promise<SortOutcome>((resolve) => {
          answer = resolve;
        }),
    );
    const { session } = sessionOf({ sort });
    const item = thought("Only once");
    sync(session, [item]);
    session.choosePlace("computer");
    void session.file();
    void session.file();
    expect(sort).toHaveBeenCalledTimes(1);
    answer({
      kind: "saved",
      task: {
        id: item.id,
        words: "Only once",
        placeId: "computer",
        readySince: "2026-12-13T09:00:00.000Z",
      },
    });
    await session.file();
    expect(sort).toHaveBeenCalledTimes(1);
  });

  test("the same change ID is kept for a retry", async () => {
    const sort = vi
      .fn<Sort>()
      .mockResolvedValueOnce({ kind: "failed" })
      .mockImplementationOnce(async (input) => ({
        kind: "saved",
        task: { id: input.id, words: input.words, placeId: input.placeId, readySince: "now" },
      }));
    const { session } = sessionOf({ sort });
    sync(session, [thought("Retry me")]);
    session.choosePlace("computer");
    await session.file();
    expect(session.getSnapshot().problem).toBe("not-saved");
    await session.retryFile();
    expect(sort.mock.calls[0]?.[0].changeId).toBe(sort.mock.calls[1]?.[0].changeId);
    expect(session.getSnapshot().problem).toBeNull();
  });

  test("a card stays fixed while the list changes underneath", () => {
    const { session } = sessionOf();
    const older = thought("Older");
    const newer = thought("Newer");
    sync(session, [newer, older]);
    const card = session.getSnapshot().card;
    sync(session, [thought("Newest"), newer]);
    expect(session.getSnapshot().card?.taskId).toBe(card?.taskId);
    expect(session.getSnapshot().left).toBe(2);
  });
});

describe("AC-002.2 and AC-002.3 what is missing or too long", () => {
  test("nothing is saved and each missing field is marked", async () => {
    const { session, sort } = sessionOf();
    sync(session, [thought("Fill me in")]);
    session.setWords("   ");
    await session.file();
    expect(sort).not.toHaveBeenCalled();
    expect(session.getSnapshot().fields).toEqual({ words: "missing", placeId: "missing" });
    expect(session.getSnapshot().focusToken).toBe(1);
  });

  test("501 characters says how many to remove", async () => {
    const { session, sort } = sessionOf();
    sync(session, [thought("Long")]);
    session.setWords("a".repeat(501));
    session.choosePlace("computer");
    await session.file();
    expect(sort).not.toHaveBeenCalled();
    expect(session.getSnapshot().fields.words).toBe("too_long");
    expect(session.getSnapshot().remove).toBe(1);
  });

  test("a note that can't keep the original words offers them back", async () => {
    const sort = vi
      .fn<Sort>()
      .mockResolvedValueOnce({ kind: "note_too_long" })
      .mockImplementationOnce(async (input) => ({
        kind: "saved",
        task: { id: input.id, words: input.words, placeId: input.placeId, readySince: "now" },
      }));
    const { session } = sessionOf({ sort });
    sync(session, [thought("Original words")]);
    session.setWords("Changed words");
    session.choosePlace("computer");
    await session.file();
    expect(session.getSnapshot().noteTooLong).toBe(true);
    session.useOriginalWords();
    expect(session.getSnapshot().card?.words).toBe("Original words");
    await session.retryFile();
    expect(sort).toHaveBeenCalledTimes(2);
  });

  test("a place that has gone is cleared and asked for again", async () => {
    const sort = vi.fn<Sort>().mockResolvedValueOnce({ kind: "place_not_found" });
    const { session } = sessionOf({ sort });
    sync(session, [thought("Moved place")]);
    session.choosePlace("calls");
    await session.file();
    const snapshot = session.getSnapshot();
    expect(snapshot.problem).toBe("place-not-found");
    expect(snapshot.card?.placeId).toBeNull();
    expect(snapshot.placesOutOfDate).toBe(true);
    expect(session.getSnapshot().fields.placeId).toBeUndefined();
  });
});

describe("AC-002.4 skipping and the ending", () => {
  test("skipped ones come after the rest and the ending says how many", () => {
    const { session } = sessionOf();
    const first = thought("First");
    const second = thought("Second");
    sync(session, [second, first]);
    session.skip();
    expect(session.getSnapshot().card?.taskId).toBe(second.id);
    session.skip();
    expect(session.getSnapshot().ending).toBe("skipped");
    expect(session.getSnapshot().skipped).toBe(2);
  });

  test("opening with nothing to sort shows All sorted, but only once the list has loaded", () => {
    const { session } = sessionOf();
    sync(session, [], { loaded: false });
    expect(session.getSnapshot().ending).toBeNull();
    sync(session, []);
    expect(session.getSnapshot().ending).toBe("all-sorted");
  });

  test("new thoughts join the ending, and Sort more opens one that wasn't skipped", () => {
    const { session } = sessionOf();
    const skipped = thought("Skipped");
    sync(session, [skipped]);
    session.skip();
    expect(session.getSnapshot().ending).toBe("skipped");

    const added = thought("Added meanwhile");
    sync(session, [added, skipped]);
    expect(session.getSnapshot().ending).toBe("skipped");
    expect(session.getSnapshot().left).toBe(1);
    session.sortMore();
    expect(session.getSnapshot().card?.taskId).toBe(added.id);
    expect(session.getSnapshot().card?.original).toBe("Added meanwhile");
  });

  test("thoughts still waiting stop All sorted from leaving them out", () => {
    const { session } = sessionOf();
    sync(session, [], { waiting: 2 });
    expect(session.getSnapshot().ending).toBe("all-sorted");
    expect(session.getSnapshot().waiting).toBe(2);
  });
});

describe("AC-002.5 and AC-002.6 undo", () => {
  test("undo brings the loose end back, at its place in the list, with the card refilled", async () => {
    const { session, undoSort } = sessionOf();
    const older = thought("Older");
    const newer = thought("Newer");
    sync(session, [newer, older]);
    session.setWords("Changed");
    session.choosePlace("calls");
    await session.file();
    await session.undo();
    const calls = undoSort.mock.calls[0]?.[0];
    expect(calls?.id).toBe(older.id);
    expect(calls?.undoes).toBeTypeOf("string");
    const snapshot = session.getSnapshot();
    expect(snapshot.card).toMatchObject({
      taskId: older.id,
      original: "Older",
      words: "Changed",
      placeId: "calls",
    });
    expect(snapshot.hasChanges).toBe(true);
    expect(snapshot.canUndo).toBe(false);
    expect(snapshot.ending).toBeNull();
    expect(snapshot.left).toBe(1);
  });

  test("a task changed elsewhere makes undo say so and do nothing", async () => {
    const undoSort = vi.fn<Undo>().mockResolvedValueOnce({ kind: "changed" });
    const { session } = sessionOf({ undoSort });
    sync(session, [thought("Gone")]);
    session.choosePlace("computer");
    await session.file();
    await session.undo();
    expect(session.getSnapshot().notice).toBe("undo-changed");
    expect(session.getSnapshot().card).toBeNull();
    expect(session.getSnapshot().ending).toBe("all-sorted");
  });

  test("a failed undo can be tried again, and skipping doesn't use it up", async () => {
    const undoSort = vi
      .fn<Undo>()
      .mockResolvedValueOnce({ kind: "failed" })
      .mockImplementationOnce(async (input) => ({
        kind: "saved",
        task: { id: input.id, words: "First" },
      }));
    const { session } = sessionOf({ undoSort });
    const first = thought("First");
    const second = thought("Second");
    sync(session, [second, first]);
    session.choosePlace("computer");
    await session.file();
    session.skip();
    expect(session.getSnapshot().canUndo).toBe(true);
    await session.undo();
    expect(session.getSnapshot().undoProblem).toBe("not-saved");
    expect(session.getSnapshot().canUndo).toBe(true);
    await session.undo();
    expect(session.getSnapshot().undoProblem).toBeNull();
  });

  test("an undo keeps its change ID for a retry", async () => {
    const undoSort = vi
      .fn<Undo>()
      .mockResolvedValueOnce({ kind: "failed" })
      .mockImplementationOnce(async (input) => ({
        kind: "saved",
        task: { id: input.id, words: "First" },
      }));
    const { session } = sessionOf({ undoSort });
    sync(session, [thought("First")]);
    session.choosePlace("computer");
    await session.file();
    await session.undo();
    expect(session.getSnapshot().undoProblem).toBe("not-saved");
    await session.undo();
    expect(undoSort.mock.calls[0]?.[0].changeId).toBe(undoSort.mock.calls[1]?.[0].changeId);
    expect(session.getSnapshot().undoProblem).toBeNull();
  });

  test("an answer that arrives after closing changes nothing", async () => {
    let answer!: (outcome: SortOutcome) => void;
    const sort = vi.fn<Sort>(
      () =>
        new Promise<SortOutcome>((resolve) => {
          answer = resolve;
        }),
    );
    const { session } = sessionOf({ sort });
    const item = thought("Closed while saving");
    sync(session, [item]);
    session.choosePlace("computer");
    const filed = session.file();
    session.close();
    answer({
      kind: "saved",
      task: {
        id: item.id,
        words: "Closed while saving",
        placeId: "computer",
        readySince: "2026-12-13T09:00:00.000Z",
      },
    });
    await filed;
    expect(session.getSnapshot()).toMatchObject({ card: null, ending: null, canUndo: false });
  });

  test("an undo answer after closing changes nothing", async () => {
    let answer!: (outcome: UndoSortOutcome) => void;
    const undoSort = vi.fn<Undo>(
      () =>
        new Promise<UndoSortOutcome>((resolve) => {
          answer = resolve;
        }),
    );
    const { session } = sessionOf({ undoSort });
    const item = thought("Reopened after closing");
    sync(session, [item]);
    session.choosePlace("computer");
    await session.file();
    const undoing = session.undo();
    session.close();
    answer({ kind: "saved", task: { id: item.id, words: "Reopened after closing" } });
    await undoing;
    expect(session.getSnapshot()).toMatchObject({ card: null, ending: null, canUndo: false });
  });

  test("closing sorting drops the card, the skipped ones and the undo", async () => {
    const { session } = sessionOf();
    sync(session, [thought("One"), thought("Two")]);
    session.skip();
    await session.file();
    session.close();
    expect(session.getSnapshot()).toMatchObject({
      card: null,
      ending: null,
      skipped: 0,
      canUndo: false,
    });
  });

  test("a loose end sorted elsewhere moves on with a word", async () => {
    const sort = vi.fn<Sort>().mockResolvedValueOnce({ kind: "already_sorted" });
    const { session } = sessionOf({ sort });
    const first = thought("Already gone");
    const second = thought("Still here");
    sync(session, [second, first]);
    session.choosePlace("computer");
    await session.file();
    expect(session.getSnapshot().notice).toBe("already-sorted");
    expect(session.getSnapshot().card?.taskId).toBe(second.id);
  });
});
