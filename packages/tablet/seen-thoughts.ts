// The rabbits' thought bubbles as seen (increment_52b30a0321b6, ADR-0045 D1): builds the game, opens it on a fixed seed with
// the meadow held still, and stands a hungry rabbit, a thirsty one and a hungry baby on grass above her, and the same on
// bare dirt below her. It shoots them in the game at 1280x800 and at her tablet's 1.5 device pixel ratio, then close up,
// and the hungry and the thirsty one's bubbles coming up, moment by moment, with the drawing's clock held.
//
//   node packages/tablet/seen-thoughts.ts [out dir] [chrome path] [--root <packages/tablet of another checkout>]
//
// Writes thoughts-game.jpg, thoughts-game-tablet.jpg, thoughts-close.jpg and thoughts-pop.jpg; exits non-zero if a rabbit is
// not drawn.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium, type Page } from "playwright";
import { Vector3 } from "three";
import { build, preview } from "vite";

import { HUNGRY, THIRSTY } from "@little-forest/animals/rabbits";
import { buildMeadowStage } from "@little-forest/look-and-sound/meadow-stage";
import { FOREST_SIZE } from "@little-forest/meadow/meadow";

const [WIDTH, HEIGHT] = [1280, 800];
// The close pictures are cut from a screen this many times bigger, which shows the same forest, only nearer.
const NEARER = 4;
const SIDE = 100;
// The bubbles are shot at these frames after the rabbits first want something, 30 a second.
const MOMENTS = [1, 3, 5, 7, 10, 14, 24];

const args = process.argv.slice(2);
const rootAt = args.indexOf("--root");
const root = rootAt >= 0 ? path.resolve(args.splice(rootAt, 2)[1]!) : fileURLToPath(new URL(".", import.meta.url));
const [out = ".", chrome = "/usr/bin/google-chrome"] = args;

const dist = mkdtempSync(path.join(tmpdir(), "little-forest-seen-"));
await build({ root, configFile: path.join(root, "vite.config.ts"), logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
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
const WANTS = [
  { state: HUNGRY, thirsty: 0, grown: 1 },
  { state: THIRSTY, thirsty: 1, grown: 1 },
  { state: HUNGRY, thirsty: 0, grown: 0 },
];
const spots = [-2.4, 3.6].flatMap((down) =>
  WANTS.map((want, k) => {
    const at = right.clone().multiplyScalar((k - 1) * 1.7).addScaledVector(near, down);
    const faces = right.clone().addScaledVector(near, 0.5);
    return { ...want, x: half + at.x, y: half + at.z, heading: Math.atan2(faces.z, faces.x) };
  }),
);

const game = <T>(page: Page, body: string, a: unknown = null): Promise<T> =>
  page.evaluate(([text, arg]) => new Function("g", "a", text)((window as unknown as { littleForest: unknown }).littleForest, arg), [body, a] as const) as Promise<T>;

async function open(scale: number, nearer: number, touch: boolean): Promise<Page> {
  const page = await browser.newPage({ viewport: { width: WIDTH * nearer, height: HEIGHT * nearer }, deviceScaleFactor: scale, hasTouch: touch, isMobile: touch });
  await page.goto(`${url}?seed=7&ticks=0`);
  await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
  await page.waitForTimeout(800);
  return page;
}

// Stands the rabbits, wanting nothing yet, and gives the land's height under each.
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
      r.x[k] = r.lastX[k] = r.spotX[k] = s.x;
      r.y[k] = r.lastY[k] = r.spotY[k] = s.y;
      r.heading[k] = s.heading;
      r.home[k] = -1;
      r.grown[k] = s.grown;
      return m.heightAt(s.x, s.y);
    });`, spots);
const want = (page: Page): Promise<void> => game(page, `a.forEach((s, k) => { g.rabbits.state[k] = s.state; g.rabbits.thirsty[k] = s.thirsty; });`, spots);

const failures: string[] = [];
async function shootGame(name: string, scale: number, touch: boolean): Promise<void> {
  const page = await open(scale, 1, touch);
  await stand(page);
  await want(page);
  await page.waitForTimeout(1500);
  const drawn = await game<number>(page, "return g.drawn().rabbits;");
  if (drawn !== spots.length) failures.push(`${drawn} rabbits drawn of ${spots.length}`);
  writeFileSync(path.join(out, `thoughts-game${name}.jpg`), await page.screenshot({ type: "jpeg", quality: 90 }));
  await page.close();
}

async function shootClose(): Promise<void> {
  const page = await open(1, NEARER, false);
  const heights = await stand(page);
  const side = SIDE * NEARER;
  const cut = (spot: number, shot: string): string => {
    const at = new Vector3(spots[spot]!.x - half, heights[spot]! + 0.9, spots[spot]!.y - half).project(stage.camera);
    const [x, y] = [((at.x + 1) / 2) * WIDTH * NEARER - side / 2, ((1 - at.y) / 2) * HEIGHT * NEARER - side / 2];
    return `<div style="background:url(${shot}) ${-x}px ${-y}px"></div>`;
  };
  const sheet = async (file: string, across: number, zoom: number, cells: string[]): Promise<void> => {
    const page = await browser.newPage({ viewport: { width: Math.round(across * side * zoom), height: Math.round((cells.length / across) * side * zoom) } });
    await page.setContent(`<style>body{margin:0;display:flex;flex-wrap:wrap;zoom:${zoom};width:${across * side}px}div{width:${side}px;height:${side}px}</style>${cells.join("")}`);
    await page.waitForTimeout(500);
    writeFileSync(path.join(out, file), await page.screenshot({ type: "jpeg", quality: 90 }));
    await page.close();
  };
  // As data, a picture this big is only held once the page draws it, so each moment is kept as its own.
  const shoot = async (): Promise<string> => `data:image/jpeg;base64,${(await page.screenshot({ type: "jpeg", quality: 92 })).toString("base64")}`;
  await game(page, "g.run(1 / 30);");
  await want(page);
  const shots: string[] = [];
  let frame = 0;
  for (const moment of MOMENTS) {
    for (; frame < moment; frame += 1) {
      // Held where it stands: only the drawing's clock goes on.
      await game(page, `g.run(1 / 30); a.forEach((s, k) => { const r = g.rabbits; r.x[k] = r.lastX[k] = s.x; r.y[k] = r.lastY[k] = s.y; r.heading[k] = s.heading; r.hop[k] = 0; r.state[k] = s.state; r.thirsty[k] = s.thirsty; });`, spots);
    }
    await page.waitForTimeout(200);
    shots.push(await shoot());
  }
  await sheet("thoughts-pop.jpg", MOMENTS.length, 0.6, [0, 1].flatMap((spot) => shots.map((shot) => cut(spot, shot))));
  await sheet("thoughts-close.jpg", WANTS.length, 1, spots.map((_, spot) => cut(spot, shots.at(-1)!)));
  await page.close();
}

await Promise.all([shootGame("", 1, false), shootGame("-tablet", 1.5, true), shootClose()]);
await browser.close();
await new Promise<void>((resolve) => server.httpServer.close(() => resolve()));
rmSync(dist, { recursive: true, force: true });
if (failures.length > 0) {
  console.error(failures.join("\n"));
  process.exit(1);
}
console.log("shot");
