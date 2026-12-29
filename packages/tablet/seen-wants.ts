// What a rabbit wants, seen in what it does (ADR-0052 D7, increment_cd16360781ec): builds the game, opens it on a fixed seed and
// lets rabbits live there of themselves: some with grass and water enough, some thirsty near the river, some thirsty with no water
// anywhere, and some on ground eaten bare. It shoots each at 1280x800 and at her tablet's 1.5 device pixel ratio, by touch.
//
//   node packages/tablet/seen-wants.ts [out dir] [chrome path]
//
// Writes, for each size, wants-<scene>.jpg, the game as she sees it, and wants-strips.jpg: a rabbit to a row, moment by moment, each
// row named only by a letter, so that a reader can be asked what each wants. Says which is which on stdout, and exits non-zero if a rabbit did not
// do what its row is there to show.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import type { Page } from "playwright";
import { Vector3 } from "three";
import { build, preview } from "vite";

import { DRINKING, GRAZING, HUNGRY, THIRSTY, THIRSTY_AFTER } from "@little-forest/animals/rabbits";
import { openChrome } from "@little-forest/look-and-sound/capture-chrome";
import { buildMeadowStage } from "@little-forest/look-and-sound/meadow-stage";
import { FOREST_SIZE, GRASS_FLOOR } from "@little-forest/meadow/meadow";

const [WIDTH, HEIGHT] = [1280, 800];
const [MOMENTS, APART, SIDE] = [10, 0.4, 150];
const [out = ".", chrome = "/usr/bin/google-chrome"] = process.argv.slice(2);

interface Scene {
  name: string;
  grass: number;
  dry?: boolean;
  // How thirsty its rabbits are, in seconds since they drank; the state shot; and how many rows of it.
  thirst: number;
  state: number;
  rows: number;
  // Along the screen and down it from her, in cells; `bank`, how far from the river instead.
  at: [number, number][];
  bank?: number;
  // The seconds between its moments, if not APART.
  apart?: number;
}
const SCENES: Scene[] = [
  { name: "content", grass: 0.9, thirst: 0, state: GRAZING, rows: 2, at: [[-6, -3], [6, 3], [-5, 4], [4, -4]] },
  { name: "to-water", grass: 0.9, thirst: THIRSTY_AFTER, state: DRINKING, rows: 2, at: [[7, -2], [7, 3]], bank: 1.6 },
  { name: "no-water", grass: 0.9, dry: true, apart: 0.8, thirst: THIRSTY_AFTER, state: THIRSTY, rows: 2, at: [[-5, -1.5], [5, 2], [-3, 4.5], [3, -4]] },
  { name: "bare", grass: GRASS_FLOOR + 0.01, thirst: 0, state: HUNGRY, rows: 2, at: [[-6, -3], [6, 3], [-5, 4], [4, -4]] },
];
// The order the rows go in: no telling which is which by it.
const ORDER = [5, 2, 0, 7, 3, 4, 6, 1];

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-seen-"));
await build({ root, logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const url = server.resolvedUrls?.local[0];
if (url === undefined) throw new Error("the preview server has no address");
const browser = await openChrome(chrome);

const stage = buildMeadowStage();
stage.camera.updateMatrixWorld();
const right = new Vector3().setFromMatrixColumn(stage.camera.matrixWorld, 0).setY(0).normalize();
const near = new Vector3().setFromMatrixColumn(stage.camera.matrixWorld, 2).setY(0).normalize();
const half = FOREST_SIZE / 2;
const failures: string[] = [];

const game = <T>(page: Page, body: string, a: unknown = null): Promise<T> =>
  page.evaluate(([text, arg]) => new Function("g", "a", text)((window as unknown as { littleForest: unknown }).littleForest, arg), [body, a] as const) as Promise<T>;

type Seen = { id: number; state: number; x: number; y: number };
type Row = { scene: string; shots: string[]; x: number; y: number };

async function shootScene(size: string, scale: number, touch: boolean, scene: Scene): Promise<Row[]> {
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: scale, hasTouch: touch, isMobile: touch });
  await page.goto(`${url}?seed=7&ticks=0&fps=1`);
  await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
  const spots = scene.at.map(([across, down]) => {
    const at = right.clone().multiplyScalar(across).addScaledVector(near, down);
    return { x: half + at.x, y: half + at.z };
  });
  await game(page, `const { meadow: m, rabbits: r } = g;
    g.showBees(false);
    g.held = () => { m.grass.fill(a.grass); m.ground.fill(1); };
    g.held();
    if (a.dry) m.nearestWater = () => undefined;
    for (const s of a.spots) {
      let { x, y } = s;
      if (a.bank !== undefined) {
        const shore = m.nearestWater(x, y);
        const away = Math.hypot(x - shore.x, y - shore.y) || 1;
        [x, y] = [shore.x + ((x - shore.x) / away) * a.bank, shore.y + ((y - shore.y) / away) * a.bank];
      }
      const k = r.crowdIn(x, y);
      if (k >= 0) r.thirst[k] = a.thirst;
    }`, { ...scene, spots });
  const step = (): Promise<Seen[]> =>
    game<Seen[]>(page, `g.held(); g.run(a, 1 / a); const r = g.rabbits; return Array.from({ length: r.count }, (_, k) => { const at = g.onScreen(r.x[k], r.y[k]); return { id: r.id[k], state: r.state[k], x: at.x, y: at.y }; });`, scene.apart ?? APART);
  // Till one is at it. The page draws only what is asked of it, one frame to a moment, so that it is soon done.
  await game(page, `for (let k = 0; k < 300; k += 1) {
    g.held();
    g.advance(1);
    if (g.rabbits.state.subarray(0, g.rabbits.count).includes(a)) break;
  }`, scene.state);
  let seen = await step();
  const took: { png: string; seen: Seen[] }[] = [];
  const moments = scene.state === HUNGRY ? 2.5 * MOMENTS : MOMENTS;
  for (let k = 0; k < moments; k += 1) {
    took.push({ png: (await page.screenshot({ type: "jpeg", quality: 92 })).toString("base64"), seen });
    if (k === Math.floor(MOMENTS / 2)) writeFileSync(path.join(out, `wants-${scene.name}${size}.jpg`), Buffer.from(took[k]!.png, "base64"));
    seen = await step();
  }
  await page.close();
  // The rabbits that were at it longest, from when each began.
  const rows: { many: number; inside: boolean; row: Row }[] = [];
  for (const id of new Set(took.flatMap((one) => one.seen.map((rabbit) => rabbit.id)))) {
    const mine = took.map(({ png, seen }) => ({ png, rabbit: seen.find((rabbit) => rabbit.id === id) })).filter(({ rabbit }) => rabbit?.state === scene.state).slice(0, MOMENTS);
    if (mine.length === 0) continue;
    const middle = (of: "x" | "y"): number => (Math.max(...mine.map(({ rabbit }) => rabbit![of])) + Math.min(...mine.map(({ rabbit }) => rabbit![of]))) / 2;
    const wide = (of: "x" | "y"): number => 2 * (Math.max(...mine.map(({ rabbit }) => rabbit![of])) - middle(of));
    // Its whole way within its row's pictures.
    rows.push({ many: mine.length, inside: Math.max(wide("x"), wide("y")) < SIDE - 40, row: { scene: scene.name, shots: mine.map(({ png }) => png), x: middle("x"), y: middle("y") } });
  }
  rows.sort((a, b) => b.many - a.many);
  const good = rows.filter(({ many, inside, row }) => many >= MOMENTS && inside && row.x > SIDE / 2 && row.x < WIDTH - SIDE / 2 && row.y > SIDE / 2 && row.y < HEIGHT - SIDE / 2);
  if (good.length < scene.rows) failures.push(`${scene.name}${size}: ${good.length} rabbits at it of ${scene.rows} (${rows.map(({ many, inside }) => `${many} ${inside}`)})`);
  return good.slice(0, scene.rows).map(({ row }) => row);
}

