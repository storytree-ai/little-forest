// Flowers from lush grass as seen (ADR-0039; Mick, voice.note_b2eac94ffebe: "remove flowers ... flowers should happen
// ... whenever the grass grows and that space becomes lush ... attract insects ... butterflies and your bees"): builds
// the game and opens it on a fixed seed with the meadow held still, at 1280x800 on the desktop (1x, the mouse) and at
// her tablet's size (1.5 device pixel ratio, touch). It shoots the right-hand panel, walk and green with no
// flowers picture; chooses green and greens a small patch of dirt near the middle with four taps; then moves the meadow on
// (window.littleForest.advance) and shoots the patch as its grass, grown lush, comes into flower by itself, and again
// once the bees and butterflies have come to the flowers. It checks the game's state: the panel's two actions, no
// flower in the patch at first and none sown by any tap, flowers open in it in a few minutes, and bees and butterflies
// come. Then (ADR-0043 D5) no rain comes: it shoots the flowers drooping as their ground dries, brings them back with her
// own switch to rain, leaves them dry again till the land is desert, and checks that none ever stands in it. And on
// another page it plays six minutes of an ordinary game and shoots the green meadow, for how many flowers it holds.
//
//   node packages/tablet/seen-flowers.ts [out dir] [chrome path]
//
// Writes flowers-*.png (with -tablet for the tablet's), and exits non-zero if a check fails.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium, type CDPSession, type Page } from "playwright";
import { Vector3 } from "three";
import { build, preview } from "vite";

import { BEE, BUTTERFLY } from "@little-forest/animals/bees";
import { TICK_HZ } from "@little-forest/meadow/clock";
import { createTray } from "@little-forest/hands/tray";
import { EMBLEM_AT } from "@little-forest/look-and-sound/emblem-tree";
import { buildMeadowStage } from "@little-forest/look-and-sound/meadow-stage";
import { sceneryPieces } from "@little-forest/look-and-sound/scenery";
import { createMeadow, DIRT_GROUND, FLOWER, GREEN_GROUND, HEALTHY, MEADOW_SIZE, WILTING } from "@little-forest/meadow/meadow";

