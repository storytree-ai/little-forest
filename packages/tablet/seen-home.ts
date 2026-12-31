// Her home as seen (contract_48a67b77a921, 2.4; ADR-0051 D12, increment_7ee37a01e562): builds the game and opens it at 1280x800 on the
// desktop and at her tablet's size (1.5 device pixel ratio, touch), its time held, once for each stage of it, side by side:
//   bed: the opening, and the first day: she grows her bed; a tap on it; her night in it; and the second dusk from far off;
//   roof: the same on the second day, with the rain on, and the sun left on till then;
//   house: the same on the third day;
//   leaf: the first night, in the rain, before there is a roof: the leaf that bends over her, once (contract_e8ce1410f3a1, 2.8).
// It checks against the game's state that each comes in its day and stays where it was, that a tap on it, on its picture and not only
// its foot, brings her over to go in and come out, that no tap does anything in an event, that her walking is hers again, and that a
// hidden page holds it.
//
//   node packages/tablet/seen-home.ts [out dir] [chrome path] [--only desktop|tablet] [--play bed|roof|house|leaf]
//
// Writes home-*.jpg (with -tablet for the tablet's) and exits non-zero if a check fails. About a minute for each size.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { build, preview } from "vite";

import { openChrome } from "@little-forest/look-and-sound/capture-chrome";
import { TICK_HZ } from "@little-forest/meadow/clock";
import { CYCLE_SECONDS, DAY_SECONDS, DUSK_SECONDS, NIGHT_SECONDS } from "@little-forest/meadow/day";

import { BED, GROWS_AT, HEADS_HOME, HOUSE, ROOF } from "./src/home-event.ts";

const [WIDTH, HEIGHT] = [1280, 800];
const FLAGS = ["--only", "--play"];
const positional = process.argv.slice(2).filter((arg, k, all) => !arg.startsWith("--") && !FLAGS.includes(all[k - 1] ?? ""));
const out = positional[0] ?? ".";
const chrome = positional[1] ?? "/usr/bin/google-chrome";
const flag = (name: string): string | undefined => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined);
const [only, asked] = [flag("--only"), flag("--play")];

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-home-"));
await build({ root, logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const url = server.resolvedUrls?.local[0];
if (url === undefined) throw new Error("the preview server has no address");
const browser = await openChrome(chrome);

const failures: string[] = [];
const check = (ok: boolean, said: string): void => {
  console.log(`${ok ? "ok  " : "FAIL"} ${said}`);
  if (!ok) failures.push(said);
};
const FALLS = DAY_SECONDS + DUSK_SECONDS;

interface Seen {
  locked: boolean;
  moment: string | undefined;
  at: { x: number; y: number } | undefined;
  grown: number;
  inside: number;
  dim: number;
  leaf: number;
  spirit: { x: number; y: number };
  weather: string;
  flowers: number;
  hour: number;
  phase: string;
  day: number;
}

async function open(name: string, query: string) {
  const tablet = name.includes("-tablet");
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: tablet ? 1.5 : 1, hasTouch: tablet, isMobile: tablet });
  page.on("pageerror", (error) => check(false, `the page threw: ${error.message}${name}`));
  await page.goto(`${url}?ticks=0&${query}`);
  await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
  const game = <T>(body: string): Promise<T> => page.evaluate(`(() => { const g = window.littleForest; ${body} })()`) as Promise<T>;
  await game("g.freeze(true); g.lightAt();");
  const now = (): Promise<Seen> =>
    game<Seen>(`return { locked: g.events.locked, moment: g.moment(), at: g.home.at, grown: g.home.grown, inside: g.home.inside, dim: g.home.dim, leaf: g.home.leaf, spirit: { x: g.spirit.x, y: g.spirit.y },
      weather: g.meadow.weather, flowers: g.meadow.flowerCount, hour: g.meadow.time.seconds, phase: g.meadow.time.phase, day: Math.floor(g.meadow.ticks / ${CYCLE_SECONDS * TICK_HZ}) };`);
  const runTill = async (until: (seen: Seen) => boolean, seconds: number, step = 0.2): Promise<Seen> => {
    let at = await now();
    for (let ran = 0; ran < seconds && !until(at); ran += step) {
      await game(`g.run(${step});`);
      at = await now();
    }
    return at;
  };
  // Moves its time on, unseen, to so many seconds into its day.
  const toHour = (hour: number, each = ""): Promise<void> => game(`for (let k = 0; k < 7000 && Math.abs(g.meadow.time.seconds - ${hour}) > 0.06; k += 1) { ${each} g.advance(1); }`);
  const shoot = async (called: string, barsMove = false): Promise<void> => {
    // The bars slide in real time.
    if (barsMove) await page.waitForTimeout(950);
    await page.screenshot({ path: path.join(out, `home-${called}${name}.jpg`), type: "jpeg", quality: 85 });
  };
  const tap = async (x: number, y: number): Promise<void> => {
    if (tablet) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
    await page.waitForTimeout(60);
  };
  return { page, name, game, now, runTill, toHour, shoot, tap };
}

