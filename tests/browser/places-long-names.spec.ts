import { expect, test } from "./app-test.ts";
import {
  addStepByRequest,
  catchByRequest,
  createProjectByRequest,
  fileByRequest,
  openSettings,
  placesOn,
  signUpByHand,
} from "./setup.ts";

const longNames = [
  "WorkshopBenchArea001",
  "WorkshopBenchArea002",
  "WorkshopBenchArea003",
  "WorkshopBenchArea004",
  "WorkshopBenchArea005",
  "WorkshopBenchArea006",
  "WorkshopBenchArea007",
];

test("AC-009.7 eight places with 20-character names fit Ready, Sort, Task, Project step, What's next and Settings", async ({
  page,
  use,
  expectAccessible,
}) => {
  await signUpByHand(page);
  const initial = await placesOn(page);

  // Rename the 4 non-Anywhere default places to 20-char names and add 3 more 20-char places (8 total).
  await page.evaluate(
    async ({ initial, longNames }) => {
      const session = (await fetch("/api/session").then((r) => r.json())) as {
        account: { id: string };
      };
      const headers = {
        "content-type": "application/json",
        "taskapp-account": session.account.id,
      };
      const editable = initial.filter((p) => p.name !== "Anywhere");
      for (let i = 0; i < editable.length; i += 1) {
        const res = await fetch(`/api/places/${editable[i]?.id}`, {
          method: "PATCH",
          headers,
          body: JSON.stringify({ name: longNames[i] }),
        });
        if (!res.ok) throw new Error(`rename failed ${res.status}`);
      }
      const extraColours = ["pink", "aqua", "sand"];
      for (let i = 0; i < 3; i += 1) {
        const res = await fetch("/api/places", {
          method: "POST",
          headers,
          body: JSON.stringify({
            id: crypto.randomUUID(),
            name: longNames[4 + i],
            colour: extraColours[i],
          }),
        });
        if (!res.ok) throw new Error(`add failed ${res.status}`);
      }
    },
    { initial, longNames },
  );

  const allPlaces = await placesOn(page);
  expect(allPlaces).toHaveLength(8);

  // File one Ready task at each of the 8 places, plus a loose end and a project with 1 step.
  let firstTaskId = "";
  for (const place of allPlaces) {
    const task = await fileByRequest(page, {
      original: `Task for ${place.name}`,
      placeId: place.id,
    });
    if (!firstTaskId) firstTaskId = task.id;
  }
  await catchByRequest(page, "A loose end to sort");
  const project = await createProjectByRequest(page, "Renovate shed");
  const firstPlace = allPlaces[0];
  if (!firstPlace) throw new Error("missing first place");
  await addStepByRequest(page, project.id, "Measure the roof", firstPlace.id);

  // 1. Settings with 8 long names.
  await openSettings(page);
  await expect(page.locator(".place-row")).toHaveCount(8);
  await expectAccessible();

  // 2. Ready with all 8 places populated.
  await page.goto("/ready");
  await expect(page.getByText("Measure the roof")).toBeVisible();
  await expectAccessible();

  // 3. Sort card with all 8 place buttons visible and >= 44x44.
  await page.goto("/unsorted");
  await use(page.getByRole("link", { name: "Start sorting" }));
  await expect(page.locator(".place-button")).toHaveCount(8);
  await expectAccessible();

  // 4. Task page with all 8 place buttons.
  await page.goto(`/tasks/${firstTaskId}`);
  await expect(page.locator(".place-button").filter({ visible: true })).toHaveCount(8);
  await expectAccessible();

  // 5. Project page "Add a step" with all 8 place buttons.
  await page.goto(`/projects/${project.id}`);
  await use(page.getByRole("button", { name: "Add a step" }));
  await expect(page.locator(".place-button").filter({ visible: true })).toHaveCount(8);
  await expectAccessible();

  // 6. "What's next?" on Ready after ticking the project's only step.
  await page.goto("/ready");
  await use(page.getByRole("checkbox", { name: "Tick Measure the roof" }));
  await expect(page.getByRole("heading", { name: "What's next for Renovate shed?" })).toBeVisible({
    timeout: 15_000,
  });
  await expect(page.locator(".place-button").filter({ visible: true })).toHaveCount(8);
  await expectAccessible();
});
