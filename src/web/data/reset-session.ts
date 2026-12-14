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

export function forgetSeenReset(): void {
  seen = null;
}
