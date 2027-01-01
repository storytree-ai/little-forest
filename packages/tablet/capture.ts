// The arc's capture: builds the game and plays one seeded session through every end-state point, in a desktop
// browser (1280x800, a mouse) and in a tablet-emulated one (1280x800 CSS at a 1.5 device pixel ratio, touch, the main
// thread CPU-throttled 4x and 6x as the research record's stand-ins for a Galaxy Tab A9+ and A8), and records it.
//
// The session, on a held meadow (?seed=7&ticks=0, moved on through window.littleForest.advance): she taps eight times
// and the spirit runs to each tap, greening the ground where she stands a moment (ADR-0046 D4), and as no tap plants anything (ADR-0039) a flower is sown in each
// of those cells through the game's own state (1); a barrage of stray taps lands on those plants (7); the meadow grows
// (3); bees and butterflies come in from the forest's edge and the flowers spread faster where they are, set against
// ten meadows grown headlessly with bees and without (4); with the glade greened and a pond made for them to drink at, as she would, rabbits walk in from the
// forest's edge and graze, set against it without rabbits (5); the sound plays only the animals' voices, with no bed
// (9); the sun goes so the rabbits are too many, one goes hungry and wanders off, a rabbit or a bee by the nearest
// edge (6); the stable reading before and the wobbling one after are shot side by side (10).
// Then, each on its own page: the rain switched on, over the whole map, left on for ten minutes, then off and the land left to dry (2); the live game hidden and
// shown, against its tick counter (8); and the research record's target and headroom crowds, measured (11).
//
//   node packages/tablet/capture.ts [out dir] [chrome path] [--profiles desktop,tablet-4x,tablet-6x]
//
// Writes <profile>-*.png, <profile>-session.webm (desktop and 4x) and capture-results.json, prints every check, and exits non-zero if
// one fails. About two minutes a profile; its last readings (11) want a box not busy with much else.
import { mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { loadavg, tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import type { Browser, Page } from "playwright";
import { Vector3 } from "three";
import { build, preview } from "vite";

import { forestEdge } from "@little-forest/animals/edges";
import { createAim } from "@little-forest/hands/aim";
import { createTray } from "@little-forest/hands/tray";
import { openChrome } from "@little-forest/look-and-sound/capture-chrome";
import { buildMeadowStage } from "@little-forest/look-and-sound/meadow-stage";
import { TICK_HZ } from "@little-forest/meadow/clock";
import { BLOOM, createMeadow, FLOWER, MEADOW_SIZE, WILTING } from "@little-forest/meadow/meadow";

import { FRAME_BUDGET_MS, type FrameReading } from "./src/frame-stats.ts";
import { createForest } from "./src/forest.ts";

const WIDTH = 1280;
const HEIGHT = 800;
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
  { name: "tablet-4x", scale: 1.5, touch: true, throttle: 4 },
  { name: "tablet-6x", scale: 1.5, touch: true, throttle: 6 },
];
const wanted = flag("profiles", PROFILES.map((p) => p.name).join(",")).split(",");

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-capture-"));
await build({ root, logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const url = server.resolvedUrls?.local[0];
if (url === undefined) throw new Error("the preview server has no address");

// An autoplay policy that wants her gesture, as a tablet's does.
const browser: Browser = await openChrome(chrome, ["--autoplay-policy=user-gesture-required"]);

type Check = { point: number; ok: boolean; said: string };
const results: Record<string, { checks: Check[]; shots: string[]; errors: string[]; readings: Record<string, unknown> }> = {};
const failures: string[] = [];

// The same camera and meadow here, to say where a tap lands on the ground and where a cell shows on screen.
const stage = buildMeadowStage();
stage.resize(WIDTH, HEIGHT);
stage.camera.updateMatrixWorld();
const land = createMeadow({ seed: 7 });
const aim = createAim(stage.camera, land);
type Point = { x: number; y: number };
// Things stand on the land as it rises and falls, so a point is looked for (its lift over the ground) at its height there.
const screen = (x: number, y: number, lift = 0): Point => {
  const p = new Vector3(x - MEADOW_SIZE / 2, land.heightAt(x, y) + lift, y - MEADOW_SIZE / 2).project(stage.camera);
  return { x: ((p.x + 1) / 2) * WIDTH, y: ((1 - p.y) / 2) * HEIGHT };
};
const edge = forestEdge(MEADOW_SIZE);
// Whether a point is at the forest's edge: within a flight's tick of it for a bee; for a rabbit within a cell, for it comes
// and goes at the open ground nearest the edge, round whatever stands on it (as seen-rabbits.ts).
const [BEE_OFF, RABBIT_OFF] = [0.3, 1];
const atEdge = (at: Point, within: number): boolean => {
  const near = edge.nearest(at.x, at.y);
  return Math.hypot(near.x - at.x, near.y - at.y) < within;
};
const [weatherButton] = createTray()
  .layout(WIDTH, HEIGHT)
  .map((b) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 }));

type Game = {
  meadow: import("@little-forest/meadow/meadow").Meadow;
  bees: import("@little-forest/animals/bees").Bees;
  rabbits: import("@little-forest/animals/rabbits").Rabbits;
  health: import("@little-forest/meadow/health").ForestHealth;
  spirit: { x: number; y: number; travelling: boolean };
  sound: import("@little-forest/look-and-sound/sound").Soundscape;
  advance(ticks: number): void;
  freeze(held: boolean): void;
};
// Keeps the glade as she would: greens it, and digs a water hole in it and rains on it. Run in the page and headlessly.
function keep({ meadow }: Pick<Game, "meadow">): void {
  const { min, max } = meadow.glade;
  for (let y = min + 1; y < max; y += 2.5) for (let x = min + 1; x < max; x += 2.5) meadow.green(x, y);
  if (meadow.lower(min + 3.5, max - 2.5) && meadow.lower(min + 3.5, max - 2.5)) meadow.rain(min + 3.5, max - 2.5);
}
// What the animal arrays held of each animal, by its id, over every tick the session moved on: where it was first and
// last seen, whether it was ever hungry or (a rabbit) munching, and whether it is gone.
type Seen = { first: Point & { tick: number }; last: Point & { state: number; tick: number }; hungry: boolean; munched: boolean; gone: boolean };
// She stands at (x, y), this many seconds by then, or, with no place, leaves.
type Stand = { tick: number; at?: [number, number, number] };
type Track = { bees: Record<number, Seen>; rabbits: Record<number, Seen> };

async function session(profile: Profile, record: boolean): Promise<void> {
  const result = (results[profile.name] = { checks: [], shots: [], errors: [], readings: {} } as (typeof results)[string]);
  const check = (point: number, ok: boolean, said: string): void => {
    console.log(`${ok ? "ok  " : "FAIL"} [${profile.name}] ${point}: ${said}`);
    result.checks.push({ point, ok, said });
    if (!ok) failures.push(`[${profile.name}] ${point}: ${said}`);
  };
  const videos = mkdtempSync(path.join(tmpdir(), "little-forest-video-"));
  const screenAs = { viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: profile.scale, hasTouch: profile.touch, isMobile: profile.touch };
  const context = await browser.newContext({ ...screenAs, ...(record ? { recordVideo: { dir: videos, size: { width: WIDTH, height: HEIGHT } } } : {}) });
  async function open(query: string, on = context): Promise<{ page: Page; cdp: import("playwright").CDPSession }> {
    const page = await on.newPage();
    page.on("pageerror", (error) => result.errors.push(`${query}: ${error.message}`));
    const cdp = await context.newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: profile.throttle });
    await page.goto(`${url}?map=48&${query}`);
    // The game fetches and lays out its pictures before it draws.
    await page.waitForTimeout(4000);
    return { page, cdp };
  }
  // The game draws at a pixel ratio of 1 whatever the device's, so a picture at CSS scale holds all it drew. A run that
  // is not recorded (the 6x one, whose session is the 4x one's, tick for tick) keeps only its crowd's pictures.
  const shoot = async (page: Page, name: string): Promise<Buffer> => {
    const file = `${profile.name}-${name}.png`;
    const png = await page.screenshot({ scale: "css" });
    if (record || name.startsWith("11-")) {
      writeFileSync(path.join(out, file), png);
      result.shots.push(file);
    }
    return png;
  };
  // A tap as her finger makes it (touch) or a parent's click (mouse): pressed, held a moment, lifted.
  const tapper = (page: Page, cdp: import("playwright").CDPSession) => async (at: Point, settle = 2000, hold = 80) => {
    if (profile.touch) {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ ...at, id: 1, radiusX: 6, radiusY: 6 }] });
      await page.waitForTimeout(hold);
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    } else {
      await page.mouse.move(at.x, at.y);
      await page.mouse.down();
      await page.waitForTimeout(hold);
      await page.mouse.up();
    }
    if (settle > 0) await page.waitForTimeout(settle);
  };
  const game = <T>(page: Page, read: (game: Game) => T): Promise<T> =>
    page.evaluate(`(${read.toString()})(window.littleForest)`) as Promise<T>;

  // ---- The session: points 1, 7, 3, 4, 5, 9, 6 and 10 on one held meadow.
  let filmed: Page | undefined;
  const lived = async (): Promise<void> => {
    const { page, cdp } = await open("seed=7&ticks=0");
    filmed = page;
    const tap = tapper(page, cdp);
    await shoot(page, "00-open");
    check(9, (await game(page, (g) => g.sound.state)) === "locked", "no sound before her first tap");

    // 1. Eight taps across the glade, where the meadow lets flowers bloom; the spirit runs to each, and a flower is
    // sown in each cell through the game's own state (no tap plants anything: ADR-0039).
    const { min } = createMeadow({ seed: 7 }).glade;
    const cells = Array.from({ length: 8 }, (_, k) => [min + 2.5 + (k % 4) * 2, min + 2.5 + Math.floor(k / 4) * 3] as const);
    const taps = cells.map(([x, y]) => screen(x, y));
    // Where she stands and greens (ADR-0046 D4), and when, kept for the same meadow grown headlessly below.
    await page.evaluate(() => {
      const { meadow } = (window as unknown as { littleForest: Game }).littleForest;
      const stands: Stand[] = ((window as unknown as { stands: Stand[] }).stands = []);
      const { stay, leave } = meadow;
      meadow.stay = (x, y, seconds) => (stands.push({ tick: meadow.ticks, at: [x, y, seconds] }), stay(x, y, seconds));
      meadow.leave = () => (stands.push({ tick: meadow.ticks }), leave());
    });
    const startAt = await game(page, (g) => ({ x: g.spirit.x, y: g.spirit.y }));
    await tap(taps[0]!, 0);
    // Read in the page the moment it is seen to have set off, however slow the frames.
    const setOff = await page.waitForFunction(
      ([x, y]) => {
        const { spirit, meadow } = (window as unknown as { littleForest: Game }).littleForest;
        return Math.hypot(spirit.x - x, spirit.y - y) > 0.3 && { x: spirit.x, y: spirit.y, flowers: meadow.flowerCount };
      },
      [startAt.x, startAt.y] as const,
      { timeout: 10_000 },
    );
    const midway = (await setOff.jsonValue()) as Point & { flowers: number };
    await shoot(page, "01-running");
    const target = aim(taps[0]!.x, taps[0]!.y, WIDTH, HEIGHT)!;
    const whole = Math.hypot(target.x - startAt.x, target.y - startAt.y);
    const toGo = Math.hypot(target.x - midway.x, target.y - midway.y);
    check(1, toGo > 0.05 && toGo < whole - 0.05 && midway.flowers === 0, `the spirit is on its way, running (${toGo.toFixed(2)} of ${whole.toFixed(2)} cells to go, ${midway.flowers} planted)`);
    await page.waitForTimeout(2500);
    for (const at of taps.slice(1)) await tap(at, 1800);
    // Until she stands at the last one, however slow the frames; if she never does, the check below says so.
    await page.waitForFunction(() => !(window as unknown as { littleForest: Game }).littleForest.spirit.travelling, null, { timeout: 15_000 }).catch(() => {});
    check(1, (await game(page, (g) => g.meadow.flowerCount)) === 0, "her walking taps planted nothing");
    await page.evaluate(
      (at) => {
        const { meadow } = (window as unknown as { littleForest: Game }).littleForest;
        for (const { x, y } of at) meadow.plant(x, y);
      },
      taps.map((at) => aim(at.x, at.y, WIDTH, HEIGHT)!),
    );
    const planted = await game(page, (g) => Array.from({ length: g.meadow.flowerCount }, (_, k) => ({ x: g.meadow.flowerX[k]!, y: g.meadow.flowerY[k]! })));
    check(1, planted.length === 8, `eight seedlings sown where she tapped (${planted.length})`);
    check(1, planted.every((f, k) => { const want = aim(taps[k]!.x, taps[k]!.y, WIDTH, HEIGHT)!; return Math.floor(f.x) === Math.floor(want.x) && Math.floor(f.y) === Math.floor(want.y); }), "each in the cell its tap landed in");
    const off = Math.max(...cells.map(([x, y], k) => { const at = aim(taps[k]!.x, taps[k]!.y, WIDTH, HEIGHT)!; return Math.hypot(at.x - x, at.y - y); }));
    check(1, off < 0.05, `each tap landed where it was meant to on the rising and falling land (${off.toFixed(2)} cells off at most)`);
    const spirit = await game(page, (g) => ({ x: g.spirit.x, y: g.spirit.y }));
    const lastAim = aim(taps[7]!.x, taps[7]!.y, WIDTH, HEIGHT)!;
    check(1, Math.hypot(spirit.x - lastAim.x, spirit.y - lastAim.y) < 0.01, `the spirit stands at the last tap (${spirit.x.toFixed(2)}, ${spirit.y.toFixed(2)})`);
    for (const key of ["ArrowLeft", "ArrowUp", "w", "a", " "]) await page.keyboard.press(key);
    await page.waitForTimeout(500);
    const after = await game(page, (g) => ({ x: g.spirit.x, y: g.spirit.y }));
    check(1, after.x === spirit.x && after.y === spirit.y, "no movement controls: arrow keys, WASD and space move nothing");
    const controls = await page.evaluate(() => Array.from(document.querySelectorAll<HTMLElement>("button, input, select, a, [data-weather], [data-action]"), (el) => el.dataset.weather ?? el.dataset.action ?? el.tagName).sort().join(" "));
    check(1, controls === "clear", `nothing on the page to steer by: the only control is the weather's switch (${controls})`);
    await shoot(page, "01-planted");
    check(9, (await game(page, (g) => g.sound.state)) === "running", "her first tap's release started the sound");

    // 7. A barrage of stray taps on the plants: mashing, double taps, drags across them, and (on touch) palms and
    // a second finger. None removes, replaces or moves a plant.
    const flowersAt = planted.map((f) => screen(f.x, f.y, 0.15));
    for (const at of flowersAt) {
      for (let k = 0; k < 4; k += 1) await tap({ x: at.x + k, y: at.y - k }, 60, 40);
    }
    for (let k = 0; k + 1 < flowersAt.length; k += 1) {
      const [from, to] = [flowersAt[k]!, flowersAt[k + 1]!];
      if (profile.touch) {
        await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ ...from, id: 1, radiusX: 6, radiusY: 6 }] });
        await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ ...to, id: 1, radiusX: 6, radiusY: 6 }] });
        await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      } else {
        await page.mouse.move(from.x, from.y);
        await page.mouse.down();
        await page.mouse.move(to.x, to.y, { steps: 5 });
        await page.mouse.up();
      }
    }
    if (profile.touch) {
      for (const at of flowersAt) {
        await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ ...at, id: 1, radiusX: 70, radiusY: 70 }] });
        await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
        await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ ...at, id: 1, radiusX: 6, radiusY: 6 }] });
        await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ ...at, id: 1, radiusX: 6, radiusY: 6 }, { x: at.x + 60, y: at.y + 30, id: 2, radiusX: 6, radiusY: 6 }] });
        await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      }
    }
    await page.waitForTimeout(400);
    await shoot(page, "07-barrage");
    await page.waitForTimeout(2500);
    const barraged = await game(page, (g) => Array.from({ length: g.meadow.flowerCount }, (_, k) => ({ x: g.meadow.flowerX[k]!, y: g.meadow.flowerY[k]!, health: g.meadow.flowerHealth[k]! })));
    check(7, barraged.length === 8, `after ${flowersAt.length * 4} mashed taps, ${flowersAt.length - 1} drags${profile.touch ? `, ${flowersAt.length} palms and ${flowersAt.length} two-finger touches` : ""} on the plants, all eight stand (${barraged.length})`);
    check(7, barraged.every((f, k) => f.x === planted[k]!.x && f.y === planted[k]!.y && f.health === 1), "each where it was sown, whole");

    // Moves the held meadow on a tick at a time, keeping track of every animal by its id; stops once `until` holds.
    const step = (ticks: number, until: string): Promise<number> =>
      page.evaluate(
        ([n, stop]) => {
          const g = (window as unknown as { littleForest: Game }).littleForest;
          const w = window as unknown as { track?: Track; her?: Point[] };
          const track = (w.track ??= { bees: {}, rabbits: {} });
          // Where she is at each tick, for the rabbits run from her or come to her: kept for the meadow grown headlessly below.
          const her = (w.her ??= []);
          for (let t = 0; t < n; t += 1) {
            her.push({ x: g.spirit.x, y: g.spirit.y });
            g.advance(1);
            for (const [kind, herd] of [["bees", g.bees], ["rabbits", g.rabbits]] as const) {
              const here = new Set<number>();
              for (let k = 0; k < herd.count; k += 1) {
                const id = herd.id[k]!;
                here.add(id);
                const at = { x: herd.x[k]!, y: herd.y[k]!, tick: g.meadow.ticks };
                // It came from where it was a tick before it was first held.
                const seen = (track[kind][id] ??= { first: { x: herd.lastX[k]!, y: herd.lastY[k]!, tick: at.tick }, last: { ...at, state: herd.state[k]! }, hungry: false, munched: false, gone: false });
                seen.last = { ...at, state: herd.state[k]! };
                seen.hungry ||= herd.state[k] === 2;
                seen.munched ||= kind === "rabbits" && g.rabbits.munching[k] === 1;
              }
              for (const [id, seen] of Object.entries(track[kind])) if (!here.has(Number(id))) seen.gone = true;
            }
            const gone = Object.values(track.rabbits).concat(Object.values(track.bees)).some((s) => s.gone && s.hungry);
            if (stop === "bee" && g.bees.count > 0) return t + 1;
            if (stop === "rabbit" && g.rabbits.count > 0) return t + 1;
            if (stop === "munching" && g.rabbits.munching.slice(0, g.rabbits.count).includes(1)) return t + 1;
            if (stop === "hungry" && g.rabbits.hungry + g.bees.hungry > 0) return t + 1;
            if (stop === "leaving" && Object.values(track.rabbits).concat(Object.values(track.bees)).some((s) => s.hungry && !s.gone && s.last.state === 3)) return t + 1;
            if (stop === "gone" && gone) return t + 1;
          }
          return n;
        },
        [ticks, until] as const,
      );
    const tracked = (): Promise<Track> => page.evaluate(() => (window as unknown as { track: Track }).track);
    const snapshot = async (name: string): Promise<void> => {
      await page.waitForTimeout(600);
      await shoot(page, name);
    };

    // 3. Grass and the flowers sown grow. Where she stood the grass is up already (ADR-0046 D4), so it is read over the
    // rest of the glade, the same cells before and after.
    const notGreened = await game(page, (g) => {
      const { min, max } = g.meadow.glade;
      const cells: number[] = [];
      for (let y = min; y < max; y += 1) for (let x = min; x < max; x += 1) if (g.meadow.grass[y * g.meadow.size + x]! < 0.5) cells.push(y * g.meadow.size + x);
      return cells;
    });
    const grassMean = (): Promise<number> => page.evaluate((cells) => cells.reduce((sum, cell) => sum + (window as unknown as { littleForest: Game }).littleForest.meadow.grass[cell]!, 0) / cells.length, notGreened);
    const grassBefore = await grassMean();
    await step(450, "");
    const grown = await game(page, (g) => ({ growth: Array.from(g.meadow.flowerGrowth.slice(0, 8)), blooms: Array.from({ length: 8 }, (_, k) => g.meadow.stage(k)) }));
    const grassAfter = await grassMean();
    await snapshot("03-grown");
    // Mostly dirt she has not greened, and no stream greens it any more (ADR-0043 D2).
    check(3, grassAfter > grassBefore + 0.03, `the grass on the ${notGreened.length} cells of the glade she has not greened grew in 45 s (mean ${grassBefore.toFixed(2)} to ${grassAfter.toFixed(2)})`);
    check(3, grown.growth.every((g) => g > 0.5), `every flower sown grew (${grown.growth.map((g) => g.toFixed(2)).join(", ")})`);
    check(3, grown.blooms.filter((s) => s === BLOOM).length >= 6, `${grown.blooms.filter((s) => s === BLOOM).length} of them are in bloom`);
    result.readings.growth = { grassBefore, grassAfter, ...grown };

    // 4. Bees come in from the forest's edge once enough flowers bloom.
    const toBee = await step(1200, "bee");
    await step(12, "");
    await snapshot("04-bee-arriving");
    const firstBee = Object.values((await tracked()).bees)[0];
    check(4, firstBee !== undefined, `a bee came, ${((450 + toBee) / 10).toFixed(1)} s in`);
    if (firstBee !== undefined) {
      check(4, atEdge(firstBee.first, BEE_OFF), `it flew in from the forest's edge (${firstBee.first.x.toFixed(2)}, ${firstBee.first.y.toFixed(2)})`);
    }

    // 5. With the glade greened (none comes till she has: ADR-0038 D4) and a water hole dug in it and rained on for them
    // to drink at, rabbits walk in from the forest's edge once the meadow is lush, and graze.
    const keptAt = await game(page, (g) => g.meadow.ticks);
    await game(page, keep);
    await step(1500, "rabbit");
    await step(15, "");
    await snapshot("05-rabbit-arriving");
    const firstRabbit = Object.values((await tracked()).rabbits)[0];
    check(5, firstRabbit !== undefined, "a rabbit came");
    if (firstRabbit !== undefined) {
      check(5, atEdge(firstRabbit.first, RABBIT_OFF), `it walked in from the forest's edge (${firstRabbit.first.x.toFixed(2)}, ${firstRabbit.first.y.toFixed(2)})`);
    }
    // Pictured at a mouthful: by the settled reading below it may be raining, and they shelter.
    await step(600, "munching");
    await game(page, (g) => g.freeze(true));
    await shoot(page, "05-grazing");
    await game(page, (g) => g.freeze(false));
    const settledAt = 3000;
    const now = await game(page, (g) => g.meadow.ticks);
    await step(Math.max(0, settledAt - now), "");
    const settled = await game(page, (g) => ({
      ticks: g.meadow.ticks,
      flowers: g.meadow.flowerCount,
      bees: g.bees.count,
      rabbits: g.rabbits.count,
      grass: Array.from(g.meadow.grass),
      grassHealth: Array.from(g.meadow.grassHealth),
      wobbling: g.health.wobbling,
      health: g.health.health,
    }));
    await game(page, (g) => g.freeze(true));
    const stable = await shoot(page, "05-settled");
    await game(page, (g) => g.freeze(false));
    // The same meadow grown headlessly: as big, the same still things standing on it, the same plants, her in the same
    // places, and kept at the same moment: with its bees and rabbits, without bees, without rabbits.
    const still = await game(page, (g) => g.meadow.still.map((thing) => ({ ...thing })));
    const stands = await page.evaluate(() => (window as unknown as { stands: Stand[] }).stands);
    const herAt = await page.evaluate(() => (window as unknown as { her: Point[] }).her);
    check(4, herAt.length === settled.ticks, `where she was is known at every tick (${herAt.length} of ${settled.ticks})`);
    const twin = (sizes: { bees?: number; rabbits?: number }, seed = 7) => {
      let ticked = 0;
      const forest = createForest(seed, { size: MEADOW_SIZE, her: () => herAt[ticked], ...sizes });
      forest.meadow.standStill(still);
      for (const f of planted) forest.meadow.plant(f.x, f.y);
      let next = 0;
      for (let t = 0; t < settled.ticks; t += 1) {
        for (; stands[next]?.tick === t; next += 1) stands[next]!.at === undefined ? forest.meadow.leave() : forest.meadow.stay(...stands[next]!.at!);
        if (t === keptAt) keep(forest);
        ticked = t;
        forest.tick();
      }
      return forest;
    };
    const [same, noRabbits] = [twin({}), twin({ rabbits: 0 })];
    check(4, settled.flowers === same.meadow.flowerCount && settled.rabbits === same.rabbits.count, `the game's meadow is the seeded one: ${settled.flowers} flowers and ${settled.rabbits} rabbits there, ${same.meadow.flowerCount} and ${same.rabbits.count} headlessly`);
    // What the bees add is a tenth or so, less than one forest differs from the next by chance, so it is added up over ten
    // of them; and only flowers count, for long grass and bushes come up without bees.
    const flowersIn = ({ meadow }: Pick<Game, "meadow">): number => meadow.flowerKind.slice(0, meadow.flowerCount).filter((kind) => kind === FLOWER).length;
    const overTen = (sizes: { bees?: number }): number => Array.from({ length: 10 }, (_, k) => flowersIn(twin(sizes, k + 1))).reduce((sum, n) => sum + n, 0);
    const [flowersWithBees, flowersWithoutBees] = [overTen({}), overTen({ bees: 0 })];
    check(4, flowersWithBees > flowersWithoutBees, `with bees the flowers spread faster: ${flowersWithBees} flowers over ten forests at ${settled.ticks / 10} s against ${flowersWithoutBees} with no bees`);
    const munched = Object.values((await tracked()).rabbits).filter((seen) => seen.munched).length;
    const glade = (of: ArrayLike<number>) => {
      const { min, max } = same.meadow.glade;
      let sum = 0;
      for (let y = min; y < max; y += 1) for (let x = min; x < max; x += 1) sum += of[y * MEADOW_SIZE + x]!;
      return sum / (max - min) ** 2;
    };
    check(5, settled.rabbits > 0 && munched > 0, `${settled.rabbits} rabbits, and ${munched} seen munching by then`);
    // Eating wears the grass's hidden health, and its height follows that slowly (ADR-0051 D7), so both are read.
    const [worn, unworn] = [glade(settled.grassHealth), glade(noRabbits.meadow.grassHealth)];
    check(5, worn < unworn - 0.02, `eating wears the grass's hidden health: the glade's ${worn.toFixed(2)} against ${unworn.toFixed(2)} with no rabbits`);
    check(5, glade(settled.grass) < glade(noRabbits.meadow.grass) - 0.02, `and the grass stands shorter for it: the glade's ${glade(settled.grass).toFixed(2)} against ${glade(noRabbits.meadow.grass).toFixed(2)} with no rabbits`);
    result.readings.settled = { ticks: settled.ticks, flowers: settled.flowers, flowersWithBees, flowersWithoutBees, bees: settled.bees, rabbits: settled.rabbits, munched, gladeHealth: worn, gladeHealthWithoutRabbits: unworn, glade: glade(settled.grass), gladeWithoutRabbits: glade(noRabbits.meadow.grass) };

    // 9. The sound: no bed, only what is in the forest, the animals in turns with a long quiet after each: moved on, a second
    // at a time, until it is the bees' turn.
    const loaded = await game(page, (g) => Promise.race([g.sound.ready.then(() => true), new Promise((done) => setTimeout(() => done(false), 5000))]));
    await game(page, async (g) => {
      for (let t = 0; t < 120 && g.sound.levels.bees.gain === 0; t += 1) {
        g.advance(10 /* ticks */);
        await new Promise((drawn) => requestAnimationFrame(() => requestAnimationFrame(drawn)));
      }
    });
    const heard = await game(page, (g) => ({ state: g.sound.state, levels: g.sound.levels }));
    check(9, heard.state === "running" && loaded === true, `the audio context runs and the sounds are loaded (${heard.state})`);
    check(9, heard.levels.rain.gain === 0, "no bed plays: nothing is heard but what is in the forest");
    check(9, heard.levels.bees.gain > 0, `the bees are heard: ${heard.levels.bees.gain.toFixed(2)}`);
    result.readings.sound = heard;

    // 6. The sun goes (as deep shade would; the glade she greened holds its own under a merely weak one, as
    // forest.test.ts's overgrazed run says): the rabbits are too many, one goes hungry and wanders off.
    await game(page, (g) => g.meadow.sun.fill(0));
    await step(4000, "hungry");
    await step(30, "");
    await snapshot("06-hungry");
    const wobbly = await game(page, (g) => ({ wobbling: g.health.wobbling, health: g.health.health, hungry: g.rabbits.hungry + g.bees.hungry }));
    check(6, wobbly.hungry > 0, `an animal shows its hunger (${wobbly.hungry})`);
    await step(3000, "leaving");
    await snapshot("06-leaving");
    await step(3000, "gone");
    const track = await tracked();
    const left = [...Object.entries(track.rabbits).map(([id, s]) => ["rabbit", id, s] as const), ...Object.entries(track.bees).map(([id, s]) => ["bee", id, s] as const)].filter(([, , s]) => s.gone);
    check(6, left.length > 0 && left.every(([, , s]) => s.hungry), `${left.length} left, each hungry first`);
    check(6, left.length > 0 && left.every(([kind, , s]) => atEdge(s.last, kind === "bee" ? BEE_OFF : RABBIT_OFF)), `each went out by the forest's edge (${left.map(([kind, id, s]) => `${kind} ${id} at ${s.last.x.toFixed(2)}, ${s.last.y.toFixed(2)}`).join("; ")})`);

    // 10. Stable beside wobbling: the settled meadow, and the same one with the sun gone, side by side.
    const wobbling = await game(page, (g) => ({ wobbling: g.health.wobbling, health: g.health.health }));
    await game(page, (g) => g.freeze(true));
    const unsteady = await shoot(page, "10-wobbling");
    await game(page, (g) => g.freeze(false));
    check(10, !settled.wobbling && settled.health >= 0.65, `the settled meadow reads stable (health ${settled.health.toFixed(2)})`);
    check(10, wobbly.wobbling || wobbling.wobbling, `with the sun gone it reads wobbling (health ${wobbly.health.toFixed(2)} hungry, ${wobbling.health.toFixed(2)} after)`);
    const side = await page.evaluate(
      async ([a, b]) => {
        const load = async (data: string) => createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
        const [left, right] = [await load(a), await load(b)];
        const canvas = new OffscreenCanvas(left.width + right.width + 16, left.height);
        const c = canvas.getContext("2d")!;
        c.fillStyle = "#fff";
        c.fillRect(0, 0, canvas.width, canvas.height);
        c.drawImage(left, 0, 0);
        c.drawImage(right, left.width + 16, 0);
        const blob = await canvas.convertToBlob({ type: "image/png" });
        return new Promise<string>((done) => {
          const reader = new FileReader();
          reader.onload = () => done((reader.result as string).split(",")[1]!);
          reader.readAsDataURL(blob);
        });
      },
      [stable.toString("base64"), unsteady.toString("base64")] as const,
    );
    if (record) {
      writeFileSync(path.join(out, `${profile.name}-10-stable-beside-wobbling.png`), Buffer.from(side, "base64"));
      result.shots.push(`${profile.name}-10-stable-beside-wobbling.png`);
    }
    result.readings.health = { stable: { health: settled.health, wobbling: settled.wobbling }, hungry: wobbly, after: wobbling };

    // 8 (the sound's half). Hidden, the audio context suspends; shown, it runs again.
    await setHidden(page, true);
    await page.waitForTimeout(500);
    check(8, (await game(page, (g) => g.sound.state)) === "suspended", "hidden, the sound is suspended");
    await setHidden(page, false);
    await page.waitForTimeout(800);
    check(8, (await game(page, (g) => g.sound.state)) === "running", "shown again, it runs");
    await page.close();
  };

  // ---- 2. The rain switched on, over the whole map, left on for ten minutes, then switched off and the land left to dry.
  const rained = async (): Promise<void> => {
    const { page, cdp } = await open("seed=7&ticks=60");
    const tap = tapper(page, cdp);
    const chosen = () => page.evaluate(() => document.querySelector<HTMLElement>("[data-weather]")?.dataset.weather);
    // The water in the cell a tap lands on.
    const water = (at: Point): Promise<number> => {
      const cell = aim(at.x, at.y, WIDTH, HEIGHT)!;
      return page.evaluate(([x, y]) => {
        const g = (window as unknown as { littleForest: Game }).littleForest;
        return g.meadow.water[Math.floor(y) * g.meadow.size + Math.floor(x)]!;
      }, [cell.x, cell.y] as const);
    };
    const harmed = () =>
      game(page, (g) => ({
        puddles: Array.from(g.meadow.puddle).filter((p) => p === 1).length,
        cracked: Array.from(g.meadow.cracked).filter((c) => c === 1).length,
        harms: Array.from({ length: g.meadow.flowerCount }, (_, k) => g.meadow.harm(k)),
        flowers: g.meadow.flowerCount,
      }));
    const minutes = (many: number): Promise<void> => page.evaluate(`window.littleForest.advance(${many * 60 * TICK_HZ})`) as Promise<void>;
    const NEAR = { x: 420, y: 360 };
    const FAR = { x: 1100, y: 650 };
    await tap(NEAR);
    await tap(FAR);
    await tap(NEAR, 2600);
    const wetBefore = [await water(NEAR), await water(FAR)];
    await tap(weatherButton!, 2600);
    const rainChosen = await chosen();
    await shoot(page, "02-rain");
    await minutes(1);
    const wetAfter = [await water(NEAR), await water(FAR)];
    check(2, rainChosen === "rain" && wetAfter.every((wet, k) => wet > wetBefore[k]! + 0.05), `she switched it to rain and it rained near her and far off: water ${wetBefore.map((w) => w.toFixed(2))} to ${wetAfter.map((w) => w.toFixed(2))}`);
    // Left on, it pools and puddles; switched to sun, the land dries.
    await minutes(9);
    await page.waitForTimeout(600);
    await shoot(page, "02-flood");
    const flood = await harmed();
    check(2, flood.puddles > 0, `too much rain: ${flood.puddles} puddle cells`);
    await tap(weatherButton!, 800);
    check(2, (await chosen()) === "clear", "the switch shows the sun again");
    await minutes(5);
    await page.waitForTimeout(600);
    await shoot(page, "02-after");
    const after = await harmed();
    check(2, after.puddles < flood.puddles / 4 && after.cracked === 0, `left alone in the sun it dries, and nothing cracks (${flood.puddles} puddle cells to ${after.puddles})`);
    result.readings.weather = { rainChosen, wetBefore, wetAfter, flood, after };
    await page.close();
  };
  // Those two at once, each on its own page; the live game and the crowds after them, alone, for they are timed.
  await Promise.all([lived(), rained()]);

  // ---- 8. The live game, hidden and shown, against its tick counter.
  {
    const { page } = await open("seed=7&perf");
    const ticks = () => page.evaluate(() => (window as unknown as { littleForestPerf: { counts(): { ticks: number } } }).littleForestPerf.counts().ticks);
    const t0 = await ticks();
    await page.waitForTimeout(2000);
    const t1 = await ticks();
    await setHidden(page, true);
    const t2 = await ticks();
    await page.waitForTimeout(3000);
    const t3 = await ticks();
    await setHidden(page, false);
    await page.waitForTimeout(200);
    const t4 = await ticks();
    await page.waitForTimeout(2000);
    const t5 = await ticks();
    await shoot(page, "08-shown-again");
    check(8, t1 - t0 >= 15, `the live meadow ticks (${t1 - t0} ticks in 2 s)`);
    check(8, t3 === t2, `hidden 3 s, it does not tick (${t2} then ${t3})`);
    check(8, t4 - t3 <= 4, `shown again, it makes nothing up (${t4 - t3} ticks in its first 0.2 s)`);
    check(8, t5 - t4 >= 15, `and goes on ticking (${t5 - t4} ticks in 2 s)`);
    result.readings.pause = { t0, t1, t2, t3, t4, t5 };
    await page.close();
  }

  // ---- 11. The research record's target and headroom crowds, measured through the game's own ?perf reading, on pages
  // that are not filmed: on a busy box filming one takes frames from it.
  const unfilmed = await browser.newContext(screenAs);
  for (const crowd of ["50:300", "100:600"]) {
    const { page } = await open(`seed=7&crowd=${crowd}&perf&fps=0`, unfilmed);
    await page.waitForFunction(() => "littleForestPerf" in window, null, { timeout: 60_000 });
    await page.evaluate(() => (window as unknown as { littleForestPerf: { reset(): void } }).littleForestPerf.reset());
    await page.waitForTimeout(6000);
    const reading = await page.evaluate(() => (window as unknown as { littleForestPerf: { reading(): FrameReading } }).littleForestPerf.reading());
    const counts = await page.evaluate(() => (window as unknown as { littleForestPerf: { counts(): { bees: number; rabbits: number; plants: number } } }).littleForestPerf.counts());
    await shoot(page, `11-crowd-${crowd.replace(":", "-")}`);
    const [animals, plants] = crowd.split(":").map(Number);
    check(11, counts.bees + counts.rabbits === animals && counts.plants === plants, `${crowd}: the crowd holds ${counts.bees + counts.rabbits} animals and ${counts.plants} plants`);
    const at = `${reading.fps.toFixed(1)} fps, p95 ${reading.p95.toFixed(1)} ms, work ${reading.workMean.toFixed(1)} ms, ${reading.ticksPerSecond.toFixed(1)} ticks/s, the box at load ${loadavg()[0]!.toFixed(1)}`;
    if (profile.touch) check(11, reading.p95 <= FRAME_BUDGET_MS && reading.fps >= 30, `${crowd} at ${profile.throttle}x: ${at} (budget p95 <= ${FRAME_BUDGET_MS} ms, >= 30 fps)`);
    else check(11, reading.fps >= 58, `${crowd} on the desktop: ${at} (60 fps wanted)`);
    check(11, Math.abs(reading.ticksPerSecond - 10) < 0.5, `${crowd}: the meadow ticks at its own 10 Hz (${reading.ticksPerSecond.toFixed(1)})`);
    result.readings[`crowd ${crowd}`] = { ...reading, ...counts };
    await page.close();
  }

  await unfilmed.close();
  await context.close();
  if (record) {
    const video = await filmed?.video()?.path();
    if (video !== undefined) {
      renameSync(video, path.join(out, `${profile.name}-session.webm`));
      result.shots.push(`${profile.name}-session.webm`);
    }
  }
  rmSync(videos, { recursive: true, force: true });
}

// A hidden page, as the browser reports one (a tab switched away from, a screen turned off). Headless Chrome never
// hides a tab itself, so the page's visibility is set as the browser would set it, and the event it would send is sent.
async function setHidden(page: Page, hidden: boolean): Promise<void> {
  await page.evaluate((hide) => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (hide ? "hidden" : "visible") });
    Object.defineProperty(document, "hidden", { configurable: true, get: () => hide });
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);
}

for (const profile of PROFILES.filter((p) => wanted.includes(p.name))) await session(profile, profile.name !== "tablet-6x");
await browser.close();
server.httpServer.close();
rmSync(dist, { recursive: true, force: true });
writeFileSync(path.join(out, "capture-results.json"), `${JSON.stringify(results, null, 2)}\n`);
for (const [name, result] of Object.entries(results)) for (const error of result.errors) console.log(`page error [${name}] ${error}`);
if (failures.length > 0) {
  console.log(`\n${failures.length} checks failed:\n${failures.join("\n")}`);
  process.exit(1);
}
