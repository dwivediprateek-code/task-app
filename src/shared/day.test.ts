import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { addDays, compareDays, firstOfLastDays, localDay } from "./day.ts";

describe("localDay", () => {
  test("the same moment is a different day on either side of the date line", () => {
    const moment = "2026-12-13T10:30:00.000Z";
    expect(localDay(moment, "UTC")).toBe("2026-12-13");
    expect(localDay(moment, "Pacific/Kiritimati")).toBe("2026-12-14");
    expect(localDay(moment, "Pacific/Pago_Pago")).toBe("2026-12-12");
  });

  test("midnight is the day that starts, not the one that ends", () => {
    expect(localDay("2026-12-13T00:00:00.000Z", "UTC")).toBe("2026-12-13");
    expect(localDay("2026-12-13T23:59:59.999Z", "UTC")).toBe("2026-12-13");
  });

  test("a clock change does not add or lose a day", () => {
    expect(localDay("2026-03-29T00:30:00.000Z", "Europe/London")).toBe("2026-03-29");
    expect(localDay("2026-10-25T00:30:00.000Z", "Europe/London")).toBe("2026-10-25");
  });
});

describe("addDays", () => {
  test("across months, years and a leap day", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2028-02-29", 1)).toBe("2028-03-01");
    expect(addDays("2026-01-01", -1)).toBe("2025-12-31");
  });

  test("property: adding then taking away the same days returns the day", () => {
    fc.assert(
      fc.property(fc.integer({ min: -20_000, max: 20_000 }), (days) => {
        expect(addDays(addDays("2026-12-13", days), -days)).toBe("2026-12-13");
      }),
    );
  });
});

describe("compareDays and firstOfLastDays", () => {
  test("days compare as days", () => {
    expect(compareDays("2026-12-13", "2026-12-14")).toBeLessThan(0);
    expect(compareDays("2026-12-13", "2026-12-13")).toBe(0);
    expect(compareDays("2026-12-14", "2026-12-13")).toBeGreaterThan(0);
  });

  test("90 days includes today and the 89 before it", () => {
    expect(firstOfLastDays("2026-12-13", 90)).toBe("2026-09-15");
    expect(firstOfLastDays("2026-01-01", 1)).toBe("2026-01-01");
    expect(() => firstOfLastDays("2026-01-01", 0)).toThrow(/at least 1/);
  });
});
