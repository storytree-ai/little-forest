// The land and its water, as seen (ADR-0039): builds the game and opens it on a fixed seed with the meadow held still,
// on a desktop (1280x800, a mouse) and at her tablet's size (1280x800 CSS at a 1.5 device pixel ratio, touch), and
// plays it through Chrome's input. It shoots the weather's switch, her only control; sets a wide,
// soft hollow in open ground near the middle of the screen, its floor well down, and a round hill further off (no control
// of hers shapes the land: ADR-0043 D1); walks her to the hollow; switches on the rain
// in the top-left corner and moves the meadow on a minute and a half (window.littleForest.advance), and it runs into the
// hole and the low ground and pools; leaves it on for ten minutes more, and the pools widen but the land is not flooded away
// (ADR-0040 D3, ADR-0043 D4); and opens a second game on another seed, on other natural heights. It checks the
// meadow (the hole's floor lower and the land round it higher, the hill higher; the hole wet after rain, the
// pools in the low ground; more water after the rain kept up, but hardly any deep outside the hole and most of the land dry;
// the two lands different)
// and the pictures (the hole and the widened pools blue on screen).
//
//   node packages/tablet/seen-water.ts [out dir] [chrome path] [--profiles desktop,tablet]
//
// Writes <profile>-land-*.png, and exits non-zero if a check fails.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import type { CDPSession, Page } from "playwright";
import { Vector3 } from "three";
import { build, preview } from "vite";

import { CONTROLS, createTray } from "@little-forest/hands/tray";
import { openChrome } from "@little-forest/look-and-sound/capture-chrome";
import { buildMeadowStage } from "@little-forest/look-and-sound/meadow-stage";
import { sceneryPieces } from "@little-forest/look-and-sound/scenery";
import { TICK_HZ } from "@little-forest/meadow/clock";
import { createMeadow, MEADOW_SIZE } from "@little-forest/meadow/meadow";
import { FLOODED } from "@little-forest/meadow/water";

import { pixelsOf } from "./pixels.ts";

const WIDTH = 1280;
const HEIGHT = 800;
const SEED = 7;
// As land.test.ts holds the land to: the share of the pools that lie in the lower half of the land, and the most of the
// land ten minutes of rain may cover.
const LOW_SHARE = 0.9;
const MOSTLY_DRY = 0.35;
// The hole reaches this far from its middle, in cells: water may stand deep in it.
const HOLE_REACH = 4;
const flag = (name: string, fallback: string): string => {
  const at = process.argv.indexOf(`--${name}`);
  return at > 0 ? process.argv[at + 1]! : fallback;
};
const positional = process.argv.slice(2).filter((arg, k, all) => !arg.startsWith("--") && !all[k - 1]?.startsWith("--"));
const out = positional[0] ?? ".";
const chrome = positional[1] ?? "/usr/bin/google-chrome";

