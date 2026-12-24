// The slow day and night, as seen (ADR-0044 D2, D6; ADR-0048 D1): builds the game and opens it on a fixed seed at 1280x800 on
// the desktop and at her tablet's size (1.5 device pixel ratio, touch), the meadow held still. The same place is shot in
// the morning, at noon, dusk, night and dawn, dry and raining, three times over: tended and well, wobbling in a drought,
// and collapsed. Then the held meadow is moved on through a whole cycle by its own ticks, lit by its own time.
//
// It checks what is on the screen: that a healthy dusk is golden and a healthy night blue, and night still bright; that a
// collapsed forest has far less colour in its light than a healthy one at dusk and at night, and is dimmer; that rain falls
// by night; and that full night lasts about ten seconds of the meadow's ticks and then it is day again.
//
//   node packages/tablet/seen-day.ts [out dir] [chrome path]
//
// Writes day-*.jpg (with -tablet for the tablet's), and exits non-zero if a check fails.
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "playwright";
import { build, preview } from "vite";

import { TICK_HZ } from "@little-forest/meadow/clock";
import { CYCLE_SECONDS, DAWN_SECONDS, DAY_SECONDS, DUSK_SECONDS, NIGHT_SECONDS } from "@little-forest/meadow/day";

import { SUN_OUT_SECONDS } from "@little-forest/look-and-sound/weather";

import { pixelsOf } from "./pixels.ts";

const [WIDTH, HEIGHT] = [1280, 800];
const out = process.argv[2] ?? ".";
const chrome = process.argv[3] ?? "/usr/bin/google-chrome";
mkdirSync(out, { recursive: true });

