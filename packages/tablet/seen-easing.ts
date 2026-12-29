// The spirit's movements ease into one another, and her growing dance is a slow skip (ADR-0051 D3). Builds the real game,
// holds its clock, and runs it at fixed steps at 1280x800 on a desktop (1x) and a tablet (1.5x, touch). Close-ups show the
// first 0.32 seconds of standing/walking/dancing changing into the next movement, then the whole green dance in eight frames.
//
//   node packages/tablet/seen-easing.ts [out dir] [chrome path]
//
// Writes easing.png, easing-tablet.png, growing-dance.png and growing-dance-tablet.png; docs/seen/easing holds them.
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import type { Page } from "playwright";
import { build, preview } from "vite";

import { openChrome } from "@little-forest/look-and-sound/capture-chrome";

const [WIDTH, HEIGHT] = [1280, 800];
const [WIDE, HIGH] = [150, 150];
const out = process.argv[2] ?? ".";
const chrome = process.argv[3] ?? "/usr/bin/google-chrome";
mkdirSync(out, { recursive: true });

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-easing-"));
await build({ root, logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const url = server.resolvedUrls?.local[0];
if (url === undefined) throw new Error("the preview server has no address");
const browser = await openChrome(chrome);
const failures: string[] = [];

type Game = {
  spirit: import("@little-forest/hands/spirit").Spirit;
  play: import("@little-forest/hands/play").Play;
  run(seconds: number, fps?: number): void;
  freeze(held: boolean): void;
  onScreen(x: number, y: number): { x: number; y: number };
};
type Frame = { picture: Buffer; said: string };
type Row = { said: string; frames: Frame[] };

async function seen(name: string, scale: number): Promise<void> {
  const tablet = scale > 1;
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: scale, hasTouch: tablet, isMobile: tablet });
  await page.goto(`${url}?seed=7&ticks=0&map=48&foxes=0`);
  await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
  const game = <T>(body: string): Promise<T> => page.evaluate((text) => new Function("g", text)((window as unknown as { littleForest: Game }).littleForest), body) as Promise<T>;
  const check = (ok: boolean, said: string): void => {
    console.log(`${ok ? "ok  " : "FAIL"} ${name.slice(1) || "desktop"}: ${said}`);
    if (!ok) failures.push(`${name.slice(1) || "desktop"}: ${said}`);
  };
  await game("g.freeze(true); g.spirit.stand(24, 24); g.run(0.4, 50);");

  const close = async (said: string): Promise<Frame> => {
    const at = await game<{ x: number; y: number }>("return g.onScreen(g.spirit.x, g.spirit.y);");
    const clip = {
      x: Math.round(Math.min(WIDTH - WIDE, Math.max(0, at.x - WIDE / 2))),
      y: Math.round(Math.min(HEIGHT - HIGH, Math.max(0, at.y - 110))),
      width: WIDE,
      height: HIGH,
    };
    return { picture: await page.screenshot({ clip }), said };
  };
  // The first frame is the old movement. The next five are 0.08 seconds apart through the new 0.32-second blend.
  const change = async (said: string, begin: string): Promise<Row> => {
    const frames = [await close("before")];
    await game(begin);
    for (let k = 1; k <= 4; k += 1) {
      await game("g.run(0.08, 50);");
      frames.push(await close(`${(k * 0.08).toFixed(2)} s`));
    }
    check(frames.length === 5, `${said}: before and four eased frames`);
    return { said, frames };
  };

  const rows: Row[] = [];
  rows.push(await change("standing → walking", "g.spirit.goTo(26, 24, () => {});"));
  await game("g.run(0.4, 50);");
  check(await game<boolean>("return g.spirit.travelling;"), "walking before the green dance");
  rows.push(await change("walking → growing dance", "g.spirit.goTo(g.spirit.x, g.spirit.y, () => {}, { dance: 'green' });"));
  check(await game<boolean>("return g.spirit.dance === 'green';"), "the growing dance begins from the walk");
  await game("g.run(0.48, 50);");
  rows.push(await change("growing dance → walking", "g.spirit.goTo(g.spirit.x + 2, g.spirit.y, () => {});"));
  await game("g.run(0.4, 50); g.spirit.goTo(g.spirit.x, g.spirit.y, () => {}, { dance: 'green' }); g.run(0.8, 50);");
  rows.push(await change("growing dance → standing", "g.run(4, 50);"));
  check(await game<boolean>("return g.spirit.dance === undefined && !g.spirit.travelling;"), "the growing dance eases back to standing");
  rows.push(await change("standing → rain dance", "g.play.startOver(); g.spirit.goTo(g.spirit.x, g.spirit.y, () => {}, { dance: 'rain' });"));
  await game("g.run(0.48, 50);");
  rows.push(await change("rain dance → standing", "g.run(2.4, 50);"));
  const afterRain = await game<string>("return JSON.stringify({ dance: g.spirit.dance, travelling: g.spirit.travelling, through: g.spirit.dancing });");
  check(await game<boolean>("return g.spirit.dance === undefined && !g.spirit.travelling;"), `the rain dance eases back to standing (${afterRain})`);

  await writeSheet(`easing${name}.png`, rows, scale);
  await game("g.spirit.goTo(g.spirit.x, g.spirit.y, () => {}, { dance: 'green' });");
  const dance: Frame[] = [];
  for (let k = 0; k < 8; k += 1) {
    dance.push(await close(`${(k * 0.6).toFixed(1)} s`));
    if (k < 7) await game("g.run(0.6, 50);");
  }
  check(await game<boolean>("return g.spirit.dance === 'green' && Math.abs(g.spirit.dancing - 0.875) < 1e-6;"), "eight frames reach the fourth skip at 4.2 seconds");
  await writeSheet(`growing-dance${name}.png`, [{ said: "the slow growing dance: two turns and four skips in 4.8 seconds", frames: dance }], scale);
  await page.close();
}

// Native screen pixels in every cell, so the tablet's 1.5x drawing is not shrunk to the desktop's resolution.
async function writeSheet(file: string, rows: Row[], scale: number): Promise<void> {
  const [width, height] = [WIDE * scale, HIGH * scale];
  const across = Math.max(...rows.map((row) => row.frames.length));
  const page = await browser.newPage({ viewport: { width: across * (width + 12) + 12, height: rows.length * (height + 58) + 12 } });
  const body = rows
    .map(
      ({ said, frames }) =>
        `<h2>${said}</h2><div>${frames.map(({ picture, said: caption }) => `<figure><img src="data:image/png;base64,${picture.toString("base64")}"><figcaption>${caption}</figcaption></figure>`).join("")}</div>`,
    )
    .join("");
  await page.setContent(`<style>body{margin:12px;background:#202820;color:#f4f0df;font:16px sans-serif}h2{height:24px;margin:0 0 4px;font-size:18px;font-weight:normal}div{display:flex;height:${height + 30}px}figure{width:${width}px;height:${height + 30}px;margin:0 12px 0 0;text-align:center}img{display:block;width:${width}px;height:${height}px}figcaption{margin-top:6px}</style>${body}`);
  await page.screenshot({ path: path.join(out, file) });
  await page.close();
}

await seen("", 1);
await seen("-tablet", 1.5);
await browser.close();
await server.close();
rmSync(dist, { recursive: true, force: true });
if (failures.length > 0) {
  console.log(`\n${failures.length} check(s) failed: ${failures.join("; ")}`);
  process.exit(1);
}
console.log("\nevery check passed");
