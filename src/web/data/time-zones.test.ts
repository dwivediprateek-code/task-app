import { describe, expect, it } from "vitest";
import { browserZoneName, sameZone, zoneChoices } from "./time-zones.ts";

describe("time zone names (AC-009.9)", () => {
  it("treats an older and a newer name for one zone as the same", () => {
    expect(sameZone("Asia/Calcutta", "Asia/Kolkata")).toBe(true);
    expect(sameZone("Europe/Kiev", "Europe/Kyiv")).toBe(true);
    expect(sameZone("Asia/Kolkata", "Asia/Dhaka")).toBe(false);
    expect(sameZone("America/New_York", "America/Bogota")).toBe(false);
    expect(sameZone("America/New_York", "Europe/London")).toBe(false);
    expect(sameZone("Europe/London", "Africa/Abidjan")).toBe(false);
    expect(sameZone("Not/AZone", "Asia/Kolkata")).toBe(false);
  });

  it("shows each zone once, under this browser's own name", () => {
    const choices = zoneChoices(["Asia/Calcutta", "Asia/Kolkata"]);
    const india = choices.filter((zone) => zone === "Asia/Calcutta" || zone === "Asia/Kolkata");
    expect(india).toEqual([browserZoneName("Asia/Kolkata")]);
  });

  it("keeps a name this browser doesn't know, so the select can still show it", () => {
    expect(browserZoneName("Not/AZone")).toBe("Not/AZone");
    expect(zoneChoices(["Not/AZone"])[0]).toBe("Not/AZone");
  });
});
