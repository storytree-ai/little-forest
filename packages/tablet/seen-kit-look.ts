// The meadow's 0.2-look rocks and pieces as seen, for the reuse-0.2 arc's last judgement: builds the game, opens it at
// 1280x800 on a fixed seed, and screenshots it at play scale (fresh, and a minute on with rabbits; on a desktop and at
// the 1.5 device pixel ratio of her tablet's panel), then close up: a crop of the tablet's picture round one piece of
// each kind the meadow draws (boulder, stone heap, pine, log, fern, bush), as big as it is drawn there.
//
//   node packages/tablet/seen-kit-look.ts [out dir] [chrome path]
//
// Writes play-desktop-0.png, play-desktop-600.png, play-tablet-0.png, play-tablet-600.png and close-<kind>.png;
// docs/seen/kit-look holds them. It exits non-zero unless every kind has a piece standing on screen.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium, type Page } from "playwright";
import { Vector3 } from "three";
import { build, preview } from "vite";

import { buildMeadowStage } from "@little-forest/look-and-sound/meadow-stage";
import { SCENERY_KINDS, sceneryPieces } from "@little-forest/look-and-sound/scenery";
import { createMeadow, MEADOW_SIZE } from "@little-forest/meadow/meadow";

const WIDTH = 1280;
const HEIGHT = 800;
// A close-up's size in CSS pixels: 480x300 device pixels on her tablet.
const [CLOSE_W, CLOSE_H] = [320, 200];
const out = process.argv[2] ?? ".";
const chrome = process.argv[3] ?? "/usr/bin/google-chrome";

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-kit-look-"));
await build({ root, logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const url = server.resolvedUrls?.local[0];
if (url === undefined) throw new Error("the preview server has no address");

async function open(page: Page, ticks: number): Promise<void> {
  await page.goto(`${url}?map=48&seed=7&ticks=${ticks}`);
  // The game is ready once it has fetched and laid out its pictures; then a moment to draw.
  await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
  await page.waitForTimeout(800);
}

const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ["--ignore-gpu-blocklist", "--use-gl=angle"] });
const desktop = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1 });
const tablet = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1.5, hasTouch: true });
for (const ticks of [0, 600]) {
  await open(desktop, ticks);
  writeFileSync(path.join(out, `play-desktop-${ticks}.png`), await desktop.screenshot());
  await open(tablet, ticks);
  writeFileSync(path.join(out, `play-tablet-${ticks}.png`), await tablet.screenshot());
}

// Close up, on the fresh meadow: of each kind, the piece standing on screen nearest the middle, the one whose close-up
// least needs moving to stay on screen first.
await open(tablet, 0);
const stage = buildMeadowStage();
stage.resize(WIDTH, HEIGHT);
stage.camera.updateMatrixWorld();
const land = createMeadow({ seed: 7 });
const pieces = sceneryPieces(MEADOW_SIZE);
const missing: string[] = [];
// How far a close-up round this point must shift to stay on screen.
const clamp = (at: number, size: number, most: number) => Math.min(Math.max(at - size / 2, 0), most - size);
const shift = ({ cx, cy }: { cx: number; cy: number }) => Math.hypot(clamp(cx, CLOSE_W, WIDTH) - (cx - CLOSE_W / 2), clamp(cy, CLOSE_H, HEIGHT) - (cy - CLOSE_H / 2));
for (const kind of SCENERY_KINDS) {
  const seen = pieces
    .filter((piece) => piece.kind === kind)
    .map((piece) => {
      // Aim a little above its foot, so a tall pine is framed by its crown and trunk.
      const at = new Vector3(piece.x - MEADOW_SIZE / 2, land.heightAt(piece.x, piece.y) + (kind === "pine" ? 1 : 0.3), piece.y - MEADOW_SIZE / 2).project(stage.camera);
      return { piece, cx: ((at.x + 1) / 2) * WIDTH, cy: ((1 - at.y) / 2) * HEIGHT };
    })
    .filter(({ cx, cy }) => cx >= 40 && cx <= WIDTH - 40 && cy >= 40 && cy <= HEIGHT - 40)
    .sort((a, b) => shift(a) - shift(b) || Math.hypot(a.cx - WIDTH / 2, a.cy - HEIGHT / 2) - Math.hypot(b.cx - WIDTH / 2, b.cy - HEIGHT / 2));
  const nearest = seen[0];
  if (nearest === undefined) {
    missing.push(kind);
    continue;
  }
  const clip = { x: clamp(nearest.cx, CLOSE_W, WIDTH), y: clamp(nearest.cy, CLOSE_H, HEIGHT), width: CLOSE_W, height: CLOSE_H };
  writeFileSync(path.join(out, `close-${kind}.png`), await tablet.screenshot({ clip }));
  console.log(`${kind}: ${seen.length} on screen; close on ${nearest.piece.id} at cell (${nearest.piece.x.toFixed(1)}, ${nearest.piece.y.toFixed(1)})`);
}
await browser.close();
server.httpServer.close();
rmSync(dist, { recursive: true, force: true });

if (missing.length > 0) {
  console.log(`no piece on screen of: ${missing.join(", ")}`);
  process.exit(1);
}
