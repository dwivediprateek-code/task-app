import { z } from "zod";
import { connection } from "./connection.ts";
import { queryClient } from "./query-client.ts";
import { noteServerVersion } from "./server-version.ts";
import { setToday } from "./today.ts";

const errorAnswer = z.object({
  code: z.string(),
  fields: z.record(z.string(), z.string()).optional(),
  /** AC-004.8 and AC-004.10: a question always counts what is really there. */
  counts: z.object({ tasks: z.number(), done: z.number() }).optional(),
  /** AC-007.3: how many minutes a pause has left. */
  minutes: z.number().optional(),
});

export type Answer<T> =
  | { ok: true; data: T }
  | { ok: false; status: 0; code: "unreachable" }
  | {
      ok: false;
      status: number;
      code: string;
      fields?: Record<string, string>;
      counts?: { tasks: number; done: number };
      minutes?: number;
    };

/**
 * AC-006.13: no answer, a broken one, or a gateway giving up can each hide a change that was saved.
 * Any other failure is the server refusing, so nothing changed.
 */
export function mayHaveSaved(answer: { ok: boolean; status?: number }): boolean {
  const status = answer.status ?? 0;
  return !answer.ok && (status < 300 || (status >= 502 && status <= 504));
}

type Options = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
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
    // AC-010.6: a caller canceling is not a connection problem; a missing answer or timeout is.
    if (!signal?.aborted) connection.reportUnreachable();
    return { ok: false, status: 0, code: "unreachable" };
  }

  // AC-010.6: the version header proves the answer came from this app, not a Wi-Fi sign-in page.
  const version = response.headers.get("taskapp-version");
  if (!version || (response.status >= 500 && response.status <= 599)) {
    connection.reportAnswer(response.status, version);
    return { ok: false, status: 0, code: "unreachable" };
  }
  connection.reportAnswer(response.status, version);
  // AC-010.10: a newer answer tells this page to check for a new whole version.
  noteServerVersion(version);

  // AC-005.11: every answer says the account's day, so a phone set elsewhere still agrees.
  const today = response.headers.get("taskapp-today");
  if (today) setToday(today);

  if (!response.ok) {
    let code = "error";
    let fields: Record<string, string> | undefined;
    let counts: { tasks: number; done: number } | undefined;
    let minutes: number | undefined;
    try {
      const parsed = errorAnswer.safeParse(await response.json());
      if (parsed.success) {
        code = parsed.data.code;
        fields = parsed.data.fields;
        counts = parsed.data.counts;
        minutes = parsed.data.minutes;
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
      ...(counts ? { counts } : {}),
      ...(minutes !== undefined ? { minutes } : {}),
    };
  }

  if (schema === null) return { ok: true, data: null };

  try {
    return { ok: true, data: schema.parse(await response.json()) };
  } catch {
    return { ok: false, status: response.status, code: "unexpected" };
  }
}
