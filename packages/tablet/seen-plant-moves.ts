// How the plants grow, answer a tap, dry out, drown and get well again, as seen (increment_8a1ecaccb0ec, ADR-0045 D1): builds
// the game, opens it on a fixed seed with the drawing's clock held, and stands in it one flower, shrub, tree and clump of long
// grass. It runs the game on moment by moment and lays each plant's moments side by side, a strip to a plant: growing from
// each stage into the next, tapped, on cracked ground and in a puddle till nearly gone, and brought back from each. It does so
// at 1280x800, at her tablet's 1.5 device pixel ratio, and close up. In a puddle each stands as a seedling,
// and all but the tree drown: a flood never harms a tree (ADR-0046 D5).
//
//   node packages/tablet/seen-plant-moves.ts [out dir] [chrome path] [--root <packages/tablet of another checkout>] [--only dry-close,tap]
//
// Writes <grow|tap|dry|drown|dry-mends|drown-mends><|-tablet|-close>.jpg; exits non-zero if a plant is not as asked.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import type { Page } from "playwright";
import { Vector3 } from "three";
import { build, preview } from "vite";

import { openChrome } from "@little-forest/look-and-sound/capture-chrome";
import { buildMeadowStage } from "@little-forest/look-and-sound/meadow-stage";
import { DROWNING, FLOWER, FOREST_SIZE, HEALTHY, LONG_GRASS, type Meadow, type PlantKind, SHRUB, TREE, WILTING } from "@little-forest/meadow/meadow";

const [WIDTH, HEIGHT] = [1280, 800];
const NEARER = 3;
const FRAMES = 12;
// Each moment is this much of the screen round its plant, and laid out this big.
const [SEEN, LAID] = [84, 150];
const KINDS: { kind: PlantKind; across: number }[] = [{ kind: FLOWER, across: -4.8 }, { kind: SHRUB, across: -1.6 }, { kind: TREE, across: 1.6 }, { kind: LONG_GRASS, across: 4.8 }];

const args = process.argv.slice(2);
const rootAt = args.indexOf("--root");
const root = rootAt >= 0 ? path.resolve(args.splice(rootAt, 2)[1]!) : fileURLToPath(new URL(".", import.meta.url));
const onlyAt = args.indexOf("--only");
const only = onlyAt >= 0 ? args.splice(onlyAt, 2)[1]!.split(",") : undefined;
const [out = ".", chrome = "/usr/bin/google-chrome"] = args;
mkdirSync(out, { recursive: true });

const stage = buildMeadowStage();
stage.resize(WIDTH, HEIGHT);
stage.camera.updateMatrixWorld();
const right = new Vector3().setFromMatrixColumn(stage.camera.matrixWorld, 0).setY(0).normalize();
const near = new Vector3().setFromMatrixColumn(stage.camera.matrixWorld, 2).setY(0).normalize();
const half = FOREST_SIZE / 2;
const spots = KINDS.map(({ kind, across }) => {
  const at = right.clone().multiplyScalar(across).addScaledVector(near, -2.2);
  return { kind, x: half + at.x, y: half + at.z };
});

