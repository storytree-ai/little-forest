// Her dances as seen (ADR-0040 D2): builds the game, opens it at 1280x800 on a fixed seed with the meadow held still, and
// plays it through Chrome's touch input. It taps the forest, and as she stops there she dances and greens (ADR-0046 D4); then the switch, for rain. It holds the clock as she
// begins to dance and steps her through half the dance, a picture each step, in one strip a dance; it reads the ground green
// as she dances, and that it rains already as she begins to dance for rain (ADR-0043 D3; seen-weather.ts shows the weather).
//
//   node packages/tablet/seen-dances.ts [out dir] [chrome path]
//
// Writes dances-frames.png, and exits non-zero if a check fails.
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "playwright";
import { Vector3 } from "three";
import { build, preview } from "vite";

import { DANCE_SECONDS, type Dance } from "@little-forest/hands/spirit";
import { createTray, type Control } from "@little-forest/hands/tray";
import { buildMeadowStage } from "@little-forest/look-and-sound/meadow-stage";
import { GREEN_GROUND, MEADOW_SIZE } from "@little-forest/meadow/meadow";

import { stood } from "./standing.ts";

const WIDTH = 1280;
const HEIGHT = 800;
const out = process.argv[2] ?? ".";
const chrome = process.argv[3] ?? "/usr/bin/google-chrome";
mkdirSync(out, { recursive: true });

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-dances-"));
await build({ root, logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const url = server.resolvedUrls?.local[0];
if (url === undefined) throw new Error("the preview server has no address");

type Point = { x: number; y: number };
type Game = {
  meadow: import("@little-forest/meadow/meadow").Meadow;
  spirit: import("@little-forest/hands/spirit").Spirit;
  freeze(held: boolean): void;
};
const failures: string[] = [];
const check = (ok: boolean, said: string) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${said}`);
  if (!ok) failures.push(said);
};

const stage = buildMeadowStage();
stage.resize(WIDTH, HEIGHT);
stage.camera.updateMatrixWorld();
const buttons = createTray().layout(WIDTH, HEIGHT);
const middleOf = (control: Control): Point => {
  const b = buttons.find((button) => button.control === control)!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};

const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ["--ignore-gpu-blocklist", "--use-gl=angle"] });
const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
const touch = await page.context().newCDPSession(page);
await page.goto(`${url}?map=48&seed=7&ticks=60`);
await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
await page.waitForTimeout(800);

const game = <T>(read: string): Promise<T> => page.evaluate((body) => new Function("g", body)((window as unknown as { littleForest: Game }).littleForest), read) as Promise<T>;
async function tap(at: Point): Promise<void> {
  await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ ...at, id: 1, radiusX: 6, radiusY: 6 }] });
  await page.waitForTimeout(80);
  await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await page.waitForTimeout(300);
}
const settled = () => page.waitForFunction(() => {
  const { spirit } = (window as unknown as { littleForest: Game }).littleForest;
  return !spirit.travelling && spirit.dancing < 0;
}, null, { timeout: 30_000 });
// Where a point of the meadow shows on the screen, on its ground.
const screen = async (x: number, y: number): Promise<Point> => {
  const p = new Vector3(x - MEADOW_SIZE / 2, await game<number>(`return g.meadow.heightAt(${x}, ${y})`), y - MEADOW_SIZE / 2).project(stage.camera);
  return { x: ((p.x + 1) / 2) * WIDTH, y: ((1 - p.y) / 2) * HEIGHT };
};
const her = async (): Promise<Point> => game<Point>("return { x: g.spirit.x, y: g.spirit.y }");

async function eachDance(): Promise<void> {
// Each dance, held and stepped through its first two beats.
const STEPS = 8;
const strips: { dance: Dance; frames: Buffer[] }[] = [];
const spots: Record<Dance, Point> = { green: { x: 27, y: 22 }, rain: { x: 24, y: 24 } };
for (const dance of ["green", "rain"] as const) {
  const spot = spots[dance];
  await tap(await screen(spot.x, spot.y));
  if (dance === "rain") {
    await stood(page);
    await tap(middleOf("weather"));
  }
  await page.waitForFunction((wanted) => {
    const g = (window as unknown as { littleForest: Game }).littleForest;
    if (g.spirit.dance !== wanted) return false;
    g.freeze(true);
    return true;
  }, dance, { timeout: 30_000, polling: "raf" });
  if (dance === "rain") check((await game<string>("return g.meadow.weather")) === "rain", "it rains already as she begins to dance for it");
  const at = await her();
  const seen = await screen(at.x, at.y);
  const cell = Math.floor(at.y) * MEADOW_SIZE + Math.floor(at.x);
  const read = () => game<{ ground: number }>(`return { ground: g.meadow.ground[${cell}] }`);
  const frames: Buffer[] = [];
  let through = await game<number>("return g.spirit.dancing");
  for (let k = 0; k < STEPS; k += 1) {
    const next = (k + 0.5) / (STEPS * 2);
    if (next > through) await game(`g.spirit.step(${(next - through) * DANCE_SECONDS})`);
    through = Math.max(through, next);
    await page.waitForTimeout(120);
    frames.push(await page.screenshot({ clip: { x: Math.round(seen.x - 70), y: Math.round(seen.y - 100), width: 140, height: 140 } }));
  }
  const during = await read();
  check(await game<boolean>(`return g.spirit.dance === "${dance}"`), `${dance}: still dancing half way`);
  if (dance === "green") check(during.ground >= GREEN_GROUND, "the ground greens as she dances");
  strips.push({ dance, frames });
  await game("g.freeze(false)");
  await settled();
}
// Every dance's strip, one above the next.
const sheet = await browser.newPage({ viewport: { width: 60 + STEPS * 150, height: strips.length * 150 }, deviceScaleFactor: 1 });
await sheet.setContent(
  `<style>body{margin:0;background:#222;font:14px sans-serif;color:#eee}div{display:flex;align-items:center;height:150px}span{width:60px;text-align:center}img{margin:5px}</style>${strips
    .map(({ dance, frames }) => `<div><span>${dance}</span>${frames.map((frame) => `<img src="data:image/png;base64,${frame.toString("base64")}">`).join("")}</div>`)
    .join("")}`,
);
await sheet.screenshot({ path: path.join(out, "dances-frames.png") });

}

await eachDance();
await browser.close();
server.httpServer.close();
rmSync(dist, { recursive: true, force: true });

if (failures.length > 0) process.exit(1);
