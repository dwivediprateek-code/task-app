import { z } from "zod";
import { request } from "./request.ts";
import { pageAccountNow } from "./session.ts";

export const placeItem = z.object({ id: z.string(), name: z.string(), colour: z.string() });
export type PlaceItem = z.infer<typeof placeItem>;

export function listPlaces(signal?: AbortSignal) {
  return request("/api/places", z.array(placeItem), {
    account: pageAccountNow()?.id ?? null,
    ...(signal ? { signal } : {}),
  });
}
