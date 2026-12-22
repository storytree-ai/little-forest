// The fourth round's capture (arc_c528bc15b937): builds the game and plays seeded sessions through the arc's end state,
// on a desktop (1280x800, a mouse) and at her tablet's size (1280x800 CSS at a 1.5 device pixel ratio, touch, the main
// thread CPU-throttled 4x as the research record's stand-in for a Galaxy Tab A9+), and shoots each moment.
//
// The lived session, on a held forest (?seed=7&ticks=1, moved on through window.littleForest.advance): the fresh
// forest on its own natural heights, the thin stream and the panel (walk, green, dig, raise, no flowers); green chosen
// and a patch greened near the glade's middle; one spell of rain, running down into the low ground; the patch grown
// lush, flowers opening in it by themselves and the bees and butterflies coming; the rabbits coming, digging their
// burrows on the glade's higher ground, going down into them out of sight to sleep and coming back up; then rain kept up
// spell after spell, the land flooding and the rabbits running from the rising water. The sun session, on a fresh
// forest: a greened patch grown green, then sun kept up spell after spell, the grass parching to straw (the warning)
// and dying back to dirt, and green chosen again and the dirt greened.
//
//   node packages/tablet/capture-round-four.ts [out dir] [chrome path] [--profiles desktop,tablet]
//
// Writes <profile>-NN-*.png and <profile>-sun-NN-*.png, prints every check, and exits non-zero if one fails.
import { writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { type CDPSession, chromium, type Page } from "playwright";
import { Vector3 } from "three";
import { build, preview } from "vite";

import { BUTTERFLY } from "@little-forest/animals/bees";
import { BURROW_REACH, FLEEING, NEAR_SIDE, SLEEPING } from "@little-forest/animals/rabbits";
import { ACTIONS, createTray } from "@little-forest/hands/tray";
import { EMBLEM_AT } from "@little-forest/look-and-sound/emblem-tree";
import { buildMeadowStage } from "@little-forest/look-and-sound/meadow-stage";
import { sceneryPieces } from "@little-forest/look-and-sound/scenery";
import { TICK_HZ } from "@little-forest/meadow/clock";
import { createMeadow, DIRT_GROUND, FLOWER, GRASS_FLOOR, GREEN_GROUND, MEADOW_SIZE, SPELL_SECONDS } from "@little-forest/meadow/meadow";
import { streamIn } from "@little-forest/meadow/water";

const WIDTH = 1280;
const HEIGHT = 800;
const SEED = 7;
const MINUTE = 60 * TICK_HZ;
const SPELL = SPELL_SECONDS * TICK_HZ;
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
  throttle: number;
}
const PROFILES: Profile[] = [
  { name: "desktop", scale: 1, touch: false, throttle: 1 },
  { name: "tablet", scale: 1.5, touch: true, throttle: 4 },
];
const wanted = flag("profiles", PROFILES.map((p) => p.name).join(",")).split(",");

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-round-four-"));
await build({ root, logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const url = server.resolvedUrls?.local[0];
if (url === undefined) throw new Error("the preview server has no address");
const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ["--ignore-gpu-blocklist", "--use-gl=angle"] });

type Point = { x: number; y: number };
// Where each point of the meadow shows on the screen, through the game's own camera, on the land's own heights.
const stage = buildMeadowStage();
stage.resize(WIDTH, HEIGHT);
stage.camera.updateMatrixWorld();
const land = createMeadow({ seed: SEED });
const screen = (x: number, y: number): Point => {
  const p = new Vector3(x - MEADOW_SIZE / 2, land.heightAt(x, y), y - MEADOW_SIZE / 2).project(stage.camera);
  return { x: ((p.x + 1) / 2) * WIDTH, y: ((1 - p.y) / 2) * HEIGHT };
};
const buttons = createTray().layout(WIDTH, HEIGHT);
const middleOf = (control: string): Point => {
  const b = buttons.find((button) => button.control === control)!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};
const panelLeft = buttons.filter((button) => button.y > 0)[0]!.x;