const WIDTH = 1280;
const HEIGHT = 800;
const SEED = 7;
const MINUTE = 60 * TICK_HZ;
const out = process.argv[2] ?? ".";
const chrome = process.argv[3] ?? "/usr/bin/google-chrome";

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-flowers-"));
await build({ root, logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const url = server.resolvedUrls?.local[0];
if (url === undefined) throw new Error("the preview server has no address");

type Point = { x: number; y: number };
type Game = {
  meadow: import("@little-forest/meadow/meadow").Meadow;
  bees: import("@little-forest/animals/bees").Bees;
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
// The same land, here: things stand on it as it rises and falls, so a point is looked for (its lift over the ground) at its height there.
const land = createMeadow({ seed: SEED });
const screen = (x: number, y: number, lift = 0): Point => {
  const p = new Vector3(x - MEADOW_SIZE / 2, land.heightAt(x, y) + lift, y - MEADOW_SIZE / 2).project(stage.camera);
  return { x: ((p.x + 1) / 2) * WIDTH, y: ((1 - p.y) / 2) * HEIGHT };
};
const box = (at: Point, width: number, height: number) => ({
  x: Math.round(Math.min(WIDTH - width, Math.max(0, at.x - width / 2))),
  y: Math.round(Math.min(HEIGHT - height, Math.max(0, at.y - height / 2))),
  width,
  height,
});
const tray = createTray().layout(WIDTH, HEIGHT);
const middleOf = (control: string): Point => {
  const b = tray.find((button) => button.control === control)!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};
const panel = tray.filter((button) => button.y > 0);
const panelBox = {
  x: WIDTH - 360,
  y: Math.max(0, panel[0]!.y - 60),
  width: 360,
  height: Math.min(HEIGHT, panel.at(-1)!.y + panel.at(-1)!.height + 60) - Math.max(0, panel[0]!.y - 60),
};

// Free ground near the middle of the screen, clear of the forest's still things and of the controls.
const still = [...sceneryPieces(MEADOW_SIZE), EMBLEM_AT];
const spots: [number, number][] = [];
for (let y = 8.5; y < MEADOW_SIZE - 8; y += 0.5) for (let x = 8.5; x < MEADOW_SIZE - 8; x += 0.5) spots.push([x, y]);
const free = spots
  .filter(([x, y]) => still.every((piece) => Math.hypot(piece.x - x, piece.y - y) > 1.6))
  .filter(([x, y]) => {
    const at = screen(x, y);
    return at.x > 360 && at.x < panel[0]!.x - 200 && at.y > 300 && at.y < HEIGHT - 160;
  })
  .sort(([ax, ay], [bx, by]) => Math.hypot(screen(ax, ay).x - WIDTH / 2, screen(ax, ay).y - HEIGHT / 2) - Math.hypot(screen(bx, by).x - WIDTH / 2, screen(bx, by).y - HEIGHT / 2));
const cellOf = (x: number, y: number) => Math.floor(y) * MEADOW_SIZE + Math.floor(x);

const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ["--ignore-gpu-blocklist", "--use-gl=angle"] });

const seen = async (name: string, scale: number): Promise<void> => {
  const tablet = scale > 1;
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: scale, hasTouch: tablet, isMobile: tablet });
  const touch = tablet ? await page.context().newCDPSession(page) : undefined;
  await page.goto(`${url}?map=48&seed=${SEED}&ticks=60`);
  await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
  await page.waitForTimeout(800);
  const game = <T>(read: string): Promise<T> => page.evaluate((body) => new Function("g", `return ${body}`)((window as unknown as { littleForest: Game }).littleForest), read) as Promise<T>;
  const tap = (at: Point) => press(page, touch, at);
  const settled = () => page.waitForFunction(() => {
    const { spirit } = (window as unknown as { littleForest: Game }).littleForest;
    return !spirit.travelling && spirit.dancing < 0;
  }, null, { timeout: 20_000 });
  const advance = async (ticks: number) => {
    await page.evaluate((n) => (window as unknown as { littleForest: Game }).littleForest.advance(n), ticks);
    await page.waitForTimeout(600);
  };

  // The panel: walk and green (ADR-0043 D1), and no flowers picture.
  const actions = await page.evaluate(() => Array.from(document.querySelectorAll<HTMLElement>("[data-action]"), (button) => button.dataset.action));
  check(JSON.stringify(actions) === JSON.stringify(["walk", "green"]), `the panel holds walk and green, no digging, raising or flowers (${actions.join(", ")})${name}`);
  await page.screenshot({ path: path.join(out, `flowers-panel${name}.png`), clip: panelBox });

  // A patch of four spots near the middle, round one of dirt, none of them green yet, each two and a half to five cells
  // from the first.
  const fresh = await game<number[]>("Array.from(g.meadow.ground)");
  const patch: [number, number][] = [];
  for (const spot of free) {
    const ground = fresh[cellOf(...spot)]!;
    if (Math.hypot(spot[0] - MEADOW_SIZE / 2, spot[1] - MEADOW_SIZE / 2) < 4 || ground >= GREEN_GROUND || (patch.length === 0 && ground > DIRT_GROUND + 0.02)) continue;
    const first = patch[0];
    if (first !== undefined && Math.hypot(first[0] - spot[0], first[1] - spot[1]) > 5) continue;
    if (patch.every(([x, y]) => Math.hypot(x - spot[0], y - spot[1]) >= 2.5)) patch.push(spot);
    if (patch.length === 4) break;
  }
  check(patch.length === 4, `a patch of four spots of brown ground near the middle (${JSON.stringify(patch)})${name}`);
  if (patch.length < 4) return;
  const middle = { x: patch.reduce((sum, [x]) => sum + x, 0) / 4, y: patch.reduce((sum, [, y]) => sum + y, 0) / 4 };
  const close = box(screen(middle.x, middle.y), 520, 380);
  // The flowers in the patch, and all of them sown by any tap.
  const inPatch = `(() => { let n = 0; for (let p = 0; p < g.meadow.flowerCount; p += 1) if (g.meadow.flowerKind[p] === ${FLOWER} && ${JSON.stringify(patch)}.some(([x, y]) => Math.hypot(g.meadow.flowerX[p] - x, g.meadow.flowerY[p] - y) < 3)) n += 1; return n; })()`;
  const sown = "(() => { let n = 0; for (let p = 0; p < g.meadow.flowerCount; p += 1) n += g.meadow.flowerSown[p]; return n; })()";

  await tap(middleOf("green"));
  await page.waitForTimeout(300);
  check((await game<string>("g.play.action")) === "green", `the green picture chooses green${name}`);
  for (const [x, y] of patch) {
    await tap(screen(x, y));
    await settled();
  }
  check((await game<number>("g.meadow.greened")) === 4, `four taps, four greened spots${name}`);
  check((await game<number>(inPatch)) === 0, `no flower in the patch she greened yet${name}`);
  await page.screenshot({ path: path.join(out, `flowers-1-greened${name}.png`), clip: close });

  // On a few minutes, a minute at a time: the lush grass comes into flower by itself.
  let opened = 0;
  for (let minute = 0; minute < 4 && opened < 6; minute += 1) {
    await advance(MINUTE);
    opened = await game<number>(inPatch);
  }
  check(opened >= 6, `the lush patch has flowered by itself (${opened} flowers in it)${name}`);
  check((await game<number>(sown)) === 0, `and no flower in the forest was sown by a tap${name}`);
  await page.screenshot({ path: path.join(out, `flowers-2-flowering${name}.png`), clip: close });

  // On until bees and butterflies have come.
  let kinds: number[] = [];
  for (let step = 0; step < 24 && !(kinds.includes(BEE) && kinds.includes(BUTTERFLY)); step += 1) {
    await advance(10 * TICK_HZ);
    kinds = await game<number[]>("Array.from(g.bees.kind.slice(0, g.bees.count))");
  }
  check(kinds.includes(BEE) && kinds.includes(BUTTERFLY), `bees and butterflies have come to the flowers (${kinds.length} of them)${name}`);
  await page.screenshot({ path: path.join(out, `flowers-3-bees${name}.png`) });
  await page.screenshot({ path: path.join(out, `flowers-3-bees-close${name}.png`), clip: close });

  // No rain: the patch's flowers droop as their ground dries.
  const states = () =>
    game<{ x: number; y: number; harm: number; health: number; desert: number }[]>(
      `Array.from({ length: g.meadow.flowerCount }, (_, k) => k).filter((k) => g.meadow.flowerKind[k] === ${FLOWER}).map((k) => ({ x: g.meadow.flowerX[k], y: g.meadow.flowerY[k], harm: g.meadow.harm(k), health: g.meadow.flowerHealth[k], desert: g.meadow.desert[Math.floor(g.meadow.flowerY[k]) * g.meadow.size + Math.floor(g.meadow.flowerX[k])] }))`,
    );
  const here = (flower: { x: number; y: number }) => patch.some(([x, y]) => Math.hypot(flower.x - x, flower.y - y) < 3);
  const drooping = async () => (await states()).filter((flower) => here(flower) && flower.harm === WILTING && flower.health < 0.75);
  for (let step = 0; step < 100 && !(await states()).some((flower) => here(flower) && flower.harm === WILTING && flower.health < 0.9); step += 1) await game(`g.advance(${5 * TICK_HZ})`);
  await page.waitForTimeout(600);
  const first = (await states()).filter((flower) => here(flower) && flower.harm === WILTING).sort((a, b) => a.health - b.health)[0];
  if (first !== undefined) await page.screenshot({ path: path.join(out, `flowers-4-drooping-first${name}.png`), clip: box(screen(first.x, first.y, 0.3), 200, 150) });
  for (let step = 0; step < 100 && (await drooping()).length < 2; step += 1) await game(`g.advance(${5 * TICK_HZ})`);
  await page.waitForTimeout(600);
  const drooped = await drooping();
  check(drooped.length >= 2, `left dry, the patch's flowers droop (${drooped.length} at ${Math.round((await game<number>("g.meadow.ticks")) / TICK_HZ)} s)${name}`);
  if (drooped.length > 0) {
    await page.screenshot({ path: path.join(out, `flowers-4-drooping${name}.png`), clip: close });
    const one = drooped.sort((a, b) => a.health - b.health)[0]!;
    await page.screenshot({ path: path.join(out, `flowers-4-drooping-close${name}.png`), clip: box(screen(one.x, one.y, 0.3), 200, 150) });
    // Her switch to rain, and they stand up again.
    await tap(middleOf("weather"));
    await settled();
    await advance(15 * TICK_HZ);
    const back = (await states()).filter((flower) => drooped.some(({ x, y }) => x === flower.x && y === flower.y));
    check(back.length === drooped.length && back.every(({ harm }) => harm === HEALTHY), `a quarter of a minute of rain and all of them stand up again (${back.length} of ${drooped.length})${name}`);
    await page.screenshot({ path: path.join(out, `flowers-5-recovered${name}.png`), clip: close });
    await tap(middleOf("weather"));
    await settled();
  }
  // And left dry for good, they go before the desert comes.
  let onDesert = 0;
  for (let step = 0; step < 100; step += 1) {
    await game(`g.advance(${10 * TICK_HZ})`);
    onDesert += (await states()).filter(({ desert }) => desert > 0).length;
  }
  await page.waitForTimeout(600);
  const sand = await game<number>("g.meadow.desert.reduce((sum, desert) => sum + (desert > 0.9 ? 1 : 0), 0)");
  check(sand > 200 && onDesert === 0, `the land goes to desert (${sand} cells) and no flower ever stands in it (${onDesert})${name}`);
  await page.screenshot({ path: path.join(out, `flowers-6-desert${name}.png`) });
  await page.close();

  // Six minutes of an ordinary game: a greening every ten seconds for two minutes, then every thirty, and a minute's rain
  // in every four.
  const meadowPage = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: scale, hasTouch: tablet, isMobile: tablet });
  await meadowPage.goto(`${url}?seed=${SEED}&ticks=1`);
  await meadowPage.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
  const near = await meadowPage.evaluate(() => {
    const { meadow, advance } = (window as unknown as { littleForest: Game }).littleForest;
    const middle = meadow.size / 2;
    for (let second = 0; second < 360; second += 10) {
      if (second < 120 || second % 30 === 0) {
        const k = second < 120 ? second / 10 : 12 + (second - 120) / 30;
        const [away, turn] = [4.5 * Math.sqrt(((k % 14) + 0.5) / 14), k * 2.4];
        meadow.green(middle + away * Math.cos(turn), middle + away * Math.sin(turn));
      }
      if (second % 240 === 60) meadow.switchTo("rain");
      if (second % 240 === 120) meadow.switchTo("clear");
      advance(100);
    }
    meadow.switchTo("clear");
    let found = 0;
    for (let k = 0; k < meadow.flowerCount; k += 1) if (meadow.flowerKind[k] === 0 && Math.hypot(meadow.flowerX[k]! - middle, meadow.flowerY[k]! - middle) < 6) found += 1;
    return found;
  });
  await meadowPage.waitForTimeout(800);
  check(near >= 6 && near <= 20, `six minutes of play, and the meadow round her has flowers, but few (${near})${name}`);
  await meadowPage.screenshot({ path: path.join(out, `flowers-7-meadow${name}.png`) });
  await meadowPage.close();
};
await Promise.all([seen("", 1), seen("-tablet", 1.5)]);

await browser.close();
server.httpServer.close();
rmSync(dist, { recursive: true, force: true });
if (failures.length > 0) {
  console.log(`${failures.length} check(s) failed`);
  process.exit(1);
}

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
