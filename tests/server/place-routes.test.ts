import { uuidv7 } from "uuidv7";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { type Database, openDatabase } from "../../src/server/db/open-database.ts";
import { buildServer } from "../../src/server/http/build-server.ts";
import { createTestDatabase, type TestDatabase } from "../test-database.ts";

const origin = "https://taskapp.test";
const cookieName = "__Host-taskapp-preview";

let real: TestDatabase;
let database: Database;
let server: Awaited<ReturnType<typeof buildServer>>;
const clock = new Date("2026-12-15T10:00:00Z");

beforeAll(async () => {
  real = await createTestDatabase();
  database = openDatabase(real.config);
  server = await buildServer({
    database,
    config: { ...real.config, APP_ORIGINS: [origin] },
    now: () => clock,
    passwordCost: 4,
  });
});
afterAll(async () => {
  await server.close();
  await database.close();
  await real.drop();
});

type PlaceInfo = { id: string; name: string; colour: string; isAnywhere: boolean };
type Browser = { token: string; accountId: string; places: PlaceInfo[] };

async function newAccount(email: string): Promise<Browser> {
  const response = await server.inject({
    method: "POST",
    url: "/api/accounts",
    headers: { origin },
    payload: { email, password: "correct horse", timeZone: "UTC" },
  });
  expect(response.statusCode).toBe(201);
  const accountId = response.json().account.id as string;
  const token = response.cookies.find(({ name }) => name === cookieName)?.value;
  if (!token) throw new Error("sign-up sent no cookie");
  const placesRes = await server.inject({
    method: "GET",
    url: "/api/places",
    headers: { origin, cookie: `${cookieName}=${token}`, "taskapp-account": accountId },
  });
  expect(placesRes.statusCode).toBe(200);
  return { token, accountId, places: placesRes.json() as PlaceInfo[] };
}

function headersOf(browser: Browser): Record<string, string> {
  return { origin, cookie: `${cookieName}=${browser.token}`, "taskapp-account": browser.accountId };
}

function listHere(browser: Browser) {
  return server.inject({ method: "GET", url: "/api/places", headers: headersOf(browser) });
}

function addHere(browser: Browser, body: Record<string, unknown>) {
  return server.inject({
    method: "POST",
    url: "/api/places",
    headers: headersOf(browser),
    payload: body,
  });
}

function renameHere(browser: Browser, id: string, name: unknown) {
  return server.inject({
    method: "PATCH",
    url: `/api/places/${id}`,
    headers: headersOf(browser),
    payload: { name },
  });
}

function recolourHere(browser: Browser, id: string, colour: unknown) {
  return server.inject({
    method: "POST",
    url: `/api/places/${id}/colour`,
    headers: headersOf(browser),
    payload: { colour },
  });
}

function moveHere(browser: Browser, id: string, position: unknown) {
  return server.inject({
    method: "POST",
    url: `/api/places/${id}/position`,
    headers: headersOf(browser),
    payload: { position },
  });
}

