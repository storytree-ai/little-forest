// Rabbits as seen: builds the game, opens it at 1280x800 on a fixed seed with the meadow held still, and moves the
// meadow on through the game's own state (window.littleForest.advance): its grass grows lush, the first rabbit hops in
// through the gap, more come and graze, then the sun weakens (as her too much sun would) so the same rabbits are too
// many for the grass: they overgraze it bare, go hungry and leave one by one until it recovers. It screenshots each
// step. Each picture with rabbits is set against the same held frame with the rabbits hidden (the drawing's clock
// frozen for the pair): what differs must be the rabbits, each where the animal arrays put it, and a hungry rabbit's
// thought bubble over it, and no well rabbit's. Each picture's ground, with everything on it hidden, is set against
// the meadow's grass array cell by cell. And from the game's state: no rabbit before the meadow has held lush a few
// seconds, each rabbit coming in by the gap, the lushness falling past the leaving line with too many, a rabbit hungry
// before it leaves, and each one gone out by the gap.
//
//   node packages/tablet/seen-rabbits.ts [out dir] [chrome path]
//
// Writes rabbits-*.png, and exits non-zero if a check fails.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "playwright";
import { Color, Vector3 } from "three";
import { build, preview } from "vite";

import { forestGap } from "@little-forest/animals/gap";
import { ARRIVE_AFTER, ARRIVE_LUSHNESS, HUNGRY, LEAVE_LUSHNESS, LEAVING } from "@little-forest/animals/rabbits";
import { buildMeadowStage, GROUND_CELLS, grassColour } from "@little-forest/look-and-sound/meadow-stage";
import { THOUGHT_HEIGHT } from "@little-forest/look-and-sound/rabbits";
import { MEADOW_SIZE } from "@little-forest/meadow/meadow";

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
await page.goto(`${url}?seed=7&ticks=0`);
await page.waitForTimeout(1500);

type Game = {
  meadow: import("@little-forest/meadow/meadow").Meadow;
  rabbits: import("@little-forest/animals/rabbits").Rabbits;
  advance(ticks: number): void;
  showRabbits(shown: boolean): void;
  showPlants(shown: boolean): void;
  freeze(held: boolean): void;
};
interface Rabbit {
  id: number;
  x: number;
  y: number;
  state: number;
}
const rabbits = (): Promise<Rabbit[]> =>
  page.evaluate(() => {
    const { rabbits } = (window as unknown as { littleForest: Game }).littleForest;
    return Array.from({ length: rabbits.count }, (_, k) => ({ id: rabbits.id[k]!, x: rabbits.x[k]!, y: rabbits.y[k]!, state: rabbits.state[k]! }));
  });

