// AC-011.12 and D-125: the owner checks the real app against the picture they chose, not against
// a description. This puts the mock-up's frame beside the real screen, on a phone (390 pixels) and
// a desktop (1280 pixels), as one PNG per screen and device, in test-results/look-compare/.
//
//   npx tsx scripts/look-compare.ts [--screens menu,ready-empty] [--dark] [--no-build]
//
// It builds the app, starts the browser tests' own server on port 4330 with a throwaway
// database, and signs up fresh accounts. Don't run it while the browser tests are running.
import { type ChildProcess, execFileSync, spawn } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { request } from "node:https";
import { join } from "node:path";
import { type Browser, type BrowserContext, chromium, type Page } from "@playwright/test";
import { uuidv7 } from "uuidv7";

const root = join(import.meta.dirname, "..");
const out = join(root, "test-results/look-compare");
const origin = "https://127.0.0.1:4330";
const mockUp = `file://${join(root, "specs/product/design/new-look.html")}`;

type Device = "phone" | "desktop";

/** --dark puts the app in a dark device, beside the picture's "Dark mode" section. */
const dark = process.argv.includes("--dark");

const sizes: Record<Device, { width: number; height: number; scale: number }> = {
  phone: { width: 390, height: 844, scale: 2 },
  desktop: { width: 1280, height: 800, scale: 1 },
};

type Screen = {
  id: string;
  title: string;
  /** What the picture has that the app can't have yet, so nobody mistakes it for a fault. */
  note: string;
  /** Puts the real app into the state of the screen, and says where to point the camera. */
  prepare: (page: Page, device: Device) => Promise<void>;
  /** The mock-up section that holds the frame for this screen. */
  section: string;
  /** Which of the section's phone frames, when the screen is drawn there and only on a phone. */
  phoneFrame?: number;
};

const catchThought = async (page: Page, words: string) => {
  const box = page.getByLabel("Catch a thought");
  await box.fill(words);
  await box.press("Enter");
};

/** The picture's tasks: its five places, projects, dates and words, filed through the requests. */
const pictureTasks: { place: string; words: string; project?: string; dueInDays?: number }[] = [
  {
    place: "Computer",
    words: "Draft the agenda for Thursday's review",
    project: "Q1 planning",
    dueInDays: 0,
  },
  { place: "Computer", words: "Compare three travel insurance quotes", project: "Japan trip" },
  { place: "Computer", words: "Reply to Sam about the invoice" },
  { place: "Calls", words: "Ring the plumber about the kitchen leak", project: "Kitchen repair" },
  { place: "Calls", words: "Ask Meera for the venue quote", project: "Anniversary dinner" },
  {
    place: "Errands",
    words: "Drop the passport forms at the post office",
    project: "Japan trip",
    dueInDays: 3,
  },
  { place: "Home", words: "Measure the study wall for shelves", project: "Study refit" },
  { place: "Home", words: "Water the plants" },
  { place: "Anywhere", words: "Read the design article" },
  { place: "Anywhere", words: "Plan the weekend walk" },
];