describe("AC-009.1, AC-009.6 and AC-009.12 adding places", () => {
  test("lists places with isAnywhere, adds with trimmed name, refuses bad input, repeats return 200", async () => {
    const browser = await newAccount("add-place@example.com");
    expect(browser.places.map((p) => [p.name, p.colour, p.isAnywhere])).toEqual([
      ["Computer", "blue", false],
      ["Calls", "green", false],
      ["Errands", "yellow", false],
      ["Home", "coral", false],
      ["Anywhere", "lilac", true],
    ]);

    // Bad names and colours.
    expect((await addHere(browser, { id: uuidv7(), name: "   ", colour: "pink" })).json()).toEqual({
      code: "name_empty",
    });
    expect(
      (await addHere(browser, { id: uuidv7(), name: "a".repeat(21), colour: "pink" })).statusCode,
    ).toBe(400);
    expect(
      (await addHere(browser, { id: uuidv7(), name: "Office", colour: "magenta" })).json(),
    ).toEqual({ code: "colour_unknown" });

    // Taken name in another case, including Anywhere.
    const dupName = await addHere(browser, { id: uuidv7(), name: "computer", colour: "pink" });
    expect(dupName.statusCode).toBe(409);
    expect(dupName.json()).toEqual({ code: "name_taken" });

    const dupAnywhere = await addHere(browser, { id: uuidv7(), name: "ANYWHERE", colour: "pink" });
    expect(dupAnywhere.statusCode).toBe(409);
    expect(dupAnywhere.json()).toEqual({ code: "name_taken" });

    // Taken colour.
    const dupColour = await addHere(browser, { id: uuidv7(), name: "Office", colour: "blue" });
    expect(dupColour.statusCode).toBe(409);
    expect(dupColour.json()).toEqual({ code: "colour_taken" });

    // Valid add trims spaces and returns 201.
    const id = uuidv7();
    const added = await addHere(browser, { id, name: "  Office  ", colour: "pink" });
    expect(added.statusCode).toBe(201);
    expect(added.json()).toEqual({ id, name: "Office", colour: "pink", isAnywhere: false });

    // Repeat with the same ID returns 200 and the same place.
    const repeat = await addHere(browser, { id, name: "  Office  ", colour: "pink" });
    expect(repeat.statusCode).toBe(200);
    expect(repeat.json()).toEqual({ id, name: "Office", colour: "pink", isAnywhere: false });
  });

  test("nine places is refused, and another account's ID returns id_taken", async () => {
    const mine = await newAccount("eight-places@example.com");
    const theirs = await newAccount("other-id@example.com");

    // Passing another account's place ID returns 409 id_taken.
    const stolenId = await addHere(mine, {
      id: theirs.places[0]?.id,
      name: "Workshop",
      colour: "pink",
    });
    expect(stolenId.statusCode).toBe(409);
    expect(stolenId.json()).toEqual({ code: "id_taken" });

    // Add 3 more to reach 8 total.
    expect((await addHere(mine, { id: uuidv7(), name: "Office", colour: "pink" })).statusCode).toBe(
      201,
    );
    expect((await addHere(mine, { id: uuidv7(), name: "Studio", colour: "aqua" })).statusCode).toBe(
      201,
    );
    expect((await addHere(mine, { id: uuidv7(), name: "Garden", colour: "sand" })).statusCode).toBe(
      201,
    );

    // 9th place refused.
    const ninth = await addHere(mine, { id: uuidv7(), name: "Car", colour: "blue" });
    expect(ninth.statusCode).toBe(409);
    expect(ninth.json()).toEqual({ code: "too_many" });
  });

  test("two devices adding the same name at once: one succeeds, one gets name_taken", async () => {
    const browser = await newAccount("race-add@example.com");
    const [a, b] = await Promise.all([
      addHere(browser, { id: uuidv7(), name: "Garage", colour: "pink" }),
      addHere(browser, { id: uuidv7(), name: "garage", colour: "aqua" }),
    ]);
    const statuses = [a.statusCode, b.statusCode].sort();
    expect(statuses).toEqual([201, 409]);
    const loser = a.statusCode === 409 ? a : b;
    expect(loser.json()).toEqual({ code: "name_taken" });
  });
});

