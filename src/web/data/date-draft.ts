import { checkDates, type DateFields, isRealDay } from "../../shared/dates.ts";

/**
 * AC-005.2 and AC-005.7: the date fields' rules, with no screen in them. Both the card and the
 * task page use these, so a day is judged the same way in both places.
 */
export type DateDraft = {
  /** `""` is no date. */
  due: string;
  bringBack: string;
  /** A half-typed day, which a browser reports as an empty value with `badInput`. */
  dueBad: boolean;
  bringBackBad: boolean;
  lastChanged: "due" | "bringBack" | null;
  /** The day just removed because the due date moved before it, for the message. */
  droppedBringBack: string | null;
};

export function emptyDraft(): DateDraft {
  return {
    due: "",
    bringBack: "",
    dueBad: false,
    bringBackBad: false,
    lastChanged: null,
    droppedBringBack: null,
  };
}

export function setDue(draft: DateDraft, value: string, bad: boolean): DateDraft {
  return { ...draft, due: value, dueBad: bad, lastChanged: "due" };
}

export function setBringBack(draft: DateDraft, value: string, bad: boolean): DateDraft {
  return {
    ...draft,
    bringBack: value,
    bringBackBad: bad,
    lastChanged: "bringBack",
    droppedBringBack: null,
  };
}

/**
 * AC-005.7: a due date moved before a bring back day still ahead takes that day away, and the
 * screen says so before saving. Called when Due loses focus, when the card goes back to Me, and
 * first thing on saving — never on each key, because a browser reports wrong days while typing.
 */
export function settle(draft: DateDraft): DateDraft {
  if (draft.lastChanged !== "due") return draft;
  if (!isRealDay(draft.due) || !isRealDay(draft.bringBack)) return draft;
  if (draft.due >= draft.bringBack) return draft;
  return {
    ...draft,
    bringBack: "",
    bringBackBad: false,
    droppedBringBack: draft.bringBack,
  };
}

/** The same refusals as the server, plus `not_a_day` for a half-typed field. */
export function checkDraft(
  draft: DateDraft,
  { today, allowBringBack }: { today: string; allowBringBack: boolean },
): DateFields {
  const fields = checkDates({
    dueOn: draft.due === "" ? null : draft.due,
    bringBackOn: allowBringBack && draft.bringBack !== "" ? draft.bringBack : null,
    today,
  });
  if (draft.dueBad) fields.dueOn = "not_a_day";
  if (allowBringBack && draft.bringBackBad) fields.bringBackOn = "not_a_day";
  return fields;
}