const fileThePictureTasks = async (page: Page) => {
  const projects = [
    ...new Set(pictureTasks.flatMap((task) => (task.project ? [task.project] : []))),
  ];
  const input = {
    projects: projects.map((name) => ({ name, id: uuidv7(), changeId: uuidv7() })),
    tasks: pictureTasks.map((task) => ({
      ...task,
      id: uuidv7(),
      sortId: uuidv7(),
      editId: uuidv7(),
    })),
  };
  // tsx wraps named functions in a helper that only exists in Node.
  await page.evaluate("globalThis.__name = (fn) => fn");
  await page.evaluate(async ({ projects, tasks }) => {
    const get = (path: string) => fetch(path).then((answer) => answer.json());
    const session = (await get("/api/session")) as { account: { id: string } };
    const headers = { "content-type": "application/json", "taskapp-account": session.account.id };
    const send = async (method: string, path: string, body: unknown) => {
      const answer = await fetch(path, { method, headers, body: JSON.stringify(body) });
      if (!answer.ok) throw new Error(`${method} ${path} answered ${answer.status}`);
    };
    const places = (await fetch("/api/places", { headers }).then((answer) => answer.json())) as {
      id: string;
      name: string;
    }[];
    for (const project of projects) {
      await send("POST", "/api/projects", { ...project, doneWhen: "" });
    }
    for (const task of tasks) {
      const placeId = places.find((place) => place.name === task.place)?.id;
      await send("POST", "/api/tasks", { id: task.id, words: task.words, note: "" });
      await send("POST", `/api/tasks/${task.id}/sort`, {
        changeId: task.sortId,
        words: task.words,
        placeId,
      });
      const projectId = projects.find((project) => project.name === task.project)?.id;
      let dueOn: string | undefined;
      if (task.dueInDays !== undefined) {
        const day = new Date();
        day.setDate(day.getDate() + task.dueInDays);
        dueOn = [day.getFullYear(), day.getMonth() + 1, day.getDate()]
          .map((part) => String(part).padStart(2, "0"))
          .join("-");
      }
      if (projectId || dueOn) {
        await send("PATCH", `/api/tasks/${task.id}`, { changeId: task.editId, projectId, dueOn });
      }
    }
  }, input);
};

const signUp = async (page: Page) => {
  await page.goto("/sign-up");
  await page.getByLabel("Email").fill(`${globalThis.crypto.randomUUID()}@example.com`);
  await page.getByLabel("Password", { exact: true }).fill("correct horse");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByRole("heading", { name: "Ready" }).waitFor();
};

