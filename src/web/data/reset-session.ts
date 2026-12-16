/**
 * AC-006.8: the reset this device is showing. Kept outside the screen so moving to a task and back,
 * or another route, still knows which reset ended. A page reload starts fresh, and a device that
 * never had it open sees the start screen.
 */
let seen: string | null = null;

export function noteResetSeen(id: string): void {
  seen = id;
}

export function resetSeenHere(): string | null {
  return seen;
}

/** The screen no longer shows it: opened later, the reset starts from its start screen. */
export function forgetSeenReset(): void {
  seen = null;
}

/**
 * AC-006.13: the steps this device has asked to leave. When a step changes and isn't here, another
 * device moved the reset on, and the screen says so.
 */
const leaving = new Set<string>();

export type StepPlace = number | "skipped";

export function noteLeaving(resetId: string, step: StepPlace): void {
  leaving.add(`${resetId}:${step}`);
}

export function forgetLeaving(resetId: string, step: StepPlace): void {
  leaving.delete(`${resetId}:${step}`);
}

export function askedToLeave(resetId: string, step: StepPlace): boolean {
  return leaving.has(`${resetId}:${step}`);
}

export function forgetAllLeaving(): void {
  leaving.clear();
}