interface Profile {
  name: string;
  scale: number;
  touch: boolean;
}
const PROFILES: Profile[] = [
  { name: "desktop", scale: 1, touch: false },
  { name: "tablet", scale: 1.5, touch: true },
];
const wanted = flag("profiles", PROFILES.map((p) => p.name).join(",")).split(",");

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-seen-"));
await build({ root, logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const url = server.resolvedUrls?.local[0];
if (url === undefined) throw new Error("the preview server has no address");
const browser = await openChrome(chrome);

type Point = { x: number; y: number };
// Where each point of the meadow shows on the screen, through the game's own camera.
const stage = buildMeadowStage();
stage.resize(WIDTH, HEIGHT);
stage.camera.updateMatrixWorld();
const land = createMeadow({ seed: SEED });
// At the height the land opens with, or at the height given, where the check has dug or raised it.
const screen = (x: number, y: number, height = land.heightAt(x, y)): Point => {
  const p = new Vector3(x - MEADOW_SIZE / 2, height, y - MEADOW_SIZE / 2).project(stage.camera);
  return { x: ((p.x + 1) / 2) * WIDTH, y: ((1 - p.y) / 2) * HEIGHT };
};
const buttons = createTray().layout(WIDTH, HEIGHT);
const middleOf = (control: string): Point => {
  const b = buttons.find((button) => button.control === control)!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};
const inSight = (p: Point) => p.x > 160 && p.y > 160 && p.x < WIDTH - 160 && p.y < HEIGHT - 100;

// Where the hollow goes: open ground near the middle of the screen, clear of the forest's still things; and where the
// hill goes, open ground five or more cells off it.
const still = sceneryPieces(MEADOW_SIZE);
const open = (x: number, y: number, room: number) => still.every((piece) => Math.hypot(piece.x - x, piece.y - y) > room);
const byMiddle = (a: Point, b: Point) => Math.hypot(screen(a.x, a.y).x - WIDTH / 2, screen(a.x, a.y).y - HEIGHT / 2) - Math.hypot(screen(b.x, b.y).x - WIDTH / 2, screen(b.x, b.y).y - HEIGHT / 2);
const spots: Point[] = [];
for (let y = 4.5; y < MEADOW_SIZE - 4; y += 1) for (let x = 4.5; x < MEADOW_SIZE - 4; x += 1) if (open(x, y, 2) && inSight(screen(x, y))) spots.push({ x, y });
spots.sort(byMiddle);
const hole = spots[0]!;
const hill = spots.find((p) => Math.hypot(p.x - hole.x, p.y - hole.y) >= 5)!;
const cellOf = (p: Point) => Math.floor(p.y) * MEADOW_SIZE + Math.floor(p.x);
console.log(`the hole at (${hole.x}, ${hole.y}); the hill at (${hill.x}, ${hill.y})`);

const failures: string[] = [];

async function session(profile: Profile): Promise<void> {
  const context = await browser.newContext({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: profile.scale, hasTouch: profile.touch, isMobile: profile.touch });
  const page: Page = await context.newPage();
  const cdp: CDPSession = await context.newCDPSession(page);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${url}?map=48&seed=${SEED}&ticks=60`);
  await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
  await page.waitForTimeout(1000);

  const check = (ok: boolean, said: string) => {
    console.log(`${ok ? "ok  " : "FAIL"} [${profile.name}] ${said}`);
    if (!ok) failures.push(`[${profile.name}] ${said}`);
  };
  const game = <T>(body: string, a: unknown = null): Promise<T> =>
    page.evaluate(([text, arg]) => new Function("g", "a", text)((window as unknown as { littleForest: unknown }).littleForest, arg), [body, a] as const) as Promise<T>;
  const onLand = async (p: Point): Promise<Point> => screen(p.x, p.y, await game<number>("return g.meadow.heightAt(a.x, a.y)", { x: p.x, y: p.y }));
  // Shoots the game as she sees it (or a clip of it, in CSS pixels), and returns its pixels for their colours to be read.
  const shot = async (name: string, clip?: { x: number; y: number; width: number; height: number }): Promise<{ data: Buffer; width: number }> => {
    const png = await page.screenshot(clip === undefined ? {} : { clip });
    writeFileSync(path.join(out, `${profile.name}-land-${name}.png`), png);
    return { data: await pixelsOf(page, png), width: Math.round((clip?.width ?? WIDTH) * profile.scale) };
  };
  // Blue's share of the pixels' colour in a disc of the screen, in CSS pixels.
  const blue = (pixels: { data: Buffer; width: number }, at: Point, radius: number): number => {
    const s = profile.scale;
    let [sum, n] = [0, 0];
    for (let y = Math.round((at.y - radius) * s); y <= (at.y + radius) * s; y += 1) {
      for (let x = Math.round((at.x - radius) * s); x <= (at.x + radius) * s; x += 1) {
        if ((x / s - at.x) ** 2 + (y / s - at.y) ** 2 > radius * radius) continue;
        const k = (y * pixels.width + x) * 4;
        sum += pixels.data[k + 2]! / (pixels.data[k]! + pixels.data[k + 1]! + pixels.data[k + 2]! + 1);
        n += 1;
      }
    }
    return sum / n;
  };
  async function tap(at: Point, settle = 1500, wait = true): Promise<void> {
    if (profile.touch) {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ ...at, id: 1, radiusX: 6, radiusY: 6 }] });
      await page.waitForTimeout(80);
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    } else {
      await page.mouse.click(at.x, at.y, { delay: 80 });
    }
    await page.waitForTimeout(settle);
    if (!wait) return;
    // The spirit moves by the drawing's frames: wait until it has done what she sent it to.
    await page.waitForFunction(() => {
      const { spirit } = (window as unknown as { littleForest: { spirit: { travelling: boolean; dancing: number } } }).littleForest;
      return !spirit.travelling && spirit.dancing < 0;
    }, null, { timeout: 30_000 });
  }
  const advance = async (ticks: number): Promise<void> => {
    await game("g.advance(a)", ticks);
    await page.waitForTimeout(600);
  };
  const clipAt = (p: Point, width = 440, height = 280) => ({ x: Math.max(0, p.x - width / 2), y: Math.max(0, p.y - height / 2), width, height });

  // 1. Her one control: the weather's switch, with nothing to green, dig or raise the land.
  check(CONTROLS.join(" ") === "weather", `her controls: ${CONTROLS.join(", ")}`);
  const fresh = await shot("01-start");
  const ring = (p: Point, away: number) => [[away, 0], [-away, 0], [0, away], [0, -away]].map(([dx, dy]) => cellOf({ x: p.x + dx!, y: p.y + dy! }));
  const heights = (cells: number[]) => game<number[]>("return a.map((c) => g.meadow.height[c])", cells);

  // 2. The land lowered three times in open ground: a wide, soft hollow, its floor well down, and no rim round it.
  const [floorBefore, ...edgeBefore] = await heights([cellOf(hole), ...ring(hole, 2)]);
  await game("for (let k = 0; k < 3; k += 1) g.meadow.lower(a.x, a.y)", hole);
  await page.waitForTimeout(400);
  const [floor, ...round] = await heights([cellOf(hole), ...ring(hole, 2)]);
  check(floor! < floorBefore! - 0.4, `the hole's floor is down ${(floorBefore! - floor!).toFixed(2)} cells`);
  check(round.every((h) => h > floor! + 0.3), `the ground round it stands above its floor (${round.map((h) => (h - floor!).toFixed(2)).join(", ")})`);
  check(round.every((h, k) => h < edgeBefore[k]! - 0.1), `and is lower too, two cells out, with no rim (${round.map((h, k) => (edgeBefore[k]! - h).toFixed(2)).join(", ")} down)`);
  check((await game<number>("return g.meadow.open[a]", cellOf(hole))) === 0, "and it is dry");
  await shot("02-hole", clipAt(await onLand(hole)));

  // 3. Raised three times further off: a round hill.
  const [topBefore] = await heights([cellOf(hill)]);
  await game("for (let k = 0; k < 3; k += 1) g.meadow.raise(a.x, a.y)", hill);
  await page.waitForTimeout(400);
  const [top, ...foot] = await heights([cellOf(hill), ...ring(hill, 3)]);
  check(top! > topBefore! + 0.4, `the hill's top is up ${(top! - topBefore!).toFixed(2)} cells`);
  check(foot.every((h) => h < top! - 0.3), "and the land falls away all round it");
  await shot("03-hill", clipAt(await onLand(hill)));
  await shot("04-hollow-and-hill");

  // She walks to the hollow.
  await tap(await onLand(hole), 800);

  // 4. A minute and a half of rain, over the whole map, till she switches it back to sun: it runs downhill into the hole and
  // the low ground, and pools. Her switch goes round three ways (ADR-0051 D9): the weather's own, rain kept on, sun kept on.
  // So from sun kept on it takes two taps to bring rain, and one more to bring the sun back.
  const kept = () => game<string>("return g.meadow.weatherHeld ? g.meadow.weather : 'its own'");
  const rainFor = async (seconds: number): Promise<void> => {
    if ((await kept()) === "clear") await tap(middleOf("weather"), 600);
    await tap(middleOf("weather"), 600);
    const before = await kept();
    await game("g.advance(a)", seconds * TICK_HZ);
    await tap(middleOf("weather"), 1500);
    const after = await kept();
    check(before === "rain" && after === "clear", `her switch keeps the rain on for ${seconds} seconds, then the sun (${before}, then ${after})`);
  };
  // The cells of open water, and which they are; how many of them lie in the lower half of the land; and how many are
  // flooded outside the hole.
  const pools = async (): Promise<{ cells: number; wet: number[]; low: number; flooded: number }> => {
    const wet = await game<{ cell: number; depth: number }[]>("return Array.from(g.meadow.open.keys()).filter((c) => g.meadow.open[c] === 1).map((cell) => ({ cell, depth: g.meadow.depth[cell] }))");
    const height = await game<number[]>("return Array.from(g.meadow.height)");
    const middling = [...height].sort((a, b) => a - b)[height.length / 2]!;
    const fromHole = (c: number) => Math.hypot((c % MEADOW_SIZE) + 0.5 - hole.x, Math.floor(c / MEADOW_SIZE) + 0.5 - hole.y);
    return {
      cells: wet.length,
      wet: wet.map(({ cell }) => cell),
      low: wet.filter(({ cell }) => height[cell]! <= middling).length,
      flooded: wet.filter(({ cell, depth }) => depth > FLOODED && fromHole(cell) > HOLE_REACH).length,
    };
  };
  await rainFor(90);
  await page.waitForTimeout(600);
  check((await game<number>("return g.meadow.open[a]", cellOf(hole))) === 1, "after a minute and a half of rain the hole holds water");
  const pooled = await pools();
  check(pooled.cells > 0 && pooled.low >= LOW_SHARE * pooled.cells, `and the rain pooled in the low ground (${pooled.low} of ${pooled.cells} cells in the land's lower half)`);
  const holeAt = await onLand(hole);
  const rained = await shot("05-rained");
  check(blue(rained, holeAt, 5) > blue(fresh, holeAt, 5) + 0.04, `the filled hole shows blue (${blue(fresh, holeAt, 5).toFixed(3)} → ${blue(rained, holeAt, 5).toFixed(3)} blue's share)`);
  await shot("05-rained-hole", clipAt(holeAt));

  // 5. Rain left on for ten minutes: the pools widen, and the land is not flooded away (ADR-0043 D4).
  await rainFor(600);
  await page.waitForTimeout(800);
  const widened = await pools();
  check(widened.cells > 1.3 * pooled.cells, `rain kept up widens the pools (${pooled.cells} → ${widened.cells} cells)`);
  // The deepest of the natural hollows may be deep at their very bottoms.
  check(
    widened.cells < MOSTLY_DRY * MEADOW_SIZE * MEADOW_SIZE && widened.flooded < 0.05 * MEADOW_SIZE * MEADOW_SIZE,
    `and does not flood the land away (${widened.cells} of ${MEADOW_SIZE * MEADOW_SIZE} cells under water, ${widened.flooded} of them deep outside the hole)`,
  );
  const wide = await shot("06-rain-kept-up");
  // Read where the pools have widened to, cell by cell: they lie apart, with greened land between them.
  const before = new Set(pooled.wet);
  // Anywhere on the screen, clear of its edge and of the weather's switch.
  const onScreen = (p: Point) => p.x > 10 && p.y > 10 && p.x < WIDTH - 10 && p.y < HEIGHT - 10 && !(p.x < 120 && p.y < 120);
  const reached: Point[] = [];
  for (const cell of widened.wet) {
    if (before.has(cell)) continue;
    const at = await onLand({ x: (cell % MEADOW_SIZE) + 0.5, y: Math.floor(cell / MEADOW_SIZE) + 0.5 });
    if (onScreen(at)) reached.push(at);
  }
  const mean = (pixels: { data: Buffer; width: number }): number => reached.reduce((sum, at) => sum + blue(pixels, at, 5), 0) / reached.length;
  check(reached.length > 0 && mean(wide) > mean(fresh) + 0.04, `the widened pools show blue (${mean(fresh).toFixed(3)} → ${mean(wide).toFixed(3)} over the ${reached.length} cells in sight they widened to)`);

  check(errors.length === 0, `no page errors${errors.length > 0 ? `: ${errors.join("; ")}` : ""}`);
  await context.close();
}

for (const profile of PROFILES) if (wanted.includes(profile.name)) await session(profile);

// Two new games, two lands: each opens on its own natural heights.
{
  const context = await browser.newContext({ viewport: { width: WIDTH, height: HEIGHT } });
  const page = await context.newPage();
  const lands: number[][] = [];
  for (const other of [SEED, SEED + 1]) {
    await page.goto(`${url}?map=48&seed=${other}&ticks=60`);
    await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
    await page.waitForTimeout(1000);
    lands.push(await page.evaluate(() => Array.from((window as unknown as { littleForest: { meadow: { natural: Float32Array } } }).littleForest.meadow.natural)));
    writeFileSync(path.join(out, `desktop-land-07-seed-${other}.png`), await page.screenshot());
  }
  const differ = lands[0]!.filter((h, k) => Math.abs(h - lands[1]![k]!) > 0.05).length;
  const ok = differ > lands[0]!.length / 4;
  console.log(`${ok ? "ok  " : "FAIL"} two new games open on different natural heights (${differ} cells differ)`);
  if (!ok) failures.push("two new games, two lands");
  await context.close();
}

await browser.close();
server.httpServer.close();
rmSync(dist, { recursive: true, force: true });
if (failures.length > 0) {
  console.log(`${failures.length} check(s) failed`);
  process.exit(1);
}
