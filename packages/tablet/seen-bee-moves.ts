// The bee and how it moves, as seen (increment_ff9bf1591f5a, ADR-0045 D1): builds the game, opens it on a fixed seed
// with the meadow held still, and puts one bee to each thing a bee does, over grass and over bare dirt: hovering over a
// bloom, flying to the right, toward her and away, and flying low and tired when hungry. It shoots them all in the game
// at 1280x800 and at her tablet's 1.5 device pixel ratio, cuts a piece of each out as big as it is and bigger, and lays
// each bee out close up, moment by moment, in a strip. With --butterfly, the same of a butterfly (increment_98f734e0b138).
//
//   node packages/tablet/seen-bee-moves.ts [out dir] [chrome path] [--butterfly]
//
// Writes bee-game-<grass|dirt>.jpg, bee-near-<grass|dirt>.jpg (the same picture's middle, three times as big), both again
// with -tablet, and bee-moves.jpg (or butterfly-*); exits non-zero if one is not drawn.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium, type Page } from "playwright";
import { Vector3 } from "three";
import { build, preview } from "vite";

import { BEE, BUTTERFLY, FORAGING, HUNGRY, HUNGRY_SPEED, FLY_SPEED } from "@little-forest/animals/bees";
import { BUTTERFLY_HEIGHT, FLY_HEIGHT, HUNGRY_HEIGHT } from "@little-forest/look-and-sound/bees";
import { buildMeadowStage } from "@little-forest/look-and-sound/meadow-stage";
import { TICK_SECONDS } from "@little-forest/meadow/clock";
import { FOREST_SIZE } from "@little-forest/meadow/meadow";

const [WIDTH, HEIGHT] = [1280, 800];
const [out = ".", chrome = "/usr/bin/google-chrome"] = process.argv.slice(2).filter((arg) => !arg.startsWith("--"));
const BUTTERFLIES = process.argv.includes("--butterfly");
const CALLED = BUTTERFLIES ? "butterfly" : "bee";
const HEIGHT_WELL = BUTTERFLIES ? BUTTERFLY_HEIGHT : FLY_HEIGHT;
// The strips are cut from a screen this many times bigger, which shows the same forest, only nearer.
const NEARER = 4;
const DENSITY = 2;
const FRAMES = 8;
const SIDE = BUTTERFLIES ? 40 : 30;

