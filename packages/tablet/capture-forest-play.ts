// The play-test an agent drives, for how real the forest looks and grows (ADR-0053): builds the game, opens forests whose clock is held, and lets
// a player choose each turn from the picture before it (play-turn.ts), the clock running on fast to the next. All the while it takes pictures of
// the same three places, counts what grows there, runs the long runs (`pnpm balance`), and at the end records the sound in real time. Then
// it lays all of it out for a judge with fresh eyes, waits for the judgement, and checks that it answers everything from pictures that are there.
//
//   pnpm play-forest [out dir] [--forests 3] [--both] [--minutes 33] [--sound 240] [--animals] [--list <file>] [--chrome <path>]
//
// Run it in the background: it says which brief to give to which agent, and when. Each forest wants a player of its own, and the judge must be
// none of them, nor whoever built what is judged. --both plays each forest at both sizes; --animals has the judge judge how animals
// come to her, once the eleventh round has landed. The list to judge against is read from the project's library, or from a file.
// It exits non-zero if the page throws, nobody plays, or the judgement is not whole. What the judgement says does not fail it.
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { build, preview } from "vite";

import { createTray } from "@little-forest/hands/tray";
import { openChrome } from "@little-forest/look-and-sound/capture-chrome";
import { TICK_HZ } from "@little-forest/meadow/clock";
import { DAY_SECONDS } from "@little-forest/meadow/day";
import { FLOWER, LONG_GRASS, SHRUB, TREE } from "@little-forest/meadow/meadow";

import { checkJudgement, firstSection, HEIGHT, judgeBrief, pickPlaces, type Play, planPlays, playerBrief, sayHeard, type Turn, WIDTH } from "./src/forest-play.ts";

const LIST = "research_193915e2c822";
// The minutes the places are pictured at, but for the first and the last; how much of the sound recorded, its last, is in rain; and how long a
// player or the judge may take over anything before the play is given up.
const EVERY = 6;
const RAIN_SECONDS = 45;
const GIVE_UP = 45 * 60_000;

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    forests: { type: "string", default: "3" },
    both: { type: "boolean", default: false },
    minutes: { type: "string", default: "33" },
    sound: { type: "string", default: "240" },
    animals: { type: "boolean", default: false },
    list: { type: "string" },
    chrome: { type: "string", default: "/usr/bin/google-chrome" },
  },
});
const plan = planPlays(Number(values.forests), values.both);
const minutes = Number(values.minutes);
if (!(minutes >= 2)) throw new Error("a play lasts two minutes or more");
const soundSeconds = Number(values.sound);
if (!(soundSeconds > RAIN_SECONDS)) throw new Error(`the sound is recorded for more than ${RAIN_SECONDS} seconds`);
const root = fileURLToPath(new URL(".", import.meta.url));
// Read first, so that a play is never begun that cannot be judged.
const list = firstSection(
  values.list !== undefined ? readFileSync(values.list, "utf8") : execFileSync("storytree", ["library", "read", LIST, "--field", "findings"], { cwd: root, encoding: "utf8" }),
);
const out = path.resolve(positionals[0] ?? mkdtempSync(path.join(tmpdir(), "forest-play-")));
const judging = path.join(out, "judge");
if (existsSync(judging)) throw new Error(`${out} already holds a play`);
mkdirSync(judging, { recursive: true });

const balance = spawn(process.execPath, [path.join(root, "balance.ts")], { stdio: ["ignore", "pipe", "inherit"] });
const longRuns = (async () => {
  let said = "";
  for await (const part of balance.stdout) said += String(part);
  writeFileSync(path.join(judging, "balance.txt"), said);
})();

