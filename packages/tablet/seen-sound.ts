// The sound, as heard: builds the game, opens it at 1280x800 on a fixed seed with the meadow held still, in a Chrome
// whose autoplay policy wants a user gesture (as a tablet's does). It checks no audio runs before her first touch, nor
// on its press, and that it runs from its release. Then, as seen-health does, it grows a stable run (eight flowers,
// three minutes: bees and rabbits come), an overgrazed one and a drought that goes on to collapse and dusk, and in each
// records a clip of the game's whole mix and measures each layer of the sound as it plays (the wind, the birds, the
// insects' hum, the bees' buzz, the rabbits' munching).
//
// Each layer is checked against the forest-health reading of the moment: a layer is heard just when the ambience for
// that health says it is, and between the runs each layer rises and falls as the ambience for their readings says, so
// the bed is thick when the forest thrives and thin when it wobbles; bees buzz and rabbits munch while they are in
// view, and are silent once gone. Last, the page is hidden: the audio context suspends, and resumes on return.
//
//   node packages/tablet/seen-sound.ts [out dir] [chrome path]
//
// Writes sound-*.webm, and exits non-zero if a check fails.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "playwright";
import { build, preview } from "vite";

import { ambience } from "@little-forest/look-and-sound/sound";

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

const browser = await chromium.launch({
  executablePath: chrome,
  headless: true,
  args: ["--ignore-gpu-blocklist", "--use-gl=angle", "--autoplay-policy=user-gesture-required"],
});
const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
const touch = await page.context().newCDPSession(page);

const LAYERS = ["wind", "birds", "insects", "bees", "munch"] as const;
type Layer = (typeof LAYERS)[number];
interface Heard {
  health: number;
  dusk: number;
  wobbling: boolean;
  bees: number;
  rabbits: number;
  munching: number;
  levels: Record<Layer, number>;
}

