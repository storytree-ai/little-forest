// The fifth round's capture (arc_311f68cc4b70): builds the game and plays a new forest as a child would, from its opening on, by
// taps alone, at 1280x800 with a mouse (desktop) and at her tablet's size (1.5 device pixel ratio, touch), and tells how soon the
// flowers, the second rabbit, the babies and the first fox come. Nothing is set through the game's state: the clock alone is
// held, so a play runs faster than life and the same every time.
//
// Two children play. The settler keeps near where she began: a tap within five cells of it every 10 to 22 seconds, and the rain on
// for about a minute, first some 20 seconds in and then every four minutes or so. The wanderer taps anywhere on the screen
// every 4 to 10 seconds, and one time in sixteen the weather's switch.
//
// With --leave, the settler stops once foxes have hunted without a scene, or her time is up: the sun is left on and nobody taps
// for twenty minutes, till births stop, rabbits thin, foxes go and the land turns to desert; then she comes back, stands and makes it rain.
//
//   node packages/tablet/capture-round-five.ts [out dir] [chrome path] [--plays settler:7:desktop,wanderer:2:tablet] [--minutes 30] [--leave]
//
// Writes <child>-<seed>-<profile>-*.jpg and .json (its times and its minute-by-minute tally), prints both, and exits non-zero
// if the page throws, shows text, or never has its opening. The pace is told, not checked: the capture's README judges it.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { chromium } from "playwright";
import { build, preview } from "vite";

import { CARRYING, DASHING, HOLDING, POUNCING, STALKING, WATCHING } from "@little-forest/animals/foxes";
import { BUTTERFLY } from "@little-forest/animals/bees";
import { createTray } from "@little-forest/hands/tray";
import { TICK_HZ } from "@little-forest/meadow/clock";
import { FLOWER } from "@little-forest/meadow/meadow";

