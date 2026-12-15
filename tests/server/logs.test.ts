import { Writable } from "node:stream";
import { sql } from "kysely";
import { uuidv7 } from "uuidv7";
import { afterAll, beforeAll, expect, test } from "vitest";
import { type Database, openDatabase } from "../../src/server/db/open-database.ts";
import { makePasswordLink } from "../../src/server/features/accounts/index.ts";
import { buildServer } from "../../src/server/http/build-server.ts";
import { createTestDatabase, type TestDatabase } from "../test-database.ts";

const origin = "https://taskapp.test";
const privateEmail = "secret.person@example.com";
const privatePassword = "hunter2-is-not-real";
const privateWords = "buy a surprise present";
const privateNote = "a note that nobody may write to the log";
const privateWithWhom = "a person nobody may write to the log";
const privatePlace = "secretplace";
const privateCookie = "a-cookie-value-nobody-may-see";
const privateProject = "a project name nobody may write to the log";
const privateDoneWhen = "a done-when nobody may write to the log";
const privateDue = "2027-01-20";
const privateBringBack = "2026-12-20";
const privateNewPassword = "new-password-nobody-may-see";
const privateResetPassword = "reset-password-nobody-may-see";
const privateNewPlace = "SecretStudioPlace";
const privateRenamedPlace = "SecretRenamedPlace";
const privateTimeZone = "Pacific/Chatham";
let privateSecret = "";

let real: TestDatabase;
let database: Database;

beforeAll(async () => {
  real = await createTestDatabase();
  database = openDatabase(real.config);
});
afterAll(async () => {
  await database.close();
  await real.drop();
});

class Collector extends Writable {
  lines: string[] = [];
  override _write(chunk: Buffer, _encoding: BufferEncoding, done: (error?: Error | null) => void) {
    this.lines.push(chunk.toString());
    done();
  }
}

function expectNothingPrivate(log: string, extras: string[] = []): void {
  for (const secret of [
    privateEmail,
    privatePassword,
    privateWords,
    privateNote,
    privatePlace,
    privateWithWhom,
    privateCookie,
    privateProject,
    privateDoneWhen,
    privateDue,
    privateBringBack,
    ...extras,
  ]) {
    expect(log).not.toContain(secret);
  }
}

