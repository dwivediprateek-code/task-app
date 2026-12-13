import { Temporal } from "temporal-polyfill";

/** A plain day, `YYYY-MM-DD`, in the account's time zone. The moment is ISO text, never a clock. */
export function localDay(moment: string, timeZone: string): string {
  return Temporal.Instant.from(moment).toZonedDateTimeISO(timeZone).toPlainDate().toString();
}

export function addDays(day: string, days: number): string {
  return Temporal.PlainDate.from(day).add({ days }).toString();
}

export function compareDays(a: string, b: string): number {
  return Temporal.PlainDate.compare(Temporal.PlainDate.from(a), Temporal.PlainDate.from(b));
}

/** The first day of the last `days` days, counting today. 90 days means today and the 89 before it. */
export function firstOfLastDays(today: string, days: number): string {
  if (days < 1) throw new Error("days must be at least 1");
  return addDays(today, 1 - days);
}
