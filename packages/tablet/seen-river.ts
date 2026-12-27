// The river, as seen (ADR-0046 D1): builds the game and opens it on two seeds, at 1280x800 on the desktop and at her tablet's 1.5
// pixel ratio, the meadow held. It shoots where she starts; the river nearest there, on an ordinary day, after three minutes of
// rain, and after a long drought; its uphill end, as near the mountains as she can walk; its low end; stones across it; and a
// long walk along it from the one to the other, a picture every screen or so, side by side. It checks the game's state: that the
// river is in her sight in every picture of it, running, higher after the rain and nearly dry after the drought; and that the
// water is blue on screen, and a tap on its bank in the mountains sends her there, however high the land.
//
//   node packages/tablet/seen-river.ts [out dir] [chrome path] [--profiles desktop|tablet] [--seeds 7,5]
//
// Writes river-<seed>-*.jpg (with -tablet for the tablet's), and exits non-zero if a check fails.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { chromium, type Page } from "playwright";
import { build, preview } from "vite";

import { TICK_HZ } from "@little-forest/meadow/clock";

import { pixelsOf } from "./pixels.ts";

const [WIDTH, HEIGHT] = [1280, 800];
const MINUTE = 60 * TICK_HZ;
const { positionals, values } = parseArgs({ allowPositionals: true, options: { profiles: { type: "string" }, seeds: { type: "string", default: "7,2" } } });
const out = positionals[0] ?? ".";
const chrome = positionals[1] ?? "/usr/bin/google-chrome";
mkdirSync(out, { recursive: true });

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-river-"));
await build({ root, logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const url = server.resolvedUrls?.local[0];
if (url === undefined) throw new Error("the preview server has no address");
const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-gl=angle", "--use-angle=gl-egl"] });

const failures: string[] = [];
const check = (ok: boolean, said: string): void => {
  console.log(`${ok ? "ok  " : "FAIL"} ${said}`);
  if (!ok) failures.push(said);
};

async function profile(seed: number, tablet: boolean): Promise<void> {
  const tail = tablet ? "-tablet" : "";
  const said = `seed ${seed}${tail}`;
  const context = await browser.newContext({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: tablet ? 1.5 : 1, hasTouch: tablet });
  const page: Page = await context.newPage();
  page.on("pageerror", (error) => check(false, `${said}: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error" && !/404|radius is NaN/.test(message.text())) check(false, `${said}: ${message.text()}`);
  });
  await page.goto(`${url}?seed=${seed}&ticks=20&fps=0`);
  await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
  const game = <T>(read: string): Promise<T> => page.evaluate(`(() => { const g = window.littleForest; return ${read}; })()`) as Promise<T>;
  const shot = async (name: string): Promise<Buffer> => {
    await page.waitForTimeout(500);
    const picture = await page.screenshot({ type: "jpeg", quality: 88 });
    if (name !== "") writeFileSync(path.join(out, `river-${seed}-${name}${tail}.jpg`), picture);
    return picture;
  };
  const stand = async (x: number, y: number): Promise<void> => {
    await game(`(g.spirit.stand(${x}, ${y}), g.follow.jump(${x}, ${y}), 0)`);
    await page.waitForTimeout(250);
  };
  // Two cells off the river's bank, at y down the map, on the side toward where she starts.
  const beside = async (y: number, off = 3.4): Promise<void> => {
    const x = await game<number>(`g.meadow.river.courseAt(${y})`);
    await stand(x + (x > 120 ? -off : off), y);
  };
  const state = () => game<{ level: number; deep: number; near: number }>("(() => { const m = g.meadow; let deep = 0; for (let y = m.live.minY; y < m.live.maxY; y += 1) for (let x = m.live.minX; x < m.live.maxX; x += 1) if (m.river.within(x + 0.5, y + 0.5)) deep = Math.max(deep, m.depth[y * m.size + x]); return { level: m.riverLevel, deep, near: m.nearestWater(g.spirit.x, g.spirit.y)?.distance ?? Infinity }; })()");
  // How much of a picture is water: plainly bluer than it is red.
  const blue = async (picture: Buffer): Promise<number> => {
    const data = await pixelsOf(page, picture);
    let [wet, all] = [0, 0];
    for (let k = 0; k < data.length; k += 4 * 7) {
      all += 1;
      if (data[k + 2]! > data[k]! + 50 && data[k + 2]! > data[k + 1]! + 12) wet += 1;
    }
    return wet / all;
  };

  await shot("start");
  await beside(120);
  const opened = await state();
  check(opened.near < 6 && opened.deep > 0.2, `${said}: the river runs near her (${opened.deep.toFixed(2)} deep, ${opened.near.toFixed(1)} cells off)`);
  const wide = await blue(await shot("near"));
  check(wide > 0.02, `${said}: and is blue on screen (${(wide * 100).toFixed(1)}%)`);

  const { min, max } = await game<{ min: number; max: number }>("({ min: g.meadow.reach.min, max: g.meadow.reach.max })");
  await beside(min);
  check((await blue(await shot("uphill"))) > 0.01, `${said}: it comes down from the mountains`);
  // A tap up there finds the land, high as it is.
  const from = await game<{ x: number; y: number }>("({ x: g.spirit.x, y: g.spirit.y })");
  await page.mouse.click(WIDTH * 0.42, HEIGHT * 0.66);
  await page.waitForFunction("!window.littleForest.spirit.travelling", null, { timeout: 30_000 });
  const walked = await game<{ x: number; y: number }>("({ x: g.spirit.x, y: g.spirit.y })");
  const [across, down] = [((0.42 - 0.5) * 22) / Math.SQRT2, ((0.66 - 0.5) * 13.75) / Math.sin((50 * Math.PI) / 180) / Math.SQRT2];
  const off = Math.hypot(walked.x - from.x - across - down, walked.y - from.y + across - down);
  check(off < 2.5, `${said}: a tap there walks her where she tapped, but for the rise of the land (${off.toFixed(1)} cells)`);
  await beside(max);
  await shot("low");
  const crossing = await game<{ x: number; y: number }>("g.meadow.river.crossings.reduce((a, b) => (Math.abs(b.y - 120) < Math.abs(a.y - 120) ? b : a))");
  await stand(crossing.x + (crossing.x > 120 ? -3.5 : 3.5), crossing.y);
  await shot("stones");

  // The long walk, a picture every 14 cells down the map, small, side by side.
  const strip: string[] = [];
  for (let y = min; y <= max; y += 16) {
    await beside(y, 1);
    strip.push((await shot("")).toString("base64"));
  }
  const sheet = await context.newPage();
  await sheet.setContent(`<body style="margin:0;display:grid;grid-template-columns:repeat(4,320px);background:#fff">${strip.map((data) => `<img width=320 src="data:image/jpeg;base64,${data}">`).join("")}</body>`);
  await sheet.waitForTimeout(300);
  writeFileSync(path.join(out, `river-${seed}-walk${tail}.jpg`), await sheet.locator("body").screenshot({ type: "jpeg", quality: 85 }));
  await sheet.close();

  await beside(120);
  await game("(g.meadow.switchTo('rain'), g.advance(" + 3 * MINUTE + "), 0)");
  await shot("raining");
  const risen = await state();
  check(risen.deep > opened.deep + 0.1, `${said}: three minutes of rain raise it (${opened.deep.toFixed(2)} then ${risen.deep.toFixed(2)})`);
  await game("(g.meadow.switchTo('clear'), g.advance(" + TICK_HZ * 5 + "), 0)");
  await page.waitForTimeout(12_000);
  const full = await blue(await shot("full"));
  check(full > wide * 1.15, `${said}: wider on screen (${(wide * 100).toFixed(1)}% then ${(full * 100).toFixed(1)}%)`);
  for (let k = 0; k < 14; k += 1) await game(`(g.advance(${MINUTE}), 0)`);
  const dry = await blue(await shot("drought"));
  const low = await state();
  check(low.deep > 0 && low.deep < 0.12, `${said}: a long drought leaves it nearly dry (${low.deep.toFixed(2)})`);
  check(dry < wide * 0.7, `${said}: a thread of it on screen (${(dry * 100).toFixed(1)}%)`);
  await context.close();
}

const seeds = values.seeds.split(",").map(Number);
await Promise.all(seeds.flatMap((seed) => (["desktop", "tablet"] as const).filter((name) => values.profiles === undefined || values.profiles === name).map((name) => profile(seed, name === "tablet"))));
await browser.close();
await server.close();
rmSync(dist, { recursive: true, force: true });
if (failures.length > 0) {
  console.log(`\n${failures.length} check(s) failed`);
  process.exit(1);
}
console.log("\nevery check passed");