const screens: Screen[] = [
  {
    id: "menu",
    title: "The menu, with five loose ends waiting",
    note: "The picture's Ready is full of tasks, and the app's isn't built until task 7. Look at the menu, the catch box and the spacing.",
    section: "chosen",
    prepare: async (page) => {
      await signUp(page);
      for (const words of [
        "Water the plants",
        "Ring the plumber",
        "Read the article",
        "Book flights",
        "Pay the invoice",
      ]) {
        await catchThought(page, words);
      }
      await page.getByRole("link", { name: "Unsorted (5)" }).waitFor();
      // The picture is of the app at rest, so the last thoughts have finished sending.
      await page.locator(".unsaved-strip").waitFor({ state: "detached" });
    },
  },
  {
    id: "ready",
    title: "Ready, with tasks in five places",
    note: "The same tasks as the picture, with its ticked ones just ticked, so Undo still shows. A due date is the picture's dark tag (D-132), beside the project where both fit on a line. On the phone the first place is open. The date line under the heading isn't in the app (the app's own words win).",
    section: "chosen",
    prepare: async (page, device) => {
      await signUp(page);
      await fileThePictureTasks(page);
      for (const words of [
        "Water the lemon tree",
        "Ring the dentist",
        "Read the lease",
        "Book flights",
        "Pay the invoice",
      ]) {
        await catchThought(page, words);
      }
      await page.getByRole("link", { name: "Unsorted (5)" }).waitFor();
      await page.locator(".unsaved-strip").waitFor({ state: "detached" });
      await page.goto("/ready");
      await page.getByRole("link", { name: "Unsorted (5)" }).waitFor();
      const ticks = ["Reply to Sam about the invoice"];
      if (device === "desktop") ticks.push("Water the plants");
      for (const words of ticks) {
        await page.getByRole("checkbox", { name: `Tick ${words}` }).check();
      }
    },
  },
  {
    id: "sorting",
    title: "Sorting a loose end, with a place chosen",
    note: "The first of five thoughts, filled in as in the picture. The picture draws sorting on a phone only, so both sizes of the app are beside that. The app keeps its own words: Sort, 4 more after this, More actions, and Project as a list to pick from.",
    section: "chosen",
    phoneFrame: 1,
    prepare: async (page) => {
      await signUp(page);
      for (const words of [
        "Sort out travel insurance before Japan",
        "Ring the dentist",
        "Read the lease",
        "Book flights",
        "Pay the invoice",
      ]) {
        await catchThought(page, words);
      }
      await page.getByRole("link", { name: "Unsorted (5)" }).waitFor();
      await page.locator(".unsaved-strip").waitFor({ state: "detached" });
      await page.evaluate(
        async (project) => {
          const session = (await fetch("/api/session").then((answer) => answer.json())) as {
            account: { id: string };
          };
          const answer = await fetch("/api/projects", {
            method: "POST",
            headers: { "content-type": "application/json", "taskapp-account": session.account.id },
            body: JSON.stringify(project),
          });
          if (!answer.ok) throw new Error(`adding the project answered ${answer.status}`);
        },
        { name: "Japan trip", doneWhen: "", id: uuidv7(), changeId: uuidv7() },
      );
      await page.goto("/sort");
      await page.getByText("4 more after this").waitFor();
      await page.getByLabel("First step").fill("Compare three travel insurance quotes");
      await page.getByRole("radio", { name: "Computer" }).check({ force: true });
      await page.getByLabel("Project").selectOption({ label: "Japan trip" });
      await page.locator(".sort-body").evaluate((body) => body.scrollTo(0, 0));
    },
  },
  {
    id: "ready-empty",
    title: "An empty Ready",
    note: "The app's empty Ready keeps its own words. The picture has tasks in it, so compare the frame and the style, not the content.",
    section: "chosen",
    prepare: async (page) => {
      await signUp(page);
      await page.getByRole("link", { name: "Unsorted (0)" }).waitFor();
    },
  },
  {
    id: "menu-no-badge",
    title: "The menu, with nothing waiting in Unsorted",
    note: "Asked for at milestone 1: no badge on Unsorted when its count is 0, and no resize grip on the catch box. The picture has five waiting, so it shows a 5.",
    section: "chosen",
    prepare: async (page) => {
      await signUp(page);
      await fileThePictureTasks(page);
      await page.goto("/ready");
      await page.getByRole("link", { name: "Unsorted (0)" }).waitFor();
      await page.getByText("Reply to Sam about the invoice").first().waitFor({ state: "attached" });
    },
  },
  {
    id: "unsorted",
    title: "Unsorted, with five loose ends",
    note: "There is no picture of this screen. The app is beside the closest frame, the chosen Ready, so compare the menu, type, cards and buttons only.",
    section: "chosen",
    prepare: async (page) => {
      await signUp(page);
      for (const words of [
        "Water the lemon tree",
        "Ring the dentist",
        "Read the lease",
        "Book flights",
        "Pay the invoice",
      ]) {
        await catchThought(page, words);
      }
      await page.getByRole("link", { name: "Unsorted (5)" }).waitFor();
      await page.locator(".unsaved-strip").waitFor({ state: "detached" });
      await page.goto("/unsorted");
      await page.getByRole("link", { name: "Ring the dentist" }).waitFor();
    },
  },
  {
    id: "more",
    title: "More",
    note: "There is no picture of this screen. The app is beside the closest frame, the chosen Ready, so compare the menu, type, cards and count pills only.",
    section: "chosen",
    prepare: async (page) => {
      await signUp(page);
      await fileThePictureTasks(page);
      await page.goto("/more");
      await page.getByRole("link", { name: "Later 0" }).waitFor();
    },
  },
  {
    id: "projects",
    title: "Projects",
    note: "There is no picture of this screen. The app is beside the closest frame, the chosen Ready. A phone shows the list; a desktop shows the list with one project open beside it, as before.",
    section: "chosen",
    prepare: async (page, device) => {
      await signUp(page);
      await fileThePictureTasks(page);
      await page.goto("/projects");
      const project = page.getByRole("link", { name: /Japan trip/ });
      await project.waitFor();
      if (device === "desktop") {
        await project.click();
        await page.getByRole("heading", { name: "Japan trip" }).waitFor();
        await page.getByText("Compare three travel insurance quotes").waitFor();
      }
    },
  },
  {
    id: "settings",
    title: "Settings",
    note: "There is no picture of this screen. The app is beside the closest frame, the chosen Ready, so compare the menu, type, cards, fields and buttons only. Each section is a card (AC-011.7).",
    section: "chosen",
    prepare: async (page) => {
      await signUp(page);
      await page.goto("/settings");
      await page.getByText("Loading places…").waitFor({ state: "detached" });
      await page.getByRole("button", { name: "Edit Anywhere" }).waitFor();
    },
  },
];

