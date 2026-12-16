/**
 * AC-009.9: browsers can name one zone differently, such as Asia/Calcutta in Chrome and
 * Asia/Kolkata in Safari. Comparing and listing zones by this browser's own name keeps one zone
 * from looking like two.
 */
export function browserZoneName(zone: string): string {
  try {
    return new Intl.DateTimeFormat("en", { timeZone: zone }).resolvedOptions().timeZone;
  } catch {
    return zone;
  }
}

function offsetsOf(zone: string): string | null {
  try {
    const format = new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "longOffset" });
    const offsets: string[] = [];
    // The 1st and 15th of every month, 2024 to 2031, catch each change to and from summer time.
    for (let year = 2024; year <= 2031; year += 1) {
      for (let month = 0; month < 12; month += 1) {
        for (const day of [1, 15]) {
          const parts = format.formatToParts(new Date(Date.UTC(year, month, day, 12)));
          offsets.push(parts.find((part) => part.type === "timeZoneName")?.value ?? "");
        }
      }
    }
    return offsets.join(",");
  } catch {
    return null;
  }
}

/**
 * Two names are one zone when this browser says so, or when their clocks agree on every sample
 * day. Safari keeps Asia/Calcutta and Asia/Kolkata apart, so the clock is the only sure test.
 * Zones that always show the same time count as one, which is what "today" depends on.
 */
export function sameZone(a: string, b: string): boolean {
  if (browserZoneName(a) === browserZoneName(b)) return true;
  const first = offsetsOf(a);
  return first !== null && first === offsetsOf(b);
}

/**
 * Every zone this browser knows, once each under its own name, plus any of `extras` it lists
 * under no name of its own. Some browsers list an older and a newer name for one zone.
 */
export function zoneChoices(extras: readonly (string | null | undefined)[]): string[] {
  const list = [...new Set(Intl.supportedValuesOf("timeZone").map(browserZoneName))];
  const missing = extras
    .filter((zone): zone is string => typeof zone === "string" && zone.length > 0)
    .map(browserZoneName)
    .filter((zone) => !list.includes(zone));
  return missing.length > 0 ? [...new Set(missing), ...list] : list;
}
