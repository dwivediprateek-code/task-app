/**
 * N-003 and AC-001.10: changes are accepted only from this copy's own addresses.
 * The app shares the computer name with the owner's other apps, so the browser's own
 * "same site" rule is not enough. Matched exactly, port included.
 */
export function isOwnAddress(
  ownOrigins: readonly string[],
  method: string,
  origin: string | undefined,
): boolean {
  // Reading a page has no `Origin`, and a GET changes nothing.
  if (method === "GET" || method === "HEAD") return true;
  return origin !== undefined && ownOrigins.includes(origin);
}
