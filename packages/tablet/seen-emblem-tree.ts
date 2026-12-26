// The emblem tree as it changes with the forest's health (increment_c02b71c8e685, ADR-0045 D1): builds the game, opens it on
// a fixed seed with the meadow held still, has its health read what is asked, and shoots where she starts, the tree in sight,
// balanced and wobbling, at 1280x800 and at her tablet's 1.5 device pixel ratio. Then it cuts the tree out three times as
// big at each of six healths from balanced to wobbling, the whole change in a row, and once more well again.
//
// And it takes the health down and up again in small steps with the drawing's clock held: no step may change the tree's
// picture by more than a small share of what the whole change does (it never jumps), and well again it must be the picture it was.
//
//   node packages/tablet/seen-emblem-tree.ts [out dir] [chrome path] [--root <packages/tablet of another checkout>] [--no-check]
//
// Writes tree-balanced.jpg, tree-wobbling.jpg and tree-change.jpg, each again with -tablet; exits non-zero if a check fails.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "playwright";
import { build, preview } from "vite";

import { pixelsOf } from "./pixels.ts";

const [WIDTH, HEIGHT] = [1280, 800];
// Round the tree, on the screen where she starts.
const CLIP = { x: 215, y: 375, width: 220, height: 220 };
const HEALTHS = [1, 0.75, 0.66, 0.57, 0.48, 0.3];
const STEPS = 60;

const args = process.argv.slice(2);
const rootAt = args.indexOf("--root");
const root = rootAt >= 0 ? path.resolve(args.splice(rootAt, 2)[1]!) : fileURLToPath(new URL(".", import.meta.url));
const checked = !args.includes("--no-check");
const [out = ".", chrome = "/usr/bin/google-chrome"] = args.filter((arg) => !arg.startsWith("--"));

const dist = mkdtempSync(path.join(tmpdir(), "little-forest-seen-"));
await build({ root, configFile: path.join(root, "vite.config.ts"), logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const url = server.resolvedUrls?.local[0];
if (url === undefined) throw new Error("the preview server has no address");
const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-gl=angle", "--use-angle=vulkan"] });
const failures: string[] = [];
const check = (ok: boolean, said: string): void => {
  console.log(`${ok ? "ok  " : "FAIL"} ${said}`);
  if (!ok) failures.push(said);
};

async function shoot(name: string, scale: number, touch: boolean): Promise<void> {
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: scale, hasTouch: touch, isMobile: touch });
  await page.goto(`${url}?seed=7&ticks=1`);
  await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
  await page.waitForTimeout(800);
  // The health the drawing reads, and two frames for it to be drawn.
  const reads = (health: number) =>
    page.evaluate(async (health) => {
      const game = (window as unknown as { littleForest: { health: object } }).littleForest;
      Object.defineProperty(game.health, "health", { configurable: true, get: () => health });
      for (let k = 0; k < 3; k += 1) await new Promise(requestAnimationFrame);
    }, health);

  const pictures: string[] = [];
  for (const health of [...HEALTHS, 1]) {
    await reads(health);
    await page.waitForTimeout(200);
    if (health === HEALTHS[0] && pictures.length === 0) writeFileSync(path.join(out, `tree-balanced${name}.jpg`), await page.screenshot({ type: "jpeg", quality: 90 }));
    if (health === HEALTHS.at(-1)) writeFileSync(path.join(out, `tree-wobbling${name}.jpg`), await page.screenshot({ type: "jpeg", quality: 90 }));
    if (pictures.length < HEALTHS.length) pictures.push((await page.screenshot({ clip: CLIP })).toString("base64"));
  }
  const big = await browser.newPage({ viewport: { width: CLIP.width * 9, height: CLIP.height * 6 } });
  await big.setContent(`<style>body{margin:0;display:grid;grid-template-columns:1fr 1fr 1fr}img{display:block;width:100%}</style>${pictures.map((data) => `<img src="data:image/png;base64,${data}">`).join("")}`);
  writeFileSync(path.join(out, `tree-change${name}.jpg`), await big.screenshot({ type: "jpeg", quality: 88 }));
  await big.close();

  if (checked && !touch) {
    await page.evaluate("window.littleForest.freeze(true)");
    const seen = async (health: number) => {
      await reads(health);
      return pixelsOf(page, await page.screenshot({ clip: CLIP }));
    };
    const apart = (a: ArrayLike<number>, b: ArrayLike<number>): number => {
      let sum = 0;
      for (let k = 0; k < a.length; k += 1) sum += Math.abs(a[k]! - b[k]!);
      return sum;
    };
    const first = await seen(1);
    let [before, most] = [first, 0];
    let least = first;
    for (let step = 1; step <= 2 * STEPS; step += 1) {
      const now = await seen(1 - (0.75 * (step <= STEPS ? step : 2 * STEPS - step)) / STEPS);
      most = Math.max(most, apart(now, before));
      before = now;
      if (step === STEPS) least = now;
    }
    const whole = apart(first, least);
    check(most < whole * 0.12, `no step of ${2 * STEPS}, down and back, changes the picture by more than ${((100 * most) / whole).toFixed(1)}% of the whole change`);
    check(apart(first, before) < whole * 0.01, `well again it is the picture it was (${((100 * apart(first, before)) / whole).toFixed(2)}% apart)`);
  }
  await page.close();
}

await Promise.all([shoot("", 1, false), shoot("-tablet", 1.5, true)]);

await browser.close();
await new Promise<void>((resolve) => server.httpServer.close(() => resolve()));
rmSync(dist, { recursive: true, force: true });
if (failures.length > 0) process.exit(1);
console.log("shot");
