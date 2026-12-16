import { expect, test } from "./app-test.ts";
import { openSettings, signUpByHand } from "./setup.ts";

function pngSize(buffer: ArrayBuffer): { width: number; height: number } {
  const view = new DataView(buffer);
  const width = view.getUint32(16, false);
  const height = view.getUint32(20, false);
  return { width, height };
}

test("AC-010.9 the manifest names the app, opens at Ready standalone, and every icon loads at its size", async ({
  page,
}) => {
  await page.goto("/");
  const links = await page.evaluate(() => ({
    manifest: document.querySelector('link[rel="manifest"]')?.getAttribute("href") ?? null,
    apple: document.querySelector('link[rel="apple-touch-icon"]')?.getAttribute("href") ?? null,
    title:
      document.querySelector('meta[name="apple-mobile-web-app-title"]')?.getAttribute("content") ??
      null,
  }));
  expect(links).toEqual({
    manifest: "/manifest.webmanifest",
    apple: "/icon-180.png",
    title: "Task app",
  });

  const manifest = await page.evaluate(async () => {
    const answer = await fetch("/manifest.webmanifest");
    return { status: answer.status, body: (await answer.json()) as Record<string, unknown> };
  });
  expect(manifest.status).toBe(200);
  expect(manifest.body).toMatchObject({
    name: "Task app",
    short_name: "Task app",
    start_url: "/ready",
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#ffffff",
  });
  expect(manifest.body["icons"]).toEqual([
    { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
    { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
    {
      src: "/icon-maskable-512.png",
      sizes: "512x512",
      type: "image/png",
      purpose: "maskable",
    },
  ]);

  for (const icon of [
    { src: "/icon-180.png", width: 180, height: 180 },
    { src: "/icon-192.png", width: 192, height: 192 },
    { src: "/icon-512.png", width: 512, height: 512 },
    { src: "/icon-maskable-512.png", width: 512, height: 512 },
  ]) {
    const answer = await page.evaluate(async (src) => {
      const response = await fetch(src);
      const buffer = await response.arrayBuffer();
      return {
        status: response.status,
        type: response.headers.get("content-type"),
        bytes: [...new Uint8Array(buffer)],
      };
    }, icon.src);
    expect(answer.status, icon.src).toBe(200);
    expect(answer.type, icon.src).toContain("image/png");
    const bytes = new Uint8Array(answer.bytes);
    expect(
      pngSize(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)),
    ).toEqual({
      width: icon.width,
      height: icon.height,
    });
  }
});

test("AC-010.9 Settings shows the Home Screen steps for the device it is on", async ({
  page,
  expectAccessible,
}, testInfo) => {
  await signUpByHand(page);
  await openSettings(page);
  await expect(page.getByRole("heading", { name: "Add to Home Screen" })).toBeVisible();
  const name = testInfo.project.name;
  const words =
    name === "phone"
      ? "Tap Share, then Add to Home Screen"
      : name === "phone-android"
        ? "Tap ⋮, then Add to Home screen, then Install"
        : "Chrome and Edge on a computer can install it from the address bar";
  await expect(page.getByText(words, { exact: true })).toBeVisible();
  await expect(page.getByText("You're using the Home Screen app")).toHaveCount(0);
  await expectAccessible();
});

test("AC-010.9 when opened from the Home Screen, Settings says You're using the Home Screen app", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "standalone", {
      configurable: true,
      get: () => true,
    });
  });
  await signUpByHand(page);
  await openSettings(page);
  await expect(page.getByText("You're using the Home Screen app")).toBeVisible();
});