function answers(): Promise<boolean> {
  return new Promise((resolve) => {
    const call = request(`${origin}/api/health`, { rejectUnauthorized: false }, (answer) => {
      answer.resume();
      resolve(true);
    });
    call.on("error", () => resolve(false));
    call.end();
  });
}

function waitForHealth(): Promise<void> {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const ask = () => {
      const call = request(`${origin}/api/health`, { rejectUnauthorized: false }, (answer) => {
        answer.resume();
        if (answer.statusCode === 200) resolve();
        else retry();
      });
      call.on("error", retry);
      call.end();
    };
    const retry = () => {
      if (Date.now() - started > 60_000) reject(new Error("the test server did not start"));
      else setTimeout(ask, 300);
    };
    ask();
  });
}

/** The mock-up asks Google for its fonts. Serve the same family from the app's own files instead. */
async function serveFonts(context: BrowserContext) {
  const files = join(root, "node_modules/@fontsource/plus-jakarta-sans/files");
  await context.route("https://fonts.googleapis.com/**", (route) =>
    route.fulfill({
      contentType: "text/css",
      body: [400, 600, 700, 800]
        .map(
          (weight) =>
            `@font-face{font-family:"Plus Jakarta Sans";font-weight:${weight};src:url(https://fonts.gstatic.com/local/${weight}.woff2) format("woff2")}`,
        )
        .join("\n"),
    }),
  );
  await context.route("https://fonts.gstatic.com/local/*.woff2", (route) => {
    const weight = route.request().url().split("/").pop()?.replace(".woff2", "");
    return route.fulfill({
      contentType: "font/woff2",
      headers: { "access-control-allow-origin": "*" },
      body: readFileSync(join(files, `plus-jakarta-sans-latin-${weight}-normal.woff2`)),
    });
  });
  await context.route("https://fonts.gstatic.com/s/**", (route) => route.abort());
}

/** A screen the picture draws on a phone only is compared with that phone frame on both devices. */
function pictureDevice(device: Device, screen: Screen): Device {
  return screen.phoneFrame === undefined ? device : "phone";
}

/** The mock-up's own frame, laid out at the same width as the real screen instead of scaled down. */
async function pictureOf(browser: Browser, device: Device, screen: Screen): Promise<Buffer> {
  const size = sizes[pictureDevice(device, screen)];
  const context = await browser.newContext({
    viewport: { width: Math.max(size.width, 1400), height: 1200 },
    deviceScaleFactor: size.scale,
  });
  await serveFonts(context);
  const page = await context.newPage();
  await page.goto(mockUp);
  await page.evaluate(() => document.fonts.ready);
  await page.addStyleTag({
    content:
      pictureDevice(device, screen) === "desktop"
        ? `.desk{height:auto!important;overflow:visible!important}.desk>.m{width:${size.width}px!important;transform:none!important}.desk>.m>.app{min-height:${size.height}px!important}`
        : `.ph{width:${size.width}px!important;height:${size.height}px!important;padding:0!important;border-radius:0!important;background:none!important;box-shadow:none!important}.ph>.m{border-radius:0!important}`,
  });
  const frame = page
    .locator(
      `#${dark ? `${screen.section}-dark` : screen.section} ${pictureDevice(device, screen) === "desktop" ? ".desk > .m" : ".phones .ph > .m"}`,
    )
    .nth(screen.phoneFrame ?? 0);
  await page.evaluate(() => document.fonts.ready);
  const shot = await frame.screenshot();
  await context.close();
  return shot;
}

