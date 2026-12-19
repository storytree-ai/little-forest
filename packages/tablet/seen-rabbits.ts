// Rabbits as seen (increment_e985f9b0dd70, Mick's voice notes of 2026-12-17): builds the game, opens it at 1280x800
// on a fixed seed with the meadow held still, and moves the meadow on through the game's own state
// (window.littleForest.advance). A fresh forest, lush as it opens, draws no rabbit for a minute; she taps through
// Chrome's touch input and the spirit plants; a pond is made in the glade. Then rabbits walk in from the forest's edge,
// graze, go and drink at the pond, and one, well fed and watered a while, digs a burrow and rests at home in it. Then
// the forest dries: the rabbits go hungry and wander off by the nearest edge, and the burrow stays. It shoots each
// moment, the rabbits shown and hidden on the same held frame: what differs where the rabbit it is about stands must be
// that rabbit. From the game's state it checks no rabbit before she planted, each one coming in from the edge, a
// drinking rabbit at the water's edge facing it, the burrow dug only after a rabbit drank, a rabbit at rest in it, and
// each one leaving by the edge near the nearest to where it set off, none dying.
//
//   node packages/tablet/seen-rabbits.ts [out dir] [chrome path]
//
// Writes rabbits-*.png, and exits non-zero if a check fails.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "playwright";
import { Vector3 } from "three";
import { build, preview } from "vite";

import { createTray } from "@little-forest/hands/tray";
import { forestEdge } from "@little-forest/animals/edges";
import { DRINKING, LEAVING, PLANTED_TO_ATTRACT, RESTING } from "@little-forest/animals/rabbits";
import { buildMeadowStage } from "@little-forest/look-and-sound/meadow-stage";
import { glade, MEADOW_SIZE } from "@little-forest/meadow/meadow";

const WIDTH = 1280;
const HEIGHT = 800;
const SEED = 7;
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
await page.goto(`${url}?seed=${SEED}&ticks=0`);
await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
await page.waitForTimeout(800);

type Point = { x: number; y: number };
type Rabbit = { id: number; x: number; y: number; lastX: number; lastY: number; state: number; heading: number; drinking: number; home: number; hop: number };
type Seen = { rabbits: Rabbit[]; burrows: { x: number; y: number }[]; drank: boolean; ticks: number; gone: { id: number; x: number; y: number }[] };

const failures: string[] = [];
const check = (ok: boolean, said: string) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${said}`);
  if (!ok) failures.push(said);
};
// Runs a function body in the page with the game as g and the given value as a.
const game = <T>(body: string, a: unknown = null): Promise<T> =>
  page.evaluate(([text, arg]) => new Function("g", "a", text)((window as unknown as { littleForest: unknown }).littleForest, arg), [body, a] as const) as Promise<T>;

const stage = buildMeadowStage();
stage.resize(WIDTH, HEIGHT);
stage.camera.updateMatrixWorld();
const screen = (x: number, y: number, lift = 0): Point => {
  const p = new Vector3(x - MEADOW_SIZE / 2, lift, y - MEADOW_SIZE / 2).project(stage.camera);
  return { x: ((p.x + 1) / 2) * WIDTH, y: ((1 - p.y) / 2) * HEIGHT };
};
const onScreen = (p: Point) => p.x > 30 && p.y > 30 && p.x < WIDTH - 30 && p.y < HEIGHT - 30;

async function tap(at: Point, settle = 3500): Promise<void> {
  await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ ...at, id: 1, radiusX: 6, radiusY: 6 }] });
  await page.waitForTimeout(80);
  await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await page.waitForTimeout(settle);
}
// Her taps plant once plant is chosen on the right-hand panel (ADR-0038 D2); a tap with nothing chosen only walks.
const plantButton = createTray().layout(WIDTH, HEIGHT).find((button) => button.control === "flowers")!;
await tap({ x: plantButton.x + plantButton.width / 2, y: plantButton.y + plantButton.height / 2 }, 300);

// Moves the held meadow on a tick at a time, noting where each rabbit first came from, where each one was last seen
// before it left, and whether any rabbit drank before the first burrow; stops once `until` holds.
const firsts = new Map<number, Point>();
const setOff = new Map<number, Point>();
const left: { id: number; x: number; y: number }[] = [];
let drankBeforeBurrow = false;
const READ = `
  const r = g.rabbits;
  return {
    rabbits: Array.from({ length: r.count }, (_, k) => ({ id: r.id[k], x: r.x[k], y: r.y[k], lastX: r.lastX[k], lastY: r.lastY[k], state: r.state[k], heading: r.heading[k], drinking: r.drinking[k], home: r.home[k], hop: r.hop[k] })),
    burrows: g.meadow.burrows.map((b) => ({ x: b.x, y: b.y })),
  };