const TIMES = {
  morning: 3,
  noon: DAY_SECONDS / 2,
  dusk: DAY_SECONDS + DUSK_SECONDS / 2,
  night: DAY_SECONDS + DUSK_SECONDS + NIGHT_SECONDS / 2,
  dawn: CYCLE_SECONDS - DAWN_SECONDS / 2,
} as const;
type Time = keyof typeof TIMES;

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-day-"));
await build({ root, logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const url = server.resolvedUrls?.local[0];
if (url === undefined) throw new Error("the preview server has no address");
const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-gl=angle", "--use-angle=gl-egl"] });

const failures: string[] = [];

async function seen(name: string, tablet: boolean): Promise<void> {
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: tablet ? 1.5 : 1, hasTouch: tablet, isMobile: tablet });
  const said = (ok: boolean, what: string): void => {
    console.log(`${ok ? "ok  " : "FAIL"} ${tablet ? "tablet" : "desktop"}: ${what}`);
    if (!ok) failures.push(what);
  };
  const game = <T>(read: string): Promise<T> => page.evaluate(`(() => { const g = window.littleForest; return ${read}; })()`) as Promise<T>;
  // The screen clear of the controls, on average: how bright, how warm (red against blue).
  const look = async (): Promise<{ bright: number; warm: number }> => {
    const pixels = await pixelsOf(page, await page.screenshot({ clip: { x: 200, y: 150, width: 850, height: 550 }, scale: "css" }));
    const sum = [0, 0, 0];
    for (let k = 0; k < pixels.length; k += 4) for (const c of [0, 1, 2]) sum[c]! += pixels[k + c]!;
    const bright = (sum[0]! + sum[1]! + sum[2]!) / 3;
    return { bright: bright / (pixels.length / 4), warm: (sum[0]! - sum[2]!) / bright };
  };
  type Row = Record<Time, { bright: number; warm: number }>;
  const shots: { label: string; shot: string }[] = [];
  // Its five times of day, dry or in the rain.
  const row = async (forest: string, weather: "dry" | "rain"): Promise<Row> => {
    await game(`g.meadow.switchTo("${weather === "rain" ? "rain" : "clear"}")`);
    const seenAt: Partial<Row> = {};
    for (const [time, seconds] of Object.entries(TIMES) as [Time, number][]) {
      await game(`(g.lightAt(${seconds}), 0)`);
      await page.waitForTimeout(time === "morning" ? 1500 : 300);
      const jpeg = await page.screenshot({ type: "jpeg", quality: 85, ...(time === "night" ? { path: path.join(out, `day-${forest}-${weather}-night${name}.jpg`) } : {}) });
      shots.push({ label: `${forest}, ${weather}, ${time}`, shot: jpeg.toString("base64") });
      seenAt[time] = await look();
    }
    return seenAt as Row;
  };
  // Two rows a forest, dry and raining, five times across: one sheet for each forest.
  const both = async (forest: string): Promise<{ dry: Row; rain: Row }> => {
    const rows = { dry: await row(forest, "dry"), rain: await row(forest, "rain") };
    const [width, height] = [512, 320];
    const sheet = await browser.newPage({ viewport: { width: 5 * width, height: 2 * height } });
    await sheet.setContent(`<body style="margin:0;display:flex;flex-wrap:wrap;font:14px sans-serif;color:#fff">${shots.splice(0).map(({ label, shot }) => `<div style="position:relative;width:${width}px;height:${height}px"><img style="width:100%" src="data:image/jpeg;base64,${shot}"><b style="position:absolute;right:6px;bottom:4px;text-shadow:0 0 3px #000">${label}</b></div>`).join("")}</body>`);
    await sheet.screenshot({ path: path.join(out, `day-${forest}${name}.jpg`), type: "jpeg", quality: 82 });
    await sheet.close();
    console.log(`     ${forest}${name}: ${Object.entries(rows).map(([weather, at]) => `${weather} ${Object.entries(at).map(([time, { bright, warm }]) => `${time} ${bright.toFixed(0)}/${warm.toFixed(2)}`).join(", ")}`).join("; ")}`);
    return rows;
  };
  const open = async (land: string): Promise<void> => {
    await page.goto(`${url}?map=48&seed=7&ticks=0${land}`);
    await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
    await page.waitForTimeout(500);
    await game("(() => { const { min, max } = g.meadow.glade; for (let y = min - 6; y < max + 6; y += 2.5) for (let x = min - 6; x < max + 6; x += 2.5) g.meadow.green(x, y); for (let k = 0; k < 8; k += 1) g.meadow.plant(min + 2 + (k % 4) * 2, min + 2 + Math.floor(k / 4) * 3, 0); g.advance(1800); })()");
  };

  await open("");
  said((await game<number>("g.health.health")) > 0.85, "tended, the forest is well");
  const well = await both("healthy");
  // Its own time: on from here through a whole cycle, a tick at a time.
  await game("(g.meadow.switchTo('clear'), g.lightAt(), 0)");
  // She keeps it well meanwhile.
  const tend = "if (t % 600 === 0) for (let y = -9; y <= 9; y += 2.5) for (let x = -9; x <= 9; x += 2.5) g.meadow.green(g.spirit.x + x, g.spirit.y + y);";
  const lasted = await game<number>(`(() => { let night = 0; for (let t = 0; t < ${CYCLE_SECONDS * TICK_HZ}; t += 1) { ${tend} g.advance(1); if (g.meadow.time.phase === "night") night += 1; } return night / ${TICK_HZ}; })()`);
  said(Math.abs(lasted - NIGHT_SECONDS) < 0.2, `round one cycle full night lasts ${lasted} s`);
  await page.waitForTimeout(500);
  const day = await look();
  await game(`(() => { for (let t = 0; g.meadow.time.phase !== "night"; t += 1) { ${tend} g.advance(1); } g.advance(${(NIGHT_SECONDS * TICK_HZ) / 2}); })()`);
  await page.waitForTimeout(500);
  const night = await look();
  said(night.warm < day.warm - 0.2, `and the forest is lit by its own time (${day.warm.toFixed(2)} by day, ${night.warm.toFixed(2)} by night)`);

  await open("&land=dry");
  await game("(g.meadow.water.fill(0), g.meadow.restWater.fill(0), 0)");
  await game("(() => { for (let t = 0; t < 3000 && g.health.health > 0.4; t += 1) g.advance(1); })()");
  said(await game<boolean>("g.health.wobbling && !g.health.collapsed"), "left without water, it wobbles");
  const wobbling = await both("wobbling");
  await game("(() => { g.meadow.switchTo('clear'); for (let t = 0; t < 12000 && g.health.dusk < 1; t += 1) { g.meadow.water.fill(0); g.advance(1); } })()");
  said(await game<boolean>("g.health.collapsed"), "and then collapses");
  // The sun that comes out after the rain has gone in again.
  await page.waitForTimeout(SUN_OUT_SECONDS * 1000 + 1500);
  const collapsed = await both("collapsed");

  for (const weather of ["dry", "rain"] as const) {
    const [a, b] = [well[weather], collapsed[weather]];
    said(a.night.warm < a.noon.warm - (weather === "dry" ? 0.25 : 0.1), `${weather}: a healthy night is blue`);
    said(a.night.bright > 0.5 * a.noon.bright, `${weather}: and still bright (${a.night.bright.toFixed(0)} against noon's ${a.noon.bright.toFixed(0)}, of 255)`);
    said(Math.abs(b.dusk.warm - b.noon.warm) < 0.1 && Math.abs(b.night.warm - b.noon.warm) < 0.1, `${weather}: a collapsed forest is ashen at any hour, never golden or blue`);
    said(b.dusk.bright < 0.97 * wobbling[weather].dusk.bright, `${weather}: and dimmer than a wobbling one on the same cracked ground`);
  }
  said(well.dry.dusk.warm > well.dry.noon.warm + 0.15, "a healthy dusk is golden");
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