const dist = mkdtempSync(path.join(tmpdir(), "little-forest-seen-"));
await build({ root, configFile: path.join(root, "vite.config.ts"), logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const url = server.resolvedUrls?.local[0];
if (url === undefined) throw new Error("the preview server has no address");
const browser = await openChrome(chrome);
const failures: string[] = [];

interface Game { meadow: Meadow; advance(ticks: number): void; run(seconds: number, fps?: number): void }
interface Profile { name: string; scale: number; nearer: number; touch: boolean }
interface Stood { x: number; y: number }
type Action = "tap" | "grow" | "dry" | "drown";
const ILLS = { dry: { land: "cracked", growth: 1, harm: WILTING }, drown: { land: "puddle", growth: 0.4, harm: DROWNING } } as const;

async function open({ scale, nearer, touch }: Profile): Promise<{ page: Page; heights: number[] }> {
  const page = await browser.newPage({ viewport: { width: WIDTH * nearer, height: HEIGHT * nearer }, deviceScaleFactor: scale, hasTouch: touch, isMobile: touch });
  page.on("pageerror", (error) => failures.push(error.message));
  page.on("console", (message) => message.text().includes("WebGLProgram") && failures.push(message.text()));
  await page.goto(`${url}?seed=7&ticks=0&foxes=0&land=dry`);
  await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
  const heights = await page.evaluate((wanted) => {
    const { meadow: m } = (window as unknown as { littleForest: Game }).littleForest;
    m.grass.fill(0.6);
    m.ground.fill(1);
    return wanted.map(({ x, y, kind }) => (m.crowdIn(x, y, kind) < 0 ? -99 : m.heightAt(x, y)));
  }, spots);
  if (heights.includes(-99)) failures.push("a plant does not stand");
  await page.waitForTimeout(500);
  return { page, heights };
}

// Sets every plant's growth and health, and the land under each: well, cracked or a puddle; then runs the game on.
type Land = "well" | "cracked" | "puddle";
const hold = (page: Page, set: { growth?: number; health?: number; land?: Land; seconds: number }): Promise<number[]> =>
  page.evaluate(
    ([wanted, { growth, health, land = "well", seconds }]) => {
      const game = (window as unknown as { littleForest: Game }).littleForest;
      const m = game.meadow;
      const plants = wanted.map(({ x, y }) => Array.from({ length: m.flowerCount }, (_, k) => k).find((k) => Math.hypot(m.flowerX[k]! - x, m.flowerY[k]! - y) < 0.01) ?? -1);
      const settle = (): void =>
        wanted.forEach(({ x, y }, k) => {
          const cell = Math.floor(y) * m.size + Math.floor(x);
          m.water[cell] = land === "cracked" ? 0 : land === "puddle" ? 1 : 0.55;
          m.cracked[cell] = land === "cracked" ? 1 : 0;
          m.puddle[cell] = land === "puddle" ? 1 : 0;
          m.desert[cell] = 0;
          if (growth !== undefined) m.flowerGrowth[plants[k]!] = growth;
        });
      settle();
      if (health !== undefined) for (const plant of plants) m.flowerHealth[plant] = health;
      for (let left = seconds; left > 1e-6; left -= 0.1) {
        game.run(Math.min(0.1, left));
        settle();
      }
      return plants.map((plant) => (plant < 0 ? -1 : m.harm(plant)));
    },
    [spots, set] as const,
  );

async function moments(profile: Profile, action: Action): Promise<void> {
  const { page, heights } = await open(profile);
  const wide = SEEN * profile.nearer;
  let strips: string[][] = spots.map(() => []);
  // Where each plant is seen now: the camera goes with her.
  const seenAt = async (): Promise<Stood[]> => {
    const [x, y] = await page.evaluate(() => {
      const { follow } = (window as unknown as { littleForest: { follow: Stood } }).littleForest;
      return [follow.x, follow.y] as const;
    });
    // And, last, where she started.
    return [...spots, { x: half, y: half }].map((spot, k) => {
      const seen = new Vector3(spot.x - x, (heights[k] ?? 0) + 0.42, spot.y - y).project(stage.camera);
      return { x: ((seen.x + 1) / 2) * WIDTH * profile.nearer, y: ((1 - seen.y) / 2) * HEIGHT * profile.nearer };
    });
  };
  const shoot = async (only?: number): Promise<void> => {
    await page.waitForTimeout(50);
    // One picture of all of them, or of one alone; each is then cut out of it.
    const seen = (await seenAt()).slice(0, spots.length).map(({ x, y }) => ({ x: Math.round(x - wide / 2), y: Math.round(y - wide / 2) }));
    const of = only === undefined ? seen : [seen[only]!];
    const [left, top] = [Math.min(...of.map(({ x }) => x)), Math.min(...of.map(({ y }) => y))];
    const clip = { x: left, y: top, width: Math.max(...of.map(({ x }) => x)) + wide - left, height: Math.max(...of.map(({ y }) => y)) + wide - top };
    const shot = (await page.screenshot({ type: "jpeg", quality: 95, clip })).toString("base64");
    const by = LAID / wide;
    for (const [k, { x, y }] of of.entries()) {
      strips[only ?? k]!.push(`<div style="background:url(data:image/jpeg;base64,${shot}) ${(left - x) * by}px ${(top - y) * by}px / ${clip.width * by}px"></div>`);
    }
  };
  const sheet = async (name: string): Promise<void> => {
    const laid = await browser.newPage({ viewport: { width: FRAMES * LAID, height: spots.length * LAID } });
    await laid.setContent(`<style>body{margin:0;display:grid;grid-template-columns:repeat(${FRAMES},${LAID}px)}div{width:${LAID}px;height:${LAID}px}</style>${strips.flat().join("")}`);
    await laid.waitForTimeout(300);
    writeFileSync(path.join(out, `${name}${profile.name}.jpg`), await laid.screenshot({ type: "jpeg", quality: 88 }));
    await laid.close();
    strips = spots.map(() => []);
  };

  if (action === "tap") {
    // Each in turn, twelve moments from when she reaches it, behind it, the spirit sent back between them.
    const tap = ({ x, y }: Stood): Promise<void> => (profile.touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
    await hold(page, { growth: 1, seconds: 2 });
    for (let k = 0; k < spots.length; k += 1) {
      const { x, y } = (await seenAt())[k]!;
      await tap({ x: x + 25, y: y - 35 });
      const runs = (): Promise<boolean> => page.evaluate(() => (window as unknown as { littleForest: { spirit: { travelling: boolean } } }).littleForest.spirit.travelling);
      for (let frame = 0; frame < 150 && (await runs()); frame += 1) await hold(page, { growth: 1, seconds: 1 / 30 });
      for (let frame = 0; frame < FRAMES; frame += 1) {
        await shoot(k);
        await hold(page, { growth: 1, seconds: 0.1 });
      }
      await tap((await seenAt())[spots.length]!);
      await hold(page, { growth: 1, seconds: 3 });
    }
    await sheet("tap");
  } else if (action === "grow") {
    // Six moments round each stage's giving way to the next.
    for (const [before, after] of [[0.49, 0.5], [0.99, 1]] as const) {
      await hold(page, { growth: before, seconds: 2 });
      await hold(page, { growth: before, seconds: 0.1 });
      await shoot();
      for (const seconds of [0.1, 0.2, 0.25, 0.35, 0.8]) {
        await hold(page, { growth: after, seconds });
        await shoot();
      }
    }
    await sheet("grow");
  } else {
    const { land, growth, harm } = ILLS[action];
    await hold(page, { growth, health: 1, seconds: 2 });
    await shoot();
    for (let frame = 1; frame < FRAMES; frame += 1) {
      const harms = await hold(page, { growth, land, seconds: 2.6 });
      if (harms.some((now, k) => now !== (action === "drown" && KINDS[k]!.kind === TREE ? HEALTHY : harm))) failures.push(`${action}${profile.name}: moment ${frame} holds harms ${harms.join()}`);
      await shoot();
    }
    await sheet(action);
    await hold(page, { growth, land, health: 0.2, seconds: 0.1 });
    await shoot();
    for (let frame = 1; frame < FRAMES; frame += 1) {
      await hold(page, { growth, seconds: frame < 8 ? 1.1 : 0.25 });
      await shoot();
    }
    await sheet(`${action}-mends`);
  }
  await page.close();
}

const PROFILES: Profile[] = [
  { name: "", scale: 1, nearer: 1, touch: false },
  { name: "-tablet", scale: 1.5, nearer: 1, touch: true },
  { name: "-close", scale: 1, nearer: NEARER, touch: false },
];
// Four at a time, the box being shared.
const wanted = PROFILES.flatMap((profile) => (["tap", "grow", "dry", "drown"] as const).map((action) => ({ profile, action }))).filter(({ profile, action }) => only?.includes(`${action}${profile.name}`) ?? true);
const inTurn = async (): Promise<void> => {
  for (let next = wanted.pop(); next !== undefined; next = wanted.pop()) await moments(next.profile, next.action);
};
await Promise.all([inTurn(), inTurn(), inTurn(), inTurn()]);
await browser.close();
await new Promise<void>((resolve) => server.httpServer.close(() => resolve()));
rmSync(dist, { recursive: true, force: true });
if (failures.length > 0) {
  console.error([...new Set(failures)].join("\n"));
  process.exit(1);
}
console.log("shot");
