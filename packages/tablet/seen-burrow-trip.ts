// A rabbit's trip into its burrow and out of it, frame by frame (increment_f6f65fa3f386; Mick, voice.note_6bff9137f4b4:
// "the rabbit going into its burrow looks buggy"): builds the game, opens it at 1280x800 on a fixed seed with the meadow
// held still, once at 1x and once at her tablet's 1.5 device pixel ratio, digs a burrow where a rabbit would, and
// sets one rabbit on its way home to rest down two cells off it, from each of two sides: before its mouth, and behind its bank. The game
// itself takes the rabbit home, down, and up again. Each tick of the last of the way in, and of the way out, is shot
// close and laid out in one strip, read left to right and down.
//
//   node packages/tablet/seen-burrow-trip.ts [out dir] [chrome path]
//
// Writes trip-<side>-in.png and trip-<side>-out.png (with -tablet for the tablet's), and exits non-zero if a check fails.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "playwright";
import { Vector3 } from "three";
import { build, preview } from "vite";

import { BURROW_REACH, RESTING } from "@little-forest/animals/rabbits";
import { buildMeadowStage } from "@little-forest/look-and-sound/meadow-stage";
import { BURROW_RADIUS, glade, MEADOW_SIZE } from "@little-forest/meadow/meadow";

const WIDTH = 1280;
const HEIGHT = 800;
const out = process.argv[2] ?? ".";
const chrome = process.argv[3] ?? "/usr/bin/google-chrome";
// Each frame's picture: this many CSS pixels a side round the burrow, drawn ZOOM times as big in the strip.
const SIDE = 130;
const ZOOM = 2;
const ACROSS = 7;

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-seen-"));
await build({ root, logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const url = server.resolvedUrls?.local[0];
if (url === undefined) throw new Error("the preview server has no address");
const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ["--ignore-gpu-blocklist", "--use-gl=angle"] });

