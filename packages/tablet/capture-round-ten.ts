// The tenth round's capture (arc_69c66098d8e6, ADR-0051): builds the game and plays new forests from the opening on, at 1280x800 with a
// mouse (desktop) and at her tablet's size (1.5 device pixel ratio, touch). The clock alone is held, so a play runs faster than life;
// nothing is set through the game's state. The land and its weather are the same every time, but what she gets up to is by chance. Four ways to play:
//
//   watcher: no hand on it at all, for three days and a little.
//   tapper: the same, with a tap somewhere near the middle every 5 to 20 seconds, and now and then one on her home.
//   rainy: the switch is tapped to rain at four minutes and left for twenty, then tapped on to the weather's own.
//   sunny: the switch is tapped to sun at four minutes and left for thirty, then tapped on to the weather's own.
//
//   node packages/tablet/capture-round-ten.ts [out dir] [chrome path] [--plays watcher:7:desktop,tapper:2:tablet]
//
// Writes <play>-<seed>-<profile>-*.jpg as things first happen and every few minutes, and .txt: its minutes and what happened when. It exits
// non-zero if the page throws, shows text, draws anything over the forest but the switch and an event's bars, or rains in the opening.
// The rest is told, not checked: the capture's README judges it.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { build, preview } from "vite";

import { createTray } from "@little-forest/hands/tray";
import { openChrome } from "@little-forest/look-and-sound/capture-chrome";
import { TICK_HZ } from "@little-forest/meadow/clock";
import { timeOfDay } from "@little-forest/meadow/day";
import { GREEN_GROUND } from "@little-forest/meadow/meadow";

const [WIDTH, HEIGHT] = [1280, 800];
// How many minutes each lasts, and from when to when the switch is held.
const PLAYS: Record<string, { minutes: number; hold?: "rain" | "clear"; from: number; to: number }> = {
  watcher: { minutes: 33, from: 0, to: 0 },
  tapper: { minutes: 33, from: 0, to: 0 },
  rainy: { minutes: 36, hold: "rain", from: 4, to: 24 },
  sunny: { minutes: 50, hold: "clear", from: 4, to: 34 },
};
const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { plays: { type: "string", default: "watcher:7:desktop,watcher:2:tablet,tapper:3:desktop,tapper:7:tablet,rainy:7:desktop,rainy:2:tablet,sunny:2:desktop,sunny:7:tablet" } },
});
const [out = ".", chrome = "/usr/bin/google-chrome"] = positionals;
mkdirSync(out, { recursive: true });

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-round-ten-"));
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
  home: number;
  leaf: number;
  doing: string;
  at: { x: number; y: number } | null;
  green: number;
  sand: number;
  mud: number;
  under: number;
  plants: number;
  rabbits: number;
  foxes: number;
  health: number;
  over: string[];
  text: string;
}

