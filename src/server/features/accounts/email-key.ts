import { normalizedEmail } from "../../../shared/account-details.ts";

/**
 * ADR 0008: remove surrounding spaces, NFKC, then ordinary Unicode lower case, so "ß" and
 * "ss" stay different. This is the only place the matching key is worked out, and only the server sees it.
 */
export function emailKey(email: string): string {
  return normalizedEmail(email).toLowerCase();
}
