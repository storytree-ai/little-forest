// The rain clouds and the falling rain as seen (increment_5019b9fd9bb1, ADR-0045 D1): builds the game, opens it on a fixed
// seed with the drawing's clock held, and turns the weather to rain and back. It shoots three minutes' rain in the game at
// 1280x800 and at her tablet's 1.5 device pixel ratio, by day and by night; the clouds, the rain round her and the rain on a
// pool close up; and the rain gathering and clearing, moment by moment.
//
//   node packages/tablet/seen-rain.ts [out dir] [chrome path] [--root <packages/tablet of another checkout>]
//
// Writes rain-game.jpg, rain-game-tablet.jpg, rain-night.jpg, rain-clouds.jpg, rain-close.jpg, rain-pool.jpg and rain-change.jpg.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium, type Page } from "playwright";
import { build, preview } from "vite";

import { TICK_HZ } from "@little-forest/meadow/clock";
import { DAWN_SECONDS, CYCLE_SECONDS } from "@little-forest/meadow/day";

const [WIDTH, HEIGHT] = [1280, 800];
// The close pictures are cut from a screen this many times bigger, which shows the same forest, only nearer.
const NEARER = 2.5;
// The change is shot at these seconds after her tap, to rain and then back to sun.
const MOMENTS = [0.07, 0.2, 0.35, 0.5, 0.8, 1.3];

const args = process.argv.slice(2);
const rootAt = args.indexOf("--root");
const root = rootAt >= 0 ? path.resolve(args.splice(rootAt, 2)[1]!) : fileURLToPath(new URL(".", import.meta.url));
const [out = ".", chrome = "/usr/bin/google-chrome"] = args;
mkdirSync(out, { recursive: true });

const dist = mkdtempSync(path.join(tmpdir(), "little-forest-seen-"));
await build({ root, configFile: path.join(root, "vite.config.ts"), logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const url = server.resolvedUrls?.local[0];
if (url === undefined) throw new Error("the preview server has no address");
const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-gl=angle", "--use-angle=vulkan"] });

const game = (page: Page, body: string): Promise<unknown> => page.evaluate((text) => new Function("g", text)((window as unknown as { littleForest: unknown }).littleForest), body);

async function open(scale: number, nearer: number, touch: boolean): Promise<Page> {
  const page = await browser.newPage({ viewport: { width: WIDTH * nearer, height: HEIGHT * nearer }, deviceScaleFactor: scale, hasTouch: touch, isMobile: touch });
  await page.goto(`${url}?seed=7&ticks=60&foxes=0`);
  await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
  await page.waitForTimeout(800);
  await game(page, "const { x, y } = g.spirit; for (let dy = -12; dy <= 12; dy += 2) for (let dx = -12; dx <= 12; dx += 2) g.meadow.green(x + dx, y + dy); g.run(1 / 30);");
  return page;
}
const rained = (page: Page): Promise<unknown> => game(page, `g.play.switchWeather(); g.run(4); g.advance(${3 * 60 * TICK_HZ}); g.run(2);`);
const shoot = async (page: Page, clip?: { x: number; y: number; width: number; height: number }): Promise<Buffer> => {
  await page.waitForTimeout(300);
  return page.screenshot({ type: "jpeg", quality: 88, ...(clip && { clip }) });
};
const keep = (file: string, shot: Buffer): void => writeFileSync(path.join(out, file), shot);

async function shootGame(name: string, scale: number, touch: boolean): Promise<void> {
  const page = await open(scale, 1, touch);
  await rained(page);
  keep(`rain-game${name}.jpg`, await shoot(page));
  if (!touch) {
    await game(page, `g.lightAt(${CYCLE_SECONDS - DAWN_SECONDS - 5}); g.run(1 / 30);`);
    keep("rain-night.jpg", await shoot(page));
  }
  await page.close();
}

async function shootClose(): Promise<void> {
  const page = await open(1, NEARER, false);
  await rained(page);
  const [width, height] = [1200, 750];
  const near = (x: number, y: number) => ({ x: Math.max(0, x * WIDTH * NEARER - width / 2), y: Math.max(0, y * HEIGHT * NEARER - height / 2), width, height });
  keep("rain-clouds.jpg", await shoot(page, near(0.45, 0)));
  keep("rain-close.jpg", await shoot(page, near(0.5, 0.46)));
  keep("rain-pool.jpg", await shoot(page, near(0.12, 0.6)));
  await page.close();
}

async function shootChange(): Promise<void> {
  const page = await open(1, 1, false);
  const shots: string[] = [];
  for (let way = 0; way < 2; way += 1) {
    await game(page, "g.play.switchWeather();");
    let at = 0;
    for (const moment of MOMENTS) {
      const frames = Math.round((moment - at) * 30);
      at += frames / 30;
      await game(page, `g.run(${frames} / 30);`);
      shots.push(`data:image/jpeg;base64,${(await shoot(page)).toString("base64")}`);
    }
    await game(page, "g.run(2);");
  }
  const sheet = await browser.newPage({ viewport: { width: 1920, height: 800 } });
  await sheet.setContent(`<style>body{margin:0;display:grid;grid-template-columns:repeat(6,320px)}img{width:320px;height:200px;display:block}</style>${shots.map((shot) => `<img src="${shot}">`).join("")}`);
  await sheet.setViewportSize({ width: 1920, height: 400 });
  await sheet.waitForTimeout(300);
  keep("rain-change.jpg", await sheet.screenshot({ type: "jpeg", quality: 90 }));
  await sheet.close();
  await page.close();
}

await Promise.all([shootGame("", 1, false), shootGame("-tablet", 1.5, true), shootClose(), shootChange()]);
await browser.close();
await new Promise<void>((resolve) => server.httpServer.close(() => resolve()));
rmSync(dist, { recursive: true, force: true });
console.log("shot");
