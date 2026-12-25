// Her trees and shrubs at their size as seen (ADR-0038 D3): builds the game and opens it at 1280x800 on a fixed seed
// with the meadow held still, on the desktop (1x) and at her tablet's size (1.5 device pixel ratio). It grows a tree
// to full size beside the pine standing nearest it on the screen, and a patch of shrubs full grown
// nearby, and shoots the whole screen and the tree with its pine close up. It checks they all grew and that nothing
// grew inside anything; the pictures show their sizes.
//
//   node packages/tablet/seen-sizes.ts [out dir] [chrome path]
//
// Writes sizes.jpg, the whole screen, and sizes-tree-and-pine.png, close (with -tablet for the tablet's), and exits
// non-zero if a check fails.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "playwright";
import { Vector3 } from "three";
import { build, preview } from "vite";

import { EMBLEM_AT } from "@little-forest/look-and-sound/emblem-tree";
import { buildMeadowStage } from "@little-forest/look-and-sound/meadow-stage";
import { sceneryPieces } from "@little-forest/look-and-sound/scenery";
import { createMeadow, MEADOW_SIZE } from "@little-forest/meadow/meadow";

const WIDTH = 1280;
const HEIGHT = 800;
const SEED = 7;
const out = process.argv[2] ?? ".";
const chrome = process.argv[3] ?? "/usr/bin/google-chrome";

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-sizes-"));
await build({ root, logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const url = server.resolvedUrls?.local[0];
if (url === undefined) throw new Error("the preview server has no address");

const failures: string[] = [];
const check = (ok: boolean, said: string) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${said}`);
  if (!ok) failures.push(said);
};

// Where each point of the meadow shows on the screen, through the game's own camera.
const stage = buildMeadowStage();
stage.resize(WIDTH, HEIGHT);
stage.camera.updateMatrixWorld();
type Point = { x: number; y: number };
// The same land, here: things stand on it as it rises and falls, so a point is looked for (its lift over the ground) at its height there.
const land = createMeadow({ seed: SEED });
const screen = (x: number, y: number, lift = 0): Point => {
  const p = new Vector3(x - MEADOW_SIZE / 2, land.heightAt(x, y) + lift, y - MEADOW_SIZE / 2).project(stage.camera);
  return { x: ((p.x + 1) / 2) * WIDTH, y: ((1 - p.y) / 2) * HEIGHT };
};

// The pine nearest the glade's middle that shows well on the screen, clear of the panel on the right and of the emblem
// tree, with a spot a step to its right on the screen for the tree, and a patch for the shrubs farther right again.
const middle = MEADOW_SIZE / 2;
// One cell rightward across her screen, in meadow cells.
const rightward = { x: Math.SQRT1_2, y: -Math.SQRT1_2 };
const beside = (piece: { x: number; y: number }, cells: number) => ({ x: piece.x + rightward.x * cells, y: piece.y + rightward.y * cells });
const pine = sceneryPieces(MEADOW_SIZE)
  .filter((piece) => piece.kind === "pine")
  .filter((piece) => {
    const at = screen(piece.x, piece.y);
    const tree = beside(piece, 1.5);
    return at.x > 60 && at.x < WIDTH - 700 && at.y > 250 && at.y < HEIGHT - 80 && Math.hypot(tree.x - EMBLEM_AT.x, tree.y - EMBLEM_AT.y) > 4;
  })
  .sort((a, b) => Math.hypot(a.x - middle, a.y - middle) - Math.hypot(b.x - middle, b.y - middle))[0];
if (pine === undefined) throw new Error("no pine shows on the screen");
const treeAt = beside(pine, 1.5);
const patchAt = beside(pine, 5);

type Game = { meadow: import("@little-forest/meadow/meadow").Meadow; advance(ticks: number): void; freeze(held: boolean): void };
const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ["--ignore-gpu-blocklist", "--use-gl=angle"] });

for (const [name, scale] of [["", 1], ["-tablet", 1.5]] as const) {
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: scale });
  await page.goto(`${url}?map=48&seed=${SEED}&ticks=60`);
  await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
  await page.waitForTimeout(800);
  const grown = await page.evaluate(
    ([tree, patch]) => {
      const { meadow, advance, freeze } = (window as unknown as { littleForest: Game }).littleForest;
      const planted: { kind: number; x: number; y: number }[] = [];
      const grow = (x: number, y: number, kind: 0 | 1 | 2) => {
        const plant = meadow.plant(x, y, kind);
        if (plant < 0) return;
        meadow.flowerGrowth[plant] = 1;
        meadow.flowerHealth[plant] = 1;
        planted.push({ kind, x: meadow.flowerX[plant]!, y: meadow.flowerY[plant]! });
      };
      grow(tree!.x, tree!.y, 2);
      for (let k = 0; k < 7; k += 1) {
        const turn = (k / 7) * Math.PI * 2;
        grow(patch!.x + (k === 0 ? 0 : Math.cos(turn) * 0.9), patch!.y + (k === 0 ? 0 : Math.sin(turn) * 0.9), 1);
      }
      advance(1);
      freeze(true);
      return planted;
    },
    [treeAt, patchAt],
  );
  await page.waitForTimeout(500);
  const tree = grown.find((plant) => plant.kind === 2);
  check(tree !== undefined, `a tree grew beside the pine${name}`);
  check(grown.filter((plant) => plant.kind === 1).length >= 5, `a patch of shrubs grew (${grown.length - 1})${name}`);
  for (const [k, a] of grown.entries())
    for (const b of grown.slice(k + 1)) check(Math.hypot(a.x - b.x, a.y - b.y) > 0.5, `nothing grew inside anything (${a.x.toFixed(2)},${a.y.toFixed(2)} and ${b.x.toFixed(2)},${b.y.toFixed(2)})${name}`);
  writeFileSync(path.join(out, `sizes${name}.jpg`), await page.screenshot({ type: "jpeg", quality: 85 }));
  if (tree !== undefined) {
    const [a, b] = [screen(tree.x, tree.y), screen(pine.x, pine.y)];
    const [left, right] = [Math.min(a.x, b.x) - 120, Math.max(a.x, b.x) + 120];
    const [top, bottom] = [Math.min(a.y, b.y) - 260, Math.max(a.y, b.y) + 50];
    const clip = { x: Math.max(0, left), y: Math.max(0, top), width: Math.min(WIDTH, right) - Math.max(0, left), height: Math.min(HEIGHT, bottom) - Math.max(0, top) };
    writeFileSync(path.join(out, `sizes-tree-and-pine${name}.png`), await page.screenshot({ clip }));
    console.log(`tree at (${tree.x.toFixed(2)}, ${tree.y.toFixed(2)}), pine ${pine.id} at (${pine.x.toFixed(2)}, ${pine.y.toFixed(2)}) scale ${pine.scale.toFixed(2)}`);
  }
  await page.close();
}

await browser.close();
server.httpServer.close();
rmSync(dist, { recursive: true, force: true });
if (failures.length > 0) {
  console.log(`${failures.length} check(s) failed`);
  process.exit(1);
}
