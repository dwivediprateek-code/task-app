import { beforeEach, describe, expect, test, vi } from "vitest";
import { deviceDay, forgetToday, setToday, subscribeToday, todayNow } from "./today.ts";

beforeEach(() => {
  forgetToday();
});

describe("today", () => {
  test("before the first answer, the device's own day stands in", () => {
    expect(todayNow()).toBe(deviceDay());
    expect(deviceDay(new Date("2026-12-14T23:00:00Z"))).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  test("the server's day wins, and listeners hear a real change once", () => {
    const listener = vi.fn();
    const stop = subscribeToday(listener);
    setToday("2026-12-15");
    expect(todayNow()).toBe("2026-12-15");
    setToday("2026-12-15");
    expect(listener).toHaveBeenCalledTimes(1);
    setToday("2026-12-16");
    expect(listener).toHaveBeenCalledTimes(2);
    stop();
    setToday("2026-12-17");
    expect(listener).toHaveBeenCalledTimes(2);
  });

  test("a day that isn't real is ignored", () => {
    setToday("2026-02-30");
    expect(todayNow()).toBe(deviceDay());
  });

  test("signing out forgets the server's day", () => {
    setToday("2026-12-15");
    forgetToday();
    expect(todayNow()).toBe(deviceDay());
  });
});
