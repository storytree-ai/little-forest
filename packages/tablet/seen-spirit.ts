// The forest spirit as seen (ADR-0032 D7): builds the game, opens it at 1280x800 on a fixed seed, greens the glade and
// grows it lush until a rabbit comes, and screenshots the spirit standing among them and the plants, then mid-run on its way to a far
// tap, then a strip of the run's frames close up, on the desktop (1x) and at her tablet's 1.5 device pixel ratio. Then
// it sets the old round lavender ghost (a crop of an earlier picture of the game, docs/seen/forest by default) beside
// the new spirit standing and running, as big as the tablet draws them.
//
//   node packages/tablet/seen-spirit.ts [out dir] [chrome path] [old picture]
//
// Writes spirit-standing.png, spirit-running.png (desktop), spirit-standing-tablet.png, spirit-running-tablet.png,
// spirit-run-frames.png and spirit-beside-old.png; docs/seen/spirit holds them. It exits non-zero unless the spirit
// runs on its way and stands where it was sent, with rabbits about.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium, type Page } from "playwright";
import { Vector3 } from "three";
import { build, preview } from "vite";

import { buildMeadowStage } from "@little-forest/look-and-sound/meadow-stage";
import { MEADOW_SIZE } from "@little-forest/meadow/meadow";

const WIDTH = 1280;
const HEIGHT = 800;
const out = process.argv[2] ?? ".";
const chrome = process.argv[3] ?? "/usr/bin/google-chrome";
const root = fileURLToPath(new URL(".", import.meta.url));
const old = process.argv[4] ?? path.join(root, "../../docs/seen/forest/play-desktop-600.png");
// Where the old ghost stood in that picture, at the meadow's middle, in its CSS px.
const OLD_AT = { x: 640, y: 372 };