// Each thing a bee does: its state, how fast it goes, and which way it faces on the screen (right, and toward her).
const DOES: { name: string; state: number; speed: number; faces: [number, number]; bloom?: boolean }[] = [
  { name: "hover", state: FORAGING, speed: 0, faces: [1, 0.4], bloom: true },
  { name: "hover, facing her", state: FORAGING, speed: 0, faces: [-0.5, 1], bloom: true },
  { name: "fly", state: FORAGING, speed: FLY_SPEED, faces: [1, 0.1] },
  { name: "fly to her", state: FORAGING, speed: FLY_SPEED, faces: [-0.4, 1] },
  { name: "fly away", state: FORAGING, speed: FLY_SPEED, faces: [0.5, -1] },
  { name: "hungry", state: HUNGRY, speed: HUNGRY_SPEED, faces: [1, 0.3] },
];

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-seen-"));
await build({ root, logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const url = server.resolvedUrls?.local[0];
if (url === undefined) throw new Error("the preview server has no address");
const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-gl=angle", "--use-angle=vulkan"] });

const stage = buildMeadowStage();
stage.resize(WIDTH, HEIGHT);
stage.camera.updateMatrixWorld();
const right = new Vector3().setFromMatrixColumn(stage.camera.matrixWorld, 0).setY(0).normalize();
const near = new Vector3().setFromMatrixColumn(stage.camera.matrixWorld, 2).setY(0).normalize();
const half = FOREST_SIZE / 2;
// Two rows, over grass above her and over dirt below her.
const spots = [-2.2, 3].flatMap((down) =>
  DOES.map((does, k) => {
    const at = right.clone().multiplyScalar((k - (DOES.length - 1) / 2) * 1.1).addScaledVector(near, down);
    const faces = right.clone().multiplyScalar(does.faces[0]).addScaledVector(near, does.faces[1]).normalize();
    const step = does.speed * TICK_SECONDS;
    return { ...does, x: half + at.x, y: half + at.z, lastX: half + at.x - faces.x * step, lastY: half + at.z - faces.z * step, heading: Math.atan2(faces.z, faces.x) };
  }),
);

async function open(scale: number, nearer: number, touch: boolean): Promise<Page> {
  const page = await browser.newPage({ viewport: { width: WIDTH * nearer, height: HEIGHT * nearer }, deviceScaleFactor: scale, hasTouch: touch, isMobile: touch });
  await page.goto(`${url}?seed=7&ticks=0`);
  await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
  await page.waitForTimeout(800);
  return page;
}
const game = <T>(page: Page, body: string, a: unknown = null): Promise<T> =>
  page.evaluate(([text, arg]) => new Function("g", "a", text)((window as unknown as { littleForest: unknown }).littleForest, arg), [body, a] as const) as Promise<T>;

// Puts the bees up, and says how high the land is under each.
const put = (page: Page): Promise<number[]> =>
  game<number[]>(page, `const { meadow: m, bees: b } = g, size = m.size;
    for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) {
      const lush = (x - ${half}) * ${near.x} + (y - ${half}) * ${near.z} < 0;
      m.grass[y * size + x] = lush ? 0.9 : 0;
      m.ground[y * size + x] = lush ? 1 : 0;
    }
    for (const s of a) if (s.bloom) { const f = m.plant(s.x, s.y, 0); if (f >= 0) m.flowerGrowth[f] = 1; }
    g.paintAll();
    g.advance(1);
    return a.map((s) => {
      const k = b.crowdIn(s.x, s.y);
      if (k < 0) return -1;
      b.kind[k] = ${BUTTERFLIES ? BUTTERFLY : BEE};
      b.lastX[k] = s.lastX;
      b.lastY[k] = s.lastY;
      b.heading[k] = s.heading;
      b.state[k] = s.state;
      return m.heightAt(s.x, s.y);
    });`, spots);

// The game's pool holds eight bees, so each row is put up and shot in its own page.
const rows = [spots.slice(0, DOES.length), spots.slice(DOES.length)];
const ROW = ["grass", "dirt"];
const failures: string[] = [];
async function raise(page: Page, row: number): Promise<number[]> {
  const all = spots.splice(0, spots.length, ...rows[row]!);
  const heights = await put(page);
  spots.splice(0, spots.length, ...all);
  const drawn = await game<number>(page, "return g.drawn().bees;");
  await page.waitForTimeout(1300);
  if (heights.some((height) => height < -1) || (await game<number>(page, "return g.drawn().bees;")) !== DOES.length) failures.push(`${drawn} bees drawn of ${DOES.length}`);
  return heights;
}

const seenAt = (row: number, k: number, heights: number[]): { x: number; y: number } => {
  const spot = rows[row]![k]!;
  const at = new Vector3(spot.x - half, heights[k]! + (spot.state === HUNGRY ? HUNGRY_HEIGHT : HEIGHT_WELL), spot.y - half).project(stage.camera);
  return { x: ((at.x + 1) / 2) * WIDTH, y: ((1 - at.y) / 2) * HEIGHT };
};

async function shootGame(name: string, scale: number, touch: boolean, row: number): Promise<void> {
  const page = await open(scale, 1, touch);
  const heights = await raise(page, row);
  const shot = await page.screenshot({ type: "jpeg", quality: 92 });
  writeFileSync(path.join(out, `${CALLED}-game-${ROW[row]}${name}.jpg`), shot);
  const at = DOES.map((_, k) => seenAt(row, k, heights));
  const [x0, x1, y0, y1] = [Math.min(...at.map((p) => p.x)) - 50, Math.max(...at.map((p) => p.x)) + 50, Math.min(...at.map((p) => p.y)) - 50, Math.max(...at.map((p) => p.y)) + 60];
  const clip = await page.screenshot({ clip: { x: x0, y: y0, width: x1 - x0, height: y1 - y0 } });
  const big = await browser.newPage({ viewport: { width: Math.round((x1 - x0) * 3), height: Math.round((y1 - y0) * 3) } });
  await big.setContent(`<style>body{margin:0}img{width:100vw;height:100vh;image-rendering:pixelated}</style><img src="data:image/png;base64,${clip.toString("base64")}">`);
  writeFileSync(path.join(out, `${CALLED}-near-${ROW[row]}${name}.jpg`), await big.screenshot({ type: "jpeg", quality: 90 }));
  await big.close();
  await page.close();
}

// Each bee close up, moment by moment.
async function shootMoves(row: number): Promise<string[]> {
  const page = await open(DENSITY, NEARER, false);
  const heights = await raise(page, row);
  const side = SIDE * NEARER * DENSITY;
  const cells: string[][] = DOES.map(() => []);
  for (let frame = 0; frame < FRAMES; frame += 1) {
    const shot = (await page.screenshot({ type: "jpeg", quality: 92 })).toString("base64");
    const cut = await page.evaluate(
      async ([data, wanted, size]) => {
        const image = await createImageBitmap(await (await fetch(`data:image/jpeg;base64,${data}`)).blob());
        return wanted.map(({ x, y }) => {
          const canvas = document.createElement("canvas");
          canvas.width = canvas.height = size;
          canvas.getContext("2d")!.drawImage(image, x - size / 2, y - size / 2, size, size, 0, 0, size, size);
          return canvas.toDataURL("image/jpeg", 0.92);
        });
      },
      [shot, DOES.map((_, k) => { const at = seenAt(row, k, heights); return { x: at.x * NEARER * DENSITY, y: at.y * NEARER * DENSITY }; }), side] as const,
    );
    cut.forEach((picture, k) => cells[k]!.push(`<div style="background-image:url(${picture})">${frame === 0 ? DOES[k]!.name : ""}</div>`));
    await page.waitForTimeout(37);
  }
  await page.close();
  return cells.flat();
}

await Promise.all([0, 1].flatMap((row) => [shootGame("", 1, false, row), shootGame("-tablet", 1.5, true, row)]));
const side = 180;
const strips = (await Promise.all([shootMoves(0), shootMoves(1)])).flat();
const sheet = await browser.newPage({ viewport: { width: FRAMES * side, height: DOES.length * 2 * side } });
await sheet.setContent(`<style>body{margin:0;display:flex;flex-wrap:wrap}div{width:${side}px;height:${side}px;background-size:cover;font:bold 14px sans-serif;color:#fff;text-shadow:0 0 4px #000}</style>${strips.join("")}`);
await sheet.waitForTimeout(500);
writeFileSync(path.join(out, `${CALLED}-moves.jpg`), await sheet.screenshot({ type: "jpeg", quality: 88 }));

await browser.close();
await new Promise<void>((resolve) => server.httpServer.close(() => resolve()));
rmSync(dist, { recursive: true, force: true });
if (failures.length > 0) {
  console.error(failures.join("\n"));
  process.exit(1);
}
console.log("shot");