// Moves the meadow on a tick at a time, noting each rabbit's every position and state and the lushness, so comings,
// goings and hunger can be checked. Stops early when the named moment comes.
const gap = forestGap(MEADOW_SIZE);
const trail = new Map<number, { x: number; y: number; state: number }[]>();
const gone = new Map<number, { x: number; y: number; state: number }>();
const lushness: number[] = [];
async function advance(ticks: number, until = ""): Promise<number> {
  const seen = await page.evaluate(
    ([n, stop, gapX, arrive, leave]) => {
      const { rabbits, advance } = (window as unknown as { littleForest: Game }).littleForest;
      const steps: { lush: number; rabbits: { id: number; x: number; y: number; state: number }[] }[] = [];
      for (let t = 0; t < n; t += 1) {
        advance(1);
        const now = Array.from({ length: rabbits.count }, (_, k) => ({ id: rabbits.id[k]!, x: rabbits.x[k]!, y: rabbits.y[k]!, state: rabbits.state[k]! }));
        steps.push({ lush: rabbits.lushness, rabbits: now });
        if (stop === "lush" && rabbits.lushness >= arrive) break;
        if (stop === "through" && now.some((r) => Math.abs(r.x - gapX) < 0.3)) break;
        if (stop === "bare" && rabbits.lushness < leave && now.some((r) => r.state === 2)) break;
        if (stop === "leaving" && now.some((r) => r.state === 3 && r.x < gapX + 2.5 && r.x > gapX)) break;
      }
      return steps;
    },
    [ticks, until, gap.x, ARRIVE_LUSHNESS, LEAVE_LUSHNESS] as const,
  );
  let last = new Map<number, { x: number; y: number; state: number }>();
  for (const step of seen) {
    lushness.push(step.lush);
    const now = new Map(step.rabbits.map((rabbit) => [rabbit.id, rabbit]));
    for (const [id, at] of now) trail.set(id, [...(trail.get(id) ?? []), at]);
    for (const [id, at] of last) if (!now.has(id)) gone.set(id, at);
    last = now;
  }
  await page.waitForTimeout(400);
  return seen.length;
}
const game = async (call: string, on: boolean): Promise<void> => {
  await page.evaluate(([name, value]) => ((window as unknown as { littleForest: Record<string, (on: boolean) => void> }).littleForest[name]!)(value), [call, on] as const);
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

// The grass's colours against its biomass: lighting scales a colour's brightness, so compare each channel's share.
const ladder = [...new Set(Array.from({ length: 101 }, (_, step) => grassColour(step / 100).getHex()))].map((hex) => new Color(hex));
const share = (c: Color): [number, number] => [c.r / (c.r + c.g + c.b), c.g / (c.r + c.g + c.b)];
const ladderShares = ladder.map(share);
function nearestBand(colour: Color): number {
  const [r, g] = share(colour);
  let best = 0;
  ladderShares.forEach(([lr, lg], band) => {
    if ((lr - r) ** 2 + (lg - g) ** 2 < (ladderShares[best]![0] - r) ** 2 + (ladderShares[best]![1] - g) ** 2) best = band;
  });
  return best;
}
async function groundAgainstGrass(name: string): Promise<void> {
  const grass = await page.evaluate(() => Array.from((window as unknown as { littleForest: Game }).littleForest.meadow.grass));
  await game("showPlants", false);
  const pixels = await decode(await page.screenshot());
  await game("showPlants", true);
  let checked = 0;
  let exact = 0;
  let worst = 0;
  const offset = GROUND_CELLS / 2;
  for (let j = 0; j < GROUND_CELLS; j += 1) {
    for (let i = 0; i < GROUND_CELLS; i += 1) {
      const expected = ladder.findIndex((c) => c.equals(grassColour(grass[j * GROUND_CELLS + i]!)));
      for (const [u, v] of [[1 / 3, 1 / 3], [2 / 3, 2 / 3]] as const) {
        const at = new Vector3(i + u - offset, 0, j + v - offset).project(stage.camera);
        const x = Math.round(((at.x + 1) / 2) * WIDTH);
        const y = Math.round(((1 - at.y) / 2) * HEIGHT);
        if (x < 2 || y < 2 || x >= WIDTH - 2 || y >= HEIGHT - 2) continue;
        const k = (y * WIDTH + x) * 4;
        const band = nearestBand(new Color().setRGB(pixels[k]! / 255, pixels[k + 1]! / 255, pixels[k + 2]! / 255, "srgb"));
        checked += 1;
        if (band === expected) exact += 1;
        worst = Math.max(worst, Math.abs(band - expected));
      }
    }
  }
  check(checked > 200 && exact / checked >= 0.98 && worst <= 1, `${name}: the grass wears its biomass (${exact} of ${checked} triangles exact, the furthest ${worst} band(s) off)`);
}

// Shoots the held frame with the rabbits and without, and checks what differs against where the rabbits are and the
// state each is in; then the ground against the grass.
async function shoot(name: string): Promise<Rabbit[]> {
  const now = await rabbits();
  await game("freeze", true);
  const shown = await page.screenshot();
  writeFileSync(path.join(out, `rabbits-${name}.png`), shown);
  await game("showRabbits", false);
  const hidden = await page.screenshot();
  await game("showRabbits", true);
  const [a, b] = [await decode(shown), await decode(hidden)];
  const differs: Point[] = [];
  for (let y = 0; y < HEIGHT; y += 1) {
    for (let x = 0; x < WIDTH; x += 1) {
      const at = (y * WIDTH + x) * 4;
      if (Math.abs(a[at]! - b[at]!) + Math.abs(a[at + 1]! - b[at + 1]!) + Math.abs(a[at + 2]! - b[at + 2]!) > 60) differs.push({ x, y });
    }
  }
  const onScreen = (p: Point) => p.x > 40 && p.y > 60 && p.x < WIDTH - 40 && p.y < HEIGHT - 40;
  const near = (p: Point, r: number) => differs.filter((d) => Math.hypot(d.x - p.x, d.y - p.y) <= r).length;
  let posed = 0;
  for (const rabbit of now) {
    const body = screen(rabbit.x, rabbit.y, 0.25);
    const thought = screen(rabbit.x, rabbit.y, THOUGHT_HEIGHT);
    if (!onScreen(body) || !onScreen(thought)) continue;
    const hungry = rabbit.state === HUNGRY || rabbit.state === LEAVING;
    check(near(body, 22) >= 60, `${name}: rabbit ${rabbit.id} (${hungry ? "hungry" : "well"}, at ${rabbit.x.toFixed(1)}, ${rabbit.y.toFixed(1)}) drawn where the arrays put it (${near(body, 22)} pixels differ there)`);
    // Its pose against its state: a thought bubble over a hungry rabbit, none over a well one (unless, on screen, a
    // neighbour or its bubble is there).
    const crowded = now.some(
      (other) =>
        other !== rabbit &&
        [0.25, THOUGHT_HEIGHT].some((lift) => {
          const there = screen(other.x, other.y, lift);
          return Math.hypot(there.x - thought.x, there.y - thought.y) < 70 || Math.hypot(there.x - body.x, there.y - body.y) < 50;
        }),
    );
    if (crowded) continue;
    const over = near(thought, 12);
    check(hungry ? over >= 150 : over < 40, `${name}: rabbit ${rabbit.id} ${hungry ? "shows" : "shows no"} hunger over it, as its state (${rabbit.state}) says (${over} pixels, at ${Math.round(thought.x)}, ${Math.round(thought.y)})`);
    posed += 1;
  }
  const stray = differs.filter((d) => !now.some((rabbit) => [0.02, 0.25, 0.5, THOUGHT_HEIGHT].some((lift) => Math.hypot(d.x - screen(rabbit.x, rabbit.y, lift).x, d.y - screen(rabbit.x, rabbit.y, lift).y) <= 46)));
  check(stray.length < 60, `${name}: nothing but the rabbits differs with them hidden (${stray.length} stray pixels)`);
  await groundAgainstGrass(name);
  await game("freeze", false);
  console.log(`     ${name}: ${now.length} rabbits, ${posed} posed alone, lushness ${lushness.at(-1)?.toFixed(2)}`);
  return now;
}

// The meadow grows lush; no rabbit until it has held so for a few seconds.
await advance(600, "lush");
const lushAt = lushness.length;
check(lushness.at(-1)! >= ARRIVE_LUSHNESS, `the meadow grows lush (${lushness.at(-1)!.toFixed(2)} after ${lushAt / 10} s)`);
await advance(ARRIVE_AFTER * 10 - 5);
check((await rabbits()).length === 0, `no rabbit before the meadow has held lush ${ARRIVE_AFTER} s`);
await shoot("before");

await advance(200, "through");
const arriving = await shoot("arriving");
check(arriving.length === 1, `the first rabbit hops in through the gap (${arriving.length})`);
await advance(1200);
const grazing = await shoot("grazing");
check(grazing.length >= 5, `a lush meadow draws a little crowd that grazes it (${grazing.length})`);

// The sun weakens: the same grass holds less, and the rabbits are too many for it.
await page.evaluate(() => (window as unknown as { littleForest: Game }).littleForest.meadow.sun.fill(0.15));
await advance(3000, "bare");
const bare = await shoot("overgrazed");
check(lushness.at(-1)! < LEAVE_LUSHNESS, `too many rabbits graze the meadow bare (${lushness.at(-1)!.toFixed(2)})`);
check(bare.some((rabbit) => rabbit.state === HUNGRY), "a rabbit shows its hunger");
await advance(1200, "leaving");
await shoot("leaving");
await advance(1800);
const left = await shoot("recovered");
check(left.length < grazing.length, `rabbits left (${left.length} of ${grazing.length})`);
check(lushness.at(-1)! > LEAVE_LUSHNESS, `and once enough had gone the meadow recovered (${lushness.at(-1)!.toFixed(2)})`);

await browser.close();
server.httpServer.close();
rmSync(dist, { recursive: true, force: true });

for (const [id, steps] of trail) {
  const first = steps[0]!;
  check(first.x < gap.x && Math.abs(first.y - gap.y) < 0.01, `rabbit ${id} came from beyond the forest, in front of the gap (${first.x.toFixed(2)}, ${first.y.toFixed(2)})`);
  const out = gone.get(id);
  if (out === undefined) continue;
  check(out.x < gap.x && Math.abs(out.y - gap.y) <= gap.half, `rabbit ${id} left through the gap`);
  const states = steps.map((step) => step.state).filter((state, k, all) => k === 0 || all[k - 1] !== state);
  check(states.slice(-2).join() === [HUNGRY, LEAVING].join(), `rabbit ${id} was hungry before it left (${states})`);
}
check(gone.size > 0, `rabbits left (${gone.size})`);
if (failures.length > 0) process.exit(1);