describe("AC-009.2, AC-009.6 and AC-009.13 renaming places", () => {
  test("trims spaces, refuses empty, long, taken, Anywhere and another account", async () => {
    const mine = await newAccount("rename-mine@example.com");
    const theirs = await newAccount("rename-theirs@example.com");
    const computer = mine.places[0] as PlaceInfo;
    const anywhere = mine.places.find((p) => p.isAnywhere) as PlaceInfo;

    expect((await renameHere(mine, computer.id, "  ")).statusCode).toBe(400);
    expect((await renameHere(mine, computer.id, "x".repeat(21))).statusCode).toBe(400);
    expect((await renameHere(mine, computer.id, "calls")).statusCode).toBe(409);
    expect((await renameHere(mine, computer.id, "anywhere")).statusCode).toBe(409);

    const fixed = await renameHere(mine, anywhere.id, "Everywhere");
    expect(fixed.statusCode).toBe(409);
    expect(fixed.json()).toEqual({ code: "anywhere_fixed" });

    const other = await renameHere(mine, theirs.places[0]?.id as string, "Stolen");
    expect(other.statusCode).toBe(404);

    const renamed = await renameHere(mine, computer.id, "  Laptop  ");
    expect(renamed.statusCode).toBe(200);
    expect(renamed.json()).toEqual({
      id: computer.id,
      name: "Laptop",
      colour: "blue",
      isAnywhere: false,
    });
  });
});

describe("AC-009.3 recolouring places", () => {
  test("free colour updates straight away, taken colour swaps in one statement, Anywhere can recolour", async () => {
    const mine = await newAccount("recolour@example.com");
    const theirs = await newAccount("recolour-other@example.com");
    const computer = mine.places[0] as PlaceInfo;
    const calls = mine.places[1] as PlaceInfo;
    const anywhere = mine.places.find((p) => p.isAnywhere) as PlaceInfo;

    expect((await recolourHere(mine, computer.id, "orange")).statusCode).toBe(400);
    expect((await recolourHere(mine, theirs.places[0]?.id as string, "pink")).statusCode).toBe(404);

    // Free colour on Anywhere.
    const free = await recolourHere(mine, anywhere.id, "pink");
    expect(free.statusCode).toBe(200);
    expect(free.json()).toEqual({
      place: { id: anywhere.id, name: "Anywhere", colour: "pink", isAnywhere: true },
      swappedWith: null,
    });

    // Taken colour swaps Computer (blue) and Calls (green).
    const swapped = await recolourHere(mine, computer.id, "green");
    expect(swapped.statusCode).toBe(200);
    expect(swapped.json()).toEqual({
      place: { id: computer.id, name: "Computer", colour: "green", isAnywhere: false },
      swappedWith: { id: calls.id, name: "Calls", colour: "blue" },
    });

    const list = (await listHere(mine)).json() as PlaceInfo[];
    expect(list.find((p) => p.id === computer.id)?.colour).toBe("green");
    expect(list.find((p) => p.id === calls.id)?.colour).toBe("blue");
  });
});

describe("AC-009.4 moving places", () => {
  test("moves to each end, clamps past bounds, moves Anywhere, and refuses another account", async () => {
    const mine = await newAccount("move-place@example.com");
    const theirs = await newAccount("move-other@example.com");
    const anywhere = mine.places.find((p) => p.isAnywhere) as PlaceInfo;

    expect((await moveHere(mine, theirs.places[0]?.id as string, 0)).statusCode).toBe(404);

    // Move Anywhere to the start (index 0).
    const toStart = await moveHere(mine, anywhere.id, 0);
    expect(toStart.statusCode).toBe(200);
    expect((toStart.json() as PlaceInfo[]).map((p) => p.name)).toEqual([
      "Anywhere",
      "Computer",
      "Calls",
      "Errands",
      "Home",
    ]);

    // Clamp past the end (position 99) -> lands at last index.
    const toEnd = await moveHere(mine, anywhere.id, 99);
    expect(toEnd.statusCode).toBe(200);
    expect((toEnd.json() as PlaceInfo[]).map((p) => p.name)).toEqual([
      "Computer",
      "Calls",
      "Errands",
      "Home",
      "Anywhere",
    ]);

    // Clamp negative (-5) -> lands at index 0.
    const pastStart = await moveHere(mine, mine.places[2]?.id as string, -5);
    expect(pastStart.statusCode).toBe(200);
    expect((pastStart.json() as PlaceInfo[]).map((p) => p.name)).toEqual([
      "Errands",
      "Computer",
      "Calls",
      "Home",
      "Anywhere",
    ]);
  });
});
