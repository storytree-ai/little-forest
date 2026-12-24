// Light water and terrain, as seen (ADR-0038 D5): builds the game and opens it at 1280x800 on a fixed seed with the
// meadow held still, once in a desktop browser and once tablet-emulated (1.5 device pixel ratio, touch). It shoots the
// fresh forest, the thin stream flowing in from the left of her screen with green round it; walks her to
// low ground in sight, has her dance for rain there three times and lets it fall (window.littleForest.advance), and shoots the rain pooled in the land's low ground; then moves the meadow on a few minutes with no rain and shoots the pools again, smaller. It checks the meadow
// (the stream open water from the start with green round it, pools in view after the rain, fewer pooled cells later
// but not yet gone, the water lower than the land left dry and most of the land dry, ADR-0039) and the pictures (blue at the stream and at a pool).
//
//   node packages/tablet/seen-land.ts [out dir] [chrome path]
//
// Writes land-*.jpg and a close look at a pool (with -tablet for the tablet's), and exits non-zero if a check fails.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium, type Page } from "playwright";
import { Vector3 } from "three";
import { build, preview } from "vite";

import { createTray } from "@little-forest/hands/tray";
import { buildMeadowStage } from "@little-forest/look-and-sound/meadow-stage";
import { TICK_HZ } from "@little-forest/meadow/clock";
import { GREEN_GROUND, MEADOW_SIZE, SPELL_SECONDS } from "@little-forest/meadow/meadow";