async function shoot(size: string, scale: number, touch: boolean): Promise<void> {
  const rows: Row[] = [];
  for (const scene of SCENES) rows.push(...(await shootScene(size, scale, touch, scene)));
  const order = ORDER.filter((k) => k < rows.length).map((k) => rows[k]!);
  const looks: string[] = [];
  const cells = order.map(({ shots, x, y }, row) => {
    const letter = String.fromCharCode(65 + row);
    return shots.map((shot, k) => {
      looks.push(`.s${row}-${k}{background-image:url(data:image/jpeg;base64,${shot})}`);
      return `<div class="s${row}-${k}" style="background-position:${SIDE / 2 - x}px ${SIDE / 2 - y}px">${k === 0 ? letter : ""}</div>`;
    }).join("");
  });
  // Each picture's own pixels, no nearer than she sees them.
  const page = await browser.newPage({ viewport: { width: MOMENTS * SIDE, height: order.length * SIDE }, deviceScaleFactor: scale });
  await page.setContent(`<style>body{margin:0;display:flex;flex-wrap:wrap}div{width:${SIDE}px;height:${SIDE}px;box-sizing:border-box;background-size:${WIDTH}px ${HEIGHT}px;box-shadow:inset 0 0 0 1px #fff8;font:bold 20px sans-serif;color:#fff;text-shadow:0 0 4px #000}${looks.join("")}</style>${cells.join("")}`);
  await page.waitForTimeout(800);
  writeFileSync(path.join(out, `wants-strips${size}.jpg`), await page.screenshot({ type: "jpeg", quality: 92 }));
  await page.close();
  console.log(`wants-strips${size}.jpg: ${order.map(({ scene }, k) => `${String.fromCharCode(65 + k)} ${scene}`).join(", ")}`);
}

await Promise.all([shoot("", 1, false), shoot("-tablet", 1.5, true)]);
await browser.close();
await new Promise<void>((resolve) => server.httpServer.close(() => resolve()));
rmSync(dist, { recursive: true, force: true });
if (failures.length > 0) {
  console.error(failures.join("\n"));
  process.exit(1);
}