const dist = mkdtempSync(path.join(tmpdir(), "little-forest-spirit-"));
await build({ root, logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const url = server.resolvedUrls?.local[0];
if (url === undefined) throw new Error("the preview server has no address");

type Game = {
  meadow: import("@little-forest/meadow/meadow").Meadow;
  rabbits: import("@little-forest/animals/rabbits").Rabbits;
  spirit: import("@little-forest/hands/spirit").Spirit;
  advance(ticks: number): void;
  freeze(held: boolean): void;
};

const stage = buildMeadowStage();
stage.resize(WIDTH, HEIGHT);
stage.camera.updateMatrixWorld();
const screen = (x: number, y: number, lift = 0) => {
  const p = new Vector3(x - MEADOW_SIZE / 2, lift, y - MEADOW_SIZE / 2).project(stage.camera);
  return { x: ((p.x + 1) / 2) * WIDTH, y: ((1 - p.y) / 2) * HEIGHT };
};
// A box round the spirit, in CSS px, kept on the screen.
const round = (x: number, y: number, width: number, height: number) => {
  const at = screen(x, y, 0.5);
  return { x: Math.min(WIDTH - width, Math.max(0, at.x - width / 2)), y: Math.min(HEIGHT - height, Math.max(0, at.y - height / 2)), width, height };
};

const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ["--ignore-gpu-blocklist", "--use-gl=angle"] });
const failures: string[] = [];
const check = (ok: boolean, said: string) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${said}`);
  if (!ok) failures.push(said);
};

// The glade greened where a dozen blooms go in (a fresh forest opens mostly dirt, her flowers go only on green, and a
// rabbit comes only once she has greened), moved on until a rabbit is at work; the spirit sent to stand among them.
async function lush(page: Page): Promise<{ rabbits: number }> {
  await page.goto(`${url}?seed=7&ticks=300`);
  await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
  await page.waitForTimeout(500);
  const seen = await page.evaluate(() => {
    const { meadow, rabbits, advance, spirit } = (window as unknown as { littleForest: Game }).littleForest;
    const spots = Array.from({ length: 12 }, (_, k) => [20.6 + (k % 4) * 2.1, 21 + Math.floor(k / 4) * 2.2] as const);
    for (const [x, y] of spots) meadow.green(x, y);
    for (const [x, y] of spots) {
      const flower = meadow.plantFlower(x, y);
      if (flower >= 0) meadow.flowerGrowth[flower] = 1;
    }
    for (let tick = 0; tick < 1200 && rabbits.count < 1; tick += 1) advance(1);
    advance(300);
    spirit.goTo(22.4, 25.6, () => {});
    return { rabbits: rabbits.count };
  });
  await page.waitForTimeout(2500);
  return seen;
}

async function spiritAt(page: Page): Promise<{ x: number; y: number; travelling: boolean }> {
  return page.evaluate(() => {
    const { spirit } = (window as unknown as { littleForest: Game }).littleForest;
    return { x: spirit.x, y: spirit.y, travelling: spirit.travelling };
  });
}

// Lets the clock run a moment, then holds it (the spirit where it is, in the pose it was in) and waits for a draw.
async function moment(page: Page, wait: number): Promise<void> {
  await page.evaluate(() => (window as unknown as { littleForest: Game }).littleForest.freeze(false));
  await page.waitForTimeout(wait);
  await page.evaluate(() => (window as unknown as { littleForest: Game }).littleForest.freeze(true));
  await page.waitForTimeout(200);
}

// Sends it running a long way across the screen, and holds it on its way.
async function running(page: Page, wait: number): Promise<void> {
  await page.evaluate(() => (window as unknown as { littleForest: Game }).littleForest.spirit.goTo(31, 22, () => {}));
  await moment(page, wait);
}

const pictures: Record<string, Buffer> = {};
for (const [name, scale] of [["", 1], ["-tablet", 1.5]] as const) {
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: scale, hasTouch: scale > 1 });
  const { rabbits } = await lush(page);
  const standing = await spiritAt(page);
  check(rabbits >= 1, `rabbits about (${rabbits})${name}`);
  check(!standing.travelling && Math.hypot(standing.x - 22.4, standing.y - 25.6) < 0.01, `the spirit stands where it was sent${name}`);
  const still = await page.screenshot();
  writeFileSync(path.join(out, `spirit-standing${name}.png`), still);
  pictures[`standing${name}`] = await crop(still, scale, round(standing.x, standing.y, 120, 120));
  await running(page, 450);
  const { picture, at: midway } = await caught(page);
  writeFileSync(path.join(out, `spirit-running${name}.png`), picture);
  check(midway.travelling, `the spirit is on its way, running${name} (${midway.x.toFixed(2)}, ${midway.y.toFixed(2)})`);
  pictures[`running${name}`] = await crop(picture, scale, round(midway.x, midway.y, 120, 120));
  if (scale > 1) {
    // The run's frames as the tablet draws them: the spirit sent back the other way, held a few times on its way.
    const frames: Buffer[] = [];
    await page.evaluate(() => (window as unknown as { littleForest: Game }).littleForest.spirit.goTo(16, 25, () => {}));
    for (let k = 0; k < 6; k += 1) {
      await moment(page, 70);
      const { picture: frame, at } = await caught(page);
      frames.push(await crop(frame, scale, round(at.x, at.y, 120, 120)));
    }
    pictures.frames = await strip(frames.map((frame) => ({ picture: frame, said: "" })));
  }
  await page.close();
}

// A screenshot of the spirit, and where it was: halfway between before and after the shot.
async function caught(page: Page): Promise<{ picture: Buffer; at: { x: number; y: number; travelling: boolean } }> {
  const before = await spiritAt(page);
  const picture = await page.screenshot();
  const after = await spiritAt(page);
  return { picture, at: { x: (before.x + after.x) / 2, y: (before.y + after.y) / 2, travelling: before.travelling } };
}

// A box of a screenshot taken at this device pixel ratio, the box in CSS px.
async function crop(picture: Buffer, scale: number, box: { x: number; y: number; width: number; height: number }): Promise<Buffer> {
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: scale });
  await page.setContent(`<style>body{margin:0}</style><img src="data:image/png;base64,${picture.toString("base64")}" style="width:${WIDTH}px;height:${HEIGHT}px">`);
  const part = await page.screenshot({ clip: box });
  await page.close();
  return part;
}

// Pictures in a row, each with a few words under it for Mick.
async function strip(items: { picture: Buffer; said: string }[]): Promise<Buffer> {
  const page = await browser.newPage({ viewport: { width: 200 * items.length, height: 240 }, deviceScaleFactor: 1 });
  const cells = items
    .map(({ picture, said }) => `<figure><img src="data:image/png;base64,${picture.toString("base64")}"><figcaption>${said}</figcaption></figure>`)
    .join("");
  await page.setContent(
    `<style>body{margin:0;display:flex;background:#222;font:14px sans-serif;color:#eee}figure{margin:10px;width:180px;text-align:center}img{width:180px;height:180px;image-rendering:pixelated}</style>${cells}`,
  );
  const picture = await page.screenshot();
  await page.close();
  return picture;
}

writeFileSync(path.join(out, "spirit-run-frames.png"), pictures.frames!);
const oldGhost = await crop(readFileSync(old), 1.5, { x: OLD_AT.x - 60, y: OLD_AT.y - 60, width: 120, height: 120 });
writeFileSync(
  path.join(out, "spirit-beside-old.png"),
  await strip([
    { picture: oldGhost, said: "before: the round ghost" },
    { picture: pictures["standing-tablet"]!, said: "now: standing" },
    { picture: pictures["running-tablet"]!, said: "now: running" },
  ]),
);
await browser.close();
server.httpServer.close();
rmSync(dist, { recursive: true, force: true });
if (failures.length > 0) process.exit(1);
