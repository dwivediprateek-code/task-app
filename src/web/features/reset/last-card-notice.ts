import { sorting } from "../../data/sorting.ts";
import type { ResetNotice } from "./notice.ts";

/** AC-006.12: what happened to the last card of step 1, however it was answered. */
const sortedWords = {
  filed: "was filed",
  later: "is kept for later",
  done: "is done",
  trashed: "is in Trash",
} as const;

export function lastCardNotice(): ResetNotice | null {
  const last = sorting.getSnapshot().lastFiled;
  return last
    ? { text: `${last.words} ${sortedWords[last.how]}.`, id: last.id, kind: "task" }
    : null;
}
