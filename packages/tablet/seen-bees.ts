// Bees as seen: builds the game, opens it at 1280x800 on a fixed seed with the meadow held still, and grows twelve
// flowers to bloom in the glade through the game's own state (planting by her touch is seen-hands' check). It moves
// the meadow on (window.littleForest.advance) and screenshots it before any bee could come, as the first bee comes in
// through the gap, once the bees have come, once a drought has left one hungry, and when they have all gone. Each
// picture with bees is set against the same held frame with the bees hidden: what differs must be the bees, each where
// the animal arrays put it, at the height its state says (the drawing's clock frozen for the pair, so no sway differs) (hovering over the flowers, or low and drooping when hungry).
// And from the game's state: no bee before the blooms have held a few seconds, each bee coming in by the gap, and each
// one gone out by it.
//
//   node packages/tablet/seen-bees.ts [out dir] [chrome path]
//
// Writes bees-*.png, and exits non-zero if a check fails.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "playwright";
import { Vector3 } from "three";
import { build, preview } from "vite";

import { ARRIVE_AFTER, HUNGRY, HUNGRY_AFTER, LEAVING } from "@little-forest/animals/bees";
import { forestGap } from "@little-forest/animals/gap";
import { FLY_HEIGHT, HUNGRY_HEIGHT } from "@little-forest/look-and-sound/bees";
import { buildMeadowStage, shadowOnGround } from "@little-forest/look-and-sound/meadow-stage";
import { CRACK_AFTER, MEADOW_SIZE } from "@little-forest/meadow/meadow";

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
const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1 });
await page.goto(`${url}?seed=7&ticks=60`);
// The game is ready once it has fetched and laid out its pictures; then a moment to draw.
await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
await page.waitForTimeout(500);

type Game = {
  meadow: import("@little-forest/meadow/meadow").Meadow;
  bees: import("@little-forest/animals/bees").Bees;
  advance(ticks: number): void;
  showBees(shown: boolean): void;
  freeze(held: boolean): void;
};
interface Bee {
  id: number;
  x: number;
  y: number;
  state: number;
}
const bees = (): Promise<Bee[]> =>
  page.evaluate(() => {
    const { bees } = (window as unknown as { littleForest: Game }).littleForest;
    return Array.from({ length: bees.count }, (_, k) => ({ id: bees.id[k]!, x: bees.x[k]!, y: bees.y[k]!, state: bees.state[k]! }));
  });
// Moves the meadow on a tick at a time, noting each bee's every position, so comings and goings can be checked.
const gap = forestGap(MEADOW_SIZE);
const trail = new Map<number, { x: number; y: number }[]>();
const gone = new Map<number, { x: number; y: number }>();
async function advance(ticks: number, until?: string): Promise<void> {
  const seen = await page.evaluate(
    ([n, stop, gapX]) => {
      const { bees, advance } = (window as unknown as { littleForest: Game }).littleForest;
      const steps: { id: number; x: number; y: number }[][] = [];
      for (let t = 0; t < n; t += 1) {
        advance(1);
        steps.push(Array.from({ length: bees.count }, (_, k) => ({ id: bees.id[k]!, x: bees.x[k]!, y: bees.y[k]! })));
        // Just through: a cell inside the gap's line, out from under its arch, which would hide a bee hovering there.
        if (stop === "through" && Array.from({ length: bees.count }, (_, k) => bees.x[k]!).some((x) => x > gapX + 1)) break;
      }
      return steps;
    },
    [ticks, until ?? "", gap.x] as const,
  );
  let last = new Map<number, { x: number; y: number }>();
  for (const step of seen) {
    const now = new Map(step.map((bee) => [bee.id, { x: bee.x, y: bee.y }]));
    for (const [id, at] of now) trail.set(id, [...(trail.get(id) ?? []), at]);
    for (const [id, at] of last) if (!now.has(id)) gone.set(id, at);
    last = now;
  }
  await page.waitForTimeout(400);
}
const showBees = async (shown: boolean): Promise<void> => {
  await page.evaluate((on) => (window as unknown as { littleForest: Game }).littleForest.showBees(on), shown);
  await page.waitForTimeout(150);
};
const freeze = async (held: boolean): Promise<void> => {
  await page.evaluate((on) => (window as unknown as { littleForest: Game }).littleForest.freeze(on), held);
  await page.waitForTimeout(150);
};

