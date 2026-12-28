// The moon and stars as seen (increment_375f1828cf1d, ADR-0045 D1): builds the game, opens it on a fixed seed with the
// drawing's clock held, greens the land round her and lights it as the middle of the night. It shoots the game at 1280x800 and
// at her tablet's 1.5 device pixel ratio, both the moon and some stars close up, and the night coming on and going.
//
//   node packages/tablet/seen-night-sky.ts [out dir] [chrome path]
//
// Writes night-game.jpg, night-game-tablet.jpg, moon-close.jpg, stars-close.jpg and night-change.jpg.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import type { Page } from "playwright";
import { build, preview } from "vite";

import { openChrome } from "@little-forest/look-and-sound/capture-chrome";
import { DAY_SECONDS, DUSK_SECONDS, NIGHT_SECONDS } from "@little-forest/meadow/day";

const [WIDTH, HEIGHT] = [1280, 800];
// The close pictures are cut from a screen this many times bigger, which shows the same forest, only nearer.
const NEARER = 2.5;
const NIGHTFALL = DAY_SECONDS + DUSK_SECONDS;
// The change is shot at these seconds after full night starts.
const MOMENTS = [-24, -18, -12, 0, NIGHT_SECONDS / 2, NIGHT_SECONDS + 4, NIGHT_SECONDS + 7, NIGHT_SECONDS + 10];

const [out = ".", chrome = "/usr/bin/google-chrome"] = process.argv.slice(2);
mkdirSync(out, { recursive: true });

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-seen-"));
await build({ root, configFile: path.join(root, "vite.config.ts"), logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const url = server.resolvedUrls?.local[0];
if (url === undefined) throw new Error("the preview server has no address");
const browser = await openChrome(chrome);

const game = (page: Page, body: string): Promise<unknown> => page.evaluate((text) => new Function("g", text)((window as unknown as { littleForest: unknown }).littleForest), body);
const lit = (page: Page, seconds: number): Promise<unknown> => game(page, `g.lightAt(${seconds}); g.run(1 / 30);`);

async function open(scale: number, nearer: number, touch: boolean): Promise<Page> {
  const page = await browser.newPage({ viewport: { width: WIDTH * nearer, height: HEIGHT * nearer }, deviceScaleFactor: scale, hasTouch: touch, isMobile: touch });
  await page.goto(`${url}?seed=7&ticks=60&foxes=0`);
  await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
  await page.waitForTimeout(800);
  await game(page, "const { x, y } = g.spirit; for (let dy = -12; dy <= 12; dy += 2) for (let dx = -12; dx <= 12; dx += 2) g.meadow.green(x + dx, y + dy); g.run(1 / 30);");
  await lit(page, NIGHTFALL + NIGHT_SECONDS / 2);
  return page;
}
const shoot = async (page: Page, clip?: { x: number; y: number; width: number; height: number }): Promise<Buffer> => {
  await page.waitForTimeout(300);
  return page.screenshot({ type: "jpeg", quality: 88, ...(clip && { clip }) });
};
const keep = (file: string, shot: Buffer): void => writeFileSync(path.join(out, file), shot);

async function shootGame(name: string, scale: number, touch: boolean): Promise<void> {
  const page = await open(scale, 1, touch);
  keep(`night-game${name}.jpg`, await shoot(page));
  await page.close();
}

async function shootClose(): Promise<void> {
  const page = await open(1, NEARER, false);
  const [width, height] = [1000, 700];
  keep("moon-close.jpg", await shoot(page, { x: WIDTH * NEARER - width, y: 0, width, height }));
  keep("stars-close.jpg", await shoot(page, { x: 0.15 * WIDTH * NEARER, y: 0, width, height }));
  await page.close();
}

async function shootChange(): Promise<void> {
  const page = await open(1, 1, false);
  const shots: string[] = [];
  for (const moment of MOMENTS) {
    await lit(page, NIGHTFALL + moment);
    shots.push(`data:image/jpeg;base64,${(await shoot(page)).toString("base64")}`);
  }
  const sheet = await browser.newPage({ viewport: { width: 1920, height: 600 } });
  await sheet.setContent(`<style>body{margin:0;display:grid;grid-template-columns:repeat(4,480px)}img{width:480px;height:300px;display:block}</style>${shots.map((shot) => `<img src="${shot}">`).join("")}`);
  await sheet.waitForTimeout(300);
  keep("night-change.jpg", await sheet.screenshot({ type: "jpeg", quality: 88 }));
  await sheet.close();
  await page.close();
}

await Promise.all([shootGame("", 1, false), shootGame("-tablet", 1.5, true), shootClose(), shootChange()]);
await browser.close();
await new Promise<void>((resolve) => server.httpServer.close(() => resolve()));
rmSync(dist, { recursive: true, force: true });
console.log("shot");