`;
async function advance(ticks: number, until = ""): Promise<number> {
  const seen = await game<Seen[]>(
    `
    const [n, stop] = a;
    const steps = [];
    const read = () => { ${READ} };
    let before = new Map();
    for (let t = 0; t < n; t += 1) {
      g.advance(1);
      const now = read();
      const here = new Map(now.rabbits.map((r) => [r.id, r]));
      const gone = [...before.values()].filter((r) => !here.has(r.id)).map((r) => ({ id: r.id, x: r.x, y: r.y }));
      before = here;
      steps.push({ ...now, drank: now.rabbits.some((r) => r.drinking === 1), ticks: g.meadow.ticks, gone });
      if (stop === "rabbit" && now.rabbits.length > 0) break;
      if (stop === "drinking" && now.rabbits.some((r) => r.drinking === 1)) break;
      if (stop === "home" && now.rabbits.some((r) => r.state === ${RESTING} && r.home >= 0 && r.hop === 0 && Math.hypot(now.burrows[r.home].x - r.x, now.burrows[r.home].y - r.y) < 0.05)) break;
      if (stop === "leaving" && now.rabbits.some((r) => r.state === ${LEAVING})) break;
      if (stop === "gone" && now.rabbits.length === 0) break;
    }
    return steps;
  `,
    [ticks, until],
  );
  for (const step of seen) {
    for (const rabbit of step.rabbits) {
      if (!firsts.has(rabbit.id)) firsts.set(rabbit.id, { x: rabbit.lastX, y: rabbit.lastY });
      if (rabbit.state === LEAVING && !setOff.has(rabbit.id)) setOff.set(rabbit.id, { x: rabbit.x, y: rabbit.y });
    }
    if (step.burrows.length === 0 && step.drank) drankBeforeBurrow = true;
    left.push(...step.gone);
  }
  await page.waitForTimeout(400);
  return seen.length;
}
const now = (): Promise<{ rabbits: Rabbit[]; burrows: { x: number; y: number }[] }> => game(READ);

const decode = (png: Buffer) =>
  page.evaluate(async (data) => {
    const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext("2d")!;
    context.drawImage(bitmap, 0, 0);
    return Array.from(context.getImageData(0, 0, bitmap.width, bitmap.height).data);
  }, png.toString("base64"));

// Shoots the held frame, and the same frame with the rabbits hidden: the rabbit it is about must be what differs where
// it stands. With a clip, a close picture of that part of the screen too.
async function shoot(name: string, about?: Rabbit, close?: Point): Promise<void> {
  await game("g.freeze(true)");
  await page.waitForTimeout(300);
  const shown = await page.screenshot();
  writeFileSync(path.join(out, `rabbits-${name}.png`), shown);
  if (close !== undefined) {
    const clip = { x: Math.round(Math.min(WIDTH - 480, Math.max(0, close.x - 240))), y: Math.round(Math.min(HEIGHT - 300, Math.max(0, close.y - 150))), width: 480, height: 300 };
    writeFileSync(path.join(out, `rabbits-${name}-close.png`), await page.screenshot({ clip }));
  }
  if (about !== undefined) {
    await game("g.showRabbits(false)");
    await page.waitForTimeout(200);
    const hidden = await page.screenshot();
    await game("g.showRabbits(true)");
    const [a, b] = [await decode(shown), await decode(hidden)];
    const body = screen(about.x, about.y, 0.2);
    let differs = 0;
    for (let y = Math.max(0, Math.round(body.y) - 22); y < Math.min(HEIGHT, Math.round(body.y) + 22); y += 1) {
      for (let x = Math.max(0, Math.round(body.x) - 22); x < Math.min(WIDTH, Math.round(body.x) + 22); x += 1) {
        const at = (y * WIDTH + x) * 4;
        if (Math.abs(a[at]! - b[at]!) + Math.abs(a[at + 1]! - b[at + 1]!) + Math.abs(a[at + 2]! - b[at + 2]!) > 60) differs += 1;
      }
    }
    check(differs >= 40, `${name}: rabbit ${about.id} is drawn where the game holds it (${differs} pixels differ there)`);
  }
  await game("g.freeze(false)");
}

const { min, max } = glade(MEADOW_SIZE);
const edge = forestEdge(MEADOW_SIZE);

// 1. A fresh forest, left a minute: lush, but no rabbit, for she has planted nothing.
await advance(600);
check((await now()).rabbits.length === 0 && firsts.size === 0, "a fresh forest left a minute draws no rabbit");
await shoot("none-at-start");

// 2. She taps round the glade and the spirit plants at each; a pond is made in it.
const taps: Point[] = [
  { x: min + 3, y: max - 3 },
  { x: min + 6, y: max - 2.5 },
  { x: max - 3, y: min + 5 },
  { x: min + 5, y: min + 6.5 },
  { x: max - 2.5, y: max - 4 },
];
for (const at of taps) await tap(screen(at.x, at.y));
const planted = await game<number>("let n = 0; for (let k = 0; k < g.meadow.flowerCount; k += 1) n += g.meadow.flowerSown[k]; return n;");
check(planted >= PLANTED_TO_ATTRACT, `her taps planted ${planted} (rabbits come at ${PLANTED_TO_ATTRACT})`);
const pond = { x: min + 2.5, y: min + 2.5 };
check((await game<string | undefined>("return g.meadow.makeWater(a.x, a.y)", pond)) === "pond", "a pond in the glade");

// 3. Rabbits walk in from the forest's edge.
const toFirst = await advance(1200, "rabbit");
check(toFirst > 0 && (await now()).rabbits.length === 1, `once she has planted, a rabbit comes (${(toFirst / 10).toFixed(1)} s on)`);
// On until the first rabbit is well in sight on its way in.
for (let k = 0; k < 40; k += 1) {
  const first = (await now()).rabbits[0]!;
  const near = edge.nearest(first.x, first.y);
  if (onScreen(screen(first.x, first.y)) && Math.hypot(near.x - first.x, near.y - first.y) > 2.5) break;
  await advance(5);
}
const arriving = (await now()).rabbits[0]!;
await shoot("arriving", arriving);
await advance(900);
await shoot("grazing");

// 4. A thirsty rabbit drinks at the pond.
await advance(1800, "drinking");
await advance(8);
const drinker = (await now()).rabbits.find((r) => r.drinking === 1);
check(drinker !== undefined, "a rabbit drinks");
if (drinker !== undefined) {
  const shore = await game<{ x: number; y: number; distance: number }>("return g.meadow.nearestWater(a.x, a.y)", drinker);
  check(shore.distance > 0 && shore.distance < 0.6, `at the water's edge, not in it (${shore.distance.toFixed(2)} cells)`);
  check(Math.cos(Math.atan2(shore.y - drinker.y, shore.x - drinker.x) - drinker.heading) > 0.7, "facing the water");
  await shoot("drinking", drinker, screen(drinker.x, drinker.y));
}

