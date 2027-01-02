// The eighth round's capture (arc_1835cbd04480): builds the game and plays new forests as a child would, from the opening on, by
// taps alone, at 1280x800 with a mouse (desktop) and at her tablet's size (1.5 device pixel ratio, touch). Nothing is set through
// the game's state: the clock alone is held, so a play runs faster than life and the same land and weather every time, and it is drawn
// only for its pictures. All but the roamer keep the sun or the rain on by the switch, at the times in weather-turns.ts. It asks three things
// of ADR-0046:
//
// - Does standing still teach greening? The stander taps a new place every 12 to 25 seconds, with no rain for four minutes. For each
//   stop it tells how soon the green began, how much came, and how much was left half a minute after she went.
// - Is the river found? The roamer taps anywhere every 4 to 10 seconds, now and then the switch. For it, as for all, the capture
//   tells when the river's water was first on screen, when she first stood by it, and for how much of the play it was in sight.
// - Is rain left on for long fun or only ruinous? The leaver plays eight minutes near home, rain a minute in every four or five, then leaves
//   the rain on for twenty and goes on tapping, then has ten of sun and showers. The switcher plays the same with no long rain, to set
//   it against. The soaker switches to rain at twenty seconds and leaves it so for twenty minutes.
//
//   node packages/tablet/capture-round-eight.ts [out dir] [chrome path] [--plays stander:7:desktop,leaver:2:tablet]
//
// Writes <child>-<seed>-<profile>-*.jpg and .txt (its times and minute-by-minute tally), and exits non-zero if the page throws,
// shows text or never has its opening, if the weather is ever not what the play keeps on, or if a plant that is no tree stands in open
// water a minute and a half. The rest is told, not checked: the capture's README judges it.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { build, preview } from "vite";

import { createTray } from "@little-forest/hands/tray";
import { openChrome } from "@little-forest/look-and-sound/capture-chrome";
import { TICK_HZ } from "@little-forest/meadow/clock";
import { FLOWER, GREEN_GROUND, LONG_GRASS, SHRUB, TREE } from "@little-forest/meadow/meadow";

import { mayRunBlind } from "./blind.ts";
import { keep } from "./weather-switch.ts";
import { RAIN_FROM, RAIN_TO, weatherTurns } from "./weather-turns.ts";

