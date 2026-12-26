// Stable versus wobbling, as seen: builds the game, opens it at 1280x800 on a fixed seed with the meadow held still,
// keeps the glade through the game's own state as she would (greens it, plants eight flowers in it, digs a water hole
// and makes it rain there) and moves it on three minutes (window.littleForest.advance), so bees and a rabbit have come
// and settled: a stable run. Then two wobbling runs: from the same start the sun goes so the rabbits are too many
// for the grass (overgrazed); and on land without rain's pools (?land=dry), greened and planted but with
// no hole dug, the ground dries out (drought). The drought goes on until the meadow has stayed bare and empty,
// collapses and dusk falls; a touch on the seed-in-a-hand picture starts over.
// It screenshots each.
//
// Each picture is checked against the health reading in the game's state: the emblem tree, set against the same held
// frame with the tree hidden, shows as many leaves and as green a crown as its pose for that health says (a stable
// run's full and green, a wobbling one's thin and yellow, with falling leaves); and the light, read off the forest
// scenery's rocks (the same in every picture), is as warm and bright as the mood for that health says, in the same order.
// And from the game's state: the stable run never reads wobbling, each wobbling run does, the collapse comes only
// after the meadow has been bare and empty for the sustained time, the start-over picture shows only then, and a tap
// on it gives a fresh meadow.
//
//   node packages/tablet/seen-health.ts [out dir] [chrome path]
//
// Writes health-*.png, and exits non-zero if a check fails.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "playwright";
import { Color, SRGBColorSpace, Vector3 } from "three";
import { build, preview } from "vite";

import { startOverButton } from "@little-forest/hands/start-over";
import { CROWN_HEIGHT, CROWN_RADIUS, EMBLEM_AT, emblemPose } from "@little-forest/look-and-sound/emblem-tree";
import { forestMood } from "@little-forest/look-and-sound/forest-mood";
import { buildMeadowStage, CELLS_ACROSS } from "@little-forest/look-and-sound/meadow-stage";
import { sceneryPieces } from "@little-forest/look-and-sound/scenery";
import { COLLAPSE_AFTER } from "@little-forest/meadow/health";
import { createMeadow, MEADOW_SIZE } from "@little-forest/meadow/meadow";

import { pixelsOf } from "./pixels.ts";

const WIDTH = 1280;
const HEIGHT = 800;
const out = process.argv[2] ?? ".";
const chrome = process.argv[3] ?? "/usr/bin/google-chrome";

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-seen-"));
await build({ root, logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const url = server.resolvedUrls?.local[0];
if (url === undefined) throw new Error("the preview server has no address");

const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ["--ignore-gpu-blocklist", "--use-gl=angle"] });
const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
const touch = await page.context().newCDPSession(page);

type Game = {
  meadow: import("@little-forest/meadow/meadow").Meadow;
  bees: import("@little-forest/animals/bees").Bees;
  rabbits: import("@little-forest/animals/rabbits").Rabbits;
  health: import("@little-forest/meadow/health").ForestHealth;
  advance(ticks: number): void;
  showEmblem(shown: boolean): void;
  freeze(held: boolean): void;
};
interface Reading {
  health: number;
  wobbling: boolean;
  collapsed: boolean;
  dusk: number;
  lushness: number;
  bees: number;
  rabbits: number;
  hungry: number;
  flowers: number;
  harmed: number;
  ticks: number;
}

