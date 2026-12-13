/**
 * R-009: the account's time zone is a name the server knows, never a number of hours.
 * Node accepts "+05:30" and older names such as "Asia/Calcutta", so only the sign needs checking.
 */
export function acceptedTimeZone(timeZone: unknown): string {
  if (typeof timeZone !== "string" || timeZone.startsWith("+") || timeZone.startsWith("-")) {
    return "UTC";
  }
  try {
    new Intl.DateTimeFormat("en", { timeZone });
    return timeZone;
  } catch {
    return "UTC";
  }
}
