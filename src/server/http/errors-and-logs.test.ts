import { expect, test } from "vitest";
import { safeError } from "./errors-and-logs.ts";

test("a database error keeps only what can't hold a person's data", () => {
  const error = Object.assign(new Error("duplicate key"), {
    name: "error",
    code: "23505",
    constraint: "accounts_email_key",
    detail: "Key (email_key)=(secret@example.com) already exists.",
  });
  expect(safeError(error)).toEqual({
    name: "error",
    code: "23505",
    constraint: "accounts_email_key",
  });
  expect(JSON.stringify(safeError(error))).not.toContain("secret@example.com");
});

test("something that isn't an error is still safe to log", () => {
  expect(safeError("a plain string with an email@example.com")).toEqual({ name: "Error" });
  expect(safeError(undefined)).toEqual({ name: "Error" });
});