test("logs hold no words, emails, passwords or cookies, and never a database detail", async () => {
  const log = new Collector();
  const server = await buildServer({
    database,
    config: { ...real.config, APP_ORIGINS: [origin] },
    now: () => new Date("2026-12-13T09:00:00Z"),
    passwordCost: 4,
    log: true,
    logStream: log,
  });

  // A database failure whose detail would usually name the project that was taken.
  server.post("/api/projects/explode", async () => {
    throw Object.assign(new Error(`duplicate key: ${privateProject}`), {
      name: "error",
      code: "23505",
      constraint: "projects_pkey",
      detail: `Key (name)=(${privateProject}) already exists. ${privateDoneWhen}`,
    });
  });

  // A failure whose detail would usually name the days that clashed.
  server.post("/api/tasks/explode-dates", async () => {
    throw Object.assign(new Error(`duplicate day: ${privateDue} and ${privateBringBack}`), {
      name: "error",
      code: "23514",
      constraint: "due_on_fits",
      detail: `Key (due_on, bring_back_on)=(${privateDue}, ${privateBringBack}) failed.`,
    });
  });

  // A database failure whose detail would usually name the email that was taken.
  server.post("/api/explode", async () => {
    throw Object.assign(new Error(`duplicate key: ${privateEmail}`), {
      name: "error",
      code: "23505",
      constraint: "accounts_email_key",
      detail: `Key (email_key)=(${privateEmail}) already exists.`,
    });
  });

  // A reset failure whose detail would usually name the words that clashed.
  server.post("/api/resets/explode", async () => {
    throw Object.assign(new Error(`bad reset: ${privateWords}`), {
      name: "error",
      code: "23514",
      constraint: "reset_has_five_results",
      detail: `Key (results)=(${privateWords}, ${privateNote}) failed.`,
    });
  });

  const signUp = (email: string, password: string) =>
    server.inject({
      method: "POST",
      url: "/api/accounts",
      headers: { origin },
      payload: { email, password, timeZone: "UTC" },
    });

  const created = await signUp(privateEmail, privatePassword);
  expect(created.statusCode).toBe(201);
  const cookie = created.cookies[0]?.value ?? privateCookie;
  const accountId = created.json().account.id as string;

  const caught = await server.inject({
    method: "POST",
    url: "/api/tasks",
    headers: {
      origin,
      cookie: `__Host-taskapp-preview=${cookie}`,
      "taskapp-account": accountId,
    },
    payload: { id: uuidv7(), words: privateWords, note: privateNote },
  });
  expect(caught.statusCode).toBe(201);
  const taskId = caught.json().id as string;

  // A change of state logs the route and record, never the words, note or place name.
  const place = await real
    .as("owner")
    .selectFrom("places")
    .select("id")
    .where("account_id", "=", accountId)
    .orderBy("position")
    .executeTakeFirstOrThrow();
  await real
    .as("owner")
    .updateTable("places")
    .set({ name: privatePlace })
    .where("id", "=", place.id)
    .execute();
  const sorted = await server.inject({
    method: "POST",
    url: `/api/tasks/${taskId}/sort`,
    headers: {
      origin,
      cookie: `__Host-taskapp-preview=${cookie}`,
      "taskapp-account": accountId,
    },
    payload: {
      changeId: uuidv7(),
      words: privateWords,
      placeId: place.id,
      dueOn: privateDue,
      bringBackOn: privateBringBack,
    },
  });
  expect(sorted.statusCode).toBe(200);

  // A hand-over logs the route and record, never the name.
  const handedId = uuidv7();
  await server.inject({
    method: "POST",
    url: "/api/tasks",
    headers: {
      origin,
      cookie: `__Host-taskapp-preview=${cookie}`,
      "taskapp-account": accountId,
    },
    payload: { id: handedId, words: privateWords, note: "" },
  });
  const handed = await server.inject({
    method: "POST",
    url: `/api/tasks/${handedId}/sort`,
    headers: {
      origin,
      cookie: `__Host-taskapp-preview=${cookie}`,
      "taskapp-account": accountId,
    },
    payload: { changeId: uuidv7(), words: privateWords, withWhom: privateWithWhom },
  });
  expect(handed.statusCode).toBe(200);

  // An edit logs the route and record, never the words, note or place.
  const edited = await server.inject({
    method: "PATCH",
    url: `/api/tasks/${handedId}`,
    headers: {
      origin,
      cookie: `__Host-taskapp-preview=${cookie}`,
      "taskapp-account": accountId,
    },
    payload: {
      changeId: uuidv7(),
      words: privateWords,
      note: privateNote,
      dueOn: privateDue,
    },
  });
  expect(edited.statusCode).toBe(200);

  // Every project route logs its route and record, never the name or "Done when".
  const projectHeaders = {
    origin,
    cookie: `__Host-taskapp-preview=${cookie}`,
    "taskapp-account": accountId,
  };
  const projectId = uuidv7();
  const madeProject = await server.inject({
    method: "POST",
    url: "/api/projects",
    headers: projectHeaders,
    payload: {
      id: projectId,
      changeId: uuidv7(),
      name: privateProject,
      doneWhen: privateDoneWhen,
    },
  });
  expect(madeProject.statusCode).toBe(201);
  const editedProject = await server.inject({
    method: "PATCH",
    url: `/api/projects/${projectId}`,
    headers: projectHeaders,
    payload: { changeId: uuidv7(), name: privateProject, doneWhen: privateDoneWhen },
  });
  expect(editedProject.statusCode).toBe(200);
  const listedProjects = await server.inject({
    method: "GET",
    url: "/api/projects",
    headers: projectHeaders,
  });
  expect(listedProjects.statusCode).toBe(200);
  const readProject = await server.inject({
    method: "GET",
    url: `/api/projects/${projectId}`,
    headers: projectHeaders,
  });
  expect(readProject.statusCode).toBe(200);
  const step = await server.inject({
    method: "POST",
    url: `/api/projects/${projectId}/steps`,
    headers: projectHeaders,
    payload: { id: uuidv7(), changeId: uuidv7(), words: privateWords, placeId: place.id },
  });
  expect(step.statusCode).toBe(201);
  const movedProject = await server.inject({
    method: "POST",
    url: `/api/projects/${projectId}/move`,
    headers: projectHeaders,
    payload: { changeId: uuidv7(), from: "active", to: "trashed", tasks: "delete" },
  });
  expect(movedProject.statusCode).toBe(200);
  const restoredProject = await server.inject({
    method: "POST",
    url: `/api/projects/${projectId}/restore`,
    headers: projectHeaders,
    payload: { changeId: uuidv7() },
  });
  expect(restoredProject.statusCode).toBe(200);

  const projectFailure = await server.inject({
    method: "POST",
    url: "/api/projects/explode",
    headers: { origin },
  });
  expect(projectFailure.statusCode).toBe(500);
  expect(projectFailure.json()).toEqual({ code: "server_error" });

  const used = await signUp(privateEmail.toUpperCase(), privatePassword);
  expect(used.statusCode).toBe(409);

  const wrong = await server.inject({
    method: "POST",
    url: "/api/session",
    headers: { origin, cookie: `__Host-taskapp-preview=${cookie}` },
    payload: { email: privateEmail, password: "not the password" },
  });
  expect(wrong.statusCode).toBe(401);

  // A wrong body: the body parser names the field, never the values.
  const wrongBody = await server.inject({
    method: "POST",
    url: "/api/accounts",
    headers: { origin },
    payload: { email: privateEmail },
  });
  expect(wrongBody.statusCode).toBe(422);

  const comingBack = await server.inject({
    method: "GET",
    url: "/api/tasks?state=coming_back",
    headers: projectHeaders,
  });
  expect(comingBack.statusCode).toBe(200);

  const dateFailure = await server.inject({
    method: "POST",
    url: "/api/tasks/explode-dates",
    headers: projectHeaders,
  });
  expect(dateFailure.statusCode).toBe(500);

  const failure = await server.inject({
    method: "POST",
    url: "/api/explode",
    headers: { origin },
  });
  expect(failure.statusCode).toBe(500);
  expect(failure.json()).toEqual({ code: "server_error" });

  // Every reset route logs its route, never the words or notes the reset showed.
  const started = await server.inject({
    method: "POST",
    url: "/api/resets",
    headers: projectHeaders,
    payload: { id: uuidv7() },
  });
  expect([200, 201]).toContain(started.statusCode);
  const resetId = (started.json().reset?.id ?? started.json().ended?.id) as string;
  const resetStep = (step: number, result: "clear" | "skipped") =>
    server.inject({
      method: "POST",
      url: `/api/resets/${resetId}/steps/${step}`,
      headers: projectHeaders,
      payload: { result },
    });
  for (const step of [1, 2, 3, 4, 5]) {
    expect([200, 409]).toContain((await resetStep(step, "skipped")).statusCode);
  }

  const redone = await server.inject({
    method: "POST",
    url: `/api/resets/${resetId}/redo`,
    headers: projectHeaders,
  });
  expect([200, 409]).toContain(redone.statusCode);
  const ended = await server.inject({
    method: "POST",
    url: `/api/resets/${resetId}/end`,
    headers: projectHeaders,
  });
  expect(ended.statusCode).toBe(409);
  const answered = await server.inject({
    method: "POST",
    url: `/api/resets/${resetId}/answers`,
    headers: projectHeaders,
    payload: { step: 4, itemId: uuidv7() },
  });
  expect(answered.statusCode).toBe(404);
  const summary = await server.inject({
    method: "GET",
    url: "/api/resets/summary",
    headers: projectHeaders,
  });
  expect(summary.statusCode).toBe(200);
  const dismissed = await server.inject({
    method: "POST",
    url: "/api/resets/dismiss",
    headers: projectHeaders,
  });
  expect(dismissed.statusCode).toBe(200);
  const resetFailure = await server.inject({
    method: "POST",
    url: "/api/resets/explode",
    headers: { origin },
  });
  expect(resetFailure.statusCode).toBe(500);
  expect(resetFailure.json()).toEqual({ code: "server_error" });
  const resetView = await server.inject({
    method: "GET",
    url: "/api/resets",
    headers: projectHeaders,
  });
  expect(resetView.statusCode).toBe(200);

  // Account safety routes log their route, never a password, link secret or email.
  const changed = await server.inject({
    method: "POST",
    url: "/api/password",
    headers: projectHeaders,
    payload: { currentPassword: privatePassword, newPassword: privateNewPassword },
  });
  expect(changed.statusCode).toBe(204);

  const link = await makePasswordLink(real.as("owner"), {
    email: privateEmail,
    now: new Date("2026-12-13T09:00:00Z"),
  });
  expect(link.ok).toBe(true);
  if (!link.ok) throw new Error("no reset link");
  privateSecret = link.secret;

  const checked = await server.inject({
    method: "POST",
    url: "/api/password-links/check",
    headers: { origin },
    payload: { secret: privateSecret },
  });
  expect(checked.statusCode).toBe(200);

  const usedLink = await server.inject({
    method: "POST",
    url: "/api/password-links/use",
    headers: { origin, cookie: `__Host-taskapp-preview=${cookie}` },
    payload: { secret: privateSecret, newPassword: privateResetPassword },
  });
  expect(usedLink.statusCode).toBe(200);
  const resetCookie =
    usedLink.cookies.find(({ name }) => name === "__Host-taskapp-preview")?.value ?? privateCookie;
  const resetHeaders = {
    origin,
    cookie: `__Host-taskapp-preview=${resetCookie}`,
    "taskapp-account": accountId,
  };

  // Places and settings routes log their route, never place names or time zones.
  const newPlaceId = uuidv7();
  const addedPlace = await server.inject({
    method: "POST",
    url: "/api/places",
    headers: resetHeaders,
    payload: { id: newPlaceId, name: privateNewPlace, colour: "pink" },
  });
  expect(addedPlace.statusCode).toBe(201);
  expect(
    (
      await server.inject({
        method: "PATCH",
        url: `/api/places/${newPlaceId}`,
        headers: resetHeaders,
        payload: { name: privateRenamedPlace },
      })
    ).statusCode,
  ).toBe(200);
  expect(
    (
      await server.inject({
        method: "POST",
        url: `/api/places/${newPlaceId}/colour`,
        headers: resetHeaders,
        payload: { colour: "aqua" },
      })
    ).statusCode,
  ).toBe(200);
  expect(
    (
      await server.inject({
        method: "POST",
        url: `/api/places/${newPlaceId}/position`,
        headers: resetHeaders,
        payload: { position: 0 },
      })
    ).statusCode,
  ).toBe(200);
  expect(
    (
      await server.inject({
        method: "GET",
        url: `/api/places/${newPlaceId}/tasks`,
        headers: resetHeaders,
      })
    ).statusCode,
  ).toBe(200);
  expect(
    (
      await server.inject({
        method: "DELETE",
        url: `/api/places/${newPlaceId}`,
        headers: resetHeaders,
      })
    ).statusCode,
  ).toBe(200);
  expect(
    (
      await server.inject({
        method: "GET",
        url: "/api/settings",
        headers: resetHeaders,
      })
    ).statusCode,
  ).toBe(200);
  expect(
    (
      await server.inject({
        method: "PUT",
        url: "/api/settings/time-zone",
        headers: resetHeaders,
        payload: { timeZone: privateTimeZone },
      })
    ).statusCode,
  ).toBe(200);
  expect(
    (
      await server.inject({
        method: "PUT",
        url: "/api/settings/reset-day",
        headers: resetHeaders,
        payload: { day: 1 },
      })
    ).statusCode,
  ).toBe(200);

  // A 500 from places and settings routes keeps the route and status, never the place name or zone.
  const owner = real.as("owner");
  await sql`revoke insert on places from taskapp_product`.execute(owner);
  await sql`revoke update (time_zone, updated_at) on accounts from taskapp_accounts`.execute(owner);
  await sql`revoke insert on reset_day_changes from taskapp_product`.execute(owner);
  try {
    const failedPlace = await server.inject({
      method: "POST",
      url: "/api/places",
      headers: resetHeaders,
      payload: { id: uuidv7(), name: privateNewPlace, colour: "pink" },
    });
    expect(failedPlace.statusCode).toBe(500);

    const failedZone = await server.inject({
      method: "PUT",
      url: "/api/settings/time-zone",
      headers: resetHeaders,
      payload: { timeZone: privateTimeZone },
    });
    expect(failedZone.statusCode).toBe(500);

    const failedResetDay = await server.inject({
      method: "PUT",
      url: "/api/settings/reset-day",
      headers: resetHeaders,
      payload: { day: 3 },
    });
    expect(failedResetDay.statusCode).toBe(500);
  } finally {
    await sql`grant insert on places to taskapp_product`.execute(owner);
    await sql`grant update (time_zone, updated_at) on accounts to taskapp_accounts`.execute(owner);
    await sql`grant insert on reset_day_changes to taskapp_product`.execute(owner);
  }

  // A 500 from each new route keeps the route and status, and nothing typed.
  await sql`revoke update (password_hash, updated_at) on accounts from taskapp_accounts`.execute(
    real.as("owner"),
  );
  await sql`revoke select on password_links from taskapp_accounts`.execute(real.as("owner"));
  try {
    const failedChange = await server.inject({
      method: "POST",
      url: "/api/password",
      headers: resetHeaders,
      payload: { currentPassword: privateResetPassword, newPassword: privateNewPassword },
    });
    expect(failedChange.statusCode).toBe(500);
    expect(failedChange.json()).toEqual({ code: "server_error" });

    for (const path of ["/api/password-links/check", "/api/password-links/use"]) {
      const failed = await server.inject({
        method: "POST",
        url: path,
        headers: { origin },
        payload: { secret: privateSecret, newPassword: privateNewPassword },
      });
      expect(failed.statusCode).toBe(500);
      expect(failed.json()).toEqual({ code: "server_error" });
    }
  } finally {
    await sql`grant update (password_hash, updated_at) on accounts to taskapp_accounts`.execute(
      real.as("owner"),
    );
    await sql`grant select on password_links to taskapp_accounts`.execute(real.as("owner"));
  }

  const written = log.lines.join("");
  expectNothingPrivate(written, [
    privateSecret,
    privateNewPassword,
    privateResetPassword,
    privateNewPlace,
    privateRenamedPlace,
    privateTimeZone,
  ]);
  expect(written).toContain('"route":"/api/password"');
  expect(written).toContain('"route":"/api/password-links/check"');
  expect(written).toContain('"route":"/api/password-links/use"');
  expect(written).not.toContain(cookie);
  // Enough to follow what happened, and nothing more.
  expect(written).toContain('"route":"/api/accounts"');
  expect(written).toContain('"status":201');
  expect(written).toContain('"status":409');
  expect(written).toContain('"status":422');
  expect(written).toContain('"route":"/api/session"');
  expect(written).toContain('"status":401');
  expect(written).toContain('"route":"/api/tasks"');
  expect(written).toContain('"status":201');
  expect(written).toContain('"route":"/api/tasks/:id/sort"');
  expect(written).toContain('"route":"/api/tasks/:id"');
  expect(written).toContain('"status":200');
  expect(written).toContain('"route":"/api/explode"');
  for (const route of [
    "/api/places",
    "/api/places/:id",
    "/api/places/:id/colour",
    "/api/places/:id/position",
    "/api/places/:id/tasks",
    "/api/settings",
    "/api/settings/time-zone",
    "/api/settings/reset-day",
    "/api/projects",
    "/api/projects/:id",
    "/api/projects/:id/steps",
    "/api/projects/:id/move",
    "/api/projects/:id/restore",
    "/api/projects/explode",
    "/api/resets",
    "/api/resets/summary",
    "/api/resets/dismiss",
    "/api/resets/:id/steps/:step",
    "/api/resets/:id/answers",
    "/api/resets/:id/redo",
    "/api/resets/:id/end",
    "/api/resets/explode",
  ]) {
    expect(written).toContain(`"route":"${route}"`);
  }
  expect(written).toContain('"constraint":"projects_pkey"');
  expect(written).toContain('"code":"23505"');
  expect(written).toContain('"constraint":"accounts_email_key"');
  expect(written).toContain('"constraint":"due_on_fits"');
  expect(written).toContain('"route":"/api/tasks/explode-dates"');

  await server.close();
});