const failures: string[] = [];
const check = (ok: boolean, said: string) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${said}`);
  if (!ok) failures.push(said);
};

const decode = (png: Buffer) =>
  page.evaluate(async (data) => {
    const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext("2d")!;
    context.drawImage(bitmap, 0, 0);
    return Array.from(context.getImageData(0, 0, bitmap.width, bitmap.height).data);
  }, png.toString("base64"));

const stage = buildMeadowStage();
stage.resize(WIDTH, HEIGHT);
stage.camera.updateMatrixWorld();
type Point = { x: number; y: number };
const screen = (x: number, y: number, lift = 0): Point => {
  const p = new Vector3(x - MEADOW_SIZE / 2, lift, y - MEADOW_SIZE / 2).project(stage.camera);
  return { x: ((p.x + 1) / 2) * WIDTH, y: ((1 - p.y) / 2) * HEIGHT };
};

// Shoots the held frame with the bees and without, and checks what differs against where the bees are.
async function shoot(name: string): Promise<Bee[]> {
  const now = await bees();
  await freeze(true);
  const shown = await page.screenshot();
  writeFileSync(path.join(out, `bees-${name}.png`), shown);
  await showBees(false);
  const hidden = await page.screenshot();
  await showBees(true);
  await freeze(false);
  const [a, b] = [await decode(shown), await decode(hidden)];
  const differs: Point[] = [];
  for (let y = 0; y < HEIGHT; y += 1) {
    for (let x = 0; x < WIDTH; x += 1) {
      const at = (y * WIDTH + x) * 4;
      if (Math.abs(a[at]! - b[at]!) + Math.abs(a[at + 1]! - b[at + 1]!) + Math.abs(a[at + 2]! - b[at + 2]!) > 60) differs.push({ x, y });
    }
  }
  const onScreen = (p: Point) => p.x > 30 && p.y > 30 && p.x < WIDTH - 30 && p.y < HEIGHT - 30;
  // Each bee's body is drawn where the arrays put it, at its state's height.
  const near = (p: Point, r: number) => differs.filter((d) => Math.hypot(d.x - p.x, d.y - p.y) <= r);
  let posed = 0;
  for (const bee of now) {
    const fly = screen(bee.x, bee.y, FLY_HEIGHT);
    const low = screen(bee.x, bee.y, HUNGRY_HEIGHT);
    const shadow = screen(bee.x, bee.y, 0.1);
    if (!onScreen(fly) || !onScreen(shadow)) continue;
    const crowded = now.some((other) => other !== bee && Math.hypot(other.x - bee.x, other.y - bee.y) < 1.2);
    const hungry = bee.state === HUNGRY || bee.state === LEAVING;
    const body = near(hungry ? low : fly, 20).length;
    check(body >= 40, `${name}: bee ${bee.id} (${hungry ? "hungry" : "well"}) drawn where the arrays put it (${body} pixels differ there)`);
    if (crowded) continue;
    // Its pose against its state: the body's pixels sit at the height its state says, not the other.
    const column = differs.filter((d) => Math.abs(d.x - fly.x) <= 22 && d.y >= fly.y - 22 && d.y <= low.y + 12 && Math.hypot(d.x - shadow.x, d.y - shadow.y) > 14);
    const middle = column.reduce((sum, d) => sum + d.y, 0) / Math.max(1, column.length);
    const closer = Math.abs(middle - low.y) < Math.abs(middle - fly.y) ? "low" : "high";
    check(closer === (hungry ? "low" : "high"), `${name}: bee ${bee.id} is drawn ${closer}, as its state (${bee.state}) says`);
    posed += 1;
  }
  // And nothing else differs: every differing pixel belongs to a bee or its shadow.
  // A bee is its body and its shadow on the grass, cast away from the sun.
  const shadowOf = (bee: Bee, lift: number) => screen(...shadowOnGround(bee.x, bee.y, lift), 0);
  const stray = differs.filter(
    (d) =>
      !now.some((bee) =>
        [screen(bee.x, bee.y, FLY_HEIGHT), screen(bee.x, bee.y, HUNGRY_HEIGHT), screen(bee.x, bee.y, 0.1), shadowOf(bee, FLY_HEIGHT), shadowOf(bee, HUNGRY_HEIGHT)].some((p) => Math.hypot(d.x - p.x, d.y - p.y) <= 34),
      ),
  );
  check(stray.length < 60, `${name}: nothing but the bees differs with them hidden (${stray.length} stray pixels)`);
  console.log(`     ${name}: ${now.length} bees, ${posed} posed alone`);
  return now;
}

// Twelve flowers in bloom on a loose grid across the middle of the glade.
await page.evaluate(() => {
  const { meadow } = (window as unknown as { littleForest: Game }).littleForest;
  for (let k = 0; k < 12; k += 1) meadow.flowerGrowth[meadow.plant(20.6 + (k % 4) * 2.1, 21 + Math.floor(k / 4) * 2.2, 0 /* a flower */)] = 1;
});
await advance(Math.round(ARRIVE_AFTER * 10) - 5);
check((await bees()).length === 0, `no bee before the blooms have held ${ARRIVE_AFTER} s`);
await shoot("before");

await advance(200, "through");
// A moment on, so the bee is out from under the gap's arch, which hides a bee its own size.
await advance(10);
const arriving = await shoot("arriving");
check(arriving.length === 1, `the first bee comes in through the gap (${arriving.length})`);
await advance(600);
const came = await shoot("after");
check(came.length === 3, `three bees for twelve blooms (${came.length})`);

// A drought: the glade dries, cracks, and its flowers wilt, so the bees go hungry.
await page.evaluate(() => {
  const { meadow } = (window as unknown as { littleForest: Game }).littleForest;
  meadow.water.fill(0.05);
  meadow.restWater.fill(0.05);
});
await advance((CRACK_AFTER + HUNGRY_AFTER + 1) * 10);
const hungry = await shoot("hungry");
check(hungry.some((bee) => bee.state === HUNGRY), "a bee shows its hunger");
await advance(1500);
await page.screenshot().then((png) => writeFileSync(path.join(out, "bees-gone.png"), png));
check((await bees()).length === 0, "every bee has gone");

await browser.close();
server.httpServer.close();
rmSync(dist, { recursive: true, force: true });

for (const [id, steps] of trail) {
  const first = steps[0]!;
  check(first.x < gap.x && Math.abs(first.y - gap.y) < 0.01, `bee ${id} came from beyond the forest, in front of the gap (${first.x.toFixed(2)}, ${first.y.toFixed(2)})`);
  const out = gone.get(id);
  check(out !== undefined && out.x < gap.x && Math.abs(out.y - gap.y) <= gap.half, `bee ${id} left through the gap`);
}
if (failures.length > 0) process.exit(1);
