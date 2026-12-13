import { countCharacters } from "./text.ts";

export const emailLimit = 254;
export const passwordMinimum = 10;
export const passwordMaximum = 128;

/** ADR 0008: surrounding spaces go, then Unicode NFKC. Settings shows this form. */
export function normalizedEmail(email: string): string {
  return email.trim().normalize("NFKC");
}

/** ADR 0008: ordinary Unicode lower case, so "ß" and "ss" stay different. */
export function emailKey(email: string): string {
  return normalizedEmail(email).toLowerCase();
}

/** Checked on the NFKC text, because the conversion can create an @ or a space. */
export function isWellFormedEmail(email: string): boolean {
  const text = normalizedEmail(email);
  if (countCharacters(text) > emailLimit) return false;
  if (/\s/u.test(text)) return false;
  const at = text.indexOf("@");
  return at > 0 && at === text.lastIndexOf("@") && at < text.length - 1;
}

/** ADR 0008: NFKC only, so a password works from any keyboard. Spaces count. */
export function normalizePassword(password: string): string {
  return password.normalize("NFKC");
}

export function passwordLength(password: string): number {
  return countCharacters(normalizePassword(password));
}

export function isAcceptablePassword(password: string): boolean {
  const size = passwordLength(password);
  return size >= passwordMinimum && size <= passwordMaximum;
}
