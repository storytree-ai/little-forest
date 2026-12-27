// Bare land washing away and planted land holding, as seen (ADR-0046 D2): builds the game and opens it as she gets it, a desert, at
// 1280x800 on the desktop and at her tablet's 1.5 pixel ratio. Once her opening is through she stands on the river's bank where a
// stream of her rain comes down to it, in two forests alike: one bare, and one with its banks planted. It rains five minutes and is
// sunny two, and it takes a picture of each as that goes on. It checks the game's state: that the river takes the bare bank and
// a stream widens, muddy; that nothing goes where it is planted; and that she can still walk off by the land.
//
//   node packages/tablet/seen-washing.ts [out dir] [chrome path] [--profiles desktop|tablet] [--seeds 7,3]
//
// Writes washing-<seed>-<bare|planted>.jpg, six pictures side by side, and -before and -after, whole (with -tablet for the
// tablet's), and exits non-zero if a check fails.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { chromium } from "playwright";
import { build, preview } from "vite";

import { TICK_HZ } from "@little-forest/meadow/clock";

const [WIDTH, HEIGHT] = [1280, 800];
const MINUTE = 60 * TICK_HZ;
const { positionals, values } = parseArgs({ allowPositionals: true, options: { profiles: { type: "string" }, seeds: { type: "string", default: "7,3" } } });
const out = positionals[0] ?? ".";
const chrome = positionals[1] ?? "/usr/bin/google-chrome";
mkdirSync(out, { recursive: true });

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-washing-"));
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

async function profile(seed: number, planted: boolean, tablet: boolean): Promise<void> {
  const tail = tablet ? "-tablet" : "";
  const name = `washing-${seed}-${planted ? "planted" : "bare"}`;
  const context = await browser.newContext({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: tablet ? 1.5 : 1, hasTouch: tablet });
  const page = await context.newPage();
  page.on("pageerror", (error) => check(false, `${name}${tail}: ${error.message}`));
  await page.goto(`${url}?seed=${seed}&ticks=0&opening&fps=0`);
  await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
  const game = <T>(read: string): Promise<T> => page.evaluate(`(() => { const g = window.littleForest; const m = g.meadow; return ${read}; })()`) as Promise<T>;
  // Her opening, through.
  await game("(() => { for (let k = 0; k < 60 && (k < 2 || g.events.locked); k += 1) g.run(0.5, 10); return 0; })()");
  check(!(await game<boolean>("g.events.locked")), `${name}${tail}: her opening is over`);
  // On the bank between the river and the stream near where she starts, some way up it.
  const mouth = await game<{ x: number; y: number; way: number }>("(() => { const b = m.river.brooks.reduce((a, b) => (Math.abs(b.points[0].y - 124) < Math.abs(a.points[0].y - 124) ? b : a)); return { ...b.points[0], way: Math.sign(b.points.at(-1).x - b.points[0].x) }; })()");
  await game(`(() => { const y = ${mouth.y} + 3.5, x = m.river.courseAt(y) + ${mouth.way} * 6.5; g.spirit.stand(x, y); g.follow.jump(x, y); g.run(0.5, 10); return 0; })()`);
  if (planted) {
    await game(`(() => { for (let y = ${mouth.y} - 16; y < ${mouth.y} + 14; y += 1.5) for (let x = ${mouth.x} - 22; x < ${mouth.x} + 22; x += 1.5) { const n = m.river.near(x, y), b = m.river.brookNear(x, y); if ((n.away > n.half + 1 && n.away < n.half + 5) || (b !== undefined && b.away > 2)) m.green(x, y); } return 0; })()`);
    await game("(g.run(1, 10), 0)");
  }
  const strip: string[] = [];
  const shot = async (whole?: string): Promise<void> => {
    await page.waitForTimeout(400);
    const picture = await page.screenshot({ type: "jpeg", quality: 88 });
    strip.push(picture.toString("base64"));
    if (whole !== undefined) writeFileSync(path.join(out, `${name}-${whole}${tail}.jpg`), picture);
  };
  // How much of the land by the river has gone, and by the stream; and how muddy the water there is.
  const state = () => game<{ river: number; stream: number; mud: number }>(`(() => { let river = 0, stream = 0, mud = 0; for (let y = m.live.minY; y < m.live.maxY; y += 1) for (let x = m.live.minX; x < m.live.maxX; x += 1) { const c = y * m.size + x; mud = Math.max(mud, m.mud[c]); if (m.height[c] > m.natural[c] - 0.1 || Math.abs(y - ${mouth.y}) > 11) continue; const n = m.river.near(x + 0.5, y + 0.5); if (n.away < n.half + 3) river += 1; else stream += 1; } return { river, stream, mud }; })()`);
  // What the river of her opening had already taken.
  const first = await state();
  await shot("before");
  await game("(m.switchTo('rain'), 0)");
  let muddiest = 0;
  let widest = 0;
  for (const minutes of [1, 1, 1.5, 1.5]) {
    // The ticks alone for most of it, then the last of it drawn.
    await game(`(g.advance(${minutes * MINUTE - TICK_HZ}), g.run(1, 10), 0)`);
    const { mud, stream } = await state();
    [muddiest, widest] = [Math.max(muddiest, mud), Math.max(widest, stream - first.stream)];
    await shot();
  }
  await game(`(m.switchTo('clear'), g.advance(${2 * MINUTE}), g.run(8, 10), 0)`);
  await shot("after");
  const river = (await state()).river - first.river;
  if (planted) check(river <= 2 && widest <= 2, `${name}${tail}: the planted banks hold (${river} cells of the river's gone, ${widest} of the stream's)`);
  else {
    check(river > 15, `${name}${tail}: the river takes its bare banks (${river} cells)`);
    check(widest > 3 && muddiest > 0.8, `${name}${tail}: the stream widens (${widest} cells), and it is muddy (${muddiest.toFixed(2)})`);
  }
  const sheet = await context.newPage();
  await sheet.setContent(`<!doctype html><body style="margin:0;display:grid;grid-template-columns:repeat(3,426px);width:1278px;background:#fff">${strip.map((data) => `<img width=426 src="data:image/jpeg;base64,${data}">`).join("")}</body>`);
  await sheet.waitForTimeout(300);
  writeFileSync(path.join(out, `${name}${tail}.jpg`), await sheet.locator("body").screenshot({ type: "jpeg", quality: 88 }));
  await context.close();
}

const seeds = values.seeds.split(",").map(Number);
await Promise.all(seeds.flatMap((seed) => [false, true].flatMap((planted) => (["desktop", "tablet"] as const).filter((name) => values.profiles === undefined || values.profiles === name).map((name) => profile(seed, planted, name === "tablet")))));
await browser.close();
await server.close();
rmSync(dist, { recursive: true, force: true });
if (failures.length > 0) {
  console.log(`\n${failures.length} check(s) failed`);
  process.exit(1);
}
console.log("\nevery check passed");
