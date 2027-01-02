// The frame budget as she works by herself (ADR-0051): perf.ts's crowd stands with her work held, so this opens the same crowd with
// it on (?work), the main thread throttled 4x, and leaves her be: she idles, dances and strolls, and may chase a rabbit. Read in stretches of
// 8 s one after another, each with how far she was from where the last one ended, and how many of the box's cores were busy through it,
// this page's own among them: a stretch read on a busy box says little.
//
// The contract: p95 at or under 33.4 ms in every stretch, drawn by a graphics card, she having strolled.
//
//   node packages/tablet/perf-alone.ts [--counts 50:300] [--throttle 4] [--stretches 6] [--work 1] [--house 1|near] [--at 565] [--shot house.jpg]
//
// --work 0 holds her work, to set beside it. --house 1 stands her whole house by the crowd, and near looks at it as near as an event does;
// --at lights it as at that many seconds after the morning began (562 is night, she asleep in the house); --shot keeps a picture of it.
//
// Prints a table, and exits non-zero if a check fails. About a minute.
import { mkdtempSync, rmSync } from "node:fs";
import { cpus, tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "playwright";
import { build, preview } from "vite";

import { FRAME_BUDGET_MS, type FrameReading } from "./src/frame-stats.ts";

const flag = (name: string, fallback: string): string => {
  const at = process.argv.indexOf(`--${name}`);
  return at > 0 ? process.argv[at + 1]! : fallback;
};
const counts = flag("counts", "50:300");
const throttle = Number(flag("throttle", "4"));
const stretches = Number(flag("stretches", "6"));
const works = flag("work", "1") === "1";
const house = flag("house", "0");
const litAt = flag("at", "");
const shot = flag("shot", "");
const STRETCH = 8;

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-perf-alone-"));
await build({ root, logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const url = server.resolvedUrls?.local[0];
if (url === undefined) throw new Error("the preview server has no address");
// perf.ts's own flags, so the two can be set side by side.
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", headless: true, args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-gl=angle", "--use-angle=gl-egl"] });
const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.5 });
const page = await context.newPage();
await (await context.newCDPSession(page)).send("Emulation.setCPUThrottlingRate", { rate: throttle });
await page.goto(`${url}?seed=7&crowd=${counts}&perf&fps=0${works ? "&work" : ""}${house === "0" ? "" : `&house=${house}`}`);
await page.waitForFunction(() => "littleForestPerf" in window, null, { timeout: 120_000 });
type Perf = {
  littleForestPerf: {
    reset(): void;
    reading(): FrameReading;
    at(): { x: number; y: number };
    lightAt(seconds: number): void;
    drew(): { calls: number; triangles: number };
    home(): { x: number; y: number } | undefined;
  };
};
if (litAt !== "") await page.evaluate((seconds) => (window as unknown as Perf).littleForestPerf.lightAt(seconds), Number(litAt));
await page.waitForTimeout(2000);

const spent = (): { busy: number; all: number } =>
  cpus().reduce((sum, { times }) => ({ busy: sum.busy + times.user + times.nice + times.sys + times.irq, all: sum.all + times.user + times.nice + times.sys + times.irq + times.idle }), { busy: 0, all: 0 });
const start = (): Promise<{ x: number; y: number }> => page.evaluate(() => ((window as unknown as Perf).littleForestPerf.reset(), (window as unknown as Perf).littleForestPerf.at()));

const read: { reading: FrameReading; cells: number; cores: number }[] = [];
for (let stretch = 0; stretch < stretches; stretch += 1) {
  const from = await start();
  const before = spent();
  await page.waitForTimeout(STRETCH * 1000);
  const { reading, at } = await page.evaluate(() => ({ reading: (window as unknown as Perf).littleForestPerf.reading(), at: (window as unknown as Perf).littleForestPerf.at() }));
  const after = spent();
  read.push({ reading, cells: Math.hypot(at.x - from.x, at.y - from.y), cores: ((after.busy - before.busy) / (after.all - before.all)) * cpus().length });
}
const { drew, home } = await page.evaluate(() => ({ drew: (window as unknown as Perf).littleForestPerf.drew(), home: (window as unknown as Perf).littleForestPerf.home() }));
if (shot !== "") await page.screenshot({ path: shot, type: "jpeg", quality: 85 });
const renderer = await page.evaluate(() => {
  const gl = document.createElement("canvas").getContext("webgl2");
  const info = gl?.getExtension("WEBGL_debug_renderer_info");
  return info ? String(gl!.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "unknown";
});
await browser.close();
await server.close();
rmSync(dist, { recursive: true, force: true });

const fixed = (value: number): string => value.toFixed(1);
console.log(`${counts} at ${throttle}x, her work ${works ? "on" : "held"}, house ${house}${litAt === "" ? "" : `, lit as at ${litAt} s`}, drawn by ${renderer}: ${drew.calls} draw calls, ${drew.triangles} triangles in its last frame\n`);
console.log("| from, s | cells moved | fps | frame p50 / p95 / p99 ms | frames over 33.4 ms | work mean / p95 ms | ticks/s | cores busy |");
console.log("|---|---|---|---|---|---|---|---|");
read.forEach(({ reading: r, cells, cores }, k) =>
  console.log(`| ${2 + k * STRETCH} | ${fixed(cells)} | ${fixed(r.fps)} | ${fixed(r.p50)} / ${fixed(r.p95)} / ${fixed(r.p99)} | ${r.over} of ${r.frames} | ${fixed(r.workMean)} / ${fixed(r.workP95)} | ${fixed(r.ticksPerSecond)} | ${fixed(cores)} |`),
);
console.log("");
let failed = 0;
const check = (ok: boolean, said: string): void => {
  console.log(`${ok ? "ok  " : "FAIL"} ${said}`);
  if (!ok) failed += 1;
};
check(!/swiftshader|llvmpipe|software/i.test(renderer) && renderer !== "unknown", "a graphics card drew it");
read.forEach(({ reading }, k) => check(reading.p95 <= FRAME_BUDGET_MS, `from ${2 + k * STRETCH} s: p95 ${fixed(reading.p95)} ms, at or under ${FRAME_BUDGET_MS}`));
if (house !== "0") check(home !== undefined && Math.abs(home.x) < 0.9 && Math.abs(home.y) < 0.9, `her house is in view as the last stretch ends (${home === undefined ? "not drawn" : `${home.x.toFixed(2)}, ${home.y.toFixed(2)}`})`);
if (works) check(read.some(({ cells }) => cells > 1), "she strolled by herself");
if (failed > 0) process.exit(1);