type Open = Awaited<ReturnType<typeof open>>;

// She grows the next of it, shot part by part.
async function grows({ game, runTill, shoot, now, name }: Open, called: string, stage: number, shot = true): Promise<void> {
  await runTill((seen) => seen.locked, 12, 0.2);
  await runTill((seen) => seen.moment === "raises", 9, 0.1);
  for (const [k, share] of shot ? ([[1, 0.25], [2, 0.5], [3, 0.8]] as const) : []) {
    await runTill((seen) => seen.grown >= stage - 1 + share, 8, 0.1);
    await shoot(`${called}-grows-${k}`, k === 1);
  }
  await runTill((seen) => !seen.locked, 14);
  await game("g.run(2);");
  if (shot) await shoot(`${called}-grows-4-grown`, true);
  const seen = await now();
  check(seen.grown === stage && !seen.locked, `${called}: she has grown it (${seen.grown}), and her walking is hers again${name}`);
}

// A tap on it by day, on the picture of it; she comes over from where she was, goes in, and comes out.
async function tapped({ page, game, runTill, shoot, tap, now, name }: Open, called: string, stage: number): Promise<void> {
  await game("const { x, y } = g.home.at; g.spirit.stand(x + 3.4, y - 0.4); g.run(2.5);");
  // The page takes no touch in the first moment after an event.
  await page.waitForTimeout(700);
  const at = await game<{ x: number; y: number }>("return g.onScreen(g.home.at.x, g.home.at.y);");
  const was = await now();
  // On its roof, well up the screen from its foot.
  await tap(at.x, at.y - (stage === BED ? 14 : 70));
  await game("g.run(1.1);");
  await shoot(`${called}-tap-1-comes`);
  const begins = await runTill((seen) => seen.locked, 8, 0.1);
  check(begins.locked, `${called}: a tap on it by day brings her over${name}`);
  const inside = await runTill((seen) => seen.moment === (stage === HOUSE ? "sleeps" : "abed"), 12, 0.1);
  check(inside.moment !== undefined, `${called}: and she goes in${name}`);
  await game("g.run(1.7);");
  await shoot(`${called}-tap-2-in`, true);
  await tap(900, 300);
  await tap(50, 50);
  const ignored = await now();
  check(ignored.weather === was.weather && ignored.moment !== undefined, `${called}: her taps do nothing meanwhile, the switch's among them${name}`);
  await runTill((seen) => seen.moment === (stage === HOUSE ? "leaves" : "rises"), 8, 0.1);
  await game(`g.run(${stage === HOUSE ? 0.8 : 1.3});`);
  await shoot(`${called}-tap-3-comes-out`);
  const over = await runTill((seen) => !seen.locked, 8);
  check(!over.locked, `${called}: and comes out again${name}`);
}

// The whole night, from her setting off.
async function night({ page, game, runTill, shoot, now, name }: Open, called: string, stage: number): Promise<void> {
  const house = stage === HOUSE;
  await runTill((seen) => seen.locked, 3, 0.1);
  await game("g.run(1.2);");
  await shoot(`${called}-night-1-goes-home`, true);
  await runTill((seen) => seen.moment === (house ? "enters" : "climbs"), 10, 0.1);
  await game(`g.run(${house ? 0.5 : 1.15});`);
  await shoot(`${called}-night-2-goes-in`);
  const asleep = await runTill((seen) => seen.moment === (house ? "sleeps" : "abed"), 4, 0.1);
  check(asleep.phase === "dusk", `${called}: she is in before night falls${name}`);
  await runTill((seen) => seen.phase === "night" && seen.hour > FALLS + 0.8, 14);
  await shoot(`${called}-night-3-asleep`);
  await runTill((seen) => seen.hour > FALLS + NIGHT_SECONDS - 0.6, 14);
  await shoot(`${called}-night-4-asleep`);
  // The page hidden and shown again while she sleeps: it is held, and goes on.
  await game("Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange'));");
  await page.waitForTimeout(300);
  await game("delete document.visibilityState; document.dispatchEvent(new Event('visibilitychange'));");
  await runTill((seen) => seen.moment === "stretches", 24, 0.1);
  await game("g.run(1.1);");
  await shoot(`${called}-night-5-stretches`);
  const over = await runTill((seen) => !seen.locked, 8);
  await game("g.run(1);");
  await shoot(`${called}-night-6-morning`, true);
  const { at, grown } = await now();
  check(!over.locked && grown === stage && at !== undefined, `${called}: her walking is hers again in the morning${name}`);
}

