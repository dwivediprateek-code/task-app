import type { FastifyReply, FastifyRequest } from "fastify";
import { localDay } from "../../shared/day.ts";
import type { Database } from "../db/open-database.ts";
import { accountTimeZone } from "../features/accounts/index.ts";
import { bringBackForAccount } from "../features/tasks/bring-back.ts";

declare module "fastify" {
  interface FastifyRequest {
    /** Set by `startsToday`: the day in the account's time zone, never the device's. */
    today: string;
    /** The account's time zone, for the handlers that still need it. */
    timeZone: string;
    /** The moment `today` was worked out from, so a day and its moment can't disagree. */
    moment: Date;
  }
}

/**
 * AC-005.11: only the server knows which day it is, because a phone can be set elsewhere. It also
 * brings a Later task back (AC-005.4) and says the day in an answer header the browser keeps.
 */
export function startsToday({ database, now }: { database: Database; now: () => Date }) {
  return async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    const accountId = request.accountId;
    if (!accountId) return;
    const moment = now();
    const timeZone = await accountTimeZone(database.accounts, accountId);
    const today = localDay(moment.toISOString(), timeZone);
    request.today = today;
    request.timeZone = timeZone;
    request.moment = moment;
    await bringBackForAccount(database.withAccount, accountId, { today, now: moment });
    reply.header("taskapp-today", today);
  };
}