// Free ground in sight, clear of the forest's still things and of the controls.
const still = [...sceneryPieces(MEADOW_SIZE), EMBLEM_AT];
const open = (p: Point, room: number) => still.every((piece) => Math.hypot(piece.x - p.x, piece.y - p.y) > room);
const inSight = (p: Point) => {
  const at = screen(p.x, p.y);
  return at.x > 200 && at.x < panelLeft - 80 && at.y > 160 && at.y < HEIGHT - 110;
};
const stream = streamIn(MEADOW_SIZE);
const end = { x: stream.points.at(-2)!, y: stream.points.at(-1)! };
const from = (p: Point) => (q: Point) => Math.hypot(q.x - p.x, q.y - p.y);
const cellOf = (p: Point) => Math.floor(p.y) * MEADOW_SIZE + Math.floor(p.x);
const middleCell = (cell: number): Point => ({ x: (cell % MEADOW_SIZE) + 0.5, y: Math.floor(cell / MEADOW_SIZE) + 0.5 });
const { min, max } = land.glade;
const gladeMiddle = { x: (min + max) / 2, y: (min + max) / 2 };
const gladeCells: number[] = [];
for (let y = Math.floor(min); y < Math.ceil(max); y += 1) for (let x = Math.floor(min); x < Math.ceil(max); x += 1) gladeCells.push(y * MEADOW_SIZE + x);
// Her patch: open dirt in sight near the glade's middle, spots 2 cells apart.
const patch: Point[] = [];
for (let y = 4.5; y < MEADOW_SIZE - 4; y += 1)
  for (let x = 4.5; x < MEADOW_SIZE - 4; x += 1) if (open({ x, y }, 1.6) && inSight({ x, y }) && from(end)({ x, y }) > 6) patch.push({ x, y });
patch.sort((a, b) => from(gladeMiddle)(a) - from(gladeMiddle)(b));
const greenSpots = patch.reduce<Point[]>((chosen, p) => (chosen.length < 5 && chosen.every((q) => from(q)(p) > 2) ? [...chosen, p] : chosen), []);

const failures: string[] = [];