async function plays(kind: string, seed: number, tablet: boolean): Promise<void> {
  const name = `${kind}-${seed}-${tablet ? "tablet" : "desktop"}`;
  const { minutes, hold, from, to } = PLAYS[kind]!;
  const said: string[] = [];
  const check = (ok: boolean, what: string): void => {
    said.push(`${ok ? "ok  " : "FAIL"} ${what}`);
    if (!ok) failures.push(`${name}: ${what}`);
  };
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: tablet ? 1.5 : 1, hasTouch: tablet, isMobile: tablet });
  page.on("pageerror", (error) => check(false, `the page threw: ${error.message}`));
  // The game's own drawing is stopped once it is held, and `blind`, it runs on without drawing, to pass minutes in seconds.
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
  // A held page is lit as at noon unless it is told to go by its own time of day.
  await game(`window.held = true; g.lightAt();
    g.tally = {};
    g.look = () => {
      const m = g.meadow, r = m.river, { minX, minY, maxX, maxY } = m.live;
      let all = 0, green = 0, sand = 0, mud = 0, under = 0;
      for (let y = minY; y < maxY; y += 1) for (let x = minX; x < maxX; x += 1) {
        if (r?.within(x + 0.5, y + 0.5)) continue;
        const c = y * m.size + x;
        all += 1; sand += m.desert[c]; if (m.ground[c] >= ${GREEN_GROUND}) green += 1; if (m.open[c] === 1) under += 1; if (m.wetEarth[c] > 0.3) mud += 1;
      }
      const over = [...document.body.querySelectorAll("*")].filter((e) => { const s = getComputedStyle(e), b = e.getBoundingClientRect(); return e.tagName !== "SCRIPT" && e.tagName !== "STYLE" && !e.parentElement.closest("svg") && s.display !== "none" && s.visibility !== "hidden" && Number(s.opacity) > 0.02 && b.width > 1 && b.height > 1 && b.right > 0 && b.bottom > 0 && b.left < innerWidth && b.top < innerHeight; }).map((e) => e.id || e.getAttribute("class") || e.tagName.toLowerCase());
      return { seconds: m.ticks / ${TICK_HZ}, locked: g.events.locked, weather: m.weather, held: m.weatherHeld, home: g.home.grown, leaf: g.home.leaf, doing: g.moment() ?? g.idles.now?.doing ?? (g.work.doing !== "stays" ? g.work.doing : g.spirit.dance ?? (g.spirit.travelling ? "walks" : "stands")),
        at: g.home.at ?? null, green: green / all, sand: sand / all, mud: mud / all, under: under / all, plants: m.flowerCount, rabbits: g.rabbits.count, foxes: g.foxes.foxes.length, health: g.health.health, over: [...new Set(over)], text: document.body.innerText.trim() };
    };
    // Runs on blind, a tenth of a second at a time, each counted to what she is doing, and draws the last of it.
    g.go = (seconds) => {
      const steps = Math.round(seconds * 10);
      for (let k = 0; k < steps; k += 1) {
        window.blind = k < steps - 1;
        g.run(0.1, 10);
        const doing = g.moment() !== undefined ? "event" : g.idles.now?.doing ?? (g.work.doing !== "stays" ? g.work.doing : g.spirit.dance !== undefined ? "dances " + g.spirit.dance : g.spirit.travelling ? "walks" : "stands");
        g.tally[doing] = (g.tally[doing] ?? 0) + 0.1;
      }
      return g.look();
    };`);
  let shots = 0;
  const shoot = async (called: string): Promise<void> => {
    // The bars of an event slide by the page's own clock.
    await page.waitForTimeout(700);
    await page.screenshot({ path: path.join(out, `${name}-${String((shots += 1)).padStart(2, "0")}-${called}.jpg`), type: "jpeg", quality: 82 });
  };
  const tap = async ({ x, y }: { x: number; y: number }): Promise<void> => {
    if (tablet) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
    await page.waitForTimeout(60);
  };
  const clock = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

  let now = await game<Look>("return g.go(0.5);");
  let rained = false;
  while (now.locked && now.seconds < 90) {
    now = await game<Look>("return g.go(0.5);");
    rained ||= now.weather === "rain";
  }
  check(!rained, "no rain falls in the opening");
  said.push(`     the forest is hers at ${clock(now.seconds)}`);
  await shoot("hers");
  await page.waitForTimeout(700);

  const rand = chance(seed * 31 + 5);
  const happened: string[] = [];
  const tally: string[] = [];
  const firsts = new Set<string>();
  const over = new Set<string>();
  let text = "";
  let [weather, home, minute, nextTap, taps, visits, mudMost] = [now.weather, now.home, -1, now.seconds + 8, 0, 0, 0];
  const say = (what: string): void => void happened.push(`${clock(now.seconds).padStart(6)}  ${what}`);
  const once = async (key: string, is: boolean, what: string): Promise<void> => {
    if (!is || firsts.has(key)) return;
    firsts.add(key);
    say(what);
    await shoot(key);
  };
  // Taps the switch on till the weather is held so, or its own.
  const set = async (to: "rain" | "clear" | undefined): Promise<void> => {
    const is = (): boolean => (to === undefined ? !now.held : now.held && now.weather === to);
    for (let k = 0; k < 6 && !is(); k += 1) {
      await tap(SWITCH);
      now = await game<Look>("return g.go(0.2);");
      // Taps close together are taken as one, in real time.
      await page.waitForTimeout(900);
    }
    check(is(), `her switch sets ${to === undefined ? "the weather free" : to === "rain" ? "rain" : "sun"}`);
    say(`her switch is tapped: ${now.held ? `${now.weather} is held` : "the weather is its own"}`);
  };
  let [holding, freed] = [false, false];
  while (now.seconds < minutes * 60) {
    // No tap is taken in an event, so the switch waits for its end.
    if (hold !== undefined && !holding && now.seconds >= from * 60 && !now.locked) {
      await set(hold);
      holding = now.held;
    }
    if (holding && !freed && now.seconds >= to * 60 && !now.locked) {
      await shoot(`held-${to - from}-minutes`);
      await set(undefined);
      freed = !now.held;
    }
    if (kind === "tapper" && now.seconds >= nextTap && !now.locked) {
      // Every so often on her home, if it has grown and is in sight.
      const at = now.home >= 1 && now.at !== null && rand(0, 8) < 1 ? await game<{ x: number; y: number }>("return g.onScreen(g.home.at.x, g.home.at.y);") : undefined;
      const seen = at !== undefined && at.x > 100 && at.y > 130 && at.x < WIDTH - 40 && at.y < HEIGHT - 60;
      if (seen) visits += 1;
      await tap(seen ? { x: at.x, y: at.y - 12 } : { x: rand(300, 1000), y: rand(200, 640) });
      taps += 1;
      nextTap = now.seconds + rand(5, 20);
    }
    const before = now;
    now = await game<Look>("return g.go(1);");
    for (const thing of now.over) over.add(thing);
    text ||= now.text;
    mudMost = Math.max(mudMost, now.mud);
    if (now.weather !== weather) {
      weather = now.weather;
      if (!now.held) say(weather === "rain" ? "rain comes by itself" : "the rain goes by itself");
    }
    await once("rains-by-itself", weather === "rain" && !now.held && before.weather === "rain", "(pictured)");
    for (const [stage, called] of [[1, "bed"], [2, "roof"], [3, "house"]] as const) if (home < stage && now.home >= stage) await once(`${called}-grown`, true, `her ${called} is grown`);
    home = Math.max(home, now.home);
    await once("leaf-over-her", now.leaf > 0.95, "the leaf is over her in her bed");
    if (now.leaf > 0.05 && before.leaf <= 0.05) say("a leaf comes up by her bed");
    await once("asleep", now.doing === "abed" || now.doing === "sleeps", "she is in bed at home");
    await once("chases-a-rabbit", now.doing === "chases", "she first chases a rabbit");
    await once("mud", freed && hold === "clear" && now.mud > 0.12, `the sand has gone to mud: ${(now.mud * 100).toFixed(0)}% of the land`);
    if (Math.floor(now.seconds / 60) <= minute) continue;
    minute = Math.floor(now.seconds / 60);
    const pc = (share: number): string => `${(share * 100).toFixed(0)}%`.padStart(4);
    tally.push(`${String(minute).padStart(3)} min  ${timeOfDay(Math.round(now.seconds * TICK_HZ)).phase.padEnd(5)}  ${now.weather.padEnd(5)}${now.held ? " held" : "     "}  green ${pc(now.green)}  sand ${pc(now.sand)}  mud ${pc(now.mud)}  under water ${pc(now.under)}  plants ${now.plants}  rabbits ${now.rabbits}  foxes ${now.foxes}  home ${now.home.toFixed(0)}  health ${now.health.toFixed(2)}`);
    if ((minute > 0 && minute % 5 === 0) || (freed && minute < to + 5)) await shoot(`at-${minute}-minutes`);
  }
  await shoot("end");
  const did = await game<Record<string, number>>("return g.tally;");
  said.push(`     ${taps} taps${visits > 0 ? `, ${visits} of them on her home` : ""}; what she did, in seconds: ${Object.entries(did).sort(([, a], [, b]) => b - a).map(([what, seconds]) => `${what} ${seconds.toFixed(0)}`).join(", ")}`);
  if (hold === "clear") said.push(`     the most land in mud at once: ${(mudMost * 100).toFixed(0)}%`);
  said.push(`     drawn on the page in all the play: ${[...over].join(", ")}`);
  check(text === "", `no text${text === "" ? "" : `: ${text}`}`);
  writeFileSync(path.join(out, `${name}.txt`), `${said.join("\n")}\n\n${happened.join("\n")}\n\n${tally.join("\n")}\n`);
  console.log(`== ${name}\n${said.join("\n")}\n${happened.join("\n")}\n`);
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
