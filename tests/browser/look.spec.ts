import type { Page } from "@playwright/test";
import { expect, test } from "./app-test.ts";
import {
  catchByRequest,
  createProjectByRequest,
  editTaskByRequest,
  fileByRequest,
  placesOn,
  setDates,
  signUpByHand,
} from "./setup.ts";

// AC-011.12: five screens, on a phone and a desktop, in light and dark, against pictures the owner
// approved. It runs only through `npm run test:look`, inside the Playwright Docker image, so the
// same pixels come out on this computer and in CI. A new or changed picture needs the owner's yes.

/** Wednesday 16 December 2026, so "due today" and "due Sunday" read the same on any day. */
const now = new Date("2026-12-16T10:00:00Z");

const tasks: { place: string; words: string; project?: string; dueOn?: string }[] = [
  {
    place: "Computer",
    words: "Draft the agenda for Thursday's review",
    project: "Q1 planning",
    dueOn: "2026-12-16",
  },
  { place: "Computer", words: "Compare three travel insurance quotes", project: "Japan trip" },
  { place: "Computer", words: "Reply to Sam about the invoice" },
  { place: "Calls", words: "Ring the plumber about the kitchen leak", project: "Kitchen repair" },
  { place: "Calls", words: "Ask Meera for the venue quote", project: "Anniversary dinner" },
  {
    place: "Errands",
    words: "Drop the passport forms at the post office",
    project: "Japan trip",
    dueOn: "2026-12-20",
  },
  { place: "Home", words: "Measure the study wall for shelves", project: "Study refit" },
  { place: "Home", words: "Water the plants" },
  { place: "Anywhere", words: "Read the design article" },
  { place: "Anywhere", words: "Plan the weekend walk" },
];

const looseEnds = [
  "Sort out travel insurance before Japan",
  "Ring the dentist",
  "Read the lease",
  "Book flights",
  "Pay the invoice",
];

async function catchLooseEnds(page: Page): Promise<void> {
  for (const words of looseEnds) await catchByRequest(page, words);
}

async function fileTheTasks(page: Page): Promise<void> {
  const places = await placesOn(page);
  const projects = new Map<string, string>();
  for (const task of tasks) {
    const place = places.find((item) => item.name === task.place);
    if (!place) throw new Error(`there is no place called ${task.place}`);
    const filed = await fileByRequest(page, { original: task.words, placeId: place.id });
    if (task.project) {
      let projectId = projects.get(task.project);
      if (!projectId) {
        projectId = (await createProjectByRequest(page, task.project)).id;
        projects.set(task.project, projectId);
      }
      await editTaskByRequest(page, filed.id, { projectId });
    }
    if (task.dueOn) await setDates(page, filed.id, { dueOn: task.dueOn });
  }
}

/** At rest: everything loaded, the font in, and no focus ring left by whatever came before. */
async function settle(page: Page): Promise<void> {
  await expect(page.getByText(/Loading/)).toHaveCount(0);
  await page.evaluate(async () => {
    (document.activeElement as HTMLElement | null)?.blur();
    await document.fonts.ready;
  });
}

const screens: {
  name: string;
  open: (page: Page) => Promise<void>;
}[] = [
  {
    name: "ready",
    async open(page) {
      await signUpByHand(page);
      await fileTheTasks(page);
      await catchLooseEnds(page);
      await page.goto("/ready");
      await expect(page.getByRole("link", { name: "Unsorted (5)" })).toBeVisible();
      await expect(page.getByText("Draft the agenda for Thursday's review")).toBeVisible();
      await expect(page.getByText("due today", { exact: true })).toBeVisible();
    },
  },
  {
    name: "sorting",
    async open(page) {
      await signUpByHand(page);
      await catchLooseEnds(page);
      await page.goto("/sort");
      await expect(page.getByText("4 more after this")).toBeVisible();
      await page.getByRole("radio", { name: "Computer" }).check({ force: true });
      await expect(page.locator(".place-tick")).toBeVisible();
      await page.locator(".sort-body").evaluate((body) => body.scrollTo(0, 0));
      await page.evaluate(() => window.scrollTo(0, 0));
    },
  },
  {
    name: "unsorted",
    async open(page) {
      await signUpByHand(page);
      await catchLooseEnds(page);
      await page.reload();
      await expect(page.getByRole("link", { name: "Unsorted (5)" })).toBeVisible();
      await expect(page.getByRole("link", { name: "Ring the dentist" })).toBeVisible();
    },
  },
  {
    name: "settings",
    async open(page) {
      const email = await signUpByHand(page);
      await page.goto("/settings");
      await expect(page.getByRole("button", { name: "Edit Anywhere" })).toBeVisible();
      await expect(page.getByText(email, { exact: true })).toBeVisible();
      // Every run signs up as somebody new, and the picture has to stay the same.
      await page.locator(".settings-email").evaluate((el) => {
        el.textContent = "you@example.com";
      });
    },
  },
  {
    name: "sign-in",
    async open(page) {
      await page.goto("/sign-in");
      await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
    },
  },
];

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(now);
  // The app takes "today" from the server's answers, so those say the fixed day too.
  await page.route("**/api/**", async (route) => {
    const response = await route.fetch();
    const headers = { ...response.headers() };
    if (headers["taskapp-today"]) headers["taskapp-today"] = "2026-12-16";
    // Whether the weekly reset is due depends on the server's real day of the week.
    if (response.ok() && new URL(route.request().url()).pathname === "/api/resets/summary") {
      return route.fulfill({
        response,
        headers,
        json: { ...(await response.json()), line: null },
      });
    }
    await route.fulfill({ response, headers });
  });
});

test.afterEach(async ({ page }) => {
  // A request still on its way through the route above has nowhere to answer to.
  await page.unrouteAll({ behavior: "ignoreErrors" });
});

for (const mode of ["light", "dark"] as const) {
  for (const screen of screens) {
    test(`AC-011.12 ${screen.name} in ${mode}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: mode, reducedMotion: "reduce" });
      await screen.open(page);
      await settle(page);
      await expect(page).toHaveScreenshot(`${screen.name}-${mode}.png`);
    });
  }
}
