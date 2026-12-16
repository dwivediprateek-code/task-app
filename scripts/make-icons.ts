import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright-core";

const publicDir = join(import.meta.dirname, "../src/web/public");
const svg = readFileSync(join(publicDir, "icon.svg"), "utf8");
const browser = await chromium.launch();

async function render(size: number, html: string, file: string): Promise<void> {
  const page = await browser.newPage({
    viewport: { width: size, height: size },
    deviceScaleFactor: 1,
  });
  await page.setContent(html);
  const png = await page.screenshot({ type: "png", omitBackground: true });
  writeFileSync(join(publicDir, file), png);
  await page.close();
}

try {
  const full = (markup: string) =>
    `<!doctype html><style>html,body{margin:0;width:100%;height:100%;overflow:hidden}svg{display:block;width:100%;height:100%}</style>${markup}`;
  await render(180, full(svg), "icon-180.png");
  await render(192, full(svg), "icon-192.png");
  await render(512, full(svg), "icon-512.png");
  const maskable = `<!doctype html><style>html,body{margin:0;width:100%;height:100%;overflow:hidden;background:#1B2938}body{display:grid;place-items:center}svg{display:block;width:80%;height:80%}</style>${svg}`;
  await render(512, maskable, "icon-maskable-512.png");
} finally {
  await browser.close();
}
