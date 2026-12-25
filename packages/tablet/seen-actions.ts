// Her actions as seen (ADR-0038 D2): builds the game and opens it at 1280x800 on a fixed seed with the meadow held
// still, on the desktop (1x, the mouse) and at her tablet's size (1.5 device pixel ratio, touch). It shoots the
// right-hand action panel with walk lit at the start; taps free ground with nothing chosen and checks the spirit only
// walked there (nothing planted, nothing greened, the land as it was); taps the green picture and checks it is lit; taps dirt and
// holds the clock at each frame of her greening dance in turn (a twirl) for close
// pictures, and the ground there greens with no plant; checks there is no flowers picture on the panel (no tap plants
// anything: ADR-0039) and moves the clock on (window.littleForest.advance) until her green, grown lush, flowers by
// itself; taps her green again to show green stays chosen; and last taps a flower with green chosen, and with walk,
// and she does there what she would on bare ground.
//
//   node packages/tablet/seen-actions.ts [out dir] [chrome path]
//
// Writes actions-*.jpg, whole screens, and actions-*.png, close ones (with -tablet for the tablet's), and exits non-zero
// if a check fails.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium, type CDPSession, type Page } from "playwright";
import { Vector3 } from "three";
import { build, preview } from "vite";

import { DANCE_SECONDS } from "@little-forest/hands/spirit";
import { ACTIONS, createTray } from "@little-forest/hands/tray";
import { EMBLEM_AT } from "@little-forest/look-and-sound/emblem-tree";
import { DANCES } from "@little-forest/look-and-sound/forest-spirit";
import { buildMeadowStage } from "@little-forest/look-and-sound/meadow-stage";
import { sceneryPieces } from "@little-forest/look-and-sound/scenery";
import { TICK_HZ } from "@little-forest/meadow/clock";
import { createMeadow, DIRT_GROUND, FLOWER, GREEN_GROUND, MEADOW_SIZE } from "@little-forest/meadow/meadow";

const WIDTH = 1280;
const HEIGHT = 800;
const SEED = 7;
const out = process.argv[2] ?? ".";
const chrome = process.argv[3] ?? "/usr/bin/google-chrome";
// The dance's frames to hold, each at a moment it shows, how far through it: the clock is held as the dance
// starts and the spirit stepped on to each exactly, as a slow headless frame rate would step past the short ones.
const FRAMES = [
  ["front", 0.02],
  ["side", 0.0625],
  ["back", 0.125],
  ["other side", 0.1875],
] as const;

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-actions-"));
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
  freeze(held: boolean): void;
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
  .filter(([x, y]) => still.every((piece) => Math.hypot(piece.x - x, piece.y - y) > 2.6))
  .filter(([x, y]) => {
    const at = screen(x, y);
    return at.x > 360 && at.x < panel[0]!.x - 200 && at.y > 300 && at.y < HEIGHT - 160;
  })
  .sort(([ax, ay], [bx, by]) => Math.hypot(screen(ax, ay).x - WIDTH / 2, screen(ax, ay).y - HEIGHT / 2) - Math.hypot(screen(bx, by).x - WIDTH / 2, screen(bx, by).y - HEIGHT / 2));
const cellOf = (x: number, y: number) => Math.floor(y) * MEADOW_SIZE + Math.floor(x);

