import { z } from "zod";
import { request } from "./request.ts";
import { pageAccountNow } from "./session.ts";
import { listItem } from "./tasks.ts";

/** AC-006.1 to AC-006.14: the weekly reset's requests. Every answer but the summary is the view. */

function accountHeader(): string | null {
  return pageAccountNow()?.id ?? null;
}

export const stepResult = z.enum(["to_do", "clear", "nothing", "skipped"]);
export type StepResult = z.infer<typeof stepResult>;

/** A week task, as step 2 shows it. `day` is where it sits in its group. */
export const weekTask = z.object({
  id: z.string(),
  words: z.string(),
  state: z.enum(["ready", "with_others", "later", "done"]),
  withWhom: z.string().nullable(),
  projectName: z.string().nullable(),
  dueOn: z.string().nullable(),
  bringBackOn: z.string().nullable(),
  doneOn: z.string().nullable(),
  day: z.string(),
});
export type WeekTask = z.infer<typeof weekTask>;

export const twoWeeks = z.object({
  overdue: z.array(weekTask),
  ahead: z.array(weekTask),
  done: z.array(weekTask),
});
export type TwoWeeks = z.infer<typeof twoWeeks>;

export const stuckProject = z.object({ id: z.string(), name: z.string(), doneWhen: z.string() });
export type StuckProject = z.infer<typeof stuckProject>;

/** A list row plus whether its project is stuck now, which AC-006.11 asks about. */
export const resetItem = listItem.extend({ projectStuck: z.boolean() });
export type ResetItem = z.infer<typeof resetItem>;

export const resetView = z.object({
  week: z.object({
    startsOn: z.string(),
    nextStartsOn: z.string(),
    counted: z.boolean(),
  }),
  reset: z
    .object({
      id: z.string(),
      results: z.array(stepResult),
      at: z.union([
        z.literal(1),
        z.literal(2),
        z.literal(3),
        z.literal(4),
        z.literal(5),
        z.literal("skipped"),
      ]),
      left: z.number(),
      weeks: twoWeeks.nullable(),
      projects: z.array(stuckProject).nullable(),
      items: z.array(resetItem).nullable(),
    })
    .nullable(),
  ended: z
    .object({
      id: z.string(),
      weekStartsOn: z.string().nullable(),
      alreadyCounted: z.boolean(),
    })
    .nullable(),
  now: z.object({ looseEnds: z.number(), stuck: z.number() }),
});
export type ResetView = z.infer<typeof resetView>;

export const resetSummary = z.object({
  line: z.enum(["due", "carry_on"]).nullable(),
  finished: z.object({ weeks: z.number(), of: z.number() }).nullable(),
});
export type ResetSummary = z.infer<typeof resetSummary>;

export const clearAnswer = z.object({ view: resetView, movedOn: z.boolean() });
export type ClearAnswer = z.infer<typeof clearAnswer>;

export function getResetView(signal?: AbortSignal) {
  return request("/api/resets", resetView, {
    account: accountHeader(),
    ...(signal ? { signal } : {}),
  });
}

export function getResetSummary(signal?: AbortSignal) {
  return request("/api/resets/summary", resetSummary, {
    account: accountHeader(),
    ...(signal ? { signal } : {}),
  });
}

/** AC-006.1: the ID is made here, so trying again can't start a second reset. */
export function startReset(id: string) {
  return request("/api/resets", resetView, {
    method: "POST",
    body: { id },
    account: accountHeader(),
  });
}

export function clearResetStep(id: string, step: number, result: "clear" | "skipped") {
  return request(`/api/resets/${encodeURIComponent(id)}/steps/${step}`, clearAnswer, {
    method: "POST",
    body: { result },
    account: accountHeader(),
  });
}

export function answerResetItem(id: string, step: 4 | 5, itemId: string) {
  return request(`/api/resets/${encodeURIComponent(id)}/answers`, resetView, {
    method: "POST",
    body: { step, itemId },
    account: accountHeader(),
  });
}

export function redoReset(id: string) {
  return request(`/api/resets/${encodeURIComponent(id)}/redo`, resetView, {
    method: "POST",
    account: accountHeader(),
  });
}

export function endReset(id: string) {
  return request(`/api/resets/${encodeURIComponent(id)}/end`, resetView, {
    method: "POST",
    account: accountHeader(),
  });
}

/** AC-006.9: hides the line until the next reset day, on every device. */
export function dismissResetReminder() {
  return request("/api/resets/dismiss", resetSummary, {
    method: "POST",
    account: accountHeader(),
  });
}
