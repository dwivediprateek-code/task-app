import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { localDay } from "../../shared/day.ts";
import { resetDaySetting } from "../../shared/reset-weeks.ts";
import type { Config } from "../config.ts";
import type { Database } from "../db/open-database.ts";
import { changeTimeZone } from "../features/accounts/index.ts";
import { changeResetDay, resetSchedule } from "../features/resets/index.ts";
import { bringBackForAccount } from "../features/tasks/index.ts";
import { requiresSignIn } from "./signed-in.ts";
import { startsToday } from "./today.ts";

export type SettingsDeps = { database: Database; config: Config; now: () => Date };

const timeZoneBody = z.object({ timeZone: z.unknown() });
const resetDayBody = z.object({ day: z.number().int().min(1).max(7) });

function accountOf(request: FastifyRequest): string | null {
  return request.accountId;
}

export function registerSettingsRoutes(server: FastifyInstance, deps: SettingsDeps): void {
  const guard = requiresSignIn(deps);
  const today = startsToday(deps);

  // AC-009.9 and AC-009.10: read time zone, today in that zone, and reset day setting.
  server.get("/api/settings", { preHandler: [guard, today] }, async (request, reply) => {
    const accountId = accountOf(request);
    if (!accountId) return reply.code(401).send({ code: "signed_out" });
    const schedule = await deps.database.withAccount(accountId, resetSchedule);
    return {
      timeZone: request.timeZone,
      today: request.today,
      resetDay: resetDaySetting(request.today, schedule),
    };
  });

  // AC-009.9: save the chosen time zone, run bring-back with the new today, and return it.
  server.put("/api/settings/time-zone", { preHandler: guard }, async (request, reply) => {
    const accountId = accountOf(request);
    if (!accountId) return reply.code(401).send({ code: "signed_out" });
    const body = timeZoneBody.safeParse(request.body);
    if (!body.success) return reply.code(400).send({ code: "unknown_time_zone" });

    const moment = deps.now();
    const outcome = await changeTimeZone(
      deps.database.accounts,
      accountId,
      body.data.timeZone,
      moment,
    );
    if (!outcome.ok) return reply.code(400).send({ code: outcome.code });

    const newToday = localDay(moment.toISOString(), outcome.timeZone);
    await bringBackForAccount(deps.database.withAccount, accountId, {
      today: newToday,
      now: moment,
    });
    reply.header("taskapp-today", newToday);
    const schedule = await deps.database.withAccount(accountId, resetSchedule);
    return {
      timeZone: outcome.timeZone,
      today: newToday,
      resetDay: resetDaySetting(newToday, schedule),
    };
  });

  // AC-009.10: schedule, replace or cancel a reset day change starting after today.
  server.put("/api/settings/reset-day", { preHandler: [guard, today] }, async (request, reply) => {
    const accountId = accountOf(request);
    if (!accountId) return reply.code(401).send({ code: "signed_out" });
    const body = resetDayBody.safeParse(request.body);
    if (!body.success) return reply.code(400).send({ code: "invalid_reset_day" });

    const schedule = await deps.database.withAccount(accountId, (product) =>
      changeResetDay(product, accountId, request.today, body.data.day, deps.now()),
    );
    return {
      timeZone: request.timeZone,
      today: request.today,
      resetDay: resetDaySetting(request.today, schedule),
    };
  });
}
