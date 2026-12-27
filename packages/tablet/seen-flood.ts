// A flood clears every plant that is not a tree, as seen (ADR-0046 D5): builds the game and opens it on a fixed seed with the
// meadow held still, on a desktop (1280x800, a mouse) and at her tablet's size (1280x800 CSS at a 1.5 device pixel ratio,
// touch). It greens the natural hollow nearest the middle of the screen, sets a patch of flowers, long grass, shrubs and two
// trees in it, and lets them grow; then taps the weather's switch to rain, as she does, and shoots the patch before, drooping
// in the water as it comes, cleared, with the water gone again (taken off it at once: by itself it stands over ten minutes),
// and greening again in the rain. It checks the meadow behind each picture, and that no fern or bush the forest was set out
// with is still drawn in the water.
//
//   node packages/tablet/seen-flood.ts [out dir] [chrome path] [--profiles desktop,tablet]
//
// Writes <profile>-flood-*.jpg, and exits non-zero if a check fails.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "playwright";
import { Vector3 } from "three";
import { build, preview } from "vite";

import { createTray } from "@little-forest/hands/tray";
import { buildMeadowStage } from "@little-forest/look-and-sound/meadow-stage";
import { floodClears, sceneryPieces, washedAt } from "@little-forest/look-and-sound/scenery";
import { TICK_HZ } from "@little-forest/meadow/clock";
import { createMeadow, DROWNING, FLOWER, LONG_GRASS, MEADOW_SIZE, SHRUB, TREE } from "@little-forest/meadow/meadow";

const [WIDTH, HEIGHT] = [1280, 800];
const SEED = 3;
const at = process.argv.indexOf("--profiles");
const wanted = (at > 0 ? process.argv[at + 1]! : "desktop,tablet").split(",");
const positional = process.argv.slice(2).filter((arg, k, all) => !arg.startsWith("--") && !all[k - 1]?.startsWith("--"));
const out = positional[0] ?? ".";
const chrome = positional[1] ?? "/usr/bin/google-chrome";

const stage = buildMeadowStage();
stage.resize(WIDTH, HEIGHT);
stage.camera.updateMatrixWorld();
// The same forest, run on headless, to find where the rain will stand.
const land = createMeadow({ seed: SEED });
const screen = (x: number, y: number): { x: number; y: number } => {
  const p = new Vector3(x - MEADOW_SIZE / 2, land.heightAt(x, y), y - MEADOW_SIZE / 2).project(stage.camera);
  return { x: ((p.x + 1) / 2) * WIDTH, y: ((1 - p.y) / 2) * HEIGHT };
};
land.switchTo("rain");
for (let t = 0; t < 90 * TICK_HZ; t += 1) land.tick();
const pieces = sceneryPieces(MEADOW_SIZE);
const clear = (x: number, y: number): boolean => pieces.every((piece) => Math.hypot(piece.x - x, piece.y - y) > 1.2);
// How many of the cells round this one stand under water.
const wetRound = (x: number, y: number): number => {
  let wet = 0;
  for (let j = -2; j <= 2; j += 1) for (let i = -2; i <= 2; i += 1) wet += land.open[(Math.floor(y) + j) * MEADOW_SIZE + Math.floor(x) + i]!;
  return wet;
};
let patch = { x: 0, y: 0, score: -Infinity };
for (let y = 6.5; y < MEADOW_SIZE - 6; y += 1) {
  for (let x = 6.5; x < MEADOW_SIZE - 6; x += 1) {
    const { x: sx, y: sy } = screen(x, y);
    if (sx < 260 || sy < 200 || sx > WIDTH - 260 || sy > HEIGHT - 200 || !clear(x, y)) continue;
    const score = wetRound(x, y) - Math.hypot(sx - WIDTH / 2, sy - HEIGHT / 2) / 200;
    if (score > patch.score) patch = { x, y, score };
  }
}
console.log(`the patch is at (${patch.x}, ${patch.y}), ${wetRound(patch.x, patch.y)} of its 25 cells to be under water`);

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-seen-"));
await build({ root, logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const url = server.resolvedUrls!.local[0]!;
const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ["--ignore-gpu-blocklist", "--use-gl=angle"] });
const failures: string[] = [];

