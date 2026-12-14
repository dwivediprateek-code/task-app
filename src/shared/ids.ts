/** IDs are UUIDv7, made on the device (ADR 0004). Anything else is treated as not found. */
const idShape = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isId(value: unknown): value is string {
  return typeof value === "string" && idShape.test(value);
}
