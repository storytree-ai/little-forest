// Burrows as seen (ADR-0039 D5, Mick's voice notes of 2026-12-21: "maybe even add topology so it looks like a burrow
// into a hill"; "they naturally pick higher topology places to put their burrow"): builds the game, opens it at
// 1280x800 on a fixed seed with the meadow held still, once at 1x and once at her tablet's 1.5 device pixel ratio. It
// raises a hill in the glade, digs a burrow where a rabbit would (the highest free ground near the glade's middle), and
// one on the hill's near slope and one on even ground beside it, and shoots them close. From the game's state it checks
// the chosen ground is on the hill. Then, on fresh forests of seeds 7 and 8 with no hill raised, it digs where a rabbit
// would and checks the burrow is on the glade's natural rise, into its slope (increment_d1f69972fc8d).
//
//   node packages/tablet/seen-burrows.ts [out dir] [chrome path]
//
// Writes burrows-*.png and fresh-*.png (with -tablet for the tablet's), and exits non-zero if a check fails.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "playwright";
import { Vector3 } from "three";
import { build, preview } from "vite";

import { BURROW_REACH, NEAR_SIDE } from "@little-forest/animals/rabbits";
import { buildMeadowStage } from "@little-forest/look-and-sound/meadow-stage";
import { BURROW_RADIUS, glade, MEADOW_SIZE } from "@little-forest/meadow/meadow";

const WIDTH = 1280;
const HEIGHT = 800;
const SEED = 7;
const out = process.argv[2] ?? ".";
const chrome = process.argv[3] ?? "/usr/bin/google-chrome";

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
const screen = (x: number, y: number, height: number) => {
  const p = new Vector3(x - MEADOW_SIZE / 2, height, y - MEADOW_SIZE / 2).project(stage.camera);
  return { x: ((p.x + 1) / 2) * WIDTH, y: ((1 - p.y) / 2) * HEIGHT };
};
const { min, max } = glade(MEADOW_SIZE);
const middle = (min + max) / 2;
const hill = { x: middle + 2.5, y: middle + 1.5 };

for (const [name, scale] of [["", 1], ["-tablet", 1.5]] as const) {
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: scale, hasTouch: true, isMobile: true });
  await page.goto(`${url}?map=48&seed=${SEED}&ticks=0`);
  await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
  await page.waitForTimeout(800);
  const seen = await page.evaluate(
    ([hill, middle, radius]) => {
      const g = (window as unknown as { littleForest: { meadow: any; rabbits: any; showBees(shown: boolean): void; freeze(held: boolean): void; advance(ticks: number): void } }).littleForest;
      g.freeze(true);
      g.showBees(false);
      for (let tap = 0; tap < 4; tap += 1) g.meadow.raise(hill.x, hill.y);
      const chosen = g.meadow.higherGround(middle, middle, radius + 0.1, 4);
      g.meadow.dig(chosen.x, chosen.y);
      const slope = g.meadow.room(hill.x - 0.3, hill.y + 1.4, radius);
      g.meadow.dig(slope.x, slope.y);
      const even = g.meadow.room(middle - 2, middle + 1, radius);
      g.meadow.dig(even.x, even.y);
      g.advance(1);
      return { chosen, closeHeight: g.meadow.heightAt(hill.x - 1, hill.y + 0.5), chosenHeight: g.meadow.heightAt(chosen.x, chosen.y), middleHeight: g.meadow.heightAt(middle, middle), burrows: g.meadow.burrows.length };
    },
    [hill, middle, BURROW_RADIUS] as const,
  );
  await page.waitForTimeout(1500);
  report(Math.hypot(seen.chosen.x - hill.x, seen.chosen.y - hill.y) < 1.2, `the burrow's chosen ground is on the hill (${seen.chosen.x.toFixed(1)}, ${seen.chosen.y.toFixed(1)})${name}`);
  report(seen.chosenHeight > seen.middleHeight + 0.5, `high above the glade's middle (${seen.chosenHeight.toFixed(2)} over ${seen.middleHeight.toFixed(2)})${name}`);
  report(seen.burrows === 3, `three burrows dug${name}`);
  await page.screenshot({ path: path.join(out, `burrows${name}.png`) });
  const at = screen(hill.x - 1, hill.y + 0.5, seen.closeHeight);
  await page.screenshot({ path: path.join(out, `burrows-close${name}.png`), clip: { x: at.x - 240, y: at.y - 150, width: 480, height: 300 } });
  await page.close();
}

