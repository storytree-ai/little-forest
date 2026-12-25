// The rabbit and how it moves, as seen (increment_8d7bf2a35748, ADR-0045 D1): builds the game, opens it on a fixed seed
// with the meadow held still, and stands one rabbit for each thing a rabbit does, on grass and on bare dirt: sitting,
// hopping, nibbling, hungry, thirsty, lapping, digging, napping, a newborn sitting and hopping, and one half grown. It
// shoots them all in the game at 1280x800 and at her tablet's 1.5 device pixel ratio, and each close up, moment by
// moment, in a strip.
//
//   node packages/tablet/seen-rabbit-moves.ts [out dir] [chrome path]
//
// Writes rabbit-game.jpg, rabbit-game-tablet.jpg and rabbit-moves.jpg; exits non-zero if a rabbit is not drawn.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium, type Page } from "playwright";
import { Vector3 } from "three";
import { build, preview } from "vite";

import { DIGGING, DRINKING, GRAZING, HUNGRY, SLEEPING, THIRSTY } from "@little-forest/animals/rabbits";
import { buildMeadowStage } from "@little-forest/look-and-sound/meadow-stage";
import { FOREST_SIZE } from "@little-forest/meadow/meadow";

const [WIDTH, HEIGHT] = [1280, 800];
const out = process.argv[2] ?? ".";
const chrome = process.argv[3] ?? "/usr/bin/google-chrome";
// The strips are cut from a screen this many times bigger, which shows the same forest, only nearer.
const NEARER = 4;
const FRAMES = 6;
const SIDE = 62;

// Each thing a rabbit does: its columns (any not named are 0), and whether it hops through the strip.
const DOES: { name: string; state: number; grown?: number; hops?: boolean; munching?: number; drinking?: number; digging?: number; thirsty?: number; tucked?: number }[] = [
  { name: "sit", state: GRAZING },
  { name: "hop", state: GRAZING, hops: true },
  { name: "nibble", state: GRAZING, munching: 1 },
  { name: "hungry", state: HUNGRY },
  { name: "thirsty", state: THIRSTY, thirsty: 1 },
  { name: "lap", state: DRINKING, drinking: 1 },
  { name: "dig", state: DIGGING, digging: 1 },
  { name: "nap", state: SLEEPING, tucked: 1 },
  { name: "baby", state: GRAZING, grown: 0 },
  { name: "baby hop", state: GRAZING, grown: 0, hops: true },
  { name: "half grown", state: GRAZING, grown: 0.5 },
];
const ACROSS = 6;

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
// Two groups, on grass above her and on dirt below her, each facing a little toward the camera.
const spots = [-3.4, 3.7].flatMap((down) =>
  DOES.map((does, k) => {
    const at = right.clone().multiplyScalar(((k % ACROSS) - (ACROSS - 1) / 2) * 1.3 + 0.4).addScaledVector(near, down + (Math.floor(k / ACROSS) - 0.5) * 1.7);
    const faces = right.clone().addScaledVector(near, 0.55 * (k % 2 === 0 ? 1 : 0.4));
    return { ...does, x: half + at.x, y: half + at.z, heading: Math.atan2(faces.z, faces.x) };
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
const settle = (page: Page, ms: number): Promise<void> => page.waitForTimeout(ms);

const stand = (page: Page): Promise<number[]> =>
  game<number[]>(page, `const { meadow: m, rabbits: r } = g, size = m.size;
    g.showBees(false);
    for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) {
      const lush = (x - ${half}) * ${near.x} + (y - ${half}) * ${near.z} < 0;
      m.grass[y * size + x] = lush ? 0.9 : 0;
      m.ground[y * size + x] = lush ? 1 : 0;
    }
    g.paintAll();
    return a.map((s) => {
      const k = r.crowdIn(s.x, s.y);
      if (k < 0) return -1;
      r.x[k] = r.lastX[k] = r.spotX[k] = s.x;
      r.y[k] = r.lastY[k] = r.spotY[k] = s.y;
      r.heading[k] = s.heading;
      r.state[k] = s.state;
      r.home[k] = -1;
      r.grown[k] = s.grown ?? 1;
      for (const what of ["munching", "drinking", "digging", "thirsty", "tucked"]) r[what][k] = s[what] ?? 0;
      return m.heightAt(s.x, s.y);
    });`, spots);

const failures: string[] = [];
async function shootGame(name: string, scale: number, touch: boolean): Promise<void> {
  const page = await open(scale, 1, touch);
  const heights = await stand(page);
  await game(page, `a.forEach((s, k) => { if (s.hops) g.rabbits.hop[k] = 0.5; });`, spots);
  await settle(page, 1300);
  const drawn = await game<number>(page, "return g.drawn().rabbits;");
  const stood = heights.filter((height) => height >= -1).length;
  if (drawn !== stood) failures.push(`${drawn} rabbits drawn of ${stood}`);
  writeFileSync(path.join(out, `rabbit-game${name}.jpg`), await page.screenshot({ type: "jpeg", quality: 90 }));
  await page.close();
}

async function shootMoves(): Promise<void> {
  const page = await open(1, NEARER, false);
  const heights = await stand(page);
  await settle(page, 1300);
  const frames: string[] = [];
  for (let frame = 0; frame < FRAMES; frame += 1) {
    await game(page, `a.spots.forEach((s, k) => { if (s.hops) g.rabbits.hop[k] = a.frame / ${FRAMES}; });`, { spots, frame });
    await settle(page, 130);
    frames.push((await page.screenshot({ type: "jpeg", quality: 92 })).toString("base64"));
  }
  const [side, big] = [SIDE * NEARER, 0.85];
  const cells = DOES.flatMap(({ name, state }, k) => {
    const at = new Vector3(spots[k]!.x - half, heights[k]! + 0.3 + (state === HUNGRY || state === THIRSTY ? 0.3 : 0), spots[k]!.y - half).project(stage.camera);
    const [x, y] = [((at.x + 1) / 2) * WIDTH * NEARER - side / 2, ((1 - at.y) / 2) * HEIGHT * NEARER - side / 2];
    return frames.map((_, frame) => `<div class="f${frame}" style="background-position:${-x}px ${-y}px">${frame === 0 ? name : ""}</div>`);
  });
  const sheet = await browser.newPage({ viewport: { width: Math.round(FRAMES * 2 * side * big), height: Math.round(Math.ceil(DOES.length / 2) * side * big) } });
  const looks = frames.map((shot, frame) => `.f${frame}{background-image:url(data:image/jpeg;base64,${shot})}`).join("");
  await sheet.setContent(`<style>body{margin:0;display:flex;flex-wrap:wrap;zoom:${big};width:${FRAMES * 2 * side}px}div{width:${side}px;height:${side}px;font:bold 20px sans-serif;color:#fff;text-shadow:0 0 4px #000}${looks}</style>${cells.join("")}`);
  await sheet.waitForTimeout(500);
  writeFileSync(path.join(out, "rabbit-moves.jpg"), await sheet.screenshot({ type: "jpeg", quality: 90 }));
  await sheet.close();
  await page.close();
}

await Promise.all([shootGame("", 1, false), shootGame("-tablet", 1.5, true), shootMoves()]);
await browser.close();
await new Promise<void>((resolve) => server.httpServer.close(() => resolve()));
rmSync(dist, { recursive: true, force: true });
if (failures.length > 0) {
  console.error(failures.join("\n"));
  process.exit(1);
}
console.log("shot");