async function play(name: string, called: string, stage: number): Promise<void> {
  const at = await open(name, "seed=7&opening");
  const { game, now, runTill, toHour, shoot, page } = at;
  await game("g.run(1);");
  await runTill((seen) => !seen.locked, 40, 1);
  const { at: spot } = await now();
  // The days before its own go by with nothing on them but what she grows.
  if (stage === ROOF) await game("g.meadow.switchTo('clear');");
  for (let day = 1; day <= stage; day += 1) {
    await toHour(GROWS_AT - 1);
    if (day === stage && stage === ROOF) await game("g.meadow.switchTo('rain');");
    await game("if (Math.hypot(g.spirit.x - g.home.at.x, g.spirit.y - g.home.at.y) > 9) g.spirit.stand(g.home.at.x + 3, g.home.at.y);");
    await grows(at, called, day, day === stage);
    // Past the night, unseen.
    if (day < stage) await toHour(5);
  }
  const seen = await now();
  check(seen.at!.x === spot!.x && seen.at!.y === spot!.y && seen.day === stage - 1, `${called}: it is on day ${stage}, where it has been all along${name}`);
  await tapped(at, called, stage);
  await toHour(FALLS - HEADS_HOME - 0.3);
  await night(at, called, stage);
  if (stage === BED) {
    // Far off at the second dusk, with the day too busy to have grown its roof: that comes first.
    await game("g.spirit.stand(g.home.at.x + 26, g.home.at.y - 14); g.follow.jump(g.spirit.x, g.spirit.y); g.run(0.3);");
    await toHour(FALLS - HEADS_HOME - 9);
    await runTill((far) => far.locked, 2, 0.1);
    await runTill((far) => far.dim > 0.4, 4, 0.1);
    await shoot("far-1-dims", true);
    await runTill((far) => far.dim === 0, 3, 0.1);
    await shoot("far-2-almost-home");
    const asleep = await runTill((far) => far.moment === "abed", 20, 0.1);
    check(asleep.grown === ROOF && asleep.phase !== "day", `from far off at the second dusk she comes home, grows its roof and sleeps under it${name}`);
  }
  await page.close();
}

// The first night in the rain: the leaf, moment by moment; then the next night, in the rain too, under her roof.
async function leaf(name: string): Promise<void> {
  const at = await open(name, "seed=7&opening");
  const { game, now, runTill, toHour, shoot, page, tap } = at;
  await game("g.run(1);");
  await runTill((seen) => !seen.locked, 40, 1);
  await toHour(GROWS_AT - 1);
  await game("if (Math.hypot(g.spirit.x - g.home.at.x, g.spirit.y - g.home.at.y) > 9) g.spirit.stand(g.home.at.x + 3, g.home.at.y);");
  await grows(at, "leaf", BED, false);
  await toHour(FALLS - HEADS_HOME - 20);
  await game("g.meadow.switchTo('rain');");
  await toHour(FALLS - HEADS_HOME - 0.3);
  await runTill((seen) => seen.locked, 3, 0.1);
  const abed = await runTill((seen) => seen.moment === "abed", 14, 0.1);
  check(abed.leaf === 0 && abed.phase === "dusk", `leaf: she lies down in the rain with nothing over her${name}`);
  await game("g.run(0.8);");
  await shoot("leaf-1-lies-in-the-rain", true);
  for (const [k, share, called] of [[2, 0.25, "comes-up"], [3, 0.5, "stands"], [4, 0.72, "bends"], [5, 1, "over-her"]] as const) {
    await runTill((seen) => seen.leaf >= share, 9, 0.1);
    await shoot(`leaf-${k}-${called}`);
  }
  await tap(900, 300);
  const over = await runTill((seen) => seen.hour > FALLS + NIGHT_SECONDS + 0.7, 9, 0.1);
  await shoot("leaf-6-asleep-under-it");
  check(over.leaf === 1 && over.phase === "dawn" && over.locked, `leaf: she sleeps on under it into the dawn, and a tap does nothing to it${name}`);
  await runTill((seen) => seen.moment === "rises", 24, 0.1);
  await runTill((seen) => seen.leaf < 0.6, 4, 0.1);
  await shoot("leaf-7-lifts");
  const morning = await runTill((seen) => !seen.locked, 9);
  await game("g.run(1);");
  await shoot("leaf-8-morning", true);
  check(morning.leaf === 0 && !morning.locked && morning.phase !== "night", `leaf: it has gone by the time her walking is hers again${name}`);
  await toHour(5);
  await toHour(FALLS - HEADS_HOME - 10);
  let most = 0;
  const next = await runTill((seen) => ((most = Math.max(most, seen.leaf)), seen.phase === "dawn"), 40, 0.2);
  check(next.day === 1 && next.weather === "rain" && next.grown === ROOF && most === 0, `leaf: the next rainy night she has a roof, and it does not come${name}`);
  await page.close();
}

const plays = { bed: BED, roof: ROOF, house: HOUSE };
// A size at a time, so the box is never given more than it can draw.
for (const name of ["", "-tablet"].filter((size) => only === undefined || (only === "tablet") === (size !== ""))) {
  await Promise.all(Object.entries(plays).filter(([which]) => asked === undefined || asked === which).map(([which, stage]) => play(name, which, stage)));
  if (asked === undefined || asked === "leaf") await leaf(name);
}
await browser.close();
await server.close();
rmSync(dist, { recursive: true, force: true });
if (failures.length > 0) {
  console.log(`\n${failures.length} check(s) failed`);
  process.exit(1);
}
console.log("\nevery check passed");
