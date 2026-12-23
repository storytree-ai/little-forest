// Flowers from lush grass as seen (ADR-0039; Mick, voice.note_b2eac94ffebe: "remove flowers ... flowers should happen
// ... whenever the grass grows and that space becomes lush ... attract insects ... butterflies and your bees"): builds
// the game and opens it on a fixed seed with the meadow held still, at 1280x800 on the desktop (1x, the mouse) and at
// her tablet's size (1.5 device pixel ratio, touch). It shoots the right-hand panel, walk, green, dig and raise with no
// flowers picture; chooses green and greens a small patch of dirt near the middle with four taps; then moves the meadow on
// (window.littleForest.advance) and shoots the patch as its grass, grown lush, comes into flower by itself, and again
// once the bees and butterflies have come to the flowers. It checks the game's state: the panel's four actions, no
// flower in the patch at first and none sown by any tap, flowers open in it in a few minutes, and bees and butterflies
// come.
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
import { DIRT_GROUND, FLOWER, GREEN_GROUND, MEADOW_SIZE } from "@little-forest/meadow/meadow";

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
const screen = (x: number, y: number, lift = 0): Point => {
  const p = new Vector3(x - MEADOW_SIZE / 2, lift, y - MEADOW_SIZE / 2).project(stage.camera);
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

for (const [name, scale] of [["", 1], ["-tablet", 1.5]] as const) {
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

  // The panel: walk, green, dig and raise (increment_5922b2a331de), and no flowers picture.
  const actions = await page.evaluate(() => Array.from(document.querySelectorAll<HTMLElement>("[data-action]"), (button) => button.dataset.action));
  check(JSON.stringify(actions) === JSON.stringify(["walk", "green", "dig", "raise"]), `the panel holds walk, green, dig and raise, no flowers (${actions.join(", ")})${name}`);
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
  if (patch.length < 4) continue;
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
  await page.close();
}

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
