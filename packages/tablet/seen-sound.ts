// The sound, as heard: builds the game, opens it at 1280x800 on a fixed seed with the meadow held still, in a Chrome
// whose autoplay policy wants a user gesture (as a tablet's does). It checks no audio runs before her first touch, nor
// on its press, and that it runs from its release. Then it listens: a fresh forest is silent, with no bed, no
// music and no stream (ADR-0043 D2); greened and grown
// a stable run (eight flowers on her green, three minutes: bees and a rabbit come), the bees in view hum, all but too faintly
// to hear, and then a long quiet follows; a rabbit running through grass rustles, once, and no patter; rain is heard
// while it rains and stops with it; a swamp's frogs croak, once, faintly; and once a drought, on land without rain's pools, has emptied the forest, nothing
// is heard. Each time it records a clip of the game's whole mix and measures it, and each voice of the sound, as it
// plays. Last, the page is hidden: the audio context suspends, and resumes on return.
//
//   node packages/tablet/seen-sound.ts [out dir] [chrome path]
//
// Writes sound-*.webm, and exits non-zero if a check fails.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { build, preview } from "vite";

import { openChrome } from "@little-forest/look-and-sound/capture-chrome";
import { CROAK_GAP } from "@little-forest/look-and-sound/sound";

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

const browser = await openChrome(chrome, ["--autoplay-policy=user-gesture-required"]);
const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
const touch = await page.context().newCDPSession(page);

const LAYERS = ["bees", "rain"] as const;
// The layers that come from what lives in the forest, and the weather: none plays in a fresh or emptied forest.
const LIVING = ["bees", "rain"] as const;
type Layer = (typeof LAYERS)[number];
interface Heard {
  bees: number;
  rabbits: number;
  rustles: number;
  croaks: number;
  levels: Record<Layer | "mix", number>;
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
  spirit: import("@little-forest/hands/spirit").Spirit;
  frogs: import("@little-forest/animals/frogs").Frogs;
  follow: import("@little-forest/look-and-sound/follow").Follow;
  sound: import("@little-forest/look-and-sound/sound").Soundscape;
  advance(ticks: number): void;
};
type Window = { littleForest: Game; heard?: { analysers: Map<string, AnalyserNode>; rustles: number; croaks: number; record(seconds: number): Promise<string> } };

const soundState = () => page.evaluate(() => (window as unknown as Window).littleForest.sound.state);
const contextState = () => page.evaluate(() => (window as unknown as Window).littleForest.sound.graph?.context.state ?? "none");

