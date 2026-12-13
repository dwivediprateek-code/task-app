import { isId } from "../../../shared/ids.ts";

/** A task ID is a UUIDv7, made on the device (ADR 0004). */
export function isTaskId(value: unknown): value is string {
  return isId(value);
}