const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ["--ignore-gpu-blocklist", "--use-gl=angle"] });
const pictures: Record<string, Buffer> = {};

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

  // Three spots of dirt three cells apart, each a few cells from the spirit at the meadow's middle.
  const fresh = await game<number[]>("Array.from(g.meadow.ground)");
  const chosen: [number, number][] = [];
  for (const spot of free) {
    if (Math.hypot(spot[0] - MEADOW_SIZE / 2, spot[1] - MEADOW_SIZE / 2) < 3 || fresh[cellOf(...spot)]! > DIRT_GROUND + 0.02) continue;
    if (chosen.every(([x, y]) => Math.hypot(x - spot[0], y - spot[1]) >= 3)) chosen.push(spot);
    if (chosen.length === 3) break;
  }
  check(chosen.length === 3, `three spots of free dirt near the middle (${JSON.stringify(chosen)})${name}`);
  if (chosen.length < 3) continue;
  const [walkTo, greenAt, flowerAt] = chosen.map(([x, y]) => ({ x, y }));

  // The panel at the start: walk lit.
  check((await game<string>("g.play.action")) === "walk", `walk is chosen at the start${name}`);
  check((await page.evaluate(() => document.querySelector<HTMLElement>("[data-action=walk]")?.dataset.chosen)) === "true", `and its picture is lit${name}`);
  await page.screenshot({ path: path.join(out, `actions-1-start${name}.jpg`), quality: 85 });
  await page.screenshot({ path: path.join(out, `actions-panel-walk${name}.png`), clip: panelBox });

  // 1. A tap with nothing chosen: she walks there, and that is all.
  const groundBefore = await game<number[]>("Array.from(g.meadow.ground)");
  const landBefore = await game<number>("g.meadow.landChanges");
  await tap(screen(walkTo!.x, walkTo!.y));
  await page.waitForTimeout(300);
  check(await game<boolean>("g.spirit.travelling"), `a tap with nothing chosen sends the spirit walking${name}`);
  await page.screenshot({ path: path.join(out, `actions-2-walking${name}.jpg`), quality: 85 });
  await settled();
  await page.waitForTimeout(300);
  const walked = await game<{ x: number; y: number }>("({ x: g.spirit.x, y: g.spirit.y })");
  check(Math.hypot(walked.x - walkTo!.x, walked.y - walkTo!.y) < 0.6, `she stands where she was sent (${walked.x.toFixed(2)}, ${walked.y.toFixed(2)})${name}`);
  check((await game<number>("g.meadow.flowerCount")) === 0, `and nothing is planted${name}`);
  const groundAfter = await game<number[]>("Array.from(g.meadow.ground)");
  check(groundAfter.every((ground, k) => ground <= groundBefore[k]! + 1e-6), `nothing greened${name}`);
  check((await game<number>("g.meadow.landChanges")) === landBefore, `and the land is as it was${name}`);
  await page.screenshot({ path: path.join(out, `actions-3-walked${name}.jpg`), quality: 85 });

  // 2. Green chosen on the right-hand panel.
  await tap(middleOf("green"));
  await page.waitForTimeout(400);
  check((await game<string>("g.play.action")) === "green", `the green picture chooses green${name}`);
  check((await page.evaluate(() => document.querySelector<HTMLElement>("[data-action=green]")?.dataset.chosen)) === "true", `and it is lit${name}`);
  await page.screenshot({ path: path.join(out, `actions-panel-green${name}.png`), clip: panelBox });

  // 3. A tap with green chosen: she runs there and greens it, twirling.
  const greenCell = cellOf(greenAt!.x, greenAt!.y);
  await tap(screen(greenAt!.x, greenAt!.y));
  const frames: { picture: Buffer; said: string }[] = [];
  await page.waitForFunction(
    () => {
      const g = (window as unknown as { littleForest: Game }).littleForest;
      if (g.spirit.dancing < 0) return false;
      g.freeze(true);
      return true;
    },
    null,
    { timeout: 20_000 },
  );
  for (const [frame, through] of FRAMES) {
    await page.evaluate(
      ([t, seconds]) => {
        const { spirit } = (window as unknown as { littleForest: Game }).littleForest;
        spirit.step(Math.max(0, t - spirit.dancing) * seconds);
      },
      [through, DANCE_SECONDS] as const,
    );
    await page.waitForTimeout(250);
    const now = await game<number>("g.spirit.dancing");
    const notYet = (await game<number>(`g.meadow.ground[${greenCell}]`)) < GREEN_GROUND;
    const turned = Math.round((DANCES.green(now).spin / (Math.PI / 2)) % 4) % 4;
    check(FRAMES[turned]![0] === frame && notYet, `${frame}: ${now.toFixed(2)} through the dance, the ground not green yet${name}`);
    const at = await game<Point>("({ x: g.spirit.x, y: g.spirit.y })");
    const picture = await page.screenshot({ clip: box(screen(at.x, at.y, 0.3), 200, 160) });
    frames.push({ picture, said: frame });
    if (through === 0.125) await page.screenshot({ path: path.join(out, `actions-4-greening${name}.jpg`), quality: 85 });
  }
  await game("g.freeze(false)");
  await settled();
  await page.waitForTimeout(400);
  check((await game<number>(`g.meadow.ground[${greenCell}]`)) >= GREEN_GROUND && (await game<number>("g.meadow.flowerCount")) === 0, `then the ground there is green, and nothing planted${name}`);
  frames.push({ picture: await page.screenshot({ clip: box(screen(greenAt!.x, greenAt!.y, 0.3), 200, 160) }), said: "green" });
  await page.screenshot({ path: path.join(out, `actions-5-greened${name}.jpg`), quality: 85 });

  // 4. No flowers picture on the panel: her green, grown lush, flowers by itself as the clock moves on.
  const actions = await page.evaluate(() => Array.from(document.querySelectorAll<HTMLElement>("[data-action]"), (el) => el.dataset.action));
  check(actions.join(" ") === ACTIONS.join(" "), `the panel holds her actions, walk and green alone (${actions.join(", ")})${name}`);
  const flowerNear = (x: number, y: number) =>
    game<Point | null>(`(() => {
      const m = g.meadow;
      for (let k = 0; k < m.flowerCount; k += 1) if (m.flowerKind[k] === ${FLOWER} && Math.hypot(m.flowerX[k] - ${x}, m.flowerY[k] - ${y}) < 2.5) return { x: m.flowerX[k], y: m.flowerY[k] };
      return null;
    })()`);
  let flowered = await flowerNear(greenAt!.x, greenAt!.y);
  for (let minutes = 0; minutes < 6 && flowered === null; minutes += 1) {
    await game(`g.advance(${60 * TICK_HZ})`);
    flowered = await flowerNear(greenAt!.x, greenAt!.y);
  }
  await page.waitForTimeout(600);
  const seconds = await game<number>(`g.meadow.ticks / ${TICK_HZ}`);
  check(flowered !== null, `her green, grown lush, flowers by itself (${Math.round(seconds)} s on the clock)${name}`);
  if (flowered !== null) frames.push({ picture: await page.screenshot({ clip: box(screen(flowered.x, flowered.y, 0.3), 200, 160) }), said: "flowered" });
  await page.screenshot({ path: path.join(out, `actions-6-flowered${name}.jpg`), quality: 85 });
  pictures[`frames${name}`] = await strip(frames);

  // Green stays chosen: another tap greens again.
  const greenings = await game<number>("g.meadow.greened");
  await tap(screen(greenAt!.x + 1.1, greenAt!.y));
  await page.waitForTimeout(500);
  await settled();
  await page.waitForTimeout(300);
  check((await game<number>("g.meadow.greened")) === greenings + 1 && (await game<string>("g.play.action")) === "green", `green stays chosen: the next tap greens again${name}`);

  // 5. A plant is never in the way of a tap (ADR-0043 D5): a flower in full bloom, on ground left bare round it, is tapped
  // on its head with green chosen, and the ground there greens; then with walk chosen, from further off, and she comes.
  const flower = await game<Point>(`(() => {
    const m = g.meadow;
    for (let c = 0; c < m.ground.length; c += 1) if (Math.hypot((c % m.size) + 0.5 - ${flowerAt!.x}, Math.floor(c / m.size) + 0.5 - ${flowerAt!.y}) < 3) m.ground[c] = m.grass[c] = 0;
    const k = m.plant(${flowerAt!.x}, ${flowerAt!.y}, ${FLOWER});
    m.flowerGrowth[k] = 1;
    g.advance(1);
    return { x: m.flowerX[k], y: m.flowerY[k] };
  })()`);
  const head = screen(flower.x, flower.y, 0.3);
  const plants = await game<number>("g.meadow.flowerCount");
  const under = `g.meadow.ground[${cellOf(flower.x, flower.y)}]`;
  const bareUnder = await game<number>(under);
  const around = box(head, 300, 220);
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(out, `actions-7-flower-bare${name}.png`), clip: around });
  const greenedSoFar = await game<number>("g.meadow.greened");
  await tap(head);
  await page.waitForTimeout(500);
  await settled();
  await page.waitForTimeout(300);
  const greenUnder = await game<number>(under);
  check(bareUnder < GREEN_GROUND && greenUnder >= GREEN_GROUND && (await game<number>("g.meadow.greened")) === greenedSoFar + 1, `a green tap on a flower greens the ground there (${bareUnder.toFixed(2)} to ${greenUnder.toFixed(2)})${name}`);
  await page.screenshot({ path: path.join(out, `actions-8-flower-greened${name}.png`), clip: around });
  await tap(middleOf("walk"));
  await page.waitForTimeout(500);
  await tap(screen(walkTo!.x, walkTo!.y));
  await page.waitForTimeout(500);
  await settled();
  const off = await game<number>(`Math.hypot(g.spirit.x - ${flower.x}, g.spirit.y - ${flower.y})`);
  await page.waitForTimeout(500);
  await tap(head);
  await page.waitForTimeout(500);
  await settled();
  const by = await game<number>(`Math.hypot(g.spirit.x - ${flower.x}, g.spirit.y - ${flower.y})`);
  check(off > 2 && by < 1 && (await game<number>("g.meadow.greened")) === greenedSoFar + 1, `a walk tap on it brings her there, and only walks (${off.toFixed(1)} cells off, then ${by.toFixed(2)})${name}`);
  check((await game<number>("g.meadow.flowerCount")) === plants && (await game<number>("g.meadow.landChanges")) === landBefore, `the flower still stands, and the land is as it was${name}`);
  await page.screenshot({ path: path.join(out, `actions-9-flower-walked${name}.jpg`), quality: 85 });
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

// Pictures in a row, each with a word under it for Mick.
async function strip(items: { picture: Buffer; said: string }[]): Promise<Buffer> {
  const sheet = await browser.newPage({ viewport: { width: 310 * items.length, height: 290 }, deviceScaleFactor: 1 });
  const cells = items.map(({ picture, said }) => `<figure><img src="data:image/png;base64,${picture.toString("base64")}"><figcaption>${said}</figcaption></figure>`).join("");
  await sheet.setContent(`<style>body{margin:0;display:flex;background:#222;font:16px sans-serif;color:#eee}figure{margin:5px;width:300px;text-align:center}img{width:300px;height:240px}</style>${cells}`);
  const picture = await sheet.screenshot();
  await sheet.close();
  return picture;
}

for (const [name, picture] of Object.entries(pictures)) writeFileSync(path.join(out, `actions-greening-${name}.png`), picture);
await browser.close();
server.httpServer.close();
rmSync(dist, { recursive: true, force: true });
if (failures.length > 0) {
  console.log(`${failures.length} check(s) failed`);
  process.exit(1);
}
