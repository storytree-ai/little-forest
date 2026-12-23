// The meadow's still scenery as seen: builds the game, opens it at 1280x800 on a fixed seed after a fixed number of
// ticks, and screenshots it.
//
//   node packages/tablet/seen-scenery.ts [out dir] [chrome path]
//
// Writes scenery-0.png (the meadow as it opens) and scenery-600.png (a minute on, with rabbits); docs/seen/scenery holds them.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "playwright";
import { build, preview } from "vite";

const WIDTH = 1280;
const HEIGHT = 800;
const out = process.argv[2] ?? ".";
const chrome = process.argv[3] ?? "/usr/bin/google-chrome";

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-scenery-"));
await build({ root, logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const url = server.resolvedUrls?.local[0];
if (url === undefined) throw new Error("the preview server has no address");

const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ["--ignore-gpu-blocklist", "--use-gl=angle"] });
const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1 });
for (const [name, query] of [["scenery-0", "seed=7&ticks=0"], ["scenery-600", "seed=7&ticks=600"]] as const) {
  await page.goto(`${url}?map=48&${query}`);
  // The game is ready once it has fetched and laid out its pictures; then a moment to draw.
  await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
  await page.waitForTimeout(500);
  writeFileSync(path.join(out, `${name}.png`), await page.screenshot());
}
await browser.close();
server.httpServer.close();
rmSync(dist, { recursive: true, force: true });