const [WIDTH, HEIGHT] = [1280, 800];
const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { plays: { type: "string", default: "settler:7:desktop,settler:2:tablet,wanderer:7:tablet,wanderer:2:desktop" }, minutes: { type: "string", default: "30" }, leave: { type: "boolean", default: false } },
});
const out = positionals[0] ?? ".";
const chrome = positionals[1] ?? "/usr/bin/google-chrome";
const minutes = Number(values.minutes);
mkdirSync(out, { recursive: true });

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-round-five-"));
await build({ root, logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const url = server.resolvedUrls?.local[0];
if (url === undefined) throw new Error("the preview server has no address");
const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-gl=angle", "--use-angle=gl-egl"] });

const failures: string[] = [];
const check = (ok: boolean, said: string): void => {
  console.log(`${ok ? "ok  " : "FAIL"} ${said}`);
  if (!ok) failures.push(said);
};
const [button] = createTray().layout(WIDTH, HEIGHT);
const SWITCH = { x: button!.x + button!.width / 2, y: button!.y + button!.height / 2 };

// A seeded chance (mulberry32), so a play is the same every time.
function chance(seed: number): (from: number, to: number) => number {
  let a = seed;
  return (from, to) => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return from + (((t ^ (t >>> 14)) >>> 0) / 2 ** 32) * (to - from);
  };
}

interface Seen {
  seconds: number;
  locked: boolean;
  phase: string | null;
  weather: string;
  rabbits: number;
  small: number;
  born: number;
  caught: number;
  burrows: number;
  foxes: number;
  carrying: boolean;
  hunts: number;
  // How each hunt so far has gone, and what each family is doing now.
  tale: string[];
  flowers: number;
  bees: number;
  butterflies: number;
  frogs: number;
  fish: number;
  herons: number;
  green: number;
  sand: number;
  health: number;
  collapsed: boolean;
  x: number;
  y: number;
  at: Record<string, { x: number; y: number }>;
}

async function plays(child: string, seed: number, tablet: boolean): Promise<void> {
  const name = `${child}-${seed}-${tablet ? "tablet" : "desktop"}`;
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: tablet ? 1.5 : 1, hasTouch: tablet, isMobile: tablet });
  page.on("pageerror", (error) => check(false, `${name}: the page threw: ${error.message}`));
  await page.goto(`${url}?seed=${seed}&ticks=0&opening&fps=0`);
  await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
  const game = <T>(body: string): Promise<T> => page.evaluate(`(() => { const g = window.littleForest; ${body} })()`) as Promise<T>;
  const rand = chance(seed * 31 + (child === "settler" ? 1 : 2));

  // What is there now, counting each rabbit born and each one taken once.
  const look = (): Promise<Seen> =>
    game<Seen>(`const m = g.meadow, r = g.rabbits, b = g.bees, k = (window.__kept ??= { born: new Set(), caught: new Set(), hunts: 0, hunting: {}, tale: [] });
      const at = {}; let small = 0, butterflies = 0, flowers = 0, green = 0, all = 0, sand = 0;
      for (let i = 0; i < r.count; i += 1) {
        if (r.grown[i] < 1) { small += 1; k.born.add(r.id[i]); if (r.under[i] === 0) at.baby = { x: r.x[i], y: r.y[i] }; }
        else at.rabbit = { x: r.x[i], y: r.y[i] };
        if (r.state[i] === 12) k.caught.add(r.id[i]);
      }
      for (let i = 0; i < b.count; i += 1) if (b.kind[i] === ${BUTTERFLY}) butterflies += 1;
      for (let i = 0; i < m.flowerCount; i += 1) if (m.flowerKind[i] === ${FLOWER}) { flowers += 1; at.flower = { x: m.flowerX[i], y: m.flowerY[i] }; }
      const { minX, minY, maxX, maxY } = m.live;
      for (let y = minY; y < maxY; y += 1) for (let x = minX; x < maxX; x += 1) { if (m.river?.within(x + 0.5, y + 0.5)) continue; const c = y * m.size + x; all += 1; sand += m.desert[c]; if (m.ground[c] >= 0.8) green += 1; }
      // A hunt goes from the stalk to the catch, or to the fox giving up.
      for (const f of g.foxes.foxes) {
        const on = [${STALKING}, ${WATCHING}, ${DASHING}, ${POUNCING}, ${HOLDING}, ${CARRYING}].includes(f.state);
        if (on && !k.hunting[f.id]) k.hunts += 1;
        if (on) k.hunting[f.id] = f.state === ${HOLDING} || f.state === ${CARRYING} ? "caught" : k.hunting[f.id] ?? (f.state === ${STALKING} ? "stalked" : "ran");
        if (on && k.hunting[f.id] === "stalked" && (f.state === ${DASHING} || f.state === ${POUNCING})) k.hunting[f.id] = "ran";
        if (!on && k.hunting[f.id]) { k.tale.push(Math.round(m.ticks / ${TICK_HZ}) + " s " + k.hunting[f.id]); k.hunting[f.id] = undefined; }
      }
      const fox = g.foxes.foxes[0]; if (fox) at.fox = { x: fox.x, y: fox.y };
      return { seconds: m.ticks / ${TICK_HZ}, locked: g.events.locked, phase: g.foxes.scene?.phase ?? null, weather: m.weather, rabbits: r.count, small, born: k.born.size, caught: k.caught.size, burrows: m.burrows.length,
        foxes: g.foxes.foxes.length, carrying: g.foxes.foxes.some((f) => f.state === ${CARRYING}), hunts: k.hunts, tale: k.tale, flowers, bees: b.count - butterflies, butterflies, frogs: g.frogs.frogs.length, fish: g.fish.fish.length,
        herons: g.herons.heron === undefined ? 0 : 1, green: green / all, sand: sand / all, health: g.health.health, collapsed: g.health.collapsed, x: g.spirit.x, y: g.spirit.y, at };`);
  const shoot = async (called: string, near?: { x: number; y: number }): Promise<void> => {
    // An event's bars slide in real time.
    await page.waitForTimeout(700);
    await page.screenshot({ path: path.join(out, `${name}-${called}.jpg`), type: "jpeg", quality: 85 });
    if (near === undefined) return;
    const { x, y } = await game<{ x: number; y: number }>(`return g.onScreen(${near.x}, ${near.y});`);
    if (x < 0 || y < 0 || x > WIDTH || y > HEIGHT) return;
    const clip = { x: Math.max(0, Math.min(WIDTH - 420, x - 210)), y: Math.max(0, Math.min(HEIGHT - 280, y - 160)), width: 420, height: 280 };
    await page.screenshot({ path: path.join(out, `${name}-${called}-close.jpg`), type: "jpeg", quality: 90, clip });
  };
  const tap = async ({ x, y }: { x: number; y: number }): Promise<void> => {
    if (tablet) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
    // Her taps are told apart in real time.
    await page.waitForTimeout(60);
  };
  // As she plays it, ten frames a second.
  const run = (seconds: number): Promise<void> => game<void>(`g.run(${seconds}, 10);`);

  await run(0.5);
  const first = await look();
  check(first.locked && first.sand > 0.99, `${name}: a new forest opens on its scene, all desert`);
  await shoot("00-opens");
  let now = first;
  while (now.locked && now.seconds < 60) {
    await run(0.5);
    now = await look();
  }
  check(!now.locked, `${name}: and is hers at ${now.seconds.toFixed(0)} s`);
  await shoot("01-hers");
  await page.waitForTimeout(700);
  const began = now.seconds;
  const home = { x: now.x, y: now.y };

  // When each thing first came, in seconds from when play is hers.
  const times: Record<string, number> = {};
  const tally: string[] = [];
  let shots = 2;
  const came: [string, (seen: Seen) => boolean, string?][] = [
    ["first flower", (s) => s.flowers > 0, "flower"],
    ["first rabbit", (s) => s.rabbits > 0, "rabbit"],
    ["second rabbit", (s) => s.rabbits > 1, "rabbit"],
    ["first bee", (s) => s.bees > 0],
    ["first butterfly", (s) => s.butterflies > 0],
    ["first burrow", (s) => s.burrows > 0],
    ["first babies", (s) => s.at.baby !== undefined, "baby"],
    ["six rabbits", (s) => s.rabbits >= 6],
    ["first frog", (s) => s.frogs > 0],
    ["first fish", (s) => s.fish > 0],
    ["first heron", (s) => s.herons > 0],
    ["foxes den", (s) => s.foxes > 0],
    ["first fox's scene", (s) => s.phase !== null],
    ["a later catch, no scene", (s) => s.carrying && s.phase === null && !s.locked, "fox"],
    ["foxes gone", (s) => times["foxes den"] !== undefined && s.foxes === 0],
    ["collapsed", (s) => s.collapsed],
  ];
  let minute = -1;
  let phase: string | null = null;
  const note = async (): Promise<void> => {
    now = await look();
    const at = now.seconds - began;
    for (const [what, is, near] of came) {
      if (times[what] !== undefined || !is(now)) continue;
      times[what] = Math.round(at);
      console.log(`     ${name}: ${what} at ${Math.round(at)} s`);
      await shoot(`${String((shots += 1)).padStart(2, "0")}-${what.replaceAll(/[^a-z]+/g, "-")}`, near === undefined ? undefined : now.at[near]);
    }
    if (now.phase !== phase) {
      phase = now.phase;
      if (phase !== null && phase !== "warning") {
        await run(0.8);
        await shoot(`${String((shots += 1)).padStart(2, "0")}-scene-${phase}`);
      }
    }
    if (Math.floor(at / 60) > minute) {
      minute = Math.floor(at / 60);
      tally.push(`${String(minute).padStart(3)} min  ${now.weather.padEnd(5)}  rabbits ${now.rabbits} (${now.small} small, ${now.born} born, ${now.caught} caught)  foxes ${now.foxes} (${now.hunts} hunts)  flowers ${now.flowers}  bees ${now.bees}  butterflies ${now.butterflies}  frogs ${now.frogs}  fish ${now.fish}  green ${(now.green * 100).toFixed(0)}%  sand ${(now.sand * 100).toFixed(0)}%  health ${now.health.toFixed(2)}`);
      if (minute > 0 && minute % 10 === 0) await shoot(`${String((shots += 1)).padStart(2, "0")}-at-${minute}-minutes`);
    }
  };
  const wait = async (seconds: number): Promise<void> => {
    for (let ran = 0; ran < seconds; ran += 1) {
      await run(1);
      await note();
    }
  };

  let flip = 20;
  while (now.seconds - began < minutes * 60 && !now.collapsed) {
    if (values.leave && times["a later catch, no scene"] !== undefined) break;
    const at = now.seconds - began;
    if (child === "settler") {
      if (at >= flip) {
        flip = at + (now.weather === "rain" ? rand(180, 260) : rand(50, 75));
        await tap(SWITCH);
      } else {
        // Where she sees the place she means, clear of the switch and the strip her wrists rest on.
        const to = await game<{ x: number; y: number }>(`return g.onScreen(${home.x + rand(-5, 5)}, ${home.y + rand(-5, 5)});`);
        await tap({ x: Math.min(1240, Math.max(150, to.x)), y: Math.min(700, Math.max(130, to.y)) });
      }
      await wait(rand(10, 22));
    } else {
      if (rand(0, 16) < 1) await tap(SWITCH);
      else await tap({ x: rand(150, 1240), y: rand(130, 700) });
      await wait(rand(4, 10));
    }
  }
  await shoot(`${String((shots += 1)).padStart(2, "0")}-end-of-play`);

  if (values.leave && !now.collapsed) {
    const left = now;
    tally.push(`  left alone in the sun at ${((left.seconds - began) / 60).toFixed(1)} min`);
    if (now.weather === "rain") await tap(SWITCH);
    for (let gone = 1; gone <= 20 && !now.collapsed; gone += 1) {
      await wait(60);
      if ([4, 8, 12, 16, 20].includes(gone)) await shoot(`${String((shots += 1)).padStart(2, "0")}-left-${gone}-minutes`);
    }
    tally.push(`  she comes back at ${((now.seconds - began) / 60).toFixed(1)} min, ${now.born - left.born} born since she left`);
    if (!now.collapsed) {
      await tap({ x: 640, y: 430 });
      await wait(12);
      await tap(SWITCH);
      await wait(90);
      await tap(SWITCH);
      await wait(60);
      await shoot(`${String((shots += 1)).padStart(2, "0")}-back-and-green`);
    }
  }
  check(((await page.evaluate(() => document.body.innerText)) as string).trim() === "", `${name}: no text`);
  writeFileSync(path.join(out, `${name}.json`), `${JSON.stringify({ child, seed, tablet, times, hunts: now.tale, tally }, null, 2)}\n`);
  console.log(`\n${name}, in seconds from when play is hers: ${JSON.stringify(times)}\nits foxes' hunts, by the forest's clock: ${now.tale.join(", ") || "none"}\n${tally.join("\n")}\n`);
  await page.close();
}

await Promise.all(
  values.plays.split(",").map((play) => {
    const [child, seed, profile] = play.split(":");
    return plays(child!, Number(seed), profile === "tablet");
  }),
);
await browser.close();
await server.close();
rmSync(dist, { recursive: true, force: true });
if (failures.length > 0) {
  console.log(`\n${failures.length} check(s) failed`);
  process.exit(1);
}
