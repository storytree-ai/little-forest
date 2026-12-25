// Green grows from dirt as seen (ADR-0038 D3): builds the game and opens it on a fixed seed with the meadow held still,
// at 1280x800 on the desktop (1x, the mouse) and at her tablet's size (1.5 device pixel ratio, touch). It shoots the
// fresh forest, mostly dirt; sinks a hollow in the dirt, rains from the rain picture till it holds water,
// and greens three spots beside it from the green picture, shooting before and after the green has had three minutes
// to spread there; runs on until the lush green has grown long grass and small bushes and opened flowers by itself,
// then longer until a tree; and checks there is no flowers picture on the panel (no tap plants anything: ADR-0039), the
// flowers near her green having opened by themselves.
//
//   node packages/tablet/seen-green.ts [out dir] [chrome path]
//
// Writes green-*.jpg, whole screens (with -tablet for the tablet's), and exits non-zero if a check fails.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium, type CDPSession, type Page } from "playwright";
import { Vector3 } from "three";
import { build, preview } from "vite";

import { createTray } from "@little-forest/hands/tray";
import { EMBLEM_AT } from "@little-forest/look-and-sound/emblem-tree";
import { buildMeadowStage } from "@little-forest/look-and-sound/meadow-stage";
import { sceneryPieces } from "@little-forest/look-and-sound/scenery";
import { createMeadow, DIRT_GROUND, FLOWER, GREEN_GROUND, LONG_GRASS, MEADOW_SIZE, SHRUB, TREE, TREE_AFTER } from "@little-forest/meadow/meadow";
import { DIRT_HALF } from "@little-forest/meadow/dirt";
import { TICK_HZ } from "@little-forest/meadow/clock";

