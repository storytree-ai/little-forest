// The rabbits run from her at first, and learn to trust her, as seen (ADR-0047 D4 to D7): builds the game and opens it at
// 1280x800 on a fixed seed with the meadow held, on the desktop (1x) and at her tablet's size (1.5 device pixel ratio, touch),
// both at once, and runs it on a tick (a tenth of a second) and a frame at a time as she plays it. Six rabbits, one of them
// young, are set out in a green glade, their grass and water kept by hand, and she walks and stands by the game's own hands.
// A strip for each step: she walks up and they run, then watch; she stands still and one creeps up; she moves and it runs; then
// between strips she stands on, unseen, till they trust her more, and they graze round her, come right up to her, and hop
// over as she arrives.
//
//   node packages/tablet/seen-trust.ts [out dir] [chrome path]
//
// Writes trust-*.jpg (with -tablet for the tablet's), and exits non-zero if a check fails. About a minute.
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "playwright";
import { build, preview } from "vite";

import { BONDED, COMING, NEARBY, STARTLED, TRUST_STEPS, TRUSTING, WATCHING, WITH_HER } from "@little-forest/animals/rabbits";
import { TICK_HZ } from "@little-forest/meadow/clock";

const [WIDTH, HEIGHT] = [1280, 800];
// What each picture shows of the screen, about her in its middle.
const CLIP = { x: 320, y: 180, width: 640, height: 440 };
const out = process.argv[2] ?? ".";
const chrome = process.argv[3] ?? "/usr/bin/google-chrome";
mkdirSync(out, { recursive: true });

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-trust-"));
await build({ root, logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const url = server.resolvedUrls?.local[0];
if (url === undefined) throw new Error("the preview server has no address");
const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-gl=angle", "--use-angle=gl-egl"] });

const failures: string[] = [];
interface Frame {
  shot: string;
  said: string;
}
interface Seen {
  trust: number;
  walking: boolean;
  rabbits: { state: number; off: number; munching: number }[];
}

async function seen(name: string, tablet: boolean): Promise<void> {
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: tablet ? 1.5 : 1, hasTouch: tablet, isMobile: tablet });
  const check = (ok: boolean, what: string): void => {
    console.log(`${ok ? "ok  " : "FAIL"} ${tablet ? "tablet" : "desktop"}: ${what}`);
    if (!ok) failures.push(what);
  };
  await page.goto(`${url}?seed=7&ticks=0&foxes=0`);
  await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
  const game = <T>(body: string): Promise<T> => page.evaluate((text) => new Function("g", text)((window as unknown as { littleForest: unknown }).littleForest), body) as Promise<T>;
  // The middle, and a clear way to it from one side.
  await game(`const { meadow, rabbits } = g; const m = meadow.size / 2;
    g.keep = () => { meadow.grass.fill(0.9); meadow.ground.fill(1); rabbits.thirst.fill(0); };
    g.keep();
    g.see = () => ({ trust: rabbits.trust, walking: g.spirit.travelling, rabbits: Array.from({ length: rabbits.count }, (_, k) => ({ state: rabbits.state[k], munching: rabbits.munching[k], off: Math.hypot(rabbits.x[k] - g.spirit.x, rabbits.y[k] - g.spirit.y) })) });
    g.spirit.stand(m - 5, m + 5); g.follow.jump(m - 5, m + 5);
    for (const [x, y] of [[0.5, 0], [2, -1.5], [-1, -2.5], [2.5, 1.5], [0, 3], [3.5, -3.5]]) { const at = meadow.room(m + x, m + y, 0.5); rabbits.crowdIn(at.x, at.y); }
    rabbits.grown[2] = 0.1;`);
  // One tick and one frame on.
  const step = (): Promise<Seen> => game<Seen>("g.keep(); g.run(0.1, 10); return g.see();");
  const walk = (x: number, y: number): Promise<void> => game(`const m = g.meadow.size / 2; g.play.tap({ x: m + ${x}, y: m + ${y}, flower: -1 });`);
  const shoot = async (): Promise<string> => {
    await page.evaluate(() => new Promise((next) => requestAnimationFrame(() => requestAnimationFrame(next))));
    return (await page.screenshot({ clip: CLIP, type: "jpeg", quality: 85 })).toString("base64");
  };
  const strip = async (what: string, frames: Frame[]): Promise<void> => {
    const [across, width, height] = [4, 480, 330];
    const sheet = await browser.newPage({ viewport: { width: across * width, height: Math.ceil(frames.length / across) * height } });
    await sheet.setContent(`<body style="margin:0;display:flex;flex-wrap:wrap;font:15px sans-serif;color:#fff">${frames.map(({ shot, said }) => `<div style="position:relative;width:${width}px;height:${height}px;box-shadow:inset 0 0 0 1px #fff"><img style="width:100%" src="data:image/jpeg;base64,${shot}"><b style="position:absolute;right:6px;bottom:4px;text-shadow:0 0 3px #000">${said}</b></div>`).join("")}</body>`);
    await sheet.screenshot({ path: path.join(out, `trust-${what}${name}.jpg`), type: "jpeg", quality: 82 });
    await sheet.close();
  };
  // Runs on `ticks` ticks at most, a picture every `every`, till `done`; what was seen each tick.
  const film = async (what: string, ticks: number, every: number, done: (now: Seen) => boolean = () => false): Promise<Seen[]> => {
    const [frames, all]: [Frame[], Seen[]] = [[], []];
    for (let tick = 0; tick < ticks; tick += 1) {
      const now = await step();
      all.push(now);
      const last = done(now);
      if (tick % every === 0 || last) frames.push({ shot: await shoot(), said: `${((tick + 1) / TICK_HZ).toFixed(1)} s` });
      if (last) break;
    }
    await strip(what, frames);
    return all;
  };
  // She stands where she is till they trust her this much.
  const trusted = async (step: number): Promise<void> => {
    await game(`for (let k = 0; k < 4000 && g.rabbits.trust < ${TRUST_STEPS[step]!.from}; k += 1) { g.keep(); g.advance(1); }`);
  };
  const has = (now: Seen, ...states: number[]): boolean => now.rabbits.some(({ state }) => states.includes(state));

  // 1. Wary.
  for (let k = 0; k < 3; k += 1) await step();
  await walk(0, 0);
  const wary = await film("1-wary", 24, 2);
  check(wary.some((now) => has(now, STARTLED)) && wary.some((now) => has(now, WATCHING)), "she walks up and they run a little way, then stop and watch her");
  // 2. Curious.
  const stood = wary.findLastIndex(({ walking }) => walking);
  const curious = await film("2-curious", 150, 5, (now) => has(now, WITH_HER));
  check(has(curious.at(-1)!, WITH_HER), `one creeps up to her ${((wary.length - 1 - stood + curious.length) / TICK_HZ).toFixed(1)} s after she stops`);
  await walk(1.5, -1);
  const sent = await film("2-sudden-move", 24, 3);
  check(sent.some((now) => has(now, STARTLED)) && sent.every((now, k) => k === 0 || now.trust >= sent[k - 1]!.trust), "a sudden move sends it back, and trust is no less");
  // 3. Grazing near.
  await trusted(NEARBY);
  await walk(-1, 1);
  const near = await film("3-grazing-near", 110, 10);
  check(Math.max(...near.map((now) => now.rabbits.filter(({ munching, off }) => munching === 1 && off < 3).length)) >= 2, "two or more graze round her feet");
  // 4. Trusting.
  await trusted(TRUSTING);
  await walk(0.5, 0.5);
  const close = await film("4-trusting", 110, 10);
  check(close.some((now) => now.rabbits.some(({ state, off }) => state === WITH_HER && off < 0.9)), "one comes right up to her");
  // 5. Bonded.
  await trusted(BONDED);
  await walk(4, -3);
  const bonded = await film("5-bonded", 110, 8);
  check(bonded.every((now) => !has(now, STARTLED)), "bonded, none runs as she comes");
  check(bonded.some((now) => has(now, COMING)) && Math.max(...bonded.map((now) => now.rabbits.filter(({ state }) => state === WITH_HER).length)) >= 2, "and two or more hop over and stay by her");
  check(bonded.at(-1)!.rabbits.length >= 6, "and none is lost");
  await page.screenshot({ path: path.join(out, `trust-6-whole${name}.jpg`), type: "jpeg", quality: 85 });
  await page.close();
}

await Promise.all([seen("", false), seen("-tablet", true)]);
await browser.close();
await server.close();
rmSync(dist, { recursive: true, force: true });
if (failures.length > 0) {
  console.log(`\n${failures.length} check(s) failed`);
  process.exit(1);
}
console.log("\nevery check passed");
