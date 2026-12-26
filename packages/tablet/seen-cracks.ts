// Ground drying till it cracks and brought back by rain, as seen (increment_65eb472ddaaf, ADR-0045 D1): builds the game, opens
// it on a fixed seed with the drawing's clock held, greens the land where she starts and leaves it in the sun till it cracks. It
// shoots the cracked land in the game at 1280x800 and at her tablet's 1.5 device pixel ratio, and close up; and the
// cracks coming in and, once she switches on the rain, going again, moment by moment.
//
//   node packages/tablet/seen-cracks.ts [out dir] [chrome path] [--root <packages/tablet of another checkout>]
//
// Writes cracks-game.jpg, cracks-game-tablet.jpg, cracks-close.jpg, cracks-edge.jpg, cracks-come.jpg and cracks-go.jpg.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium, type Page } from "playwright";
import { build, preview } from "vite";

import { TICK_HZ } from "@little-forest/meadow/clock";
import { DAY_SECONDS } from "@little-forest/meadow/day";
import { CRACKS_FROM } from "@little-forest/meadow/meadow";

const [WIDTH, HEIGHT] = [1280, 800];
// The close pictures are cut from a screen this many times bigger, which shows the same forest, only nearer.
const NEARER = 2.5;
// The land is shot this long after it was greened, cracked wide and its first sand coming.
const CRACKED_AT = CRACKS_FROM + 60;
// The cracks are shot coming in from this long after it (the driest land goes first), and every so often; and going, this often after the rain starts.
const COME_FROM = CRACKS_FROM - 46;
const COME_EVERY = 4;
const GO_EVERY = 3;
const MOMENTS = 12;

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
const run = (page: Page, seconds: number): Promise<unknown> => game(page, `g.advance(${seconds * TICK_HZ}); g.run(1 / 30);`);

async function open(scale: number, nearer: number, touch: boolean): Promise<Page> {
  const page = await browser.newPage({ viewport: { width: WIDTH * nearer, height: HEIGHT * nearer }, deviceScaleFactor: scale, hasTouch: touch, isMobile: touch });
  page.on("console", (message) => message.type() === "error" && console.log(message.text()));
  await page.goto(`${url}?seed=7&ticks=60&foxes=0`);
  await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
  await page.waitForTimeout(800);
  await game(page, `const { x, y } = g.spirit; for (let dy = -12; dy <= 12; dy += 2) for (let dx = -12; dx <= 12; dx += 2) g.meadow.green(x + dx, y + dy); g.lightAt(${0.4 * DAY_SECONDS}); g.run(1 / 30);`);
  return page;
}
const shoot = async (page: Page, clip?: { x: number; y: number; width: number; height: number }): Promise<Buffer> => {
  await page.waitForTimeout(300);
  return page.screenshot({ type: "jpeg", quality: 88, ...(clip && { clip }) });
};
const keep = (file: string, shot: Buffer): void => writeFileSync(path.join(out, file), shot);

async function shootGame(name: string, scale: number, touch: boolean): Promise<void> {
  const page = await open(scale, 1, touch);
  await run(page, CRACKED_AT);
  keep(`cracks-game${name}.jpg`, await shoot(page));
  await page.close();
}

async function shootClose(): Promise<void> {
  const page = await open(1, NEARER, false);
  await run(page, CRACKED_AT);
  const [width, height] = [1200, 750];
  const near = (x: number, y: number) => ({ x: x * WIDTH * NEARER - width / 2, y: y * HEIGHT * NEARER - height / 2, width, height });
  keep("cracks-close.jpg", await shoot(page, near(0.25, 0.35)));
  keep("cracks-edge.jpg", await shoot(page, near(0.42, 0.55)));
  await page.close();
}

async function shootChange(): Promise<void> {
  const page = await open(1, 1, false);
  await run(page, COME_FROM);
  const shots: string[] = [];
  const moments = async (every: number): Promise<void> => {
    for (let shot = 0; shot < MOMENTS; shot += 1) {
      shots.push(`data:image/jpeg;base64,${(await shoot(page, { x: 160, y: 100, width: 640, height: 400 })).toString("base64")}`);
      for (let tenth = 0; tenth < every * TICK_HZ; tenth += 1) await run(page, 1 / TICK_HZ);
    }
  };
  const sheet = async (file: string): Promise<void> => {
    const laid = await browser.newPage({ viewport: { width: 1920, height: 900 } });
    await laid.setContent(`<style>body{margin:0;display:grid;grid-template-columns:repeat(4,480px)}img{width:480px;height:300px;display:block}</style>${shots.splice(0).map((shot) => `<img src="${shot}">`).join("")}`);
    await laid.waitForTimeout(300);
    keep(file, await laid.screenshot({ type: "jpeg", quality: 88 }));
    await laid.close();
  };
  await moments(COME_EVERY);
  await sheet("cracks-come.jpg");
  await game(page, "g.meadow.switchTo('rain');");
  await moments(GO_EVERY);
  await sheet("cracks-go.jpg");
  await page.close();
}

await Promise.all([shootGame("", 1, false), shootGame("-tablet", 1.5, true), shootClose(), shootChange()]);
await browser.close();
await new Promise<void>((resolve) => server.httpServer.close(() => resolve()));
rmSync(dist, { recursive: true, force: true });
console.log("shot");
