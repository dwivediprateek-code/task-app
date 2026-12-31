/** AC-010.6 and AC-010.7: which query keys may be saved on the device, and for how long. */
export type KeptKind = "always" | "recent";

type KeptKey = {
  kind: KeptKind;
  /** Where the account ID sits in the key, or `"session"` when it is the answer's account. */
  account: number | "session";
  matches: (key: readonly unknown[]) => boolean;
};

export const isString = (value: unknown): value is string => typeof value === "string";

/** The one list of query keys that may be saved. Anything not here is never written. */
export const keptKeys: readonly KeptKey[] = [
  {
    kind: "always",
    account: "session",
    matches: (key) => key.length === 1 && key[0] === "session",
  },
  {
    kind: "always",
    account: 2,
    matches: (key) =>
      key[0] === "tasks" && key.length === 3 && isString(key[1]) && isString(key[2]),
  },
  {
    kind: "always",
    account: 1,
    matches: (key) =>
      ["places", "settings", "projects"].includes(String(key[0])) &&
      key.length === 2 &&
      isString(key[1]),
  },
  {
    kind: "always",
    account: 1,
    matches: (key) =>
      key[0] === "resets" && key.length === 3 && key[2] === "summary" && isString(key[1]),
  },
  {
    kind: "recent",
    account: 1,
    matches: (key) =>
      ["task", "project", "thought"].includes(String(key[0])) &&
      key.length === 3 &&
      isString(key[1]) &&
      isString(key[2]),
  },
];

export function keptKeyOf(key: readonly unknown[]): KeptKey | null {
  return keptKeys.find((entry) => entry.matches(key)) ?? null;
}

export const recentCopyLimit = 50;
export const copyAgeLimitMs = 30 * 24 * 60 * 60 * 1000;
