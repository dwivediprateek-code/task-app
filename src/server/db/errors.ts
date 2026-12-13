/** PostgreSQL says a unique value was taken. The caller decides what that means. */
export function isUniqueViolation(error: unknown, constraint?: string): boolean {
  if (typeof error !== "object" || error === null) return false;
  const value = error as { code?: unknown; constraint?: unknown };
  if (value.code !== "23505") return false;
  return constraint === undefined || value.constraint === constraint;
}
