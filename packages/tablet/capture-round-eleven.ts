// The eleventh round's capture (arc_5395b944a989, ADR-0052): builds the game and plays new forests from the opening on, at 1280x800 with a
// mouse (desktop) and at her tablet's size (1.5 device pixel ratio, touch), the clock alone held, so a play runs faster than life; nothing is
// set through the game's state. It writes down when each step of each kind's fondness for her began, and when what tells it was first in
// sight. The land and its weather are the same every time, but what she gets up to is by chance. Four ways to play:
//
//   watcher: no hand on it at all, for 65 minutes.
//   explorer: a tap every 3 to 7 seconds, which keeps her walking, for 30 minutes, then left alone for 35.
//   tapper: a tap every 5 to 20 seconds, for 50 minutes.
//   river: a child who likes the water: every five minutes her taps bring her back to the river's bank, and her switch holds a short rain; between, left alone.
//
//   node packages/tablet/capture-round-eleven.ts [out dir] [chrome path] [--plays watcher:7:desktop,explorer:3:tablet]
//
// Writes <play>-<seed>-<profile>-*.jpg as things are first seen, a strip of six pictures a second apart of those that move, and .txt: its
// minutes and what happened when. It exits non-zero if the page throws, shows text, or draws anything over the forest but the switch and an
// event's bars; if any fondness falls, or grows while an explorer's taps go on; or if a fox hunts close to her outside its first scene. The
// rest is told, not checked: the capture's README judges it.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { build, preview } from "vite";

import { CIRCLING, FOND_STEPS, FORAGING, SETTLED } from "@little-forest/animals/bees";
import { FISH_FOND_STEPS } from "@little-forest/animals/fish";
import { DASHING, FOX_FOND_STEPS, HOLDING, POUNCING, SAFE_WITHIN, SHOOED, VISITING, WATCHING as STARES } from "@little-forest/animals/foxes";
import { BESIDE, FROG_FOND_STEPS } from "@little-forest/animals/frogs";
import { COMING as FLIES_IN, GOING, HERON_FOND_STEPS } from "@little-forest/animals/herons";
import { COMING, CURLS, DRINKING, GATHERED, HUNGRY, SNIFFS, STANDS_UP, STARTLED, THIRSTY, TRUST_STEPS, WATCHING } from "@little-forest/animals/rabbits";
import { createTray } from "@little-forest/hands/tray";
import { openChrome } from "@little-forest/look-and-sound/capture-chrome";
import { TICK_HZ } from "@little-forest/meadow/clock";
import { timeOfDay } from "@little-forest/meadow/day";

const [WIDTH, HEIGHT] = [1280, 800];
// How many minutes each lasts, how far apart its taps are, in seconds, and the minute they stop.
const PLAYS: Record<string, { minutes: number; apart?: [number, number]; till?: number }> = {
  watcher: { minutes: 65 },
  explorer: { minutes: 65, apart: [3, 7], till: 30 },
  tapper: { minutes: 50, apart: [5, 20] },
  river: { minutes: 65 },
};
// The river's child: from when, how often she goes back to it, how long her taps go on for it at most, and how long she holds the rain, in seconds.
const RIVER = { from: 480, every: 300, most: 60, rain: 90 };
const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { plays: { type: "string", default: "watcher:7:desktop,watcher:2:tablet,explorer:3:desktop,explorer:7:tablet,tapper:2:desktop,tapper:3:tablet,river:2:desktop,river:7:tablet" } },
});
const [out = ".", chrome = "/usr/bin/google-chrome"] = positionals;
mkdirSync(out, { recursive: true });