// Then her own forest, fresh, with no hill raised (increment_d1f69972fc8d), on seeds 7 and 8: the burrow a rabbit would
// dig from beside the glade's middle, looking across the glade it grazes, goes on the glade's natural rise, into its
// slope.
for (const fresh of [7, 8]) {
  for (const [name, scale] of [["", 1], ["-tablet", 1.5]] as const) {
    const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: scale, hasTouch: true, isMobile: true });
    await page.goto(`${url}?map=48&seed=${fresh}&ticks=0`);
    await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
    await page.waitForTimeout(800);
    const seen = await page.evaluate(
      ([middle, radius, reach, low, high]) => {
        const g = (window as unknown as { littleForest: { meadow: any; showBees(shown: boolean): void; freeze(held: boolean): void; advance(ticks: number): void } }).littleForest;
        g.freeze(true);
        g.showBees(false);
        const chosen = g.meadow.higherGround(middle + 1, middle + 1, radius + 0.1, reach, (x: number, y: number) => x >= low && y >= low && x <= high && y <= high);
        g.meadow.dig(chosen.x, chosen.y);
        g.advance(1);
        const heights: number[] = [];
        for (let y = low; y < high + 1; y += 1) for (let x = low; x < high + 1; x += 1) heights.push(g.meadow.heightAt(x, y));
        heights.sort((a, b) => a - b);
        const h = g.meadow.heightAt(chosen.x, chosen.y);
        const step = 0.3;
        const slope = Math.hypot(g.meadow.heightAt(chosen.x + step, chosen.y) - g.meadow.heightAt(chosen.x - step, chosen.y), g.meadow.heightAt(chosen.x, chosen.y + step) - g.meadow.heightAt(chosen.x, chosen.y - step)) / (2 * step);
        return { chosen, h, median: heights[Math.floor(heights.length / 2)]!, below: heights.filter((other) => other < h).length / heights.length, slope };
      },
      [middle, BURROW_RADIUS, BURROW_REACH, min + 0.5, max - NEAR_SIDE - 0.6] as const,
    );
    await page.waitForTimeout(1500);
    const said = `seed ${fresh}${name}: the burrow at (${seen.chosen.x.toFixed(1)}, ${seen.chosen.y.toFixed(1)})`;
    report(seen.h >= seen.median + 0.25, `${said} is on visibly higher ground (${seen.h.toFixed(2)} over the glade's middling ${seen.median.toFixed(2)})`);
    report(seen.below >= 0.85, `${said} stands above ${(seen.below * 100).toFixed(0)}% of the glade`);
    report(seen.slope >= 0.15, `${said} is dug into the rise's slope (${seen.slope.toFixed(2)} a cell)`);
    await page.screenshot({ path: path.join(out, `fresh-${fresh}${name}.png`) });
    const at = screen(seen.chosen.x, seen.chosen.y, seen.h);
    await page.screenshot({ path: path.join(out, `fresh-${fresh}-close${name}.png`), clip: { x: at.x - 240, y: at.y - 150, width: 480, height: 300 } });
    await page.close();
  }
}

await browser.close();
await new Promise<void>((resolve) => server.httpServer.close(() => resolve()));
rmSync(dist, { recursive: true, force: true });
if (failures.length > 0) {
  console.error(`${failures.length} check(s) failed`);
  process.exit(1);
}
