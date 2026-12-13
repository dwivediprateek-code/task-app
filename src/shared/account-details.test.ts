import { describe, expect, test } from "vitest";
import {
  emailKey,
  emailLimit,
  isAcceptablePassword,
  isWellFormedEmail,
  normalizedEmail,
  passwordLength,
  passwordMaximum,
  passwordMinimum,
} from "./account-details.ts";

describe("AC-001.1 email is matched by its NFKC form in ordinary lower case", () => {
  test("surrounding spaces go and capitals don't matter", () => {
    expect(normalizedEmail("  Ada@Example.com \t")).toBe("Ada@Example.com");
    expect(emailKey("  Ada@Example.com ")).toBe("ada@example.com");
  });

  test("a full-width address from a Japanese keyboard is the same address", () => {
    expect(emailKey("ＡＤＡ＠ＥＸＡＭＰＬＥ．ＣＯＭ")).toBe("ada@example.com");
  });

  test("ß and ss stay different, which case folding would not keep", () => {
    expect(emailKey("stra\u00dfe@example.com")).not.toBe(emailKey("strasse@example.com"));
  });

  test.each([
    "name@example.com",
    "a@b",
    "first.last+tag@sub.example.co.uk",
    "  name@example.com  ",
    "ＡＤＡ＠ＥＸＡＭＰＬＥ．ＣＯＭ",
  ])("%s is well formed", (email) => {
    expect(isWellFormedEmail(email)).toBe(true);
  });

  test.each([
    "",
    "   ",
    "name.example.com",
    "name@@example.com",
    "@example.com",
    "name@",
    "name @example.com",
    "name@exa mple.com",
  ])("%j is not well formed", (email) => {
    expect(isWellFormedEmail(email)).toBe(false);
  });

  test("a space of any kind around the address is only around it, so it goes", () => {
    expect(isWellFormedEmail("name@example.com\u00a0")).toBe(true);
  });

  test("254 characters fit and 255 do not", () => {
    const fits = `${"a".repeat(emailLimit - "@example.com".length)}@example.com`;
    expect(fits).toHaveLength(emailLimit);
    expect(isWellFormedEmail(fits)).toBe(true);
    expect(isWellFormedEmail(`a${fits}`)).toBe(false);
  });
});

describe("AC-001.1 a password works from any keyboard and counts its characters", () => {
  test("NFKC changes what is stored, not what was meant", () => {
    expect(passwordLength("ｐａｓｓｗｏｒｄ１２")).toBe(10);
    expect(passwordLength("password12")).toBe(10);
  });

  test("spaces count and are not trimmed", () => {
    expect(passwordLength("          ")).toBe(10);
    expect(isAcceptablePassword("          ")).toBe(true);
  });

  test("the limits are 10 to 128 characters", () => {
    expect(isAcceptablePassword("a".repeat(passwordMinimum - 1))).toBe(false);
    expect(isAcceptablePassword("a".repeat(passwordMinimum))).toBe(true);
    expect(isAcceptablePassword("a".repeat(passwordMaximum))).toBe(true);
    expect(isAcceptablePassword("a".repeat(passwordMaximum + 1))).toBe(false);
  });

  test("code points count after NFKC, which joins an accented letter back into one", () => {
    expect(passwordLength("e\u0301".repeat(10))).toBe(10);
    expect(passwordLength("e\u0301")).toBe(1);
    expect(passwordLength("👨‍👩‍👧‍👦")).toBe(7);
  });
});