const failures: string[] = [];
const report = (ok: boolean, said: string) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${said}`);
  if (!ok) failures.push(said);
};

const stage = buildMeadowStage();
stage.resize(WIDTH, HEIGHT);
stage.camera.updateMatrixWorld();
const screen = (x: number, y: number, lift = 0) => {
  const p = new Vector3(x - MEADOW_SIZE / 2, lift, y - MEADOW_SIZE / 2).project(stage.camera);
  return { x: ((p.x + 1) / 2) * WIDTH, y: ((1 - p.y) / 2) * HEIGHT };
};
const { min, max } = glade(MEADOW_SIZE);
const middle = (min + max) / 2;

type Step = { under: number; state: number; drawn: number; away: number };
// Each trip on its own page, all at once.
const trips = ([["", 1], ["-tablet", 1.5]] as const).flatMap(([name, scale]) => ([["mouth", 2], ["behind", -2]] as const).map(([side, off]) => ({ name, scale, side, off })));
await Promise.all(
  trips.map(async ({ name, scale, side, off }) => {
    const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: scale, hasTouch: true, isMobile: true });
    await page.goto(`${url}?map=48&seed=7&ticks=0`);
    await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
    await page.waitForTimeout(800);
    const game = <T>(body: string, a: unknown = null): Promise<T> =>
      page.evaluate(([text, arg]) => new Function("g", "a", text)((window as unknown as { littleForest: unknown }).littleForest, arg), [body, a] as const) as Promise<T>;
    const settled = (): Promise<void> =>
      page.evaluate(async () => {
        const from = performance.now();
        for (let frame = 0; frame < 4 || performance.now() - from < 120; frame += 1) await new Promise((next) => requestAnimationFrame(next));
      });
    const step = () => game<Step>("g.advance(1); const r = g.rabbits, b = g.meadow.burrows[0]; return { under: r.under[0], state: r.state[0], drawn: g.drawn().rabbits, away: Math.hypot(r.x[0] - b.x, r.y[0] - b.y) };");

    const burrow = await game<{ x: number; y: number; h: number }>(
      `const [m, radius, reach, low, high, off, resting] = a;
      g.showBees(false);
      const { meadow, rabbits } = g;
      meadow.grass.fill(0.9);
      const chosen = meadow.higherGround(m + 1, m + 1, radius + 0.1, reach, (x, y) => x >= low && y >= low && x <= high && y <= high);
      meadow.dig(chosen.x, chosen.y);
      // Down the hill from it, as its mouth faces, or (off below 0) up behind it.
      const s = 0.3, h = (x, y) => meadow.heightAt(x, y);
      const dx = h(chosen.x - s, chosen.y) - h(chosen.x + s, chosen.y), dy = h(chosen.x, chosen.y - s) - h(chosen.x, chosen.y + s), long = Math.hypot(dx, dy) || 1;
      const rabbit = rabbits.crowdIn(chosen.x + (dx / long) * off, chosen.y + (dy / long) * off);
      rabbits.home[rabbit] = 0;
      rabbits.state[rabbit] = resting;
      [rabbits.spotX[rabbit], rabbits.spotY[rabbit]] = [chosen.x, chosen.y];
      return { ...chosen, h: h(chosen.x, chosen.y) };`,
      [middle, BURROW_RADIUS, BURROW_REACH, min + 0.5, max - 1.5, off, RESTING],
    );
    const at = screen(burrow.x, burrow.y, burrow.h + 0.1);
    const clip = { x: Math.round(at.x - SIDE / 2), y: Math.round(at.y - SIDE / 2), width: SIDE, height: SIDE };
    const shoot = async (): Promise<string> => {
      await settled();
      return (await page.screenshot({ clip })).toString("base64");
    };
    const strip = async (what: string, frames: { shot: string; said: string }[]): Promise<void> => {
      const sheet = await browser.newPage({ viewport: { width: ACROSS * SIDE * ZOOM, height: Math.ceil(frames.length / ACROSS) * SIDE * ZOOM } });
      await sheet.setContent(`<body style="margin:0;display:flex;flex-wrap:wrap;font:14px sans-serif;color:#fff">${frames.map(({ shot, said }) => `<div style="position:relative;width:${SIDE * ZOOM}px;height:${SIDE * ZOOM}px;outline:1px solid #fff"><img style="width:100%" src="data:image/png;base64,${shot}"><b style="position:absolute;left:4px;top:4px;text-shadow:0 0 3px #000">${said}</b></div>`).join("")}</body>`);
      writeFileSync(path.join(out, `trip-${side}-${what}${name}.png`), await sheet.screenshot());
      await sheet.close();
    };

    // In: every tick from when it is a cell and a bit off till a tick after it is out of sight.
    let now = await step();
    for (let k = 0; k < 200 && now.away > 1.6; k += 1) now = await step();
    const into: { shot: string; said: string }[] = [];
    for (let k = 0; k < 40; k += 1) {
      into.push({ shot: await shoot(), said: `${into.length} in ${now.under.toFixed(2)}` });
      if (now.under >= 1) break;
      now = await step();
    }
    report(now.under === 1 && now.state === RESTING, `it went home from ${side} and down (${into.length} frames)${name}`);
    await settled();
    report((await game<number>("return g.drawn().rabbits")) === 0, `down it, not drawn${name}`);
    await strip("in", into);

    // Out: from a tick before it shows till a second after it is up.
    for (let k = 0; k < 400 && now.under >= 1; k += 1) now = await step();
    const upAt: { shot: string; said: string }[] = [];
    for (let k = 0, up = 0; k < 40 && up < 10; k += 1) {
      upAt.push({ shot: await shoot(), said: `${upAt.length} in ${now.under.toFixed(2)}` });
      if (now.under === 0) up += 1;
      now = await step();
    }
    report(now.under === 0 && now.state !== RESTING, `and it came up again (${upAt.length} frames)${name}`);
    await strip("out", upAt);
    await page.close();
  }),
);

await browser.close();
await new Promise<void>((resolve) => server.httpServer.close(() => resolve()));
rmSync(dist, { recursive: true, force: true });
if (failures.length > 0) {
  console.error(`${failures.length} check(s) failed`);
  process.exit(1);
}
