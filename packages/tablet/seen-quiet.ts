// How quiet the forest is (ADR-0051 D4): builds the game and plays it for ten minutes in real time as she does, watching
// more than tapping (a tap somewhere on the forest every twenty seconds or so), and records what the tablet would play.
// It listens from outside the game, at the audio context's own output, after the limiter, and to each sound file's voice
// as it leaves its own level, so the same run measures any build of the game. It says how much of the time is silent,
// how long the quiet stretches are, and how loud and how often each sound is heard.
//
//   node packages/tablet/seen-quiet.ts [out dir] [name] [minutes] [opening|grown] [chrome path]
//
// The forest opens as the game does; or, grown, she is in a garden of twenty-four flowers planted five minutes ago, where bees
// and rabbits live. Either way her switch turns the rain on for the fifth minute, and off again.
// Writes quiet-<name>.webm (the whole mix) and quiet-<name>.json (its reading).
import { mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { build, preview } from "vite";

import { openChrome } from "@little-forest/look-and-sound/capture-chrome";

const [out = ".", name = "play", minutes = "10", from = "opening", chrome = "/usr/bin/google-chrome"] = process.argv.slice(2);
const seconds = Number(minutes) * 60;
// Under this (dBFS, over a tenth of a second, at the output) nothing is heard, as seen-sound's SILENT.
const SILENT = -75;
// The screen's shape at half its size: what is in view, and so heard, is the same, and a computer without a graphics card
// keeps up.
const WIDTH = 640;
const HEIGHT = 400;

const root = fileURLToPath(new URL(".", import.meta.url));
const sounds = fileURLToPath(new URL("../look-and-sound/sounds/", import.meta.url));
// Each file is known in the page by its size.
const files = Object.fromEntries(readdirSync(sounds).filter((file) => file.endsWith(".mp3")).map((file) => [statSync(path.join(sounds, file)).size, file.replace(".mp3", "")]));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-quiet-"));
await build({ root, logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const url = server.resolvedUrls?.local[0];
if (url === undefined) throw new Error("the preview server has no address");

const browser = await openChrome(chrome, ["--autoplay-policy=user-gesture-required"]);
const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
const errors: string[] = [];
page.on("pageerror", (error) => errors.push(String(error)));

interface Listening {
  // For each voice (and "mix"), its mean square over each tenth of a second.
  levels: Record<string, number[]>;
  // How many times each one-shot began.
  shots: Record<string, number>;
  begin(): void;
  stop(): Promise<string>;
}
await page.addInitScript((names: Record<string, string>) => {
  const known = new WeakMap<AudioBuffer, string>();
  const heard: Listening = { levels: {}, shots: {}, begin: () => {}, stop: () => Promise.resolve("") };
  (window as unknown as { listening: Listening }).listening = heard;
  let on = false;
  const worklet = `registerProcessor("level", class extends AudioWorkletProcessor {
    sum = 0; n = 0;
    process([input]) {
      const channels = input.length || 1;
      for (const channel of input) for (const sample of channel) this.sum += sample * sample / channels;
      this.n += 128;
      if (this.n >= sampleRate / 10) { this.port.postMessage(this.sum / this.n); this.sum = this.n = 0; }
      return true;
    }
  })`;
  const meters = new Map<string, GainNode>();
  const connect = AudioNode.prototype.connect as unknown as (this: AudioNode, to: AudioNode, ...rest: number[]) => AudioNode;
  // A place to send a voice to be measured; its meter joins as soon as the worklet has loaded.
  const meter = (context: BaseAudioContext, part: string): GainNode => {
    const had = meters.get(part);
    if (had !== undefined) return had;
    const into = context.createGain();
    meters.set(part, into);
    heard.levels[part] = [];
    void loaded(context).then(() => {
      const node = new AudioWorkletNode(context, "level", { numberOfOutputs: 0 });
      node.port.onmessage = ({ data }) => on && heard.levels[part]!.push(data);
      connect.call(into, node);
    });
    return into;
  };
  let loading: Promise<void> | undefined;
  const loaded = (context: BaseAudioContext) => (loading ??= context.audioWorklet.addModule(URL.createObjectURL(new Blob([worklet], { type: "text/javascript" }))));
  const decode = AudioContext.prototype.decodeAudioData;
  AudioContext.prototype.decodeAudioData = async function (data: ArrayBuffer) {
    const part = names[data.byteLength] ?? `unknown ${data.byteLength}`;
    const buffer = await decode.call(this, data);
    known.set(buffer, part);
    return buffer;
  };
  AudioNode.prototype.connect = function (this: AudioNode, to: AudioNode, ...rest: number[]) {
    if (to === (this.context as AudioContext).destination) {
      connect.call(this, meter(this.context, "mix"));
      const tape = (this.context as AudioContext).createMediaStreamDestination();
      connect.call(this, tape);
      const chunks: Blob[] = [];
      const recorder = new MediaRecorder(tape.stream, { mimeType: "audio/webm;codecs=opus", audioBitsPerSecond: 48000 });
      recorder.ondataavailable = ({ data }) => chunks.push(data);
      heard.begin = () => {
        on = true;
        recorder.start(1000);
      };
      heard.stop = () =>
        new Promise((done) => {
          on = false;
          recorder.onstop = async () => {
            const bytes = new Uint8Array(await new Blob(chunks).arrayBuffer());
            let text = "";
            for (let k = 0; k < bytes.length; k += 0x8000) text += String.fromCharCode(...bytes.subarray(k, k + 0x8000));
            done(btoa(text));
          };
          recorder.stop();
        });
    }
    // Each file's source goes to a gain of its own, at its level in the mix.
    if (this instanceof AudioBufferSourceNode && this.buffer !== null) {
      const part = known.get(this.buffer) ?? "unknown";
      connect.call(to, meter(this.context, part));
      if (!this.loop && on) heard.shots[part] = (heard.shots[part] ?? 0) + 1;
    }
    return connect.call(this, to, ...rest);
  } as unknown as typeof AudioNode.prototype.connect;
}, files);

await page.goto(`${url}?seed=7${from === "grown" ? "&ticks=0" : ""}`);
await page.waitForFunction(() => document.querySelector("canvas") !== null && ["ready", undefined].includes(document.getElementById("title")?.dataset.state), null, { timeout: 600_000 });
await page.waitForTimeout(3000);
// Her first tap, on the title's button in a fresh forest, lets the sound begin.
await page.touchscreen.tap(WIDTH / 2, HEIGHT / 2);
await page.waitForFunction(() => (window as unknown as { listening: Listening }).listening.levels["mix"] !== undefined, null, { timeout: 60_000 });
await page.waitForTimeout(3000);
if (from === "grown") {
  // A forest already grown is held: it is moved on in real time, by the clock.
  await page.evaluate(() => {
    const { advance, meadow } = (window as unknown as { littleForest: { advance(ticks: number): void; meadow: import("@little-forest/meadow/meadow").Meadow } }).littleForest;
    const middle = meadow.size / 2;
    for (let i = -4; i <= 3; i += 1) {
      for (let j = -3; j <= 2; j += 1) {
        meadow.green(middle + i * 2, middle + j * 2);
        if ((i + j) % 2 === 0) meadow.plant(middle + i * 2, middle + j * 2, 0 /* a flower */);
      }
    }
    advance(3000);
    const from = performance.now();
    let ticked = 0;
    setInterval(() => {
      const due = Math.floor((performance.now() - from) / 100) - ticked;
      ticked += due;
      if (due > 0) advance(due);
    }, 50);
  });
}
await page.evaluate(() => (window as unknown as { listening: Listening }).listening.begin());
const began = Date.now();
for (let tap = 1; ; tap += 1) {
  const next = Math.min(seconds, tap * 20) * 1000 - (Date.now() - began);
  if (next > 0) await page.waitForTimeout(next);
  if (Date.now() - began >= seconds * 1000 - 50) break;
  // Her switch, in the top-left corner: rain, and a minute later the sun again.
  if (tap === 12 || tap === 15) await page.touchscreen.tap(20, 20);
  // Here and there round the middle, clear of the corners' buttons; the same places every run.
  await page.touchscreen.tap(WIDTH * (0.3 + 0.4 * ((tap * 0.618) % 1)), HEIGHT * (0.35 + 0.35 * ((tap * 0.382) % 1)));
}
const tape = await page.evaluate(() => (window as unknown as { listening: Listening }).listening.stop());
const { levels, shots } = await page.evaluate(() => {
  const { levels, shots } = (window as unknown as { listening: Listening }).listening;
  return { levels, shots };
});
await browser.close();
server.httpServer.close();
rmSync(dist, { recursive: true, force: true });
writeFileSync(path.join(out, `quiet-${name}.webm`), Buffer.from(tape, "base64"));

const db = (square: number): number => (square > 0 ? 10 * Math.log10(square) : -Infinity);
const round = (value: number): number | null => (Number.isFinite(value) ? Math.round(value * 10) / 10 : null);
const reading = Object.fromEntries(
  Object.entries(levels).map(([part, measured]) => {
    // A voice is measured from when it is first made: before that it was silent.
    const squares = [...Array<number>(Math.max(0, levels["mix"]!.length - measured.length)).fill(0), ...measured];
    const sounding = squares.filter((square) => db(square) >= SILENT);
    let [longest, quiet] = [0, 0];
    for (const square of squares) longest = Math.max(longest, (quiet = db(square) < SILENT ? quiet + 1 : 0));
    return [
      part,
      {
        silentPercent: round(100 * (1 - sounding.length / squares.length)),
        longestQuietSeconds: longest / 10,
        // How loud it is while it is heard at all, and at its loudest tenth of a second.
        heardDb: round(db(sounding.reduce((sum, square) => sum + square, 0) / sounding.length)),
        loudestDb: round(db(Math.max(0, ...squares))),
        ...(shots[part] === undefined ? {} : { times: shots[part] }),
      },
    ];
  }),
);
const report = { seconds: levels["mix"]!.length / 10, from, silentUnderDb: SILENT, reading, errors };
writeFileSync(path.join(out, `quiet-${name}.json`), `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify(report, null, 2));
if (errors.length > 0) process.exit(1);
