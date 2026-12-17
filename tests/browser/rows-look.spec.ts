import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./app-test.ts";
import { catchByRequest, moveByRequest, signUpByHand } from "./setup.ts";

/**
 * AC-011.6: nothing is underlined except a link inside a sentence, and no link shows the
 * browser's default blue. Every visible link on the screen is looked at.
 */
async function expectPlainLinks(page: Page) {
  const wrong = await page.locator("a[href]").evaluateAll((links) =>
    links
      .filter((link) => link.getClientRects().length > 0)
      .flatMap((link) => {
        const style = getComputedStyle(link);
        const words = link.textContent?.trim() ?? "";
        const sentence = link.closest("p");
        const inSentence = !!sentence && sentence.textContent?.trim() !== words;
        const found: string[] = [];
        if (style.color === "rgb(0, 0, 238)" || style.color === "rgb(85, 26, 139)") {
          found.push(`"${words}" is the browser's blue`);
        }
        if (!inSentence && style.textDecorationLine.includes("underline")) {
          found.push(`"${words}" is underlined`);
        }
        return found;
      }),
  );
  expect(wrong).toEqual([]);
}

/** AC-011.6: the target reaches from one side of its row to the other, at least 44 pixels tall. */
async function expectWholeRow(target: Locator, row: Locator) {
  const inner = await target.boundingBox();
  const outer = await row.boundingBox();
  if (!inner || !outer) throw new Error("the row isn't on the screen");
  expect(inner.height).toBeGreaterThanOrEqual(44);
  expect(Math.abs(outer.width - inner.width)).toBeLessThanOrEqual(2);
}

test("AC-011.6 More's rows are whole-width links with their counts in pills", async ({ page }) => {
  await signUpByHand(page);
  await page.goto("/more");
  await expect(page.getByText("Loading counts…")).toHaveCount(0);
  await expectPlainLinks(page);

  for (const name of ["With others 0", "Later 0", "Weekly reset", "Settings"]) {
    const link = page.getByRole("link", { name, exact: true });
    await expectWholeRow(link, link.locator(".."));
  }
  const count = page.getByRole("link", { name: "Later 0" }).locator(".count-pill");
  await expect(count).toHaveText("0");
  await expect(count).toHaveCSS("border-radius", "999px");
});

test("AC-011.6 a row looks different under the mouse, and again while pressed", async ({
  page,
  hasTouch,
}) => {
  // Hover is for a mouse, so there is nothing to look at on a phone.
  if (hasTouch) return;
  await signUpByHand(page);
  await page.goto("/more");
  await expect(page.getByText("Loading counts…")).toHaveCount(0);

  const row = page.getByRole("link", { name: "Settings" });
  await expect(row).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await row.hover();
  await expect(row).toHaveCSS("background-color", "rgb(244, 245, 247)");
  await page.mouse.down();
  await expect(row).not.toHaveCSS("background-color", "rgb(244, 245, 247)");
  await expect(row).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  // Let go away from the row, so the press doesn't open Settings.
  await page.mouse.move(1, 1);
  await page.mouse.up();
});

test("AC-011.6 Unsorted's rows open across their width, and Start sorting is a main button", async ({
  page,
}) => {
  await signUpByHand(page);
  await catchByRequest(page, "Water the plants");
  await page.goto("/unsorted");

  const link = page.getByRole("link", { name: "Water the plants" });
  await expectWholeRow(link, link.locator(".."));
  await expect(page.getByRole("link", { name: "Start sorting" })).toHaveClass(/button-primary/);
  await expectPlainLinks(page);
});

test("AC-011.6 a list row opens its task from the small words under the name too", async ({
  page,
}) => {
  await signUpByHand(page);
  const id = await catchByRequest(page, "Quote for the fence");
  await moveByRequest(page, id, "with_others", { withWhom: "Sam" });
  await page.goto("/with-others");

  const words = page.getByRole("link", { name: "Quote for the fence" });
  await expect(words).toBeVisible();
  await expectPlainLinks(page);

  const meta = page.getByText(/Sam · waiting since/);
  const box = await meta.boundingBox();
  if (!box) throw new Error("the row's small words aren't on the screen");
  await page.mouse.click(box.x + box.width - 3, box.y + box.height / 2);
  await expect(page).toHaveURL(new RegExp(`/tasks/${id}$`));
});

test("AC-011.6 an empty list's way out is a quiet button", async ({ page }) => {
  await signUpByHand(page);
  await page.goto("/later");
  await expect(page.getByRole("link", { name: "Go to Unsorted" })).toHaveClass(/button-quiet/);
  await expectPlainLinks(page);
});

test("AC-011.6 Projects rows and a project's tasks have no underlines", async ({ page }) => {
  await signUpByHand(page);
  await page.goto("/projects");
  await page.getByRole("button", { name: "Add a project" }).click();
  await page.getByLabel("Name").fill("Kitchen repair");
  await page.getByRole("button", { name: "Add project" }).click();
  await expect(page.getByRole("heading", { name: "Kitchen repair" })).toBeVisible();
  await expectPlainLinks(page);

  await page.goto("/projects");
  const link = page.getByRole("link", { name: /Kitchen repair/ });
  await expectWholeRow(link, link.locator(".."));
  await expectPlainLinks(page);
});

/** The red, green and blue of a computed colour, whether it reads as rgb() or color(srgb). */
function channels(colour: string): number[] {
  const numbers = (colour.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
  return colour.startsWith("color(srgb") ? numbers.map((n) => n * 255) : numbers;
}

test("AC-011.6 AC-011.11 a pressed row in the dark stands out from the row and from hover", async ({
  page,
  hasTouch,
}) => {
  // Pressed with the mouse, so the press can be held while its colour is read.
  if (hasTouch) return;
  await page.emulateMedia({ colorScheme: "dark" });
  await signUpByHand(page);
  await page.goto("/more");
  await expect(page.getByText("Loading counts…")).toHaveCount(0);

  const row = page.locator(".link-row", { hasText: "Settings" });
  await row.hover();
  await expect(row).toHaveCSS("background-color", "rgb(26, 29, 33)");
  await page.mouse.down();
  for (const [name, other] of [
    ["the resting row", [38, 42, 48]],
    ["the hovered row", [26, 29, 33]],
  ] as const) {
    await expect
      .poll(
        async () => {
          const pressed = channels(await row.evaluate((e) => getComputedStyle(e).backgroundColor));
          return Math.min(...other.map((value, i) => Math.abs((pressed[i] ?? value) - value)));
        },
        { message: `the pressed row against ${name}` },
      )
      .toBeGreaterThanOrEqual(15);
  }
  // Let go away from the row, so the press doesn't open Settings.
  await page.mouse.move(1, 1);
  await page.mouse.up();
});
