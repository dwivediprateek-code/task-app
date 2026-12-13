import { describe, expect, test } from "vitest";
import { checkWithWhom, withWhomLimit, withWhomName } from "./with-whom.ts";

describe("checkWithWhom", () => {
  test("a name is required and trimmed", () => {
    expect(checkWithWhom("   ")).toBe("missing");
    expect(checkWithWhom(" Sam ")).toBeNull();
    expect(withWhomName(" Sam ")).toBe("Sam");
  });

  test("the limit counts characters, not bytes", () => {
    expect(checkWithWhom("n".repeat(withWhomLimit))).toBeNull();
    expect(checkWithWhom("n".repeat(withWhomLimit + 1))).toBe("too_long");
    expect(checkWithWhom("😀".repeat(withWhomLimit + 1))).toBe("too_long");
  });
});