async function open_(profile: Profile, seed: number): Promise<{ page: Page; cdp: CDPSession; errors: string[]; close(): Promise<void> }> {
  const context = await browser.newContext({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: profile.scale, hasTouch: profile.touch, isMobile: profile.touch });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${url}?seed=${seed}&ticks=1`);
  await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
  await page.waitForTimeout(1000);
  if (profile.throttle > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: profile.throttle });
  return { page, cdp, errors, close: () => context.close() };
}

function player(profile: Profile, page: Page, cdp: CDPSession, prefix: string) {
  const check = (ok: boolean, said: string) => {
    console.log(`${ok ? "ok  " : "FAIL"} [${profile.name}] ${said}`);
    if (!ok) failures.push(`[${profile.name}] ${said}`);
  };
  const game = <T>(body: string, a: unknown = null): Promise<T> =>
    page.evaluate(([text, arg]) => new Function("g", "a", text)((window as unknown as { littleForest: unknown }).littleForest, arg), [body, a] as const) as Promise<T>;
  let n = 0;
  const shot = async (name: string, near?: Point, width = 360, height = 260): Promise<void> => {
    const file = `${profile.name}-${prefix}${String(n++).padStart(2, "0")}-${name}.png`;
    const clip = near === undefined ? undefined : { x: Math.min(WIDTH - width, Math.max(0, near.x - width / 2)), y: Math.min(HEIGHT - height, Math.max(0, near.y - height / 2)), width, height };
    writeFileSync(path.join(out, file), await page.screenshot(clip === undefined ? {} : { clip }));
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
    await page.waitForFunction(() => {
      const { spirit } = (window as unknown as { littleForest: { spirit: { travelling: boolean; planting: number } } }).littleForest;
      return !spirit.travelling && spirit.planting < 0;
    }, null, { timeout: 30_000 });
  }
  // Moves the forest on, tick by tick, until a condition holds (or the ticks run out); the ticks it ran.
  const advance = async (ticks: number, until = "false"): Promise<number> => {
    const ran = await game<number>(`for (let t = 0; t < a; t += 1) { g.advance(1); if ((() => { ${until} })()) return t + 1; } return a;`, ticks);
    await page.waitForTimeout(600);
    return ran;
  };
  const wet = () => game<number>("return g.meadow.open.reduce((s, o) => s + o, 0)");
  return { check, game, shot, tap, advance, wet };
}

async function lived(profile: Profile): Promise<void> {
  const { page, cdp, errors, close } = await open_(profile, SEED);
  const { check, game, shot, tap, advance, wet } = player(profile, page, cdp, "");

  // 2 and 4. The fresh forest on its own natural heights, the thin stream, and her panel.
  const natural = await game<number[]>("return Array.from(g.meadow.natural)");
  const span = Math.max(...natural) - Math.min(...natural);
  const gladeSpan = Math.max(...gladeCells.map((c) => natural[c]!)) - Math.min(...gladeCells.map((c) => natural[c]!));
  check(span > 0.5 && gladeSpan < span, `the forest opens on natural heights (${span.toFixed(2)} cells from lowest to highest, ${gladeSpan.toFixed(2)} across the glade)`);
  check(ACTIONS.join(" ") === "walk green dig raise", `the panel's actions: ${ACTIONS.join(", ")}; dig and raise, and no flowers picture`);
  check((await game<string>("return g.play.action")) === "walk", "walk is chosen at the start");
  const freshWet = await wet();
  check(freshWet < 0.03 * natural.length, `the stream is a thin part of the land (${freshWet} open-water cells of ${natural.length})`);
  await shot("open");
  await shot("panel-close", { x: WIDTH - 90, y: HEIGHT / 2 }, 180, 520);
  const streamSeen = stream.points.length >= 4 ? { x: stream.points.at(-4)!, y: stream.points.at(-3)! } : end;
  await shot("stream-close", screen((streamSeen.x + end.x) / 2, (streamSeen.y + end.y) / 2), 420, 280);

  // 5. Green chosen, and a patch greened near the glade's middle.
  await tap(middleOf("green"), 400, false);
  check((await game<string>("return g.play.action")) === "green", "the panel's green picture chooses green");
  for (const p of greenSpots) await tap(screen(p.x, p.y), 300);
  const greened = await game<number[]>("return a.map((c) => g.meadow.ground[c])", greenSpots.map(cellOf));
  check(greened.every((v) => v >= GREEN_GROUND), `each of her ${greenSpots.length} spots is green`);
  check((await game<number>("return g.meadow.flowerCount")) === 0, "greening plants nothing");
  await shot("greened");

  // 3. One spell of rain: it runs downhill and pools in the low ground.
  await tap(middleOf("rain"), 600, false);
  await advance(2 * SPELL);
  const pooled = await game<{ wet: number; wetHeight: number; dryHeight: number }>(
    "let [w, wh, dh] = [0, 0, 0]; for (let c = 0; c < g.meadow.height.length; c += 1) { if (g.meadow.bed[c] === 1) continue; if (g.meadow.open[c] === 1) { w += 1; wh += g.meadow.height[c]; } else dh += g.meadow.height[c]; } return { wet: w, wetHeight: wh / Math.max(1, w), dryHeight: dh / (g.meadow.height.length - w) };",
  );
  check(pooled.wet > 0 && pooled.wetHeight < pooled.dryHeight, `rain ran down and pooled in the low ground (${pooled.wet} cells off the stream, their land at ${pooled.wetHeight.toFixed(2)} against the dry land's ${pooled.dryHeight.toFixed(2)})`);
  await shot("rain-pooled");

  // 5 and 7. The forest moved on, tick by tick, keeping a tally: when flowers open by themselves, when bees and
  // butterflies come, when each rabbit comes, digs, and goes down into its burrow out of sight and comes back up.
  const tally = `
    const t = g.__tally ??= { came: [], downs: {}, ups: {}, under: {}, burrows: 0, firstFlower: -1, firstBee: -1, firstButterfly: -1, ids: {} };
    const r = g.rabbits;
    for (let k = 0; k < r.count; k += 1) {
      const id = r.id[k];
      if (!t.ids[id]) { t.ids[id] = 1; t.came.push([id, g.meadow.ticks]); }
      const down = r.state[k] === ${SLEEPING} && r.under[k] >= 1;
      if (down && !t.under[id]) { t.under[id] = 1; (t.downs[id] ??= []).push(g.meadow.ticks); }
      if (!down && t.under[id] && r.under[k] === 0) { t.under[id] = 0; (t.ups[id] ??= []).push(g.meadow.ticks); }
    }
    if (t.firstFlower < 0 && Array.from(g.meadow.flowerKind.slice(0, g.meadow.flowerCount)).some((k) => k === ${FLOWER})) t.firstFlower = g.meadow.ticks;
    for (let k = 0; k < g.bees.count; k += 1) {
      if (g.bees.kind[k] === ${BUTTERFLY}) { if (t.firstButterfly < 0) t.firstButterfly = g.meadow.ticks; }
      else if (t.firstBee < 0) t.firstBee = g.meadow.ticks;
    }
    t.burrows = g.meadow.burrows.length;
  `;
  const living = (ticks: number, until = "false") => advance(ticks, `${tally} return (() => { ${until} })();`);

  await living(8 * MINUTE, "return t.firstFlower >= 0;");
  const flowers = await game<(Point & { sown: number })[]>(
    `return Array.from({ length: g.meadow.flowerCount }, (_, k) => k).filter((k) => g.meadow.flowerKind[k] === ${FLOWER}).map((k) => ({ x: g.meadow.flowerX[k], y: g.meadow.flowerY[k], sown: g.meadow.flowerSown[k] }))`,
  );
  const opened = await game<number>("return g.__tally.firstFlower");
  check(flowers.length > 0 && flowers.every(({ sown }) => sown === 0), `flowers open by themselves in the lush grass (${flowers.length} by ${Math.round(opened / TICK_HZ)} s), none planted by a tap`);
  await living(6 * MINUTE, "return t.firstBee >= 0 && t.firstButterfly >= 0;");
  const [bee, butterfly] = await game<[number, number]>("return [g.__tally.firstBee, g.__tally.firstButterfly]");
  check(bee >= 0 && butterfly >= 0, `bees and butterflies come to them (the first bee at ${Math.round(bee / TICK_HZ)} s, the first butterfly at ${Math.round(butterfly / TICK_HZ)} s)`);
  await shot("flowers-and-bees");
  const blooming = await game<Point[]>(`return Array.from({ length: g.meadow.flowerCount }, (_, k) => k).filter((k) => g.meadow.flowerKind[k] === ${FLOWER}).map((k) => ({ x: g.meadow.flowerX[k], y: g.meadow.flowerY[k] }))`);
  console.log(`  [${profile.name}] ${blooming.length} flowers open, ${blooming.filter(inSight).length} in sight`);
  const seenFlower = blooming.filter(inSight).sort((a, b) => from(gladeMiddle)(a) - from(gladeMiddle)(b))[0];
  if (seenFlower !== undefined) await shot("flower-close", screen(seenFlower.x, seenFlower.y));
  const flyer = await game<Point | null>("return g.bees.count > 0 ? { x: g.bees.x[0], y: g.bees.y[0] } : null");
  if (flyer !== null) await shot("bee-close", screen(flyer.x, flyer.y));

  // 8. The rabbits come and dig their burrows: on the glade's higher ground.
  await living(12 * MINUTE, "return g.meadow.burrows.length > 0;");
  const burrows = await game<Point[]>("return g.meadow.burrows.map((b) => ({ x: b.x, y: b.y }))");
  check(burrows.length > 0, `a rabbit dug a burrow (${burrows.length} by ${Math.round((await game<number>("return g.meadow.ticks")) / TICK_HZ)} s)`);
  // A rabbit looks for its burrow within BURROW_REACH, inside the glade it grazes: the highest ground it could have had
  // there, against where it dug, and the glade's own span of heights.
  const reach = await game<{ x: number; y: number; h: number; best: number; span: [number, number] }[]>(
    `const [lo, hi] = [g.meadow.glade.min + 0.5, g.meadow.glade.max - ${NEAR_SIDE} - 0.6]; let [a0, a1] = [Infinity, -Infinity];
     for (let y = lo; y <= hi; y += 0.3) for (let x = lo; x <= hi; x += 0.3) { const h = g.meadow.heightAt(x, y); a0 = Math.min(a0, h); a1 = Math.max(a1, h); }
     return g.meadow.burrows.map((b) => { let best = -Infinity; for (let y = lo; y <= hi; y += 0.3) for (let x = lo; x <= hi; x += 0.3) if (Math.hypot(x - b.x, y - b.y) <= ${BURROW_REACH}) best = Math.max(best, g.meadow.heightAt(x, y)); return { x: b.x, y: b.y, h: g.meadow.heightAt(b.x, b.y), best, span: [a0, a1] }; });`,
  );
  for (const b of reach) {
    check(b.h >= b.best - 0.1, `the burrow at (${b.x.toFixed(1)}, ${b.y.toFixed(1)}) is dug on the highest ground it could reach: ${b.h.toFixed(2)}, the highest within ${BURROW_REACH} cells in the glade ${b.best.toFixed(2)}`);
    console.log(`  [${profile.name}] the glade the rabbits keep to spans heights ${b.span[0].toFixed(2)} to ${b.span[1].toFixed(2)} (the whole land ${span.toFixed(2)})`);
  }
  if (burrows[0] !== undefined) await shot("burrow-close", screen(burrows[0].x, burrows[0].y), 420, 280);

  // 7. A rabbit goes down into its burrow out of sight to sleep, and comes back up.
  await living(10 * MINUTE, "return Object.keys(t.downs).length > 0;");
  const sleeper = await game<{ id: number; x: number; y: number; drawn: number; count: number } | null>(
    `for (let k = 0; k < g.rabbits.count; k += 1) if (g.rabbits.state[k] === ${SLEEPING} && g.rabbits.under[k] >= 1) return { id: g.rabbits.id[k], x: g.rabbits.x[k], y: g.rabbits.y[k], drawn: g.drawn().rabbits, count: g.rabbits.count }; return null;`,
  );
  check(sleeper !== null, "a rabbit goes down into its burrow to sleep");
  if (sleeper !== null) {
    await page.waitForTimeout(800);
    check(sleeper.drawn < sleeper.count, `out of sight: ${sleeper.drawn} of ${sleeper.count} rabbits drawn while it sleeps`);
    await shot("asleep-in-burrow", screen(sleeper.x, sleeper.y), 420, 280);
    await living(3 * MINUTE, `return (t.ups[${sleeper.id}] ?? []).length > 0;`);
    const up = await game<Point | null>(`for (let k = 0; k < g.rabbits.count; k += 1) if (g.rabbits.id[k] === ${sleeper.id}) return { x: g.rabbits.x[k], y: g.rabbits.y[k] }; return null;`);
    const ups = await game<number[]>(`return g.__tally.ups[${sleeper.id}] ?? []`);
    const downs = await game<number[]>(`return g.__tally.downs[${sleeper.id}] ?? []`);
    check(ups.length > 0, `and comes back up (down at ${Math.round(downs[0]! / TICK_HZ)} s, up at ${ups[0] === undefined ? "-" : Math.round(ups[0] / TICK_HZ)} s)`);
    if (up !== null) {
      await page.waitForTimeout(400);
      await shot("up-again", screen(up.x, up.y), 420, 280);
    }
  }
  // The rhythm: each rabbit's sleeps over a few more minutes.
  await living(6 * MINUTE);
  const rhythm = await game<{ came: [number, number][]; downs: Record<string, number[]>; ups: Record<string, number[]> }>("return g.__tally");
  const asSeconds = (list: number[] = []) => list.map((t) => Math.round(t / TICK_HZ));
  for (const [id, came] of rhythm.came) console.log(`  [${profile.name}] rabbit ${id} came at ${Math.round(came / TICK_HZ)} s; down to sleep at ${JSON.stringify(asSeconds(rhythm.downs[id]))} s, up at ${JSON.stringify(asSeconds(rhythm.ups[id]))} s`);
  check(Object.values(rhythm.downs).some((list) => list.length >= 2), "a rabbit sleeps again after waking: a rhythm, not once");
  await shot("before-flood");

  // 3. Rain kept up, spell after spell: the land floods, and the rabbits run from the rising water.
  const before = await game<{ count: number; ids: number[] }>("return { count: g.rabbits.count, ids: Array.from(g.rabbits.id.slice(0, g.rabbits.count)) }");
  const flight = `const f = g.__flight ??= { fled: {}, at: -1 }; for (let k = 0; k < g.rabbits.count; k += 1) if (g.rabbits.flooded[k] === 1 || g.rabbits.state[k] === ${FLEEING}) { f.fled[g.rabbits.id[k]] = 1; if (f.at < 0) f.at = g.meadow.ticks; }`;
  let fleeingShot = false;
  for (let spell = 0; spell < 16; spell += 1) {
    await tap(middleOf("rain"), 600, false);
    await advance(SPELL, `${flight} return false;`);
    if (!fleeingShot && (await game<number>("return g.__flight.at")) >= 0) {
      fleeingShot = true;
      await shot("rabbits-fleeing");
      const runner = await game<Point | null>(`for (let k = 0; k < g.rabbits.count; k += 1) if (g.rabbits.flooded[k] === 1) return { x: g.rabbits.x[k], y: g.rabbits.y[k] }; return null;`);
      if (runner !== null) await shot("rabbit-fleeing-close", screen(runner.x, runner.y), 420, 280);
    }
    if (spell === 5) await shot("rain-kept-up");
  }
  const flooded = await wet();
  check(flooded > 0.6 * MEADOW_SIZE * MEADOW_SIZE, `rain kept up floods the land (${flooded} of ${MEADOW_SIZE * MEADOW_SIZE} cells under water)`);
  const fled = await game<{ fled: number; at: number; left: number }>(
    "return { fled: Object.keys(g.__flight.fled).length, at: g.__flight.at, left: g.rabbits.count };",
  );
  check(before.count === 0 || fled.fled > 0, `the rabbits run from the rising water (${fled.fled} of ${before.count} ran, the first at ${Math.round(fled.at / TICK_HZ)} s; ${fled.left} still in the forest)`);
  await shot("flooded");
  check(errors.length === 0, `no page errors${errors.length ? `: ${errors.join("; ")}` : ""}`);
  await close();
}