async function appScreenOf(browser: Browser, device: Device, screen: Screen): Promise<Buffer> {
  const size = sizes[device];
  const context = await browser.newContext({
    baseURL: origin,
    ignoreHTTPSErrors: true,
    serviceWorkers: "block",
    viewport: { width: size.width, height: size.height },
    deviceScaleFactor: size.scale,
    isMobile: device === "phone",
    hasTouch: device === "phone",
    colorScheme: dark ? "dark" : "light",
  });
  const page = await context.newPage();
  await screen.prepare(page, device);
  // As it looks at rest: no focus ring left behind by the last thing typed, no pointer hover.
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.mouse.move(size.width - 1, size.height - 1);
  await page.evaluate(() => document.fonts.ready);
  const shot = await page.screenshot();
  await context.close();
  return shot;
}

async function sideBySide(
  browser: Browser,
  device: Device,
  screen: Screen,
  picture: Buffer,
  app: Buffer,
) {
  const size = sizes[device];
  const context = await browser.newContext({ viewport: { width: 800, height: 600 } });
  const page = await context.newPage();
  const img = (buffer: Buffer) => `data:image/png;base64,${buffer.toString("base64")}`;
  const width = size.width;
  const pictureWidth = sizes[pictureDevice(device, screen)].width;
  await page.setContent(`<!doctype html><meta charset="utf-8">
<style>
  body{margin:0;padding:24px;background:#d9dce1;font:600 20px/1.3 system-ui,sans-serif;color:#1b2938;width:${pictureWidth + width + 24 * 3}px}
  h1{margin:0 0 4px;font-size:26px}
  p{margin:0 0 16px;font-weight:400;font-size:16px}
  .row{display:flex;gap:24px;align-items:flex-start}
  figure{margin:0}
  figcaption{margin:0 0 8px}
  img{display:block;width:${width}px;background:#fff;box-shadow:0 0 0 1px #0003}
</style>
<h1>${screen.title}: ${device}, ${width} pixels wide</h1>
<p>${screen.note}</p>
<div class="row">
  <figure><figcaption>The picture the owner chose</figcaption><img style="width:${pictureWidth}px" src="${img(picture)}"></figure>
  <figure><figcaption>The app now</figcaption><img src="${img(app)}"></figure>
</div>`);
  await page.waitForFunction(() => [...document.images].every((image) => image.complete));
  await page.screenshot({
    path: join(out, `${screen.id}-${device}${dark ? "-dark" : ""}.png`),
    fullPage: true,
  });
  await context.close();
}

async function main() {
  const args = process.argv.slice(2);
  const wanted = args.includes("--screens")
    ? (args[args.indexOf("--screens") + 1] ?? "").split(",")
    : screens.map((screen) => screen.id);
  const chosen = screens.filter((screen) => wanted.includes(screen.id));
  if (chosen.length === 0)
    throw new Error(`no such screen. Known: ${screens.map((s) => s.id).join(", ")}`);

  mkdirSync(out, { recursive: true });
  if (!args.includes("--no-build")) {
    execFileSync("npx", ["vite", "build", "--logLevel", "warn"], { cwd: root, stdio: "inherit" });
  }

  // Someone else's server on the port would be photographed instead of this worktree's app.
  if (await answers()) {
    throw new Error(`something already answers on ${origin}. Wait for the browser tests to finish`);
  }

  let server: ChildProcess | undefined;
  let browser: Browser | undefined;
  try {
    server = spawn("node", ["--import", "tsx", "tests/browser/server.ts"], {
      cwd: root,
      stdio: ["ignore", "ignore", "inherit"],
    });
    await waitForHealth();
    browser = await chromium.launch();
    for (const screen of chosen) {
      for (const device of ["phone", "desktop"] as const) {
        const picture = await pictureOf(browser, device, screen);
        const app = await appScreenOf(browser, device, screen);
        await sideBySide(browser, device, screen, picture, app);
        console.log(join(out, `${screen.id}-${device}${dark ? "-dark" : ""}.png`));
      }
    }
  } finally {
    await browser?.close();
    server?.kill("SIGTERM");
  }
}

await main();