const failures: string[] = [];
const check = (ok: boolean, said: string) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${said}`);
  if (!ok) failures.push(said);
};

type Game = {
  meadow: import("@little-forest/meadow/meadow").Meadow;
  bees: import("@little-forest/animals/bees").Bees;
  rabbits: import("@little-forest/animals/rabbits").Rabbits;
  health: import("@little-forest/meadow/health").ForestHealth;
  sound: import("@little-forest/look-and-sound/sound").Soundscape;
  advance(ticks: number): void;
};
type Window = { littleForest: Game; heard?: { analysers: Map<string, AnalyserNode>; record(seconds: number): Promise<string> } };

const soundState = () => page.evaluate(() => (window as unknown as Window).littleForest.sound.state);
const contextState = () => page.evaluate(() => (window as unknown as Window).littleForest.sound.graph?.context.state ?? "none");

// Opens the game afresh and unlocks its sound with a touch on the strip along the bottom, where a touch does nothing
// else in the game (but its release is still a user activation); then puts an analyser on each layer, after its own
// gain, and a recorder on the whole mix. The first time, it checks the press and the release on their own.
const fingertip = { radiusX: 6, radiusY: 6 };
async function open(first = false): Promise<void> {
  await page.goto(`${url}?seed=7&ticks=0`);
  // The game is ready once it has fetched and laid out its pictures; then a moment to draw.
  await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
  await page.waitForTimeout(500);
  if (first) check((await soundState()) === "locked", "before any touch, no audio context is made");
  const strip = { x: WIDTH / 3, y: HEIGHT - 15 };
  await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ ...strip, id: 1, ...fingertip }] });
  await page.waitForTimeout(200);
  if (first) check((await soundState()) === "locked", "the press of her first touch does not unlock it");
  await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await page.waitForTimeout(500);
  if (first) check((await contextState()) === "running", `its release does: the audio context runs (${await contextState()})`);
  await page.evaluate(() => (window as unknown as Window).littleForest.sound.ready);
  await page.evaluate(() => {
    const w = window as unknown as Window;
    const graph = w.littleForest.sound.graph!;
    const context = graph.context as AudioContext;
    const analysers = new Map<string, AnalyserNode>();
    for (const [part, gain] of graph.layers) {
      const analyser = context.createAnalyser();
      analyser.fftSize = 4096;
      gain.connect(analyser);
      analysers.set(part, analyser);
    }
    const tape = context.createMediaStreamDestination();
    graph.bus.connect(tape);
    w.heard = {
      analysers,
      record(seconds) {
        return new Promise((done) => {
          const recorder = new MediaRecorder(tape.stream, { mimeType: "audio/webm;codecs=opus" });
          const chunks: Blob[] = [];
          recorder.ondataavailable = (event) => chunks.push(event.data);
          recorder.onstop = async () => {
            const bytes = new Uint8Array(await new Blob(chunks, { type: "audio/webm" }).arrayBuffer());
            let text = "";
            for (let k = 0; k < bytes.length; k += 0x8000) text += String.fromCharCode(...bytes.subarray(k, k + 0x8000));
            done(btoa(text));
          };
          recorder.start();
          setTimeout(() => recorder.stop(), seconds * 1000);
        });
      },
    };
  });
}

// Moves the meadow on, a tick at a time, as seen-health does.
async function advance(ticks: number, until = ""): Promise<boolean> {
  return page.evaluate(
    ([n, stop]) => {
      const { health, advance } = (window as unknown as Window).littleForest;
      let wobbled = false;
      for (let t = 0; t < n; t += 1) {
        advance(1);
        wobbled ||= health.wobbling;
        if (stop === "wobbling" && health.wobbling) break;
        if (stop === "collapsed" && health.collapsed && health.dusk >= 1) break;
      }
      return wobbled;
    },
    [ticks, until] as const,
  );
}

// Opens a fresh game, plants eight flowers across the glade and grows it three minutes, as seen-health does.
async function settledRun(first = false): Promise<void> {
  await open(first);
  await page.evaluate(() => {
    const { meadow } = (window as unknown as Window).littleForest;
    const { min } = meadow.glade;
    for (let k = 0; k < 8; k += 1) meadow.plant(min + 2 + (k % 4) * 2, min + 2 + Math.floor(k / 4) * 3, 0 /* a flower */);
  });
  await advance(1800);
}

// Lets the sound settle on the meadow as it now stands, records a clip of the whole mix, and measures each layer's
// level (RMS) over the same seconds.
async function listen(name: string): Promise<Heard> {
  await page.waitForTimeout(4000);
  const clip = page.evaluate((seconds) => (window as unknown as Window).heard!.record(seconds), 5);
  const levels = await page.evaluate(async () => {
    const { analysers } = (window as unknown as Window).heard!;
    const sums = new Map<string, number>();
    const buffer = new Float32Array(4096);
    for (let k = 0; k < 40; k += 1) {
      for (const [part, analyser] of analysers) {
        analyser.getFloatTimeDomainData(buffer);
        let sum = 0;
        for (const sample of buffer) sum += sample * sample;
        sums.set(part, (sums.get(part) ?? 0) + sum / buffer.length);
      }
      await new Promise((wait) => setTimeout(wait, 100));
    }
    return Object.fromEntries([...sums].map(([part, sum]) => [part, Math.sqrt(sum / 40)]));
  });
  writeFileSync(path.join(out, `sound-${name}.webm`), Buffer.from(await clip, "base64"));
  const reading = await page.evaluate(() => {
    const { health, bees, rabbits } = (window as unknown as Window).littleForest;
    let munching = 0;
    for (let k = 0; k < rabbits.count; k += 1) munching += rabbits.munching[k]!;
    return { health: health.health, dusk: health.dusk, wobbling: health.wobbling, bees: bees.count, rabbits: rabbits.count, munching };
  });
  const heard = { ...reading, levels: levels as Record<Layer, number> };
  const db = (level: number) => (level > 0 ? `${(20 * Math.log10(level)).toFixed(0)} dB` : "silent");
  console.log(
    `     ${name}: health ${heard.health.toFixed(2)}${heard.wobbling ? " wobbling" : ""}${heard.dusk > 0 ? ` dusk ${heard.dusk.toFixed(2)}` : ""}, ${heard.bees} bees, ${heard.rabbits} rabbits (${heard.munching} munching); heard ${LAYERS.map((layer) => `${layer} ${db(heard.levels[layer])}`).join(", ")}`,
  );
  return heard;
}

// Heard is a level a child could hear in the mix (above -60 dBFS); silent, under -75.
const HEARD = 10 ** (-60 / 20);
const SILENT = 10 ** (-75 / 20);
const BED = ["wind", "birds", "insects"] as const;
function bedAgainstHealth(name: string, heard: Heard): void {
  const bed = ambience(heard.health, heard.dusk);
  for (const layer of BED) {
    if (bed[layer] > 0.05) check(heard.levels[layer] > HEARD, `${name}: the ${layer} is heard, as the ambience for health ${heard.health.toFixed(2)} says`);
    else if (bed[layer] < 0.01) check(heard.levels[layer] < SILENT, `${name}: the ${layer} is silent, as the ambience for health ${heard.health.toFixed(2)} says`);
  }
}
// Between two runs each bed layer moves as the ambience for their readings says: one quieter by a third or more for
// the reading is quieter as heard.
function bedInOrder(names: [string, string], runs: [Heard, Heard]): void {
  const [a, b] = runs.map((run) => ambience(run.health, run.dusk));
  for (const layer of BED) {
    if (a![layer] > 0.05 && b![layer] < a![layer] * 0.67) check(runs[1].levels[layer] < runs[0].levels[layer] * 0.8, `the ${layer} is quieter in ${names[1]} than in ${names[0]}, as their health says`);
  }
  const thickness = (heard: Heard) => BED.filter((layer) => heard.levels[layer] > HEARD).length;
  const expected = (bed: ReturnType<typeof ambience>) => BED.filter((layer) => bed[layer] > 0.05).length;
  if (expected(a!) > expected(b!)) check(thickness(runs[0]) > thickness(runs[1]), `the bed is thicker in ${names[0]} (${thickness(runs[0])} layers) than in ${names[1]} (${thickness(runs[1])})`);
}

// Stable: the bed is thick, bees buzz and rabbits munch.
await settledRun(true);
const stable = await listen("stable");
check(!stable.wobbling && stable.health > 0.85, `the stable run reads stable (${stable.health.toFixed(2)})`);
bedAgainstHealth("stable", stable);
check(stable.bees > 0 && stable.levels.bees > HEARD, `stable: the ${stable.bees} bees in view are heard buzzing`);
check(stable.munching === 0 || stable.levels.munch > HEARD, `stable: the ${stable.munching} munching rabbits are heard`);

// Overgrazed: the sun weakens, the same rabbits are too many, and the forest wobbles.
await settledRun();
await page.evaluate(() => (window as unknown as Window).littleForest.meadow.sun.fill(0.15));
await advance(1200, "wobbling");
await advance(600);
const overgrazed = await listen("overgrazed");
check(overgrazed.wobbling, `the overgrazed run reads wobbling (${overgrazed.health.toFixed(2)})`);
bedAgainstHealth("overgrazed", overgrazed);
bedInOrder(["the stable run", "the overgrazed run"], [stable, overgrazed]);

// Drought, on to collapse and dusk.
await settledRun();
await page.evaluate(() => {
  const { meadow } = (window as unknown as Window).littleForest;
  meadow.water.fill(0);
  meadow.restWater.fill(0);
});
await advance(600, "wobbling");
await advance(150);
const drought = await listen("drought");
check(drought.wobbling, `the drought reads wobbling (${drought.health.toFixed(2)})`);
bedAgainstHealth("drought", drought);
bedInOrder(["the stable run", "the drought"], [stable, drought]);
await advance(6000, "collapsed");
const collapsed = await listen("collapsed");
check(collapsed.dusk >= 1, "the meadow has collapsed and dusk has fallen");
bedAgainstHealth("collapsed", collapsed);
bedInOrder(["the drought", "the collapse"], [drought, collapsed]);
check(collapsed.bees + collapsed.rabbits === 0 && collapsed.levels.bees < SILENT && collapsed.levels.munch < SILENT, "with every animal gone, no buzz and no munching");

// Hidden: the audio context suspends with the meadow, and resumes on return.
const setHidden = (hidden: boolean) =>
  page.evaluate((hide) => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (hide ? "hidden" : "visible") });
    Object.defineProperty(document, "hidden", { configurable: true, get: () => hide });
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);
await setHidden(true);
await page.waitForTimeout(300);
check((await contextState()) === "suspended", "while the page is hidden the audio context is suspended");
await setHidden(false);
await page.waitForTimeout(300);
check((await contextState()) === "running", "on return it runs again");

await browser.close();
server.httpServer.close();
rmSync(dist, { recursive: true, force: true });
if (failures.length > 0) process.exit(1);