// Opens the game afresh and unlocks its sound with a touch on the strip along the bottom, where a touch does nothing
// else in the game (but its release is still a user activation); then puts an analyser on each layer, after its own
// gain, one on the whole mix, a count of the rustles, and a recorder on the whole mix. The first time, it checks the press and the release on their own.
const fingertip = { radiusX: 6, radiusY: 6 };
async function open(first = false, land = "", query = "map=48&seed=7&ticks=0"): Promise<void> {
  await page.goto(`${url}?${query}${land === "" ? "" : `&land=${land}`}`);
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
    const mix = context.createAnalyser();
    mix.fftSize = 4096;
    graph.bus.connect(mix);
    analysers.set("mix", mix);
    const tape = context.createMediaStreamDestination();
    graph.bus.connect(tape);
    const { sound } = w.littleForest;
    const rustle = sound.rustle.bind(sound);
    sound.rustle = (pan) => {
      w.heard!.rustles += 1;
      rustle(pan);
    };
    const croak = sound.croak.bind(sound);
    sound.croak = (pan) => {
      w.heard!.croaks += 1;
      croak(pan);
    };
    w.heard = {
      analysers,
      rustles: 0,
      croaks: 0,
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
async function advance(ticks: number, until = ""): Promise<void> {
  await page.evaluate(
    ([n, stop]) => {
      const { health, rabbits, advance } = (window as unknown as Window).littleForest;
      for (let t = 0; t < n; t += 1) {
        advance(1);
        if (stop === "collapsed" && health.collapsed && health.dusk >= 1) break;
        if (stop === "rabbit" && rabbits.count > 0) break;
      }
    },
    [ticks, until] as const,
  );
}

// Moves the meadow on in real time (ten ticks a second), so each tick is drawn and heard, for the seconds given.
async function play(seconds: number): Promise<void> {
  await page.evaluate(async (n) => {
    const { advance } = (window as unknown as Window).littleForest;
    for (let t = 0; t < n; t += 1) {
      advance(1);
      await new Promise((wait) => setTimeout(wait, 100));
    }
  }, seconds * 10);
}

// Leaves the bees out of what is heard, so the turn to sound goes to another.
const holdBees = () => page.evaluate(() => void Object.defineProperty((window as unknown as Window).littleForest.bees, "count", { get: () => 0 }));

// Opens a fresh game, greens the glade where she plants (a fresh forest opens mostly dirt, flowers go only on green, and
// a rabbit comes only once she has greened), plants eight flowers there and grows it three minutes (or until a rabbit
// has come). On dry land, rain leaves no pools.
async function settledRun(until = "", land = "", humless = false): Promise<void> {
  await open(false, land);
  if (humless) await holdBees();
  await page.evaluate(() => {
    const { meadow } = (window as unknown as Window).littleForest;
    const { min } = meadow.glade;
    const spots = Array.from({ length: 8 }, (_, k) => [min + 2 + (k % 4) * 2, min + 2 + Math.floor(k / 4) * 3] as const);
    for (const [x, y] of spots) meadow.green(x, y);
    for (const [x, y] of spots) meadow.plant(x, y, 0 /* a flower */);
  });
  await advance(1800, until);
}

// Records a clip of the whole mix over the seconds given, while the meadow plays on in real time, and measures the mix's
// and each voice's level (RMS) over the same seconds, and the rustles heard.
async function listen(name: string, seconds = 5): Promise<Heard> {
  await page.evaluate(() => ((window as unknown as Window).heard!.rustles = 0));
  await page.evaluate(() => ((window as unknown as Window).heard!.croaks = 0));
  const clip = page.evaluate((s) => (window as unknown as Window).heard!.record(s), seconds);
  const moving = play(seconds);
  const levels = await page.evaluate(async (n) => {
    const { analysers } = (window as unknown as Window).heard!;
    const sums = new Map<string, number>();
    const buffer = new Float32Array(4096);
    for (let k = 0; k < n; k += 1) {
      for (const [part, analyser] of analysers) {
        analyser.getFloatTimeDomainData(buffer);
        let sum = 0;
        for (const sample of buffer) sum += sample * sample;
        sums.set(part, (sums.get(part) ?? 0) + sum / buffer.length);
      }
      await new Promise((wait) => setTimeout(wait, 100));
    }
    return Object.fromEntries([...sums].map(([part, sum]) => [part, Math.sqrt(sum / n)]));
  }, seconds * 10);
  await moving;
  writeFileSync(path.join(out, `sound-${name}.webm`), Buffer.from(await clip, "base64"));
  const reading = await page.evaluate(() => {
    const { bees, rabbits } = (window as unknown as Window).littleForest;
    return { bees: bees.count, rabbits: rabbits.count, rustles: (window as unknown as Window).heard!.rustles, croaks: (window as unknown as Window).heard!.croaks };
  });
  const heard = { ...reading, levels: levels as Heard["levels"] };
  const db = (level: number) => (level > 0 ? `${(20 * Math.log10(level)).toFixed(0)} dB` : "silent");
  console.log(
    `     ${name}: ${heard.bees} bees, ${heard.rabbits} rabbits, ${heard.rustles} rustles, ${heard.croaks} croaks; heard the whole mix ${db(heard.levels.mix)}, ${LAYERS.map((layer) => `${layer} ${db(heard.levels[layer])}`).join(", ")}`,
  );
  return heard;
}

// Heard is a level a child could hear in the mix (above -60 dBFS); silent, under -75.
const HEARD = 10 ** (-60 / 20);
const SILENT = 10 ** (-75 / 20);
// Soft: the whole mix well below a level that could startle.
const SOFT = 10 ** (-30 / 20);
// Barely there: the bees' own level, before the mix is turned down.
const BARELY = 10 ** (-50 / 20);
const quietForest = (name: string, heard: Heard) => {
  for (const layer of LIVING) check(heard.levels[layer] < SILENT, `${name}: no ${layer} plays`);
  check(heard.levels.mix < SOFT, `${name}: the whole mix is soft`);
};
// Fresh: nothing lives in the forest yet, so nothing of it is heard; no bed, no music, no stream.
await open(true);
const fresh = await listen("fresh", 6);
check(fresh.bees + fresh.rabbits === 0, "a fresh forest holds no animals");
quietForest("a fresh forest", fresh);
check(fresh.levels.mix < SILENT, "a fresh forest: silent");

// Stable: bees hum where they are, barely there, and after them a long quiet.
await settledRun();
const stable = await listen("stable", 12);
check(stable.bees > 0 && stable.levels.bees > SILENT, `stable: the ${stable.bees} bees in view hum`);
check(stable.levels.bees < BARELY, "stable: so faintly it is hard to hear");
check(stable.levels.rain < SILENT, "stable: no rain, no rain heard");
const quiet = await listen("quiet", 15);
check(quiet.bees > 0 && quiet.levels.mix < SILENT && quiet.rustles + quiet.croaks === 0, `stable: then a long quiet, ${quiet.bees} bees and ${quiet.rabbits} rabbits there or no`);

// Rabbits: grown until the first rabbits come in, one runs through the grass and rustles, softly, once.
await settledRun("rabbit", "", true);
const running = await listen("rabbits", 12);
check(running.rabbits > 0 && running.rustles === 1, `rabbits: a rabbit running through grass rustles once, never a patter (${running.rustles} from ${running.rabbits} rabbits in 12 s)`);
check(running.levels.mix > SILENT && running.levels.mix < SOFT, "rabbits: it sounds, and softly");

// Rain: heard while it falls, gone when it stops.
await page.evaluate(() => (window as unknown as Window).littleForest.meadow.switchTo("rain"));
const rain = await listen("rain", 4);
check(rain.levels.rain > HEARD && rain.levels.mix < SOFT, "while it rains, the rain is heard, softly");
await page.evaluate(() => (window as unknown as Window).littleForest.meadow.switchTo("clear"));
await page.waitForTimeout(8000);
const after = await listen("after-rain", 3);
check(after.levels.rain < SILENT, "the rain stopped, it is heard no more");

// Frogs: beside a slow bend of the river, rained on now and again for twenty minutes (as seen-swamp's), frogs have come to
// the lilies. One croak is heard, faintly, however many of them puff their throats, and quiet either side of it. The bees there are
// left out of this clip: it would be their turn.
await open(false, "", "seed=7&ticks=20&foxes=0");
await holdBees();
await page.evaluate(() => {
  const { meadow, spirit, follow } = (window as unknown as Window).littleForest;
  let best = { x: 120.5, y: 120.5, score: -Infinity };
  for (let y = meadow.live.minY; y < meadow.live.maxY; y += 1) {
    for (let x = meadow.live.minX; x < meadow.live.maxX; x += 1) {
      if (!meadow.river!.slow(x + 0.5, y + 0.5)) continue;
      let many = 0;
      for (let j = -4; j <= 4; j += 1) for (let i = -3; i <= 3; i += 1) if (meadow.river!.slow(x + i + 0.5, y + j + 0.5)) many += 1;
      const score = many - 0.4 * Math.hypot(x - 120, y - 120);
      if (score > best.score) best = { x: x + 0.5, y: y + 0.5, score };
    }
  }
  const [x, y] = [best.x + (best.x > 120 ? -4 : 4), best.y + 1];
  spirit.stand(x, y);
  follow.jump(x, y);
});
await page.waitForTimeout(300);
for (let half = 0; half < 41; half += 1) {
  await page.evaluate((rains) => (window as unknown as Window).littleForest.meadow.switchTo(rains ? "rain" : "clear"), half % 9 < 3);
  await advance(300);
}
await page.evaluate(() => (window as unknown as Window).littleForest.meadow.switchTo("clear"));
// She goes to stand by a frog at home; then a croak's whole gap passes unheard, till no throat is puffing.
await page.evaluate(() => {
  const { frogs, spirit, follow } = (window as unknown as Window).littleForest;
  const frog = frogs.frogs.find(({ state }) => state === 1 /* at home */);
  if (frog === undefined) return;
  spirit.stand(frog.x, frog.y);
  follow.jump(frog.x, frog.y);
});
await page.waitForTimeout(300);
const frogs = await page.evaluate((ticks) => {
  const { frogs, advance } = (window as unknown as Window).littleForest;
  for (let t = 0; t < 2 * ticks && (t < ticks || frogs.frogs.some(({ croak }) => croak > 0)); t += 1) advance(1);
  return frogs.frogs.length;
}, CROAK_GAP * 10);
// And the last of the rain has faded.
await page.waitForTimeout(12000);
const swamp = await listen("frogs", 40);
check(frogs > 0 && swamp.croaks === 1, `frogs: one croak is heard from ${frogs} frogs in 40 s (${swamp.croaks})`);
check(swamp.levels.mix > SILENT && swamp.levels.mix < SOFT, "frogs: it sounds, and softly");

// Drought, on to collapse and dusk, on land without its own water, as seen-health's: a pool keeps the flowers and the
// animals by it through a drought (the forest is forgiving), so only land without one can empty.
await settledRun("", "dry");
const before = await page.evaluate(() => (window as unknown as Window).littleForest.bees.count);
check(before > 0, `before the drought, bees live there (${before})`);
await page.evaluate(() => {
  const { meadow } = (window as unknown as Window).littleForest;
  meadow.water.fill(0);
  meadow.restWater.fill(0);
});
await advance(6750, "collapsed");
await page.waitForTimeout(3000);
const collapsed = await listen("collapsed", 4);
check(collapsed.bees + collapsed.rabbits === 0, "the drought has emptied the forest of animals");
quietForest("an empty forest", collapsed);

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