const WIDTH = 1280;
const HEIGHT = 800;
const SEED = 7;
const SECOND = TICK_HZ;
const MINUTE = 60 * TICK_HZ;
const out = process.argv[2] ?? ".";
const chrome = process.argv[3] ?? "/usr/bin/google-chrome";

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-land-"));
await build({ root, logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const url = server.resolvedUrls?.local[0];
if (url === undefined) throw new Error("the preview server has no address");

const failures: string[] = [];
const check = (ok: boolean, said: string) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${said}`);
  if (!ok) failures.push(said);
};

type Point = { x: number; y: number };
const stage = buildMeadowStage();
stage.resize(WIDTH, HEIGHT);
stage.camera.updateMatrixWorld();
const screen = (x: number, y: number): Point => {
  const p = new Vector3(x - MEADOW_SIZE / 2, 0, y - MEADOW_SIZE / 2).project(stage.camera);
  return { x: ((p.x + 1) / 2) * WIDTH, y: ((1 - p.y) / 2) * HEIGHT };
};
const inView = (at: Point, margin = 20) => at.x > margin && at.y > margin && at.x < WIDTH - margin && at.y < HEIGHT - margin;
const tray = createTray().layout(WIDTH, HEIGHT);
const rainButton = tray.find((button) => button.control === "rain")!;
const rain: Point = { x: rainButton.x + rainButton.width / 2, y: rainButton.y + rainButton.height / 2 };

type Game = { meadow: import("@little-forest/meadow/meadow").Meadow; spirit: import("@little-forest/hands/spirit").Spirit; advance(ticks: number): void };

async function play(name: string, tablet: boolean): Promise<void> {
  const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ["--ignore-gpu-blocklist", "--use-gl=angle"] });
  const page: Page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: tablet ? 1.5 : 1, hasTouch: tablet, isMobile: tablet });
  await page.goto(`${url}?map=48&seed=${SEED}&ticks=60`);
  await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
  await page.waitForTimeout(800);
  const game = <T>(read: string): Promise<T> => page.evaluate((body) => new Function("g", `return ${body}`)((window as unknown as { littleForest: Game }).littleForest), read) as Promise<T>;
  const advance = async (ticks: number): Promise<void> => {
    await page.evaluate((n) => (window as unknown as { littleForest: Game }).littleForest.advance(n), ticks);
    await page.waitForTimeout(500);
  };
  const touch = tablet ? await page.context().newCDPSession(page) : undefined;
  const tap = async (at: Point): Promise<void> => {
    if (touch === undefined) await page.mouse.click(at.x, at.y);
    else {
      await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ ...at, id: 1, radiusX: 6, radiusY: 6 }] });
      await page.waitForTimeout(80);
      await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    }
    await page.waitForTimeout(300);
  };
  // Shoots the game as she sees it, and returns its pixels (at CSS size) for their colours to be read.
  const shot = async (picture: string): Promise<number[]> => {
    writeFileSync(path.join(out, `land-${picture}${name}.jpg`), await page.screenshot({ type: "jpeg", quality: 85 }));
    const png = await page.screenshot({ scale: "css" });
    return page.evaluate(async (data) => {
      const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const context = canvas.getContext("2d")!;
      context.drawImage(bitmap, 0, 0);
      return Array.from(context.getImageData(0, 0, bitmap.width, bitmap.height).data);
    }, png.toString("base64"));
  };
  // Blue's share of the colour in a disc of the screen.
  const blue = (pixels: number[], at: Point, radius: number): number => {
    let [sum, n] = [0, 0];
    for (let y = Math.round(at.y - radius); y <= at.y + radius; y += 1) {
      for (let x = Math.round(at.x - radius); x <= at.x + radius; x += 1) {
        if ((x - at.x) ** 2 + (y - at.y) ** 2 > radius * radius) continue;
        const k = (y * WIDTH + x) * 4;
        sum += pixels[k + 2]! / (pixels[k]! + pixels[k + 1]! + pixels[k + 2]! + 1);
        n += 1;
      }
    }
    return sum / n;
  };
  // The pooled cells in view, as discs' middles.
  const poolsInView = async (): Promise<Point[]> =>
    (await game<[number, number][]>("g.meadow.pools.map((pool) => [pool.points[0], pool.points[1]])")).map(([x, y]) => screen(x, y)).filter((at) => inView(at, 40));

  // A fresh forest: the stream in from the left of her screen, green round it.
  const stream = (await game<number[]>("g.meadow.stream.points")).flatMap((_, k, points) => (k % 2 === 0 ? [screen(points[k]!, points[k + 1]!)] : []));
  const streamInView = stream.filter((at) => inView(at, 30));
  check(streamInView.length >= 8, `${name || "desktop"}: the stream runs into view (${streamInView.length} of its points)`);
  check(stream[0]!.x < 0, "from past the left edge of her screen");
  const greenRound = await game<number>(`(() => { let [green, near] = [0, 0]; const m = g.meadow; for (let c = 0; c < m.size * m.size; c += 1) { if (m.open[c]) continue; const x = c % m.size + 0.5, y = Math.floor(c / m.size) + 0.5; let d = Infinity; const p = m.stream.points; for (let k = 0; k < p.length; k += 2) d = Math.min(d, Math.hypot(p[k] - x, p[k + 1] - y)); if (d < 2) { near += 1; if (m.ground[c] >= ${GREEN_GROUND}) green += 1; } } return green / near; })()`);
  check(greenRound > 0.8, `green round the stream (${(greenRound * 100).toFixed(0)}% of the ground beside it)`);
  check((await game<number>("g.meadow.pools.length")) === 0, "no pools yet");
  const fresh = await shot("1-fresh");
  const streamMiddle = streamInView[Math.floor(streamInView.length / 2)]!;
  check(blue(fresh, streamMiddle, 4) > 0.4, `the stream shows blue on screen (${blue(fresh, streamMiddle, 4).toFixed(3)} blue's share)`);

  // Rain falls near her (ADR-0040 D2): she walks to the lowest ground in sight, well off the stream, and dances for it
  // there three times, a spell after a spell, and the sky clears.
  const low = await game<[number, number][]>(`(() => { const m = g.meadow, p = m.stream.points, found = []; for (let c = 0; c < m.size * m.size; c += 1) { const x = c % m.size + 0.5, y = Math.floor(c / m.size) + 0.5; let d = Infinity; for (let k = 0; k < p.length; k += 2) d = Math.min(d, Math.hypot(p[k] - x, p[k + 1] - y)); if (d > 5 && m.fits(x, y, 0.4)) found.push([m.height[c], x, y]); } return found.sort((a, b) => a[0] - b[0]).map(([, x, y]) => [x, y]); })()`);
  const hollow = low.map(([x, y]) => screen(x, y)).find((at) => at.x > 250 && at.x < WIDTH - 250 && at.y > 200 && at.y < HEIGHT - 200)!;
  const settled = async (): Promise<void> => {
    await page.waitForFunction(() => {
      const { spirit } = (window as unknown as { littleForest: Game }).littleForest;
      return !spirit.travelling && spirit.dancing < 0;
    }, null, { timeout: 20_000 });
  };
  await tap(hollow);
  await settled();
  for (let dance = 0; dance < 3; dance += 1) {
    await tap(rain);
    await settled();
    await advance((SPELL_SECONDS + 1) * SECOND);
  }
  check((await game<string>("g.meadow.weather")) === "clear", "the rain has stopped");
  const pools = await poolsInView();
  const pooled = await game<number>("g.meadow.pools.length");
  check(pools.length >= 4, `rain pooled in the low ground in view (${pools.length} pooled cells in view, ${pooled} in all)`);
  // The fourth round's water pools and floods (ADR-0039): her rain gathers in the low ground, lower on average
  // than the land left dry, and most of the land stays dry.
  const [land, wetHeight, dryHeight] = await game<[number, number, number]>(`(() => { const m = g.meadow; let [n, wet, wetSum, drySum] = [0, 0, 0, 0]; for (let c = 0; c < m.size * m.size; c += 1) { const x = c % m.size + 0.5 - m.size / 2, y = Math.floor(c / m.size) + 0.5 - m.size / 2; if (Math.abs(x) > 21 || Math.abs(y) > 21) continue; n += 1; wet += m.open[c]; if (m.open[c]) wetSum += m.height[c]; else drySum += m.height[c]; } return [wet / n, wetSum / wet, drySum / (n - wet)]; })()`);
  check(wetHeight < dryHeight, `the water lies in the low ground (its ground ${wetHeight.toFixed(3)} high on average, the dry land's ${dryHeight.toFixed(3)})`);
  check(land < 0.5, `and most of the land stays dry (${(land * 100).toFixed(1)}% of it under water)`);
  const rained = await shot("2-rain-pooled");
  const pool = pools[0]!;
  check(blue(rained, pool, 5) > blue(fresh, pool, 5) + 0.05, `a pool shows blue where there was ground (${blue(fresh, pool, 5).toFixed(3)} → ${blue(rained, pool, 5).toFixed(3)})`);

  // A few minutes with no rain: the pools dry very slowly, smaller but still there.
  await advance(3 * MINUTE);
  const later = await game<number>("g.meadow.pools.length");
  check(later > 0 && later < pooled, `three minutes on, the pools are smaller but still there (${pooled} → ${later} cells)`);
  await shot("3-three-minutes-later");
  const close = { x: Math.max(0, Math.min(WIDTH - 480, pool.x - 240)), y: Math.max(0, Math.min(HEIGHT - 300, pool.y - 150)), width: 480, height: 300 };
  await page.screenshot({ path: path.join(out, `land-4-pool-close${name}.png`), clip: close });
  await browser.close();
}

await play("", false);
await play("-tablet", true);
server.httpServer.close();
rmSync(dist, { recursive: true, force: true });
if (failures.length > 0) {
  console.log(`${failures.length} check(s) failed`);
  process.exit(1);
}