const WIDTH = 1280;
const HEIGHT = 800;
const SEED = 7;
const MINUTE = 60 * TICK_HZ;
const out = process.argv[2] ?? ".";
const chrome = process.argv[3] ?? "/usr/bin/google-chrome";

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-green-"));
await build({ root, logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const url = server.resolvedUrls?.local[0];
if (url === undefined) throw new Error("the preview server has no address");

type Point = { x: number; y: number };
type Game = {
  meadow: import("@little-forest/meadow/meadow").Meadow;
  spirit: import("@little-forest/hands/spirit").Spirit;
  play: import("@little-forest/hands/play").Play;
  advance(ticks: number): void;
};

const failures: string[] = [];
const check = (ok: boolean, said: string) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${said}`);
  if (!ok) failures.push(said);
};

// Where each point of the meadow shows on the screen, through the game's own camera.
const stage = buildMeadowStage();
stage.resize(WIDTH, HEIGHT);
stage.camera.updateMatrixWorld();
// The same land, here: things stand on it as it rises and falls, so each is looked for at its height there; where the
// check has dug, the height is the game's own.
const land = createMeadow({ seed: SEED });
const screen = (x: number, y: number, height = land.heightAt(x, y)): Point => {
  const p = new Vector3(x - MEADOW_SIZE / 2, height, y - MEADOW_SIZE / 2).project(stage.camera);
  return { x: ((p.x + 1) / 2) * WIDTH, y: ((1 - p.y) / 2) * HEIGHT };
};
const tray = createTray().layout(WIDTH, HEIGHT);
const middleOf = (control: string): Point => {
  const b = tray.find((button) => button.control === control)!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};
const panelLeft = tray.filter((button) => button.y > 0)[0]!.x;

// Free ground in sight, clear of the forest's still things and of the controls.
const still = [...sceneryPieces(MEADOW_SIZE), EMBLEM_AT];
const inSight = (x: number, y: number): boolean => {
  const at = screen(x, y);
  return at.x > 200 && at.x < panelLeft - 80 && at.y > 160 && at.y < HEIGHT - 110;
};
const clear = (x: number, y: number, by: number): boolean => still.every((piece) => Math.hypot(piece.x - x, piece.y - y) > by);

const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ["--ignore-gpu-blocklist", "--use-gl=angle"] });

for (const [name, scale] of [["", 1], ["-tablet", 1.5]] as const) {
  const tablet = scale > 1;
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: scale, hasTouch: tablet, isMobile: tablet });
  const touch = tablet ? await page.context().newCDPSession(page) : undefined;
  await page.goto(`${url}?map=48&seed=${SEED}&ticks=1`);
  await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
  await page.waitForTimeout(800);
  const game = <T>(read: string): Promise<T> => page.evaluate((body) => new Function("g", `return ${body}`)((window as unknown as { littleForest: Game }).littleForest), read) as Promise<T>;
  const tap = (at: Point) => press(page, touch, at);
  const onLand = async (x: number, y: number): Promise<Point> => screen(x, y, await game<number>(`g.meadow.heightAt(${x}, ${y})`));
  const settled = async () => {
    await page.waitForFunction(() => {
      const { spirit } = (window as unknown as { littleForest: Game }).littleForest;
      return !spirit.travelling && spirit.dancing < 0;
    }, null, { timeout: 20_000 });
    await page.waitForTimeout(300);
  };
  const shoot = (what: string) => page.screenshot({ path: path.join(out, `green-${what}${name}.jpg`), quality: 85 });
  const advance = async (ticks: number) => {
    for (let done = 0; done < ticks; done += 600) await game(`g.advance(${Math.min(600, ticks - done)})`);
    await page.waitForTimeout(600);
  };
  const ground = () => game<number[]>("Array.from(g.meadow.ground)");
  const kinds = () => game<number[]>("Array.from(g.meadow.flowerKind.slice(0, g.meadow.flowerCount))");
  const groundAt = (cells: number[], x: number, y: number) => cells[Math.floor(y) * MEADOW_SIZE + Math.floor(x)]!;

  // 1. A fresh forest: mostly dirt.
  const fresh = await ground();
  let [land, dirt, green] = [0, 0, 0];
  for (let cell = 0; cell < fresh.length; cell += 1) {
    const [x, y] = [(cell % MEADOW_SIZE) + 0.5, Math.floor(cell / MEADOW_SIZE) + 0.5];
    if (Math.abs(x - MEADOW_SIZE / 2) > DIRT_HALF || Math.abs(y - MEADOW_SIZE / 2) > DIRT_HALF) continue;
    land += 1;
    dirt += fresh[cell]! <= DIRT_GROUND + 0.02 ? 1 : 0;
    green += fresh[cell]! >= GREEN_GROUND ? 1 : 0;
  }
  check(dirt > 0.6 * land && green > 0, `a fresh forest opens mostly dirt: ${dirt} of ${land} cells of land dirt, ${green} green${name}`);
  check((await game<number>("g.meadow.flowerCount")) === 0, `nothing grows in it yet${name}`);
  await shoot("1-fresh");

  // 2. A hollow in the dirt in sight, rain to fill it, and three green taps beside it.
  const spots: [number, number][] = [];
  for (let y = 10.5; y < MEADOW_SIZE - 10; y += 1) for (let x = 10.5; x < MEADOW_SIZE - 10; x += 1) spots.push([x, y]);
  // The hole, and three spots round it for her green, each on dirt, in sight and clear of the still things.
  const STEP = 2.4;
  const steps = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [1, -1], [-1, 1]].map(([dx, dy]) => [dx! * STEP, dy! * STEP]);
  const open = (x: number, y: number) => inSight(x, y) && clear(x, y, 1.6) && groundAt(fresh, x, y) <= DIRT_GROUND + 0.02;
  const hole = spots.find(([x, y]) => open(x, y) && steps.filter(([dx, dy]) => open(x + dx!, y + dy!)).length >= 3);
  check(hole !== undefined, `dirt in sight for a hole (${JSON.stringify(hole)})${name}`);
  if (hole === undefined) continue;
  const [px, py] = hole;
  const around = steps.filter(([dx, dy]) => open(px + dx!, py + dy!)).slice(0, 3);
  check(await game<boolean>(`g.meadow.lower(${px}, ${py}) && g.meadow.lower(${px}, ${py})`), `a hollow in the dirt${name}`);
  await tap(await onLand(px, py));
  await page.waitForTimeout(300);
  await settled();
  await tap(middleOf("weather"));
  await page.waitForTimeout(300);
  await settled();
  await advance(90 * TICK_HZ);
  await tap(middleOf("weather"));
  check((await game<number>(`g.meadow.open[${Math.floor(py) * MEADOW_SIZE + Math.floor(px)}]`)) === 1, `rain fills it: the hole holds water${name}`);
  await tap(middleOf("green"));
  await page.waitForTimeout(300);
  check((await game<string>("g.play.action")) === "green", `the green picture chooses green${name}`);
  check((await page.evaluate(() => document.querySelector<HTMLElement>("[data-action=green]")?.dataset.chosen)) === "true", `and it is lit${name}`);
  const plantsBefore = await game<number>("g.meadow.flowerCount");
  const taps = around.map(([dx, dy]) => [px + dx!, py + dy!] as const);
  for (const [x, y] of taps) {
    await tap(await onLand(x, y));
    await page.waitForTimeout(400);
    if (x === taps[0]![0] && y === taps[0]![1]) check(await game<boolean>("g.spirit.dancing >= 0 || g.spirit.travelling"), `a green tap sends her to green it, with her greening dance${name}`);
    await settled();
  }
  check((await game<number>("g.meadow.flowerCount")) === plantsBefore, `greening plants nothing${name}`);
  const before = await ground();
  const greenCells = (cells: number[]) => cells.filter((value) => value >= GREEN_GROUND).length;
  check(taps.every(([x, y]) => groundAt(before, x, y) === 1), `each spot she greened is green${name}`);
  await shoot("2-greened");

  // 3. Three minutes on: the green has spread beside the water.
  await advance(3 * MINUTE);
  const spread = await ground();
  const near = (cells: number[]) => {
    let count = 0;
    for (let y = Math.floor(py - 7); y <= py + 7; y += 1) for (let x = Math.floor(px - 7); x <= px + 7; x += 1) count += cells[y * MEADOW_SIZE + x]! >= GREEN_GROUND ? 1 : 0;
    return count;
  };
  check(near(spread) > near(before) + 10, `three minutes on, the green has spread near the water: ${near(before)} green cells round the hole, then ${near(spread)} (the forest's ${greenCells(before)}, then ${greenCells(spread)})${name}`);
  await shoot("3-spread");

  // 4. The lush green grows long grass and small bushes by itself; a tree only much later. Looked at just before a tree
  // could come anywhere: the wet hollows' green is lush from the start, so its trees come from TREE_AFTER on.
  await advance(Math.max(0, (TREE_AFTER - 10) * TICK_HZ - (await game<number>("g.meadow.ticks"))));
  const early = await kinds();
  const count = (list: number[], kind: number) => list.filter((each) => each === kind).length;
  check(count(early, LONG_GRASS) + count(early, SHRUB) > 0 && count(early, TREE) === 0, `long grass (${count(early, LONG_GRASS)}) and small bushes (${count(early, SHRUB)}) come up by themselves, and no tree yet${name}`);
  check(count(early, FLOWER) > 0, `and flowers open by themselves in the lush green (${count(early, FLOWER)})${name}`);
  await shoot("4-lush");
  // Close on what came up by itself in sight: long grass and a bush.
  for (const [kind, what] of [[LONG_GRASS, "long-grass"], [SHRUB, "bush"]] as const) {
    const at = await game<Point[]>(`Array.from({ length: g.meadow.flowerCount }, (_, k) => k).filter((k) => g.meadow.flowerKind[k] === ${kind}).map((k) => ({ x: g.meadow.flowerX[k], y: g.meadow.flowerY[k] }))`);
    const seen = at.find(({ x, y }) => inSight(x, y));
    if (seen === undefined) continue;
    const middle = await onLand(seen.x, seen.y);
    const clip = { x: Math.round(Math.min(WIDTH - 320, Math.max(0, middle.x - 160))), y: Math.round(Math.min(HEIGHT - 240, Math.max(0, middle.y - 150))), width: 320, height: 240 };
    await page.screenshot({ path: path.join(out, `green-4-${what}-close${name}.png`), clip });
  }
  let later = early;
  for (let minutes = 0; minutes < 12 && count(later, TREE) === 0; minutes += 1) {
    await advance(MINUTE);
    later = await kinds();
  }
  const seconds = await game<number>("g.meadow.ticks / 10");
  check(count(later, TREE) > 0 && seconds > TREE_AFTER, `a tree, only after much longer (${count(later, TREE)} at ${Math.round(seconds / 60)} minutes, among ${count(later, LONG_GRASS)} long grass and ${count(later, SHRUB)} bushes)${name}`);
  await shoot("5-tree");

  // 5. No flowers picture on the panel: the flowers by her green opened by themselves, none planted by a tap.
  const actions = await page.evaluate(() => Array.from(document.querySelectorAll<HTMLElement>("[data-action]"), (el) => el.dataset.action));
  check(actions.join(" ") === "walk green", `the panel holds walk and green alone, no digging, raising or flowers (${actions.join(", ")})${name}`);
  const flowers = await game<(Point & { sown: number })[]>(`Array.from({ length: g.meadow.flowerCount }, (_, k) => k).filter((k) => g.meadow.flowerKind[k] === ${FLOWER}).map((k) => ({ x: g.meadow.flowerX[k], y: g.meadow.flowerY[k], sown: g.meadow.flowerSown[k] }))`);
  const byHer = flowers.filter(({ x, y }) => Math.hypot(x - px, y - py) < 7);
  check(byHer.length > 0 && flowers.every(({ sown }) => sown === 0), `flowers opened by themselves by her green (${byHer.length} within 7 cells of the hole), none of them planted${name}`);
  const shown = byHer.find(({ x, y }) => inSight(x, y));
  if (shown !== undefined) {
    const middle = await onLand(shown.x, shown.y);
    const clip = { x: Math.round(Math.min(WIDTH - 320, Math.max(0, middle.x - 160))), y: Math.round(Math.min(HEIGHT - 240, Math.max(0, middle.y - 150))), width: 320, height: 240 };
    await page.screenshot({ path: path.join(out, `green-6-flowers-close${name}.png`), clip });
  }
  await page.close();
}

// A tap: by touch on the tablet, by the mouse on the desktop.
async function press(page: Page, touch: CDPSession | undefined, at: Point): Promise<void> {
  if (touch !== undefined) {
    await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ ...at, id: 1, radiusX: 6, radiusY: 6 }] });
    await page.waitForTimeout(80);
    await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  } else {
    await page.mouse.move(at.x, at.y);
    await page.mouse.down();
    await page.waitForTimeout(80);
    await page.mouse.up();
  }
}

await browser.close();
server.httpServer.close();
rmSync(dist, { recursive: true, force: true });
if (failures.length > 0) {
  console.log(`${failures.length} check(s) failed`);
  process.exit(1);
}
