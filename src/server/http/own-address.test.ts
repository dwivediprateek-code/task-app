import { describe, expect, test } from "vitest";
import { isOwnAddress } from "./own-address.ts";

const own = ["https://prateek-ubuntu.tailbfa444.ts.net:10443", "http://127.0.0.1:4310"];

describe("AC-001.10 changes come only from this copy's own addresses", () => {
  test.each(["GET", "HEAD"])("%s needs no address, because it changes nothing", (method) => {
    expect(isOwnAddress(own, method, undefined)).toBe(true);
  });

  test.each(["POST", "PUT", "PATCH", "DELETE"])("%s must name an address", (method) => {
    expect(isOwnAddress(own, method, undefined)).toBe(false);
    expect(isOwnAddress(own, method, "")).toBe(false);
  });

  test("each own address is accepted, matched exactly", () => {
    for (const address of own) {
      expect(isOwnAddress(own, "POST", address)).toBe(true);
    }
  });

  test.each([
    "https://prateek-ubuntu.tailbfa444.ts.net:10444",
    "http://prateek-ubuntu.tailbfa444.ts.net:10443",
    "https://prateek-ubuntu.tailbfa444.ts.net",
    "https://other-app.tailbfa444.ts.net:10443",
    "http://127.0.0.1:4311",
    "http://localhost:4310",
    "https://127.0.0.1:4310",
    "http://127.0.0.1:4310/",
    "https://prateek-ubuntu.tailbfa444.ts.net:10443/unsorted",
  ])("%s is another app's address, another name, or not exact", (address) => {
    expect(isOwnAddress(own, "POST", address)).toBe(false);
  });
});