async function sunny(profile: Profile): Promise<void> {
  const { page, cdp, errors, close } = await open_(profile, SEED);
  const { check, game, shot, tap, advance } = player(profile, page, cdp, "sun-");

  // 6. A greened patch, grown green.
  await tap(middleOf("green"), 400, false);
  for (const p of greenSpots) await tap(screen(p.x, p.y), 300);
  await advance(MINUTE);
  const cells = greenSpots.map(cellOf);
  const read = () => game<{ ground: number[]; grass: number[]; parched: number[] }>("return { ground: a.map((c) => g.meadow.ground[c]), grass: a.map((c) => g.meadow.grass[c]), parched: a.map((c) => g.meadow.parched[c]) }", cells);
  const grown = await read();
  check(grown.ground.every((v) => v >= GREEN_GROUND), `her patch is green (${grown.grass.map((v) => v.toFixed(2)).join(", ")} grass)`);
  const centre = greenSpots[0]!;
  await shot("green-patch");
  await shot("green-patch-close", screen(centre.x, centre.y), 420, 280);

  // Too much sun, kept up spell after spell: the grass parches to straw (the warning), and then dies back to dirt.
  const spells: string[] = [];
  let warned = false;
  let killedAt = -1;
  for (let spell = 0; spell < 40 && killedAt < 0; spell += 1) {
    await tap(middleOf("sun"), 600, false);
    await advance(SPELL);
    const now = await read();
    spells.push(`${spell + 1}: parched ${Math.max(...now.parched).toFixed(2)}, ground ${Math.min(...now.ground).toFixed(2)}`);
    if (!warned && now.parched.some((v) => v >= 0.5) && now.ground.every((v) => v > DIRT_GROUND + 0.02)) {
      warned = true;
      check(true, `the warning: the grass parches while it still stands (parched ${now.parched.map((v) => v.toFixed(2)).join(", ")} after ${spell + 1} spells of sun)`);
      await shot("parching");
      await shot("parching-close", screen(centre.x, centre.y), 420, 280);
    }
    if (now.ground.filter((v) => v <= DIRT_GROUND + 0.02).length >= Math.ceil(cells.length / 2)) killedAt = spell + 1;
  }
  console.log(`  [${profile.name}] spells of sun: ${spells.join("; ")}`);
  if (!warned) check(false, "the grass parches before it dies: a warning stage");
  const dead = await read();
  check(killedAt > 0 && dead.grass.some((v) => v < GRASS_FLOOR), `kept up, the sun kills it back to dirt (after ${killedAt} spells: ground ${dead.ground.map((v) => v.toFixed(2)).join(", ")}, grass ${dead.grass.map((v) => v.toFixed(2)).join(", ")})`);
  await shot("dried-to-dirt");
  await shot("dried-to-dirt-close", screen(centre.x, centre.y), 420, 280);

  // She can green it again.
  await advance(MINUTE);
  await tap(middleOf("green"), 400, false);
  for (const p of greenSpots) await tap(screen(p.x, p.y), 300);
  const again = await read();
  check(again.ground.every((v) => v >= GREEN_GROUND), `green chosen again, she greens the dirt (${again.ground.map((v) => v.toFixed(2)).join(", ")})`);
  await advance(MINUTE);
  await shot("greened-again");
  await shot("greened-again-close", screen(centre.x, centre.y), 420, 280);
  check(errors.length === 0, `no page errors${errors.length ? `: ${errors.join("; ")}` : ""}`);
  await close();
}

console.log(`her patch: ${JSON.stringify(greenSpots)}`);
for (const profile of PROFILES) {
  if (!wanted.includes(profile.name)) continue;
  await lived(profile);
  await sunny(profile);
}
await browser.close();
server.httpServer.close();
rmSync(dist, { recursive: true, force: true });
if (failures.length > 0) {
  console.log(`${failures.length} check(s) failed`);
  process.exit(1);
}
