import { countCharacters } from "./text.ts";

export const withWhomLimit = 60;

export type WithWhomProblem = "missing" | "too_long";

/** R-005: a name is required when someone else has it, 1 to 60 characters after trimming. */
export function checkWithWhom(text: string): WithWhomProblem | null {
  const name = text.trim();
  if (name === "") return "missing";
  if (countCharacters(name) > withWhomLimit) return "too_long";
  return null;
}

export function withWhomName(text: string): string {
  return text.trim();
}