const [WIDTH, HEIGHT] = [1280, 800];
// How long each child plays, in minutes.
const MINUTES: Record<string, number> = { stander: 8, roamer: 12, leaver: 38, switcher: 38, soaker: 20 };
const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { plays: { type: "string", default: "stander:7:desktop,stander:2:tablet,roamer:7:tablet,roamer:2:desktop,leaver:7:desktop,leaver:2:tablet,switcher:7:desktop,switcher:2:tablet,soaker:7:tablet,soaker:2:desktop" } },
});
const out = positionals[0] ?? ".";
const chrome = positionals[1] ?? "/usr/bin/google-chrome";
mkdirSync(out, { recursive: true });

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-round-eight-"));
await build({ root, logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const url = server.resolvedUrls?.local[0];
if (url === undefined) throw new Error("the preview server has no address");
const browser = await openChrome(chrome);

const failures: string[] = [];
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
  weather: string;
  x: number;
  y: number;
  travelling: boolean;
  greening: number | null;
  flowers: number;
  grass: number;
  shrubs: number;
  trees: number;
  // Plants that are no tree standing in open water, and the longest any has, in seconds.
  inWater: number;
  longest: number;
  // How many such plants have gone while they stood in it, since play began.
  drowned: number;
  rabbits: number;
  // And how many of them are out of their burrows.
  out: number;
  bees: number;
  frogs: number;
  fish: number;
  // Shares of the living land out of the river's channel.
  green: number;
  sand: number;
  under: number;
  worn: number;
  level: number;
  // Whether any of the river's water shows on screen, and how far she is from its edge.
  riverSeen: boolean;
  bank: number;
  health: number;
}

async function plays(child: string, seed: number, tablet: boolean): Promise<void> {
  const name = `${child}-${seed}-${tablet ? "tablet" : "desktop"}`;
  const said: string[] = [];
  const say = (line: string): void => {
    said.push(line);
    console.log(`${name}: ${line}`);
  };
  const check = (ok: boolean, what: string): void => {
    say(`${ok ? "ok  " : "FAIL"} ${what}`);
    if (!ok) failures.push(`${name}: ${what}`);
  };
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: tablet ? 1.5 : 1, hasTouch: tablet, isMobile: tablet });
  page.on("pageerror", (error) => check(false, `the page threw: ${error.message}`));
  await mayRunBlind(page);
  await page.goto(`${url}?seed=${seed}&ticks=0&opening&fps=0`);
  await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
  const game = <T>(body: string): Promise<T> => page.evaluate(`(() => { const g = window.littleForest; ${body} })()`) as Promise<T>;
  const rand = chance(seed * 31 + 5);

  const look = (): Promise<Seen> =>
    game<Seen>(`const m = g.meadow, r = m.river, since = (window.__wet ??= new Map()), t = m.ticks / ${TICK_HZ};
      const kinds = [0, 0, 0, 0], wet = new Set(), stands = new Set(); let longest = 0;
      const { minX, minY, maxX, maxY } = m.live;
      for (let i = 0; i < m.flowerCount; i += 1) {
        const x = m.flowerX[i], y = m.flowerY[i], k = m.flowerKind[i];
        stands.add(k + ":" + x + ":" + y);
        if (x < minX || y < minY || x >= maxX || y >= maxY) continue;
        kinds[k] += 1;
        if (k === ${TREE} || m.open[Math.floor(y) * m.size + Math.floor(x)] !== 1) continue;
        const key = k + ":" + x + ":" + y; wet.add(key);
        if (!since.has(key)) since.set(key, t);
        longest = Math.max(longest, t - since.get(key));
      }
      for (const key of since.keys()) if (!wet.has(key)) { since.delete(key); if (!stands.has(key)) window.__drowned = (window.__drowned ?? 0) + 1; }
      let out = 0; for (let i = 0; i < g.rabbits.count; i += 1) if (g.rabbits.under[i] === 0) out += 1;
      let all = 0, green = 0, sand = 0, under = 0, worn = 0, riverSeen = false;
      for (let y = minY; y < maxY; y += 1) for (let x = minX; x < maxX; x += 1) {
        const c = y * m.size + x;
        if (r.within(x + 0.5, y + 0.5)) {
          if (!riverSeen && m.open[c] === 1) { const p = g.onScreen(x + 0.5, y + 0.5); riverSeen = p.x > 0 && p.y > 0 && p.x < ${WIDTH} && p.y < ${HEIGHT}; }
          continue;
        }
        all += 1; sand += m.desert[c]; if (m.ground[c] >= ${GREEN_GROUND}) green += 1; if (m.open[c] === 1) under += 1; if (m.height[c] < m.natural[c] - 0.05) worn += 1;
      }
      const near = r.near(g.spirit.x, g.spirit.y);
      return { seconds: t, locked: g.events.locked, weather: m.weather, x: g.spirit.x, y: g.spirit.y, travelling: g.spirit.travelling, greening: g.play.greening ?? null,
        flowers: kinds[${FLOWER}], grass: kinds[${LONG_GRASS}], shrubs: kinds[${SHRUB}], trees: kinds[${TREE}], inWater: wet.size, longest, drowned: window.__drowned ?? 0, rabbits: g.rabbits.count, out, bees: g.bees.count, frogs: g.frogs.frogs.length, fish: g.fish.fish.length,
        green: green / all, sand: sand / all, under: under / all, worn: worn / all, level: m.riverLevel, riverSeen, bank: near.away - near.half, health: g.health.health };`);
  let shots = 0;
  const shoot = async (called: string): Promise<void> => {
    await game("window.blind = false;");
    // An event's bars slide in real time; and the page's own frames draw the forest meanwhile.
    await page.waitForTimeout(600);
    await page.screenshot({ path: path.join(out, `${name}-${String((shots += 1)).padStart(2, "0")}-${called}.jpg`), type: "jpeg", quality: 85 });
    await game("window.blind = true;");
  };
  const tap = async ({ x, y }: { x: number; y: number }): Promise<void> => {
    if (tablet) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
    // Her taps are told apart in real time.
    await page.waitForTimeout(60);
  };
  const run = (seconds: number): Promise<void> => game<void>(`g.run(${seconds}, 10);`);
  const greenBy = (x: number, y: number): Promise<number> =>
    game<number>(`const m = g.meadow; let n = 0; for (let dy = -6; dy <= 6; dy += 1) for (let dx = -6; dx <= 6; dx += 1) if (Math.hypot(dx, dy) <= 6 && m.ground[(Math.floor(${y}) + dy) * m.size + Math.floor(${x}) + dx] >= ${GREEN_GROUND}) n += 1; return n;`);

  await game("window.blind = true;");
  await run(0.5);
  let now = await look();
  check(now.locked && now.sand > 0.99, "a new forest opens on its scene, all desert");
  while (now.locked && now.seconds < 60) {
    await run(0.5);
    now = await look();
  }
  check(!now.locked, `and is hers at ${now.seconds.toFixed(0)} s`);
  await shoot("hers");
  await page.waitForTimeout(700);
  const began = now.seconds;
  const home = { x: now.x, y: now.y };
  const at = (): number => now.seconds - began;

  let [seen, looks, firstSeen, firstBy, minute, longest] = [0, 0, now.riverSeen ? 0 : -1, -1, -1, 0];
  const tally: string[] = [];
  const turns = weatherTurns(child, MINUTES[child]!, rand);
  const turned: string[] = [];
  let [sheltering, caughtOut] = [0, 0];
  let [keeping, strayed, latest]: [string | undefined, number, number] = [undefined, 0, 0];
  const clock = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
  // Turns her switch to what the play keeps on now, once its time has come. In an event no tap of hers is kept, so it waits for its end.
  const turn = async (): Promise<void> => {
    while (turns.length > 0 && at() >= turns[0]!.at && !now.locked) {
      const { at: due, keep: weather } = turns.shift()!;
      await keep(page, weather, () => tap(SWITCH));
      keeping = weather;
      latest = Math.max(latest, at() - due);
      turned.push(`${weather === "rain" ? "rain" : "sun"} ${clock(at())}`);
    }
  };
  // Each second of play, looked at.
  const second = async (): Promise<void> => {
    await run(1);
    now = await look();
    if (keeping !== undefined && now.weather !== keeping) strayed += 1;
    // The long rain's first two minutes are theirs to get home in.
    if (child === "leaver" && at() >= (RAIN_FROM + 2) * 60 && at() < RAIN_TO * 60) {
      sheltering += 1;
      if (now.out > 0) caughtOut += 1;
    }
    looks += 1;
    longest = Math.max(longest, now.longest);
    if (now.riverSeen) seen += 1;
    if (now.riverSeen && firstSeen < 0) {
      firstSeen = at();
      await shoot("river-first-seen");
    }
    if (now.bank < 2.5 && firstBy < 0) {
      firstBy = at();
      await shoot("first-by-the-river");
    }
    await turn();
    if (Math.floor(at() / 60) <= minute) return;
    minute = Math.floor(at() / 60);
    const percent = (share: number): string => `${(share * 100).toFixed(0)}%`;
    tally.push(`${String(minute).padStart(3)} min  ${now.weather.padEnd(5)}  river ${now.level.toFixed(2)}  under water ${percent(now.under)}  worn ${percent(now.worn)}  green ${percent(now.green)}  sand ${percent(now.sand)}  flowers ${now.flowers}  long grass ${now.grass}  shrubs ${now.shrubs}  trees ${now.trees}  in water ${now.inWater}  cleared by water ${now.drowned}  rabbits ${now.rabbits} (${now.out} out)  bees ${now.bees}  frogs ${now.frogs}  fish ${now.fish}  health ${now.health.toFixed(2)}`);
    if (minute > 0 && (child === "leaver" || child === "switcher" || child === "soaker") && [1, 3, 5, 8, 9, 11, 13, 18, 20, 23, 28, 30, 33].includes(minute)) await shoot(`at-${minute}-minutes`);
  };
  const wait = async (seconds: number): Promise<void> => {
    for (let ran = 0; ran < seconds; ran += 1) await second();
  };

  const stops: string[] = [];
  let left: { x: number; y: number; when: number; grew: number; before: number; told: string } | undefined;
  await turn();
  while (at() < MINUTES[child]! * 60 - 1) {
    if (child === "stander") {
      const to = { x: rand(250, 1100), y: rand(200, 650) };
      await tap(to);
      // Till she is there, then how soon the ground greens under her.
      await second();
      for (let k = 0; k < 20 && now.travelling; k += 1) await second();
      const [x, y, arrived] = [now.x, now.y, at()];
      const [before, sand] = [await greenBy(x, y), await game<number>(`return g.meadow.desert[Math.floor(${y}) * g.meadow.size + Math.floor(${x})];`)];
      let green = -1;
      const stay = Math.round(rand(12, 25));
      for (let k = 0; k < stay; k += 1) {
        await second();
        if (green < 0 && (await greenBy(x, y)) > before) green = at() - arrived;
        if (stops.length < 2 && (k === 1 || k === 4 || k === stay - 1)) await shoot(`stop-${stops.length + 1}-after-${k + 1}-s`);
      }
      const grew = await greenBy(x, y);
      if (left !== undefined) stops.push(`${left.told}; ${Math.round(at() - left.when)} s after she left, ${await greenBy(left.x, left.y)}`);
      if (stops.length === 1) await shoot("behind-her");
      left = { x, y, when: at(), grew, before, told: `stop at ${Math.round(arrived)} s on ${sand > 0.5 ? "desert" : "earth or green"}, ${now.weather}: ${before} green cells, first more ${green < 0 ? "never" : `by ${green.toFixed(0)} s`}, ${grew} after ${stay} s` };
    } else if (child === "roamer") {
      if (rand(0, 16) < 1) await tap(SWITCH);
      else await tap({ x: rand(150, 1240), y: rand(130, 700) });
      await wait(rand(4, 10));
    } else {
      const to = await game<{ x: number; y: number }>(`return g.onScreen(${home.x + rand(-5, 5)}, ${home.y + rand(-5, 5)});`);
      await tap({ x: Math.min(1240, Math.max(150, to.x)), y: Math.min(700, Math.max(130, to.y)) });
      await wait(rand(10, 22));
    }
  }
  await shoot("end");
  if (child === "stander") for (const stop of stops) say(stop);
  say(`the river: on screen ${firstSeen < 0 ? "never" : `first at ${firstSeen.toFixed(0)} s`}, for ${((seen / looks) * 100).toFixed(0)}% of the play; she stood by it ${firstBy < 0 ? "never" : `first at ${firstBy.toFixed(0)} s`}`);
  if (turned.length > 0) {
    say(`her switch kept ${turned.join(", ")}; ${latest.toFixed(0)} s after its time at the most, waiting for an event to end`);
    check(strayed === 0 && turns.length === 0, `the weather was what the play kept on (${strayed} s it was not, ${turns.length} turns never made)`);
  }
  if (child === "leaver") say(`in the long rain, from its third minute on, every rabbit was under for ${sheltering - caughtOut} of ${sheltering} s`);
  check(longest < 90, `no plant but a tree stood long in open water (${longest.toFixed(0)} s at the most)`);
  check(((await page.evaluate(() => document.body.innerText)) as string).trim() === "", "no text");
  writeFileSync(path.join(out, `${name}.txt`), `${said.join("\n")}\n\n${tally.join("\n")}\n`);
  console.log(`${tally.join("\n")}\n`);
  await page.close();
}

await Promise.all(
  values.plays.split(",").map((play) => {
    const [child, seed, profile] = play.split(":");
    if (MINUTES[child!] === undefined) throw new Error(`no child plays as ${child}`);
    return plays(child!, Number(seed), profile === "tablet");
  }),
);
await browser.close();
await server.close();
rmSync(dist, { recursive: true, force: true });
if (failures.length > 0) {
  console.log(`\n${failures.length} check(s) failed:\n${failures.join("\n")}`);
  process.exit(1);
}
console.log("\nevery check passed");