const failures: string[] = [];
const check = (ok: boolean, said: string) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${said}`);
  if (!ok) failures.push(said);
};

// Opens a fresh game, keeps its glade as forest.test.ts's keep() does and grows it three minutes. On dry land
// there is no water to keep: no hole is dug.
async function settledRun(land: "" | "dry" = ""): Promise<void> {
  await page.goto(`${url}?map=48&seed=7&ticks=0${land === "" ? "" : `&land=${land}`}`);
  // The game is ready once it has fetched and laid out its pictures; then a moment to draw.
  await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
  await page.waitForTimeout(500);
  await page.evaluate((watered) => {
    const { meadow } = (window as unknown as { littleForest: Game }).littleForest;
    const { min, max } = meadow.glade;
    for (let y = min + 1; y < max; y += 2.5) for (let x = min + 1; x < max; x += 2.5) meadow.green(x, y);
    for (let k = 0; k < 8; k += 1) meadow.plant(min + 2 + (k % 4) * 2, min + 2 + Math.floor(k / 4) * 3, 0 /* a flower */);
    if (watered && meadow.lower(min + 3.5, max - 2.5) && meadow.lower(min + 3.5, max - 2.5)) meadow.rain(min + 3.5, max - 2.5);
  }, land === "");
  const wobbled = await advance(1800);
  check(!wobbled, "the forest never read wobbling while it grew and the animals came");
}

// Moves the meadow on, a tick at a time; whether it read wobbling on any of them. With until, stops once it holds.
async function advance(ticks: number, until = ""): Promise<boolean> {
  return page.evaluate(
    ([n, stop]) => {
      const { health, advance } = (window as unknown as { littleForest: Game }).littleForest;
      let wobbled = false;
      for (let t = 0; t < n; t += 1) {
        advance(1);
        wobbled ||= health.wobbling;
        if (stop === "wobbling" && health.wobbling) break;
        if (stop === "collapsed" && health.collapsed && health.dusk >= 1) break;
      }
      return wobbled;
    },
    [ticks, until] as const,
  );
}

const reading = (): Promise<Reading> =>
  page.evaluate(() => {
    const { health, bees, rabbits, meadow } = (window as unknown as { littleForest: Game }).littleForest;
    const r = health.reading!;
    return {
      health: health.health,
      wobbling: health.wobbling,
      collapsed: health.collapsed,
      dusk: health.dusk,
      lushness: r.lushness,
      bees: bees.count,
      rabbits: rabbits.count,
      hungry: r.hungry,
      flowers: r.flowers,
      harmed: r.harmed,
      ticks: meadow.ticks,
    };
  });

const decode = (png: Buffer) => pixelsOf(page, png);
const game = async (call: string, on: boolean): Promise<void> => {
  await page.evaluate(([name, value]) => ((window as unknown as { littleForest: Record<string, (on: boolean) => void> }).littleForest[name]!)(value), [call, on] as const);
  await page.waitForTimeout(150);
};

const stage = buildMeadowStage();
stage.resize(WIDTH, HEIGHT);
stage.camera.updateMatrixWorld();
type Point = { x: number; y: number };
const half = MEADOW_SIZE / 2;
const screen = (x: number, lift: number, y: number): Point => {
  const p = new Vector3(x - half, lift, y - half).project(stage.camera);
  return { x: ((p.x + 1) / 2) * WIDTH, y: ((1 - p.y) / 2) * HEIGHT };
};
// The tree stands on the land, at its height there.
const crownAt = screen(EMBLEM_AT.x, createMeadow({ seed: 7 }).heightAt(EMBLEM_AT.x, EMBLEM_AT.y) + CROWN_HEIGHT, EMBLEM_AT.y);
const pxPerCell = WIDTH / CELLS_ACROSS;

// What the tree shows in a picture: the pixels that differ with it hidden, near its crown, and how many are green and
// how many yellow; and the light, read off the scenery's rocks, which stand the same in every picture, where
// the bushes go brown on desert: each rock's middle, and of all of them the median, so a rabbit or bee passing in front of one changes nothing.
interface TreeSeen {
  leafy: number;
  green: number;
  yellow: number;
  light: Color;
}
// Each rock stands on the land, which rises and falls, so it is looked for at the land's height there as the game holds it.
const rockPieces = sceneryPieces(MEADOW_SIZE).filter((piece) => piece.kind === "boulder" || piece.kind === "stone-heap");
async function rocksSeen(): Promise<Point[]> {
  const heights = await page.evaluate(
    (at) => {
      const { meadow } = (window as unknown as { littleForest: Game }).littleForest;
      return at.map(([x, y]) => meadow.heightAt(x, y));
    },
    rockPieces.map((piece) => [piece.x, piece.y] as const),
  );
  return rockPieces
    .map((piece, k) => screen(piece.x, heights[k]! + 0.35, piece.y))
    .filter((p) => p.x > 20 && p.y > 20 && p.x < WIDTH - 140 && p.y < HEIGHT - 20);
}
async function shoot(name: string): Promise<{ reading: Reading; tree: TreeSeen }> {
  const now = await reading();
  const rocks = await rocksSeen();
  await game("freeze", true);
  const shown = await page.screenshot();
  writeFileSync(path.join(out, `health-${name}.png`), shown);
  await game("showEmblem", false);
  const hidden = await page.screenshot();
  await game("showEmblem", true);
  await game("freeze", false);
  const [a, b] = [await decode(shown), await decode(hidden)];
  let leafy = 0;
  let green = 0;
  let yellow = 0;
  const reach = CROWN_RADIUS * pxPerCell * 1.3;
  for (let y = Math.max(0, Math.floor(crownAt.y - reach)); y < Math.min(HEIGHT, crownAt.y + reach); y += 1) {
    for (let x = Math.max(0, Math.floor(crownAt.x - reach)); x < Math.min(WIDTH, crownAt.x + reach); x += 1) {
      const k = (y * WIDTH + x) * 4;
      if (Math.abs(a[k]! - b[k]!) + Math.abs(a[k + 1]! - b[k + 1]!) + Math.abs(a[k + 2]! - b[k + 2]!) < 40) continue;
      const [r, g] = [a[k]!, a[k + 1]!];
      // Leaves, not bark: bark is darker and redder than either.
      if (g < 70) continue;
      leafy += 1;
      if (g > r * 1.15) green += 1;
      else if (r >= g * 0.95) yellow += 1;
    }
  }
  const median = (values: number[]) => values.sort((p, q) => p - q)[Math.floor(values.length / 2)]!;
  const channel = (c: number) =>
    median(
      rocks.map((rock) => {
        let sum = 0;
        for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) sum += a[((Math.round(rock.y) + dy) * WIDTH + Math.round(rock.x) + dx) * 4 + c]! / 255;
        return sum / 25;
      }),
    );
  const tree = { leafy, green, yellow, light: new Color().setRGB(channel(0), channel(1), channel(2), SRGBColorSpace) };
  const seen = tree.light.getRGB({ r: 0, g: 0, b: 0 }, SRGBColorSpace);
  console.log(
    `     ${name}: health ${now.health.toFixed(2)}${now.wobbling ? " wobbling" : ""}${now.collapsed ? " collapsed" : ""}, lushness ${now.lushness.toFixed(2)}, ${now.bees} bees, ${now.rabbits} rabbits (${now.hungry} hungry), ${now.flowers} plants (${now.harmed} harmed); tree ${leafy} leafy px (${green} green, ${yellow} yellow), light off the rocks ${seen.r.toFixed(2)} ${seen.g.toFixed(2)} ${seen.b.toFixed(2)}`,
  );
  return { reading: now, tree };
}

// The tree's crown against its pose: as green as the pose's crown says.
function treeAgainstPose(name: string, shot: { reading: Reading; tree: TreeSeen }): void {
  const pose = emblemPose(shot.reading.health, 0);
  const crown = pose.crown.getRGB({ r: 0, g: 0, b: 0 }, SRGBColorSpace);
  const greenCrown = crown.g > crown.r * 1.15;
  const { green, yellow, leafy } = shot.tree;
  check(leafy > 1500, `${name}: the tree stands in the picture (${leafy} leafy pixels)`);
  check(greenCrown ? green > 4 * yellow : yellow > green, `${name}: its crown is ${greenCrown ? "green" : "yellow"}, as its pose for health ${shot.reading.health.toFixed(2)} says (${green} green, ${yellow} yellow)`);
}

// The light, off the rocks: warmth (red against blue) and brightness, in the order the moods for the readings say.
function lightInOrder(names: string[], shots: { reading: Reading; tree: TreeSeen }[]): void {
  const warmth = (c: Color) => (c.r - c.b) / (c.r + c.g + c.b);
  const bright = (c: Color) => c.r + c.g + c.b;
  for (let k = 1; k < shots.length; k += 1) {
    const [before, after] = [shots[k - 1]!, shots[k]!];
    const [m0, m1] = [forestMood(before.reading.health, before.reading.dusk), forestMood(after.reading.health, after.reading.dusk)];
    const expectBrighter = m0.skyIntensity > m1.skyIntensity + 0.1;
    const expectWarmer = m0.sky.r - m0.sky.b > m1.sky.r - m1.sky.b + 0.05;
    if (expectBrighter) check(bright(before.tree.light) > bright(after.tree.light) * 1.05, `the light is brighter in ${names[k - 1]} than in ${names[k]}, as its health says (${bright(before.tree.light).toFixed(3)} against ${bright(after.tree.light).toFixed(3)})`);
    if (expectWarmer) check(warmth(before.tree.light) > warmth(after.tree.light), `the light is warmer in ${names[k - 1]} than in ${names[k]}, as its health says (${warmth(before.tree.light).toFixed(3)} against ${warmth(after.tree.light).toFixed(3)})`);
    if (!expectBrighter && !expectWarmer) check(Math.abs(bright(before.tree.light) - bright(after.tree.light)) < 0.05, `the light is the same in ${names[k - 1]} and ${names[k]}, as their health says`);
  }
}

const fingertip = { radiusX: 6, radiusY: 6 };
async function tap(at: Point): Promise<void> {
  await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ ...at, id: 1, ...fingertip }] });
  await page.waitForTimeout(80);
  await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
}
const startOverShown = () => page.evaluate(() => document.querySelector<HTMLElement>("[data-start-over]")?.dataset.shown === "true");

// A stable run.
await settledRun();
const stable = await shoot("stable");
check(!stable.reading.wobbling && stable.reading.health > 0.85, `a balanced run reads stable (${stable.reading.health.toFixed(2)})`);
check(stable.reading.bees > 0 && stable.reading.rabbits > 0, "with bees and rabbits in it");
treeAgainstPose("stable", stable);
check(emblemPose(stable.reading.health, 0).falling === 0, "stable: no leaf falls");

// Overgrazed, from the same start: rabbits come too slowly to overgraze a glade she keeps green and watered, so its
// grass fails under them: the sun goes, as deep shade would (as forest.test.ts's overgrazed run), and the few rabbits
// there are too many for what grass is left.
await settledRun();
await page.evaluate(() => (window as unknown as { littleForest: Game }).littleForest.meadow.sun.fill(0));
await advance(1200, "wobbling");
await advance(600);
const overgrazed = await shoot("overgrazed");
check(overgrazed.reading.wobbling, `an overgrazed run reads wobbling (${overgrazed.reading.health.toFixed(2)})`);
treeAgainstPose("overgrazed", overgrazed);
check(overgrazed.tree.leafy < stable.tree.leafy, `overgrazed: the tree is thinner than in the stable run (${overgrazed.tree.leafy} against ${stable.tree.leafy})`);

// Drought, on land without its own water: the ground dries and cracks, the flowers wilt, the bees and rabbits go hungry.
await settledRun("dry");
await page.evaluate(() => {
  const { meadow } = (window as unknown as { littleForest: Game }).littleForest;
  meadow.water.fill(0);
  meadow.restWater.fill(0);
});
await advance(600, "wobbling");
await advance(150);
const drought = await shoot("drought");
check(drought.reading.wobbling, `a drought run reads wobbling (${drought.reading.health.toFixed(2)})`);
treeAgainstPose("drought", drought);
check(!(await startOverShown()), "no start-over picture while the forest only wobbles");

// It goes on until the meadow is bare and empty, collapses, and dusk falls.
const bareSince = await page.evaluate(() => {
  const { health, advance, meadow, bees, rabbits } = (window as unknown as { littleForest: Game }).littleForest;
  for (let t = 0; t < 3000; t += 1) {
    advance(1);
    const r = health.reading!;
    if (r.lushness < 0.25 && r.flowers === r.harmed && bees.count + rabbits.count === 0) return meadow.ticks;
  }
  return -1;
});
check(bareSince > 0, "the meadow falls bare and empty");
await advance(COLLAPSE_AFTER * 10 - 20);
check(!(await reading()).collapsed, `not collapsed short of ${COLLAPSE_AFTER} s bare and empty`);
await advance(600, "collapsed");
const collapsedAt = await reading();
check(collapsedAt.collapsed && collapsedAt.ticks - bareSince >= COLLAPSE_AFTER * 10, `collapsed after ${((collapsedAt.ticks - bareSince) / 10).toFixed(1)} s bare and empty`);
await page.waitForTimeout(1500);
const dusk = await shoot("collapsed");
check(await startOverShown(), "the start-over picture shows once dusk has fallen");
lightInOrder(["the stable run", "the overgrazed run", "the drought", "the collapse"], [stable, overgrazed, drought, dusk]);

// A touch on the seed in a hand starts over.
const button = startOverButton(WIDTH, HEIGHT);
await tap({ x: button.x + button.size / 2, y: button.y + button.size / 2 });
await page.waitForTimeout(3500);
const fresh = await reading();
check(!fresh.collapsed && !fresh.wobbling && fresh.flowers === 0 && fresh.bees + fresh.rabbits === 0 && fresh.ticks < 50, `starting over gives a fresh, calm meadow (${fresh.flowers} plants, ${fresh.bees + fresh.rabbits} animals, health ${fresh.health.toFixed(2)})`);
check(!(await startOverShown()), "and the start-over picture has gone");
const again = await shoot("fresh");
treeAgainstPose("fresh", again);

await browser.close();
server.httpServer.close();
rmSync(dist, { recursive: true, force: true });
if (failures.length > 0) process.exit(1);
