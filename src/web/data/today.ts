import { useSyncExternalStore } from "react";
import { isRealDay } from "../../shared/dates.ts";

/**
 * AC-005.11: the server's day, kept so every screen works from the account's time zone rather
 * than the device's. Until the first answer arrives, the device's own day stands in.
 */
let serverToday: string | null = null;
const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of listeners) listener();
}

/** The device's own day, only before the server has said. A phone set elsewhere corrects itself. */
export function deviceDay(now: Date = new Date()): string {
  const year = String(now.getFullYear()).padStart(4, "0");
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const date = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${date}`;
}

/** Called with the answer header on every request, so the day follows the account. */
export function setToday(day: string): void {
  if (!isRealDay(day) || serverToday === day) return;
  serverToday = day;
  notify();
}

/** Signing out forgets it, so the next account never sees the last one's day. */
export function forgetToday(): void {
  if (serverToday === null) return;
  serverToday = null;
  notify();
}

export function todayNow(): string {
  return serverToday ?? deviceDay();
}

export function subscribeToday(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The day a screen shows, which moves by itself when a list's answer brings a new one. */
export function useToday(): string {
  return useSyncExternalStore(subscribeToday, todayNow, todayNow);
}

/** The device's own time zone, kept with a saved account until the server says (AC-010.6). */
export function deviceTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone ?? "UTC";
  } catch {
    return "UTC";
  }
}
