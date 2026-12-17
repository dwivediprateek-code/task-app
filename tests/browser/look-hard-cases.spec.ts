import type { Page } from "@playwright/test";
import { expect, test } from "./app-test.ts";
import { catchByRequest, fileByRequest, placesOn, signUpByHand } from "./setup.ts";

// AC-011.8: eight places, a place name of 40 characters and a task of 500, on a phone 320 pixels
// wide and on a desktop at 200% zoom (a 1280 pixel window then lays out as 640). Nothing overlaps,
// the page never scrolls sideways, the place tiles wrap, and with reduce motion on nothing moves.

const onDesktop = (name: string) => name.startsWith("desktop");

/** The app allows 20 characters today. The look has to hold at 40, so the answer is stretched. */
const longName = "Workshop bench and garden shed and attic";
const longTask = "Sort out the travel insurance before the trip to Japan, "
  .repeat(10)
  .slice(0, 500);

async function aFullAccount(page: Page): Promise<void> {
  await signUpByHand(page);
  await page.evaluate(async () => {
    const session = (await fetch("/api/session").then((answer) => answer.json())) as {
      account: { id: string };
    };
    for (const colour of ["pink", "aqua", "sand"]) {
      const answer = await fetch("/api/places", {
        method: "POST",
        headers: { "content-type": "application/json", "taskapp-account": session.account.id },
        body: JSON.stringify({ id: crypto.randomUUID(), name: `Extra ${colour}`, colour }),
      });
      if (!answer.ok) throw new Error(`adding a place answered ${answer.status}`);
    }
  });
  const places = await placesOn(page);
  expect(places).toHaveLength(8);
  for (const [i, place] of places.entries()) {
    await fileByRequest(page, {
      original: i === 0 ? longTask : `Something to do in place ${i + 1}`,
      placeId: place.id,
    });
  }
  await catchByRequest(page, longTask);
  await page.route("**/api/places", async (route) => {
    if (route.request().method() !== "GET") return route.continue();
    const response = await route.fetch();
    const answer = (await response.json()) as { name: string }[];
    const first = answer[0];
    if (first) first.name = longName;
    await route.fulfill({ response, json: answer });
  });
}

/**
 * Every pair of controls that share any pixels. A control is measured as far as it can be seen, so
 * one scrolled out of its box doesn't count, and the phone's fixed menu bar is compared only with
 * itself, because the page scrolls underneath it.
 */
function overlappingControls(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    type Seen = { name: string; el: Element; l: number; t: number; r: number; b: number };
    const seen: Seen[] = [];
    for (const el of document.querySelectorAll(
      "button, a[href], input, select, textarea, summary",
    )) {
      if (!el.checkVisibility() || el.closest(".visually-hidden")) continue;
      let { left: l, top: t, right: r, bottom: b } = el.getBoundingClientRect();
      for (let up = el.parentElement; up && up !== document.body; up = up.parentElement) {
        if (getComputedStyle(up).overflow === "visible") continue;
        const clip = up.getBoundingClientRect();
        l = Math.max(l, clip.left);
        t = Math.max(t, clip.top);
        r = Math.min(r, clip.right);
        b = Math.min(b, clip.bottom);
      }
      if (r - l < 1 || b - t < 1) continue;
      const words = (el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 40);
      seen.push({ name: `${el.tagName.toLowerCase()} "${words}"`, el, l, t, r, b });
    }
    const bar = (el: Element) => {
      const menu = el.closest(".app-menu");
      return !!menu && getComputedStyle(menu).position === "fixed";
    };
    const found: string[] = [];
    for (const [i, a] of seen.entries()) {
      for (const c of seen.slice(i + 1)) {
        if (a.el.contains(c.el) || c.el.contains(a.el) || bar(a.el) !== bar(c.el)) continue;
        // A pixel of rounding is not an overlap.
        const across = Math.min(a.r, c.r) - Math.max(a.l, c.l);
        const down = Math.min(a.b, c.b) - Math.max(a.t, c.t);
        if (across > 1 && down > 1) found.push(`${a.name} and ${c.name}`);
      }
    }
    return found;
  });
}

async function expectItFits(page: Page): Promise<void> {
  expect(await overlappingControls(page), "controls overlap").toEqual([]);
  const sideways = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(sideways, "the page scrolls sideways").toBeLessThanOrEqual(0);
}

test.beforeEach(async ({ page }, testInfo) => {
  await aFullAccount(page);
  await page.setViewportSize(
    onDesktop(testInfo.project.name) ? { width: 640, height: 400 } : { width: 320, height: 568 },
  );
});

test("AC-011.8 Ready fits eight places, a 40 character name and a 500 character task", async ({
  page,
}) => {
  await page.goto("/ready");
  await expect(page.getByText(longName)).toBeVisible();
  await expectItFits(page);
  const band = page.getByRole("button", { name: new RegExp(longName) });
  if ((await band.getAttribute("aria-expanded")) === "false") await band.click();
  await expect(page.getByText(longTask)).toBeVisible();
  await expectItFits(page);
});

test("AC-011.8 sorting fits them too, and the place tiles wrap onto more rows", async ({
  page,
}) => {
  await page.goto("/sort");
  await expect(page.getByRole("radio", { name: longName })).toBeAttached();
  await expectItFits(page);
  const tops = await page
    .locator(".place-button")
    .evaluateAll(
      (tiles) => new Set(tiles.map((tile) => Math.round(tile.getBoundingClientRect().top))).size,
    );
  expect(tops).toBeGreaterThan(1);
  // Every tile is inside the screen's width, the long name included.
  for (const tile of await page.locator(".place-button").all()) {
    const box = await tile.boundingBox();
    expect(box?.x).toBeGreaterThanOrEqual(0);
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(page.viewportSize()?.width ?? 0);
  }
  // And the bottom of the card, where the buttons are.
  await page.locator(".sort-actions").scrollIntoViewIfNeeded();
  await expectItFits(page);
});

test("AC-011.8 Settings fits them too", async ({ page }) => {
  await page.goto("/settings");
  await expect(page.getByText(longName).first()).toBeVisible();
  await expectItFits(page);
});

test("AC-011.8 with reduce motion on, nothing moves", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const path of ["/ready", "/sort", "/settings"]) {
    await page.goto(path);
    await expect(page.locator("h1").first()).toBeVisible();
    if (path === "/settings") await expect(page.getByText(longName).first()).toBeVisible();
    const moving = await page.evaluate(() => {
      const found: string[] = [];
      for (const el of document.querySelectorAll("*")) {
        for (const part of [null, "::before", "::after"]) {
          const style = getComputedStyle(el, part);
          const timed = style.transitionDuration.split(",").some((t) => Number.parseFloat(t) > 0);
          if (timed || style.animationName !== "none" || style.scrollBehavior === "smooth") {
            found.push(`${el.tagName.toLowerCase()}.${el.className}${part ?? ""}`);
          }
        }
      }
      return found;
    });
    expect(moving, path).toEqual([]);
  }
});
