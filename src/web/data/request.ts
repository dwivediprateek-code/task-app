import { z } from "zod";
import { queryClient } from "./query-client.ts";

const errorAnswer = z.object({
  code: z.string(),
  fields: z.record(z.string(), z.string()).optional(),
});

export type Answer<T> =
  | { ok: true; data: T }
  | { ok: false; status: 0; code: "unreachable" }
  | { ok: false; status: number; code: string; fields?: Record<string, string> };

type Options = {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  /** The account this page was opened for (AC-001.12). Omitted while signing in. */
  account?: string | null;
  signal?: AbortSignal;
};

const giveUpAfterMs = 10_000;

/**
 * The only place the browser talks to the server. It gives up after 10 seconds and checks every
 * answer, so a screen only ever sees one of these typed results.
 */
export async function request<T>(
  path: string,
  schema: z.ZodType<T>,
  options?: Options,
): Promise<Answer<T>>;
export async function request(path: string, schema: null, options?: Options): Promise<Answer<null>>;
export async function request<T>(
  path: string,
  schema: z.ZodType<T> | null,
  { method = "GET", body, account, signal }: Options = {},
): Promise<Answer<T> | Answer<null>> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["content-type"] = "application/json";
  if (account) headers["taskapp-account"] = account;

  let response: Response;
  try {
    response = await fetch(path, {
      method,
      headers,
      credentials: "same-origin",
      signal: signal
        ? AbortSignal.any([signal, AbortSignal.timeout(giveUpAfterMs)])
        : AbortSignal.timeout(giveUpAfterMs),
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  } catch {
    return { ok: false, status: 0, code: "unreachable" };
  }

  if (!response.ok) {
    let code = "error";
    let fields: Record<string, string> | undefined;
    try {
      const parsed = errorAnswer.safeParse(await response.json());
      if (parsed.success) {
        code = parsed.data.code;
        fields = parsed.data.fields;
      }
    } catch {
      // An answer that isn't ours is still just a failure to the screen.
    }
    // AC-001.11 and AC-001.12: an ended session or another account changes what this page may show,
    // whichever request discovered it.
    if (
      (response.status === 401 && code === "signed_out") ||
      (response.status === 409 && code === "other_account")
    ) {
      void queryClient.invalidateQueries({ queryKey: ["session"] });
    }
    return {
      ok: false,
      status: response.status,
      code,
      ...(fields ? { fields } : {}),
    };
  }

  if (schema === null) return { ok: true, data: null };

  try {
    return { ok: true, data: schema.parse(await response.json()) };
  } catch {
    return { ok: false, status: response.status, code: "unexpected" };
  }
}