// Each kind's fondness, how the page reads it, and where its steps begin.
const KINDS: readonly { name: string; reads: string; from: readonly number[] }[] = [
  { name: "rabbits", reads: "g.rabbits.trust", from: TRUST_STEPS.map(({ from }) => from) },
  { name: "bees", reads: "g.bees.fondness(0)", from: FOND_STEPS[0].map(({ from }) => from) },
  { name: "butterflies", reads: "g.bees.fondness(1)", from: FOND_STEPS[1].map(({ from }) => from) },
  { name: "frogs", reads: "g.frogs.fondness", from: FROG_FOND_STEPS.map(({ from }) => from) },
  { name: "fish", reads: "g.fish.fondness", from: FISH_FOND_STEPS.map(({ from }) => from) },
  { name: "herons", reads: "g.herons.fondness", from: HERON_FOND_STEPS.map(({ from }) => from) },
  { name: "foxes", reads: "g.foxes.fondness", from: FOX_FOND_STEPS.map(({ from }) => from) },
];
// What tells each step, in sight on the screen; `strip`, pictured as it goes on. `seen(state)` is whether a rabbit in sight is so.
const fond = (kind: string, step: number): string => `fond.${kind} >= ${KINDS.find(({ name }) => name === kind)!.from[step]}`;
const SIGNS: readonly { key: string; tells: string; strip?: boolean }[] = [
  { key: "a rabbit bolts from her", tells: `rabbit((k) => r.state[k] === ${STARTLED} && w.playmate !== r.id[k])`, strip: true },
  { key: "a rabbit freezes and watches her", tells: `${fond("rabbits", 1)} && !(${fond("rabbits", 2)}) && rabbit((k) => r.state[k] === ${WATCHING})`, strip: true },
  { key: "a rabbit grazes near, taking no notice", tells: `${fond("rabbits", 2)} && rabbit((k) => r.munching[k] === 1 && off(r.x[k], r.y[k]) < 3.6)` },
  { key: "a rabbit hops closer to her", tells: `rabbit((k) => r.state[k] === ${COMING})`, strip: true },
  { key: "a rabbit stands up by her", tells: `rabbit((k) => r.showing[k] === ${STANDS_UP})` },
  { key: "a rabbit sniffs her", tells: `rabbit((k) => r.showing[k] === ${SNIFFS})`, strip: true },
  { key: "a rabbit curls up beside her", tells: `rabbit((k) => r.showing[k] === ${CURLS})`, strip: true },
  { key: "she chases a rabbit in play", tells: `w.doing === "chases"`, strip: true },
  { key: "she watches an animal", tells: `g.idles.now?.doing === "watches"` },
  { key: "a bee is at the flowers close by her", tells: `${fond("bees", 1)} && bee(0, (k) => b.state[k] === ${FORAGING} && off(b.x[k], b.y[k]) < 2)` },
  { key: "a bee circles her", tells: `bee(0, (k) => b.state[k] === ${CIRCLING})`, strip: true },
  { key: "a bee settles on her", tells: `bee(0, (k) => b.state[k] === ${SETTLED})` },
  { key: "a butterfly is at the flowers close by her", tells: `${fond("butterflies", 1)} && bee(1, (k) => b.state[k] === ${FORAGING} && off(b.x[k], b.y[k]) < 2)` },
  { key: "a butterfly circles her", tells: `bee(1, (k) => b.state[k] === ${CIRCLING})`, strip: true },
  { key: "a butterfly comes to her hand", tells: `g.idles.guest !== undefined && g.idles.now?.held > 0.9` },
  { key: "a frog dives from her", tells: `!(${fond("frogs", 1)}) && g.frogs.frogs.some((f) => f.under > 0.5 && shown(f.x, f.y))` },
  { key: "a frog stays on its lily with her near", tells: `${fond("frogs", 1)} && g.frogs.frogs.some((f) => f.state === 1 && off(f.x, f.y) < 3 && shown(f.x, f.y))` },
  { key: "a frog sits beside her", tells: `g.frogs.frogs.some((f) => f.state === ${BESIDE} && off(f.x, f.y) < 1.3)`, strip: true },
  { key: "a fish darts from her", tells: `g.fish.fish.some((f) => f.darts && shown(f.x, f.y))` },
  { key: "a fish swims on with her near", tells: `${fond("fish", 1)} && g.fish.fish.some((f) => f.state === 0 && off(f.x, f.y) < 2.8)` },
  { key: "fish gather in the water by her", tells: `${fond("fish", 2)} && g.fish.fish.filter((f) => f.state === 0 && off(f.x, f.y) < 3.6).length >= 2` },
  { key: "a heron is in sight", tells: `h !== undefined && h.state !== ${FLIES_IN} && h.state !== ${GOING} && shown(h.x, h.y)` },
  { key: "a heron stands its ground with her near", tells: `${fond("herons", 1)} && h !== undefined && h.state !== ${FLIES_IN} && h.state !== ${GOING} && off(h.x, h.y) < 4.5` },
  { key: "a heron fishes near her", tells: `${fond("herons", 2)} && h !== undefined && h.state !== ${FLIES_IN} && h.state !== ${GOING} && off(h.x, h.y) < 3.5` },
  { key: "the first fox scene", tells: `g.foxes.scene !== undefined` },
  { key: "a fox tries near her and she shoos it off", tells: `g.foxes.foxes.some((f) => f.state === ${SHOOED})`, strip: true },
  { key: "rabbits gather round her", tells: `rabbit((k) => r.state[k] === ${GATHERED})` },
  { key: "a fox comes to look at her from far off", tells: `!(${fond("foxes", 1)}) && g.foxes.foxes.some((f) => f.state === ${VISITING} && off(f.x, f.y) < 9 && shown(f.x, f.y))` },
  { key: "a fox sits nearer her", tells: `${fond("foxes", 1)} && !(${fond("foxes", 2)}) && g.foxes.foxes.some((f) => f.state === ${VISITING} && off(f.x, f.y) < 6 && shown(f.x, f.y))` },
  { key: "a fox sits close by her", tells: `${fond("foxes", 2)} && g.foxes.foxes.some((f) => f.state === ${VISITING} && off(f.x, f.y) < 3 && shown(f.x, f.y))`, strip: true },
  { key: "a thirsty rabbit goes for water", tells: `rabbit((k) => r.state[k] === ${THIRSTY})`, strip: true },
  { key: "a rabbit drinks", tells: `rabbit((k) => r.state[k] === ${DRINKING})` },
  { key: "a hungry rabbit searches the ground", tells: `rabbit((k) => r.state[k] === ${HUNGRY})`, strip: true },
];

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-round-eleven-"));
await build({ root, logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const url = server.resolvedUrls?.local[0];
if (url === undefined) throw new Error("the preview server has no address");
const browser = await openChrome(chrome);
const failures: string[] = [];
const [button] = createTray().layout(WIDTH, HEIGHT);
const SWITCH = { x: button!.x + button!.width / 2, y: button!.y + button!.height / 2 };

function chance(seed: number): (from: number, to: number) => number {
  let a = seed;
  return (from, to) => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return from + (((t ^ (t >>> 14)) >>> 0) / 2 ** 32) * (to - from);
  };
}

interface Look {
  seconds: number;
  locked: boolean;
  weather: string;
  held: boolean;
  fond: Record<string, number>;
  counts: Record<string, number>;
  // The signs that began since the last look, and when, in seconds.
  began: { key: number; at: number }[];
  over: string[];
  text: string;
  fell: string[];
  close: number;
  told: string[];
  dashes: number;
  taken: number;
}

async function plays(kind: string, seed: number, tablet: boolean): Promise<void> {
  const name = `${kind}-${seed}-${tablet ? "tablet" : "desktop"}`;
  const { minutes, apart, till = Infinity } = PLAYS[kind]!;
  const said: string[] = [];
  const check = (ok: boolean, what: string): void => {
    said.push(`${ok ? "ok  " : "FAIL"} ${what}`);
    if (!ok) failures.push(`${name}: ${what}`);
  };
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: tablet ? 1.5 : 1, hasTouch: tablet, isMobile: tablet });
  page.on("pageerror", (error) => check(false, `the page threw: ${error.message}`));
  // The game's own drawing is stopped once it is held, and `blind`, it runs on without drawing (as capture-round-ten.ts).
  await page.addInitScript(() => {
    const held = window as unknown as { held?: boolean; blind?: boolean };
    const next = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (draw) => next((now) => (held.held === true ? undefined : draw(now)));
    const gl = WebGL2RenderingContext.prototype as unknown as Record<string, (...given: unknown[]) => void>;
    for (const call of ["drawArrays", "drawElements", "drawArraysInstanced", "drawElementsInstanced"]) {
      const real = gl[call]!;
      gl[call] = function (...given) {
        if (held.blind !== true) real.apply(this, given);
      };
    }
  });
  await page.goto(`${url}?seed=${seed}&ticks=0&opening&fps=0`);
  await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
  const game = <T>(body: string): Promise<T> => page.evaluate((text) => new Function("g", text)((window as unknown as { littleForest: unknown }).littleForest), body) as Promise<T>;
  await game(`window.held = true; g.lightAt();
    const r = g.rabbits, b = g.bees, w = g.work, m = g.meadow, s = g.spirit;
    g.tally = {}; g.seconds = {}; g.times = {}; g.lastOn = {}; g.began = []; g.was = undefined; g.fell = []; g.close = 0; g.told = []; g.dashes = 0; g.foxWas = new Map();
    const off = (x, y) => Math.hypot(x - s.x, y - s.y);
    const shown = (x, y) => { const at = g.onScreen(x, y); return at.x > 0 && at.y > 0 && at.x < innerWidth && at.y < innerHeight; };
    const rabbit = (is) => { for (let k = 0; k < r.count; k += 1) if (is(k) && r.under[k] < 0.5 && shown(r.x[k], r.y[k])) return true; return false; };
    const bee = (kind, is) => { for (let k = 0; k < b.count; k += 1) if (b.kind[k] === kind && is(k) && shown(b.x[k], b.y[k])) return true; return false; };
    g.fond = () => ({ ${KINDS.map(({ name: of, reads }) => `${of}: ${reads}`).join(", ")} });
    const signs = [${SIGNS.map(({ tells }) => `(fond, h) => ${tells}`).join(",\n")}];
    // Once a tenth of a second: which signs are on. One off for three seconds begins again.
    const hunts = ${JSON.stringify({ [STARES]: "watching", [DASHING]: "dashing", [POUNCING]: "pouncing", [HOLDING]: "catching" })};
    g.watch = () => {
      const now = m.ticks / ${TICK_HZ}, fond = g.fond();
      if (g.was) for (const of in fond) if (fond[of] < g.was[of] && !g.fell.includes(of)) g.fell.push(of);
      g.was = fond;
      signs.forEach((tells, key) => {
        if (!tells(fond, g.herons.heron)) return;
        g.seconds[key] = (g.seconds[key] ?? 0) + 0.1;
        if (now - (g.lastOn[key] ?? -Infinity) > 3) { g.began.push({ key, at: now }); (g.times[key] ??= []).push(now); }
        g.lastOn[key] = now;
      });
      const scene = g.foxes.scene !== undefined;
      // The foxes move before she does in each tenth of a second, so each is judged by where she was as it moved.
      for (const f of g.foxes.foxes) {
        const [away, since] = [Math.hypot(f.x - g.she.x, f.y - g.she.y), off(f.x, f.y)];
        if (!scene && Math.min(away, since) <= ${SAFE_WITHIN} && (${JSON.stringify([STARES, DASHING, POUNCING])}.includes(f.state) && f.since > 0.2 || f.state === ${HOLDING} && f.since < 0.2)) {
          if (away <= ${SAFE_WITHIN}) g.close += 1;
          if (g.told.length < 40) g.told.push(\`\${now.toFixed(1)} s: \${hunts[f.state]} \${away.toFixed(2)} cells off as it moved, \${since.toFixed(2)} once she had, she \${g.events.locked ? "in an event" : w.doing}\`);
        }
        if (!scene && f.state === ${DASHING} && g.foxWas.get(f.id) !== ${DASHING}) g.dashes += 1;
        g.foxWas.set(f.id, f.state);
      }
    };
    g.look = () => {
      const over = [...document.body.querySelectorAll("*")].filter((e) => { const c = getComputedStyle(e), a = e.getBoundingClientRect(); return e.tagName !== "SCRIPT" && e.tagName !== "STYLE" && !e.parentElement.closest("svg") && c.display !== "none" && c.visibility !== "hidden" && Number(c.opacity) > 0.02 && a.width > 1 && a.height > 1 && a.right > 0 && a.bottom > 0 && a.left < innerWidth && a.top < innerHeight; }).map((e) => e.id || e.getAttribute("class") || e.tagName.toLowerCase());
      const began = g.began; g.began = [];
      return { seconds: m.ticks / ${TICK_HZ}, locked: g.events.locked, weather: m.weather, held: m.weatherHeld, fond: g.fond(), began, over: [...new Set(over)], text: document.body.innerText.trim(), fell: g.fell, close: g.close, told: g.told, dashes: g.dashes, taken: g.foxes.taken,
        counts: { rabbits: r.count, bees: [...b.kind.subarray(0, b.count)].filter((k) => k === 0).length, butterflies: [...b.kind.subarray(0, b.count)].filter((k) => k === 1).length, frogs: g.frogs.frogs.length, fish: g.fish.fish.length, foxes: g.foxes.foxes.length } };
    };
    // Runs on blind, a tenth of a second at a time, and draws the last of it; it stops where a sign not pictured yet begins.
    g.pictured = new Set();
    g.go = (seconds) => {
      const steps = Math.round(seconds * 10);
      let stop = false;
      for (let k = 0; k < steps && !stop; k += 1) {
        window.blind = true;
        g.she = { x: s.x, y: s.y };
        g.run(0.1, 10);
        g.watch();
        stop = g.began.some(({ key }) => !g.pictured.has(key));
        const doing = g.events.locked ? "event" : g.idles.now?.doing ?? (w.doing !== "stays" ? w.doing : s.dance !== undefined ? "dances" : s.travelling ? "walks" : "stands");
        g.tally[doing] = (g.tally[doing] ?? 0) + 0.1;
      }
      const look = g.look();
      for (const { key } of look.began) g.pictured.add(key);
      return look;
    };
    g.show = () => { window.blind = false; g.run(0.034, 30); };
    // Dry ground on the river's bank by most fish and lilies, not far off: where a tap might take her to look at them (as balance-runs.ts).
    g.bank = () => {
      const { live, size } = m, wet = (x, y) => m.open[Math.floor(y) * size + Math.floor(x)] === 1;
      let found = { x: s.x, y: s.y }, best = -Infinity;
      for (let y = live.minY + 6.5; y < live.maxY - 6; y += 1) for (let x = live.minX + 6.5; x < live.maxX - 6; x += 1) {
        if (wet(x, y) || m.river.within(x, y) || ![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([i, j]) => m.river.within(x + 1.5 * i, y + 1.5 * j))) continue;
        const by = (all) => all.filter((one) => Math.hypot(one.x - x, one.y - y) < 6).length;
        const score = 5 * Math.min(4, by(g.fish.fish)) + 2 * Math.min(8, by(m.lilies)) - 0.3 * off(x, y);
        if (score > best) [found, best] = [{ x, y }, score];
      }
      return found;
    };`);
  let shots = 0;
  const file = (called: string): string => path.join(out, `${name}-${String((shots += 1)).padStart(2, "0")}-${called.replaceAll(/[ ,]+/g, "-")}.jpg`);
  const shoot = async (called: string): Promise<void> => {
    await game("g.show();");
    // The bars of an event slide by the page's own clock.
    await page.waitForTimeout(500);
    await page.screenshot({ path: file(called), type: "jpeg", quality: 80 });
  };
  const strip = async (called: string): Promise<Look[]> => {
    const [frames, looks]: [string[], Look[]] = [[], []];
    for (let k = 0; k < 6; k += 1) {
      await game("g.show();");
      await page.waitForTimeout(200);
      frames.push((await page.screenshot({ type: "jpeg", quality: 85 })).toString("base64"));
      if (k < 5) looks.push(await game<Look>("const was = g.pictured; g.pictured = { has: () => true, add: (key) => was.add(key) }; const look = g.go(1); g.pictured = was; return look;"));
    }
    const sheet = await browser.newPage({ viewport: { width: 1920, height: 800 } });
    await sheet.setContent(`<body style="margin:0;display:flex;flex-wrap:wrap">${frames.map((shot) => `<img style="width:640px;height:400px" src="data:image/jpeg;base64,${shot}">`).join("")}</body>`);
    await sheet.screenshot({ path: file(called), type: "jpeg", quality: 80 });
    await sheet.close();
    return looks;
  };
  const tap = async ({ x, y }: { x: number; y: number }): Promise<void> => {
    if (tablet) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
    await page.waitForTimeout(60);
  };
  const clock = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

  let now = await game<Look>("return g.go(0.5);");
  while (now.locked && now.seconds < 90) now = await game<Look>("return g.go(0.5);");
  await shoot("hers");
  await page.waitForTimeout(700);

  const rand = chance(seed * 31 + 5);
  const happened: { at: number; what: string }[] = [];
  const tally: string[] = [];
  const over = new Set<string>();
  const steps = KINDS.map(() => 1);
  const firsts = new Set<number>();
  let text = "";
  let [weather, minute, nextTap, taps, going, rainTill] = [now.weather, -1, now.seconds + 4, 0, -Infinity, 0];
  // How fond each was two walking seconds into the explorer's taps, and as they stop.
  let before: Record<string, number> | undefined;
  let after: Record<string, number> | undefined;
  const take = (look: Look): void => {
    now = look;
    for (const thing of look.over) over.add(thing);
    text ||= look.text;
    if (look.weather !== weather) {
      weather = look.weather;
      happened.push({ at: look.seconds, what: `(${weather === "rain" ? "rain" : "the rain stops"}${look.held ? ", by her switch" : ""})` });
    }
    KINDS.forEach(({ name: of, from }, k) => {
      while (steps[k]! < from.length && look.fond[of]! >= from[steps[k]!]!) {
        happened.push({ at: look.seconds, what: `STEP ${of} ${steps[k]} (${from[steps[k]!]} s fond)` });
        steps[k]! += 1;
      }
    });
  };
  // Taps the switch on till the weather is held to rain, or its own.
  const set = async (rain: boolean): Promise<void> => {
    const is = (): boolean => (rain ? now.held && now.weather === "rain" : !now.held);
    for (let k = 0; k < 6 && !is(); k += 1) {
      await tap(SWITCH);
      take(await game<Look>("return g.go(0.2);"));
      // Taps close together are taken as one, in real time.
      await page.waitForTimeout(900);
    }
  };
  while (now.seconds < minutes * 60) {
    if (apart !== undefined && now.seconds >= nextTap && now.seconds < till * 60 && !now.locked) {
      await tap({ x: rand(300, 1000), y: rand(200, 640) });
      taps += 1;
      nextTap = now.seconds + rand(...apart);
    }
    if (kind === "explorer") {
      if (before === undefined && now.seconds > 45) before = now.fond;
      if (after === undefined && now.seconds >= till * 60) after = now.fond;
    }
    if (kind === "river" && !now.locked) {
      if (now.seconds >= Math.max(RIVER.from, going + RIVER.every)) {
        going = nextTap = now.seconds;
        rainTill = now.seconds + RIVER.rain;
        await set(true);
      }
      if (now.held && now.seconds >= rainTill) await set(false);
      if (now.seconds < going + RIVER.most && now.seconds >= nextTap) {
        const to = await game<{ x: number; y: number; far: number }>("const at = g.bank(); return { ...g.onScreen(at.x, at.y), far: Math.hypot(at.x - g.spirit.x, at.y - g.spirit.y) };");
        // As near the way there as the screen goes, clear of the switch.
        if (to.far > 1) {
          await tap({ x: Math.min(WIDTH - 60, Math.max(140, to.x)), y: Math.min(HEIGHT - 60, Math.max(130, to.y)) });
          taps += 1;
          nextTap = now.seconds + 10;
        } else nextTap = Infinity;
      }
    }
    take(await game<Look>("return g.go(1);"));
    for (const { key, at } of now.began) {
      if (firsts.has(key)) continue;
      firsts.add(key);
      happened.push({ at, what: SIGNS[key]!.key });
      if (SIGNS[key]!.strip === true) {
        const looks = await strip(SIGNS[key]!.key);
        for (const look of looks) {
          take(look);
          for (const other of look.began) if (!firsts.has(other.key)) {
            firsts.add(other.key);
            happened.push({ at: other.at, what: SIGNS[other.key]!.key });
          }
        }
      } else await shoot(SIGNS[key]!.key);
    }
    if (Math.floor(now.seconds / 60) <= minute) continue;
    minute = Math.floor(now.seconds / 60);
    tally.push(`${String(minute).padStart(3)} min  ${timeOfDay(Math.round(now.seconds * TICK_HZ)).phase.padEnd(5)}  ${now.weather.padEnd(5)}  fond, s: ${KINDS.map(({ name: of }) => `${of} ${now.fond[of]!.toFixed(0)}`).join(", ")}  here: ${Object.entries(now.counts).map(([of, many]) => `${of} ${many}`).join(", ")}  taken ${now.taken}`);
    if (minute > 0 && minute % 15 === 0) await shoot(`at-${minute}-minutes`);
  }
  await shoot("end");
  const { tally: did, times, seconds } = await game<{ tally: Record<string, number>; times: Record<number, number[]>; seconds: Record<number, number> }>("return { tally: g.tally, times: g.times, seconds: g.seconds };");
  said.push(`     ${taps} taps on the forest; what she did, in seconds: ${Object.entries(did).sort(([, a], [, b]) => b - a).map(([what, for_]) => `${what} ${for_.toFixed(0)}`).join(", ")}`);
  said.push(`     drawn on the page in all the play: ${[...over].join(", ")}`);
  check(text === "", `no text${text === "" ? "" : `: ${text}`}`);
  check([...over].every((thing) => ["canvas", "div", "svg"].includes(thing)), "nothing over the forest but the switch and an event's bars");
  check(now.fell.length === 0, `no fondness fell${now.fell.length === 0 ? "" : `: ${now.fell.join(", ")}`}`);
  check(now.close === 0, `no fox hunted within ${SAFE_WITHIN} cells of her but in its first scene (${now.dashes} chases elsewhere, ${now.taken} rabbits taken with the first)`);
  if (now.told.length > 0) said.push(`     hunting at the edge of that: ${now.told.join("; ")}`);
  if (before !== undefined && after !== undefined) {
    const grew = KINDS.map(({ name: of }) => `${of} ${(after![of]! - before![of]!).toFixed(1)}`).join(", ");
    check(KINDS.every(({ name: of }) => after![of]! - before![of]! < 1), `while the taps went on, ${till} minutes, none grew fonder of her, in seconds: ${grew}`);
  }
  // How often each sign began, ten minutes at a time, and for how long in all.
  const often = SIGNS.map(({ key }, k) => `${key.padEnd(46)} ${Array.from({ length: Math.ceil(minutes / 10) }, (_, ten) => String((times[k] ?? []).filter((at) => Math.floor(at / 600) === ten).length).padStart(4)).join("")}   ${(seconds[k] ?? 0).toFixed(0).padStart(5)} s`);
  happened.sort((a, b) => a.at - b.at);
  const told = `${said.join("\n")}\n\nWhat happened, when first:\n${happened.map(({ at, what }) => `${clock(at).padStart(6)}  ${what}`).join("\n")}\n`;
  writeFileSync(path.join(out, `${name}.txt`), `${told}\nHow often each was seen to begin, in each ten minutes, and for how long in all:\n${often.join("\n")}\n\nEach minute:\n${tally.join("\n")}\n`);
  console.log(`== ${name}\n${told}`);
  await page.close();
}

await Promise.all(
  values.plays.split(",").map((play) => {
    const [kind, seed, profile] = play.split(":");
    if (PLAYS[kind!] === undefined) throw new Error(`nobody plays as ${kind}`);
    return plays(kind!, Number(seed), profile === "tablet");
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