async function session(name: string, scale: number, touch: boolean): Promise<void> {
  const context = await browser.newContext({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: scale, hasTouch: touch, isMobile: touch });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  // A shader that does not compile is a console error, not a page's. (Three's one about a bounding sphere comes on any page.)
  page.on("console", (message) => {
    if (message.type() === "error" && !/404|computeBoundingSphere/.test(message.text())) errors.push(message.text());
  });
  await page.goto(`${url}?map=48&seed=${SEED}&ticks=60&foxes=0`);
  await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
  const check = (ok: boolean, said: string): void => {
    console.log(`${ok ? "ok  " : "FAIL"} [${name}] ${said}`);
    if (!ok) failures.push(said);
  };
  const game = <T>(body: string, arg: unknown = null): Promise<T> =>
    page.evaluate(([text, a]) => new Function("g", "a", text)((window as unknown as { littleForest: unknown }).littleForest, a), [body, arg] as const) as Promise<T>;
  const run = async (seconds: number): Promise<void> => {
    await game("g.advance(a)", Math.round(seconds * TICK_HZ));
    await page.waitForTimeout(500);
  };
  const spot = screen(patch.x, patch.y);
  const shot = async (called: string): Promise<void> => {
    writeFileSync(path.join(out, `${name}-flood-${called}.jpg`), await page.screenshot({ type: "jpeg", quality: 85 }));
    writeFileSync(path.join(out, `${name}-flood-${called}-patch.jpg`), await page.screenshot({ type: "jpeg", quality: 85, clip: { x: spot.x - 200, y: spot.y - 150, width: 400, height: 280 } }));
  };
  const tapSwitch = async (): Promise<void> => {
    const b = createTray().layout(WIDTH, HEIGHT).find(({ control }) => control === "weather")!;
    const [x, y] = [b.x + b.width / 2, b.y + b.height / 2];
    await (touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y, { delay: 80 }));
    await page.waitForTimeout(400);
  };
  // What stands within reach of the patch's middle, by kind, how many of it droop, and how many plants but trees stand in water.
  interface Standing { kinds: Record<string, number>; drooping: number; inWater: number; open: number; bare: number }
  const standing = (): Promise<Standing> =>
    game(
      `const m = g.meadow, r = { kinds: {}, drooping: 0, inWater: 0, open: 0, bare: 0 };
       const cell = (x, y) => Math.floor(y) * m.size + Math.floor(x);
       for (let p = 0; p < m.flowerCount; p += 1) {
         if (Math.max(Math.abs(m.flowerX[p] - a.x), Math.abs(m.flowerY[p] - a.y)) > 2.5) continue;
         const kind = m.flowerKind[p];
         r.kinds[kind] = (r.kinds[kind] ?? 0) + 1;
         if (m.harm(p) === a.drowning) r.drooping += 1;
         if (kind !== a.tree && m.open[cell(m.flowerX[p], m.flowerY[p])] === 1) r.inWater += 1;
       }
       for (let j = -2; j <= 2; j += 1) for (let i = -2; i <= 2; i += 1) {
         const c = cell(a.x + i, a.y + j);
         r.open += m.open[c];
         if (m.ground[c] < 0.1) r.bare += 1;
       }
       return r;`,
      { ...patch, drowning: DROWNING, tree: TREE },
    );

  await game("g.lightAt(120); g.meadow.green(a.x, a.y); g.meadow.green(a.x + 1.5, a.y - 1); g.meadow.green(a.x - 1.5, a.y + 1)", patch);
  const kinds = [FLOWER, LONG_GRASS, FLOWER, SHRUB, TREE, FLOWER, LONG_GRASS, SHRUB, FLOWER, TREE, FLOWER, SHRUB, FLOWER, LONG_GRASS, FLOWER, FLOWER];
  await game("a.kinds.forEach((kind, k) => g.meadow.plant(a.x - 1.8 + (k % 4) * 1.2, a.y - 1.8 + Math.floor(k / 4) * 1.2, kind))", { ...patch, kinds });
  await run(95);
  const before = await standing();
  check(before.drooping === 0 && [FLOWER, SHRUB, TREE, LONG_GRASS].every((kind) => before.kinds[kind]! > 0), `before: ${JSON.stringify(before)}`);
  await shot("01-before");

  await tapSwitch();
  let waited = 0;
  while ((await standing()).drooping < 4 && waited < 120) await run(3), (waited += 3);
  await run(6);
  const during = await standing();
  check(during.drooping >= 4 && during.open > 0, `${waited + 6} s of rain, during: ${JSON.stringify(during)}`);
  await shot("02-drooping");

  await run(150);
  const cleared = await standing();
  // The water widens still, so what it has only just reached is drooping yet.
  const count = ({ kinds }: Standing): number => [FLOWER, SHRUB, LONG_GRASS].reduce((sum, kind) => sum + (kinds[kind] ?? 0), 0);
  check(cleared.open > during.open && count(cleared) <= count(before) - 5 && cleared.inWater <= cleared.drooping, `cleared, all but trees: ${JSON.stringify(cleared)}`);
  check(cleared.kinds[TREE] === before.kinds[TREE], "and every tree stands");
  const drownt = pieces.filter(({ kind }) => floodClears(kind));
  const [water, gone] = await game<[number[], number[]]>("return [Array.from(g.meadow.open), Array.from(g.meadow.washed)]");
  const cell = (x: number, y: number): number => Math.floor(y) * MEADOW_SIZE + Math.floor(x);
  const left = drownt.map(({ x, y }) => (water[cell(x, y)] === 1 ? washedAt((px, py) => gone[cell(px, py)] ?? 0, x, y) : -1));
  const [flooded, washed] = [left.filter((w) => w >= 0).length, left.filter((w) => w === 1).length];
  check(flooded > 0 && washed >= flooded - 1, `${washed} of the ${flooded} set-out ferns and bushes in the water are gone`);
  await shot("03-cleared");

  // The sun again, and the water gone.
  await tapSwitch();
  await game("g.meadow.depth.fill(0)");
  await run(1);
  const after = await standing();
  check(after.open === 0 && after.bare > 6, `the water gone, bare ground: ${JSON.stringify(after)}`);
  await page.waitForTimeout(7000);
  await shot("04-after");

  await tapSwitch();
  await run(50);
  const again = await standing();
  check(again.bare < after.bare, `rained on, it greens again: ${after.bare} bare cells, then ${again.bare}`);
  await shot("05-greening");
  check(errors.length === 0, `no page errors${errors.length > 0 ? `: ${errors.join("; ")}` : ""}`);
  await context.close();
}

await Promise.all([
  wanted.includes("desktop") ? session("desktop", 1, false) : undefined,
  wanted.includes("tablet") ? session("tablet", 1.5, true) : undefined,
]);
await browser.close();
server.httpServer.close();
rmSync(dist, { recursive: true, force: true });
if (failures.length > 0) {
  console.log(`${failures.length} check(s) failed`);
  process.exit(1);
}