const dist = mkdtempSync(path.join(tmpdir(), "little-forest-play-"));
await build({ root, logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const url = server.resolvedUrls?.local[0];
if (url === undefined) throw new Error("the preview server has no address");
const { chrome } = values;
const browser = await openChrome(chrome);
const [button] = createTray().layout(WIDTH, HEIGHT);
const SWITCH = { x: button!.x + button!.width / 2, y: button!.y + button!.height / 2 };
const failures: string[] = [];

interface Now {
  seconds: number;
  locked: boolean;
  weather: string;
  held: boolean;
}

async function plays(play: Play): Promise<void> {
  const { name, seed, size } = play;
  const tablet = size === "tablet";
  const folder = path.join(out, `player-${name}`);
  mkdirSync(folder);
  const places = pickPlaces(seed);
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: tablet ? 1.5 : 1, hasTouch: tablet, isMobile: tablet });
  page.on("pageerror", (error) => failures.push(`${name}: the page threw: ${error.message}`));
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
    g.now = () => { const m = g.meadow; return { seconds: m.ticks / ${TICK_HZ}, locked: g.events.locked, weather: m.weather, held: m.weatherHeld}; };
    // Runs on blind, a tenth of a second at a time, and draws the last of it.
    g.go = (seconds) => {
      const steps = Math.max(1, Math.round(seconds * 10));
      for (let k = 0; k < steps; k += 1) { window.blind = k < steps - 1; g.run(0.1, 10); }
      return g.now();
    };
    // Looks at a place as at noon, or, given none, back at her by the light of the hour. The forest goes on living round her, not round the place.
    const follow = g.meadow.follow;
    g.lookAt = (x, y) => {
      window.blind = false;
      if (x === undefined) { g.follow.jump(g.was.x, g.was.y); g.lightAt(); }
      else { g.was = g.was ?? { x: g.follow.x, y: g.follow.y }; g.meadow.follow = () => {}; g.follow.jump(x, y); g.lightAt(${DAY_SECONDS / 2}); }
      g.run(0.001, 1000);
      if (x === undefined) { g.was = undefined; g.meadow.follow = follow; return true; }
      // Whether the land living round her, all that is drawn, fills the screen there: each corner inside it.
      const { minX, minY, maxX, maxY } = g.meadow.live;
      const edge = [[minX, minY], [maxX, minY], [maxX, maxY], [minX, maxY]].map(([a, b]) => g.onScreen(a, b));
      const side = (p, k) => { const a = edge[k], b = edge[(k + 1) % 4]; return Math.sign((b.x - a.x) * (p[1] - a.y) - (b.y - a.y) * (p[0] - a.x)); };
      return [[-40, -40], [innerWidth + 40, -40], [innerWidth + 40, innerHeight + 40], [-40, innerHeight + 40]].every((p) => Math.abs(side(p, 0) + side(p, 1) + side(p, 2) + side(p, 3)) === 4);
    };
    g.count = (x, y) => {
      const m = g.meadow; let cells = 0, grass = 0, bare = 0;
      for (let j = Math.floor(y) - 4; j <= y + 4; j += 1) for (let i = Math.floor(x) - 4; i <= x + 4; i += 1) {
        const c = j * m.size + i;
        if (Math.hypot(i + 0.5 - x, j + 0.5 - y) > 4 || m.river?.within(i + 0.5, j + 0.5) || m.open[c] === 1) continue;
        cells += 1; grass += m.grass[c]; if (m.ground[c] < 0.3) bare += 1;
      }
      const here = [[], [], [], []];
      for (let k = 0; k < m.flowerCount; k += 1) if (Math.hypot(m.flowerX[k] - x, m.flowerY[k] - y) <= 4) here[m.flowerKind[k]].push([m.flowerX[k], m.flowerY[k]]);
      const beside = here[${FLOWER}].filter(([a, b], k) => here[${FLOWER}].some(([c, d], l) => l !== k && Math.hypot(a - c, b - d) <= 1)).length;
      const { minX, minY, maxX, maxY } = m.live;
      return { lives: x - 4 >= minX && y - 4 >= minY && x + 4 < maxX && y + 4 < maxY, grass: cells === 0 ? 0 : grass / cells, bare: cells === 0 ? 0 : bare / cells, flowers: here[${FLOWER}].length, beside, bushes: here[${SHRUB}].length, trees: here[${TREE}].length, long: here[${LONG_GRASS}].length };
    };`);

  let now = await game<Now>("return g.go(0.5);");
  while (now.locked && now.seconds < 90) now = await game<Now>("return g.go(0.5);");

  const counts: string[] = [];
  const turns: string[] = [];
  const pictured: string[] = [];
  const at = (seconds: number, between = ":"): string => `${String(Math.floor(seconds / 60)).padStart(2, "0")}${between}${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
  const tap = async (x: number, y: number): Promise<void> => {
    if (tablet) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
    await page.waitForTimeout(60);
  };
  const shoot = (file: string): Promise<Buffer> => page.screenshot({ path: file, type: "jpeg", quality: 82, scale: "css" });
  let looks = 0;
  const look = async (): Promise<string> => {
    // The bars of an event slide by the page's own clock.
    await page.waitForTimeout(500);
    const number = String(looks++).padStart(3, "0");
    const file = path.join(folder, `look-${number}.jpg`);
    writeFileSync(path.join(judging, `${name}-look-${number}-${at(now.seconds, "m")}s.jpg`), await shoot(`${file}.part.jpg`));
    renameSync(`${file}.part.jpg`, file);
    return file;
  };
  // The second each place is next due at, and the minute last counted.
  const due = new Map(places.map(({ called }) => [called, 0]));
  let counted = -1;
  let barred = true;
  const keep = async (last = false): Promise<void> => {
    const minute = Math.floor(now.seconds / 60);
    if (minute > counted) {
      counted = minute;
      for (const { called, x, y } of places) {
        const c = await game<Record<string, number> & { lives: boolean }>(`return g.count(${x}, ${y});`);
        const pc = (share: number): string => `${Math.round(100 * share)}%`.padStart(4);
        counts.push(`${String(minute).padStart(3)} min  ${now.weather === "rain" ? "rain" : "dry "}  ${called.padEnd(5)}  grass height ${pc(c["grass"]!)}  bare ground ${pc(c["bare"]!)}  flowers ${c["flowers"]}, ${c["beside"]} of them within a step of another  bushes ${c["bushes"]}  long grass ${c["long"]}  young trees ${c["trees"]}${c.lives ? "" : "  (she is far off: it stands still till she is back)"}`);
      }
    }
    if (now.locked) {
      barred = true;
      return;
    }
    // The bars of an event slide away by the page's own clock.
    if (barred) await page.waitForTimeout(700);
    barred = false;
    // While she is far off, a place waits, and is tried again now and then.
    for (const { called, look } of places) {
      if (!last && now.seconds < due.get(called)!) continue;
      const file = `${name}-place-${called}-${String(minute).padStart(2, "0")}.jpg`;
      const whole = await game<boolean>(`return g.lookAt(${look.x}, ${look.y});`);
      if (whole && !pictured.includes(file)) {
        await shoot(path.join(judging, file));
        pictured.push(file);
      }
      due.set(called, whole ? (Math.floor(minute / EVERY) + 1) * EVERY * 60 : now.seconds + 10);
      await game("g.lookAt();");
    }
  };
  const passes = async (seconds: number): Promise<void> => {
    for (const until = Math.min(minutes * 60, now.seconds + seconds); now.seconds < until - 0.05; ) {
      now = await game<Now>(`return g.go(${Math.min(1, until - now.seconds)});`);
      await keep();
    }
  };

  await keep();
  const brief = path.join(folder, "brief.md");
  writeFileSync(brief, playerBrief(play, folder, minutes, path.join(root, "play-turn.ts")));
  await look();
  console.log(`PLAYER ${name}: give a fresh agent only this: "Read ${brief} and do what it says."`);
  for (let number = 1; now.seconds < minutes * 60 - 0.05; number += 1) {
    const asked = path.join(folder, `turn-${number}.json`);
    for (const from = Date.now(); !existsSync(asked); await wait(100)) if (Date.now() - from > GIVE_UP) throw new Error(`${name}: nobody played turn ${number}`);
    const turn = JSON.parse(readFileSync(asked, "utf8")) as Turn;
    const began = now.seconds;
    // No press is taken while an event has her.
    const missed = turn.does !== "watch" && now.locked;
    if (turn.does === "tap") await tap(turn.x, turn.y);
    // Taps on it close together are taken as one, in real time.
    else if (turn.does === "switch") await tap(SWITCH.x, SWITCH.y).then(() => page.waitForTimeout(900));
    await passes(turn.seconds);
    turns.push(`${at(began)}  ${turn.does}${turn.does === "tap" ? ` ${turn.x} ${turn.y}` : ""}, ${turn.seconds} s  ${turn.why}${turn.does === "switch" ? `  [the weather is now ${now.held ? `${now.weather === "rain" ? "rain" : "sun"}, kept on` : "its own"}]` : ""}${missed ? "  [not taken: a scene was playing]" : ""}`);
    const over = now.seconds >= minutes * 60 - 0.05;
    const file = await look();
    if (over) writeFileSync(path.join(folder, "over.txt"), "");
    writeFileSync(path.join(folder, `answer-${number}.txt.part`), `${missed ? "A scene was playing, so your press did nothing. " : ""}${over ? "The play is over. The last picture" : `${at(now.seconds)} of ${minutes}:00. Look at`}: ${file}`);
    renameSync(path.join(folder, `answer-${number}.txt.part`), path.join(folder, `answer-${number}.txt`));
  }
  console.log(`${name} is played: ${turns.length} turns. Its sound is being recorded, for ${soundSeconds} seconds.`);
  // An event at the end holds the places back: they wait for it.
  for (let k = 0; k < 90 && now.locked; k += 1) now = await game<Now>("return g.go(1);");
  await keep(true);
  writeFileSync(path.join(judging, `${name}-counts.txt`), `Within 4 cells of each place (she is about one cell tall), by the minute. Pictures: ${pictured.join(", ")}\n\n${counts.join("\n")}\n`);
  writeFileSync(path.join(out, `${name}-turns.txt`), `${turns.join("\n")}\n`);
  await listen(page, name, game, tap);
  await page.close();
}

// Records the game's whole mix in real time, the forest running on without being drawn, and measures it and each lasting voice every tenth of a second.
async function listen(page: Awaited<ReturnType<typeof browser.newPage>>, name: string, game: <T>(body: string) => Promise<T>, tap: (x: number, y: number) => Promise<void>): Promise<void> {
  // Her tap lets the sound begin, on the strip along the bottom, where it does nothing else.
  await tap(WIDTH / 3, HEIGHT - 15);
  await page.waitForFunction(() => (window as unknown as { littleForest: { sound: { state: string } } }).littleForest.sound.state === "running", null, { timeout: 30_000 });
  await game(`return g.sound.ready.then(() => {
    const { context, bus, layers } = g.sound.graph;
    const h = (g.heard = { tenths: [], shots: { rustle: 0, croak: 0 }, chunks: [] });
    const meters = [["mix", bus], ...layers].map(([part, node]) => {
      const meter = context.createAnalyser(); meter.fftSize = 4096; node.connect(meter); return [part, meter];
    });
    for (const part of ["rustle", "croak"]) { const real = g.sound[part].bind(g.sound); g.sound[part] = (pan) => { h.shots[part] += 1; real(pan); }; }
    const tape = context.createMediaStreamDestination(); bus.connect(tape);
    h.recorder = new MediaRecorder(tape.stream, { mimeType: "audio/webm;codecs=opus", audioBitsPerSecond: 48000 });
    h.recorder.ondataavailable = ({ data }) => h.chunks.push(data);
    const buffer = new Float32Array(4096);
    h.measure = () => h.tenths.push(Object.fromEntries(meters.map(([part, meter]) => { meter.getFloatTimeDomainData(buffer); let sum = 0; for (const s of buffer) sum += s * s; return [part, Math.sqrt(sum / buffer.length)]; })));
    window.blind = true;
  });`);
  // The weather's own, whatever the player left it at.
  // Presses the switch until the weather is so; an event takes none, so it may need a while, the forest running on.
  const press = async (is: (now: Now) => boolean, runs: boolean): Promise<void> => {
    for (let k = 0; k < 60; k += 1) {
      const at = await game<Now>(runs ? "return g.now();" : "return g.go(1);");
      if (is(at)) return;
      if (!at.locked) await tap(SWITCH.x, SWITCH.y);
      await page.waitForTimeout(900);
    }
    failures.push(`${name}: the switch did not answer as the sound was recorded`);
  };
  await press(({ held }) => !held, false);
  // What was sounding as the clock was let go fades first.
  await page.waitForTimeout(3000);
  await game(`const h = g.heard, from = performance.now(); let done = 0;
    h.recorder.start(1000);
    h.timer = setInterval(() => { const due = Math.floor((performance.now() - from) / 100); if (due <= done) return; g.run((due - done) / 10, 10); done = due; h.measure(); }, 20);`);
  await page.waitForTimeout((soundSeconds - RAIN_SECONDS) * 1000);
  await press(({ held, weather }) => held && weather === "rain", true);
  await page.waitForTimeout(RAIN_SECONDS * 1000);
  const { tape, tenths, shots } = await game<{ tape: string; tenths: Record<string, number>[]; shots: Record<string, number> }>(`const h = g.heard; clearInterval(h.timer);
    return new Promise((done) => {
      h.recorder.onstop = async () => {
        const bytes = new Uint8Array(await new Blob(h.chunks).arrayBuffer()); let text = "";
        for (let k = 0; k < bytes.length; k += 0x8000) text += String.fromCharCode(...bytes.subarray(k, k + 0x8000));
        done({ tape: btoa(text), tenths: h.tenths, shots: h.shots });
      };
      h.recorder.stop();
    });`);
  writeFileSync(path.join(judging, `${name}-sound.webm`), Buffer.from(tape, "base64"));
  writeFileSync(path.join(judging, `${name}-sound.txt`), `The last ${RAIN_SECONDS} seconds have the rain kept on.\n${sayHeard(tenths, shots)}\n`);
}

try {
  await Promise.all([longRuns, ...plan.map(plays)]);
  const files = new Set(readdirSync(judging));
  const brief = path.join(judging, "brief.md");
  writeFileSync(brief, judgeBrief(list, plan, minutes, values.animals));
  console.log(`JUDGE: give a fresh agent, neither a player nor whoever built this, only this: "Read ${brief} and do what it says."`);
  const judgement = path.join(judging, "judgement.md");
  for (const from = Date.now(); ; await wait(2000)) {
    if (Date.now() - from > GIVE_UP) throw new Error("nobody judged the play");
    if (!existsSync(judgement)) continue;
    const wrong = checkJudgement(readFileSync(judgement, "utf8"), files, values.animals);
    if (wrong.length === 0) break;
    // It may still be being written: what is wrong stands only once it has been left alone a while.
    await wait(60_000);
    const still = checkJudgement(readFileSync(judgement, "utf8"), files, values.animals);
    if (still.length === 0) break;
    failures.push(...still.map((what) => `the judgement: ${what}`));
    break;
  }
  console.log(`The judgement is in ${judgement}`);
} finally {
  balance.kill();
  await browser.close();
  await server.close();
  rmSync(dist, { recursive: true, force: true });
}
if (failures.length > 0) {
  console.log(`${failures.length} thing(s) went wrong:\n${failures.join("\n")}`);
  process.exit(1);
}