// 5. Well fed and watered a while, a rabbit digs a burrow, and rests at home in it.
await advance(3600, "home");
const home = await now();
const resting = home.rabbits.find((r) => r.state === RESTING && r.home >= 0 && r.hop === 0);
check(home.burrows.length > 0, `a burrow was dug (${home.burrows.length})`);
check(drankBeforeBurrow, "only after a rabbit had drunk");
check(home.burrows.every((b) => b.x >= min && b.y >= min && b.x <= max && b.y <= max), "in the glade");
check(resting !== undefined, "and a rabbit rests at home in it");
if (resting !== undefined) await shoot("burrow", resting, screen(resting.x, resting.y));

// 6. The forest dries: the grass dies back, the rabbits go hungry and wander off by the nearest edge; the burrow stays.
await game("g.meadow.water.fill(0.05); g.meadow.restWater.fill(0.05); g.meadow.sun.fill(0.1);");
await advance(4000, "leaving");
const going = (await now()).rabbits.find((r) => r.state === LEAVING);
check(going !== undefined, "a rabbit wanders off");
if (going !== undefined) await shoot("wandering-off", going);
await advance(6000, "gone");
check((await now()).rabbits.length === 0, "every rabbit has gone");
const dug = home.burrows[0];
await shoot("burrow-stays", undefined, dug === undefined ? undefined : screen(dug.x, dug.y));
check((await now()).burrows.length === home.burrows.length, "the burrow stays, for rabbits that come again");

await browser.close();
server.httpServer.close();
rmSync(dist, { recursive: true, force: true });

// Where pines stand on the edge, a rabbit comes in from (and goes out by) the nearest open ground there: on the edge,
// or just past it out of sight, or within a cell inside it.
const atEdge = (p: Point): boolean => {
  const near = edge.nearest(p.x, p.y);
  return edge.beyond(p.x, p.y) || Math.hypot(near.x - p.x, near.y - p.y) < 1;
};
for (const [id, from] of firsts) check(atEdge(from), `rabbit ${id} came in from the forest's edge (${from.x.toFixed(2)}, ${from.y.toFixed(2)})`);
for (const gone of left) {
  const from = setOff.get(gone.id);
  check(from !== undefined, `rabbit ${gone.id} wandered off rather than vanish`);
  if (from === undefined) continue;
  const near = edge.nearest(from.x, from.y);
  const [nearest, went] = [Math.hypot(near.x - from.x, near.y - from.y), Math.hypot(gone.x - from.x, gone.y - from.y)];
  check(atEdge(gone) && went <= nearest + 3, `rabbit ${gone.id} left by the edge, near the nearest (${went.toFixed(1)} cells off where the nearest is ${nearest.toFixed(1)})`);
}
check(firsts.size >= 2, `rabbits came (${firsts.size})`);
if (failures.length > 0) process.exit(1);
