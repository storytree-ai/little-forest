// The second round's capture (arc_c0cb01684f3a): builds the game and plays one seeded session through the arc's end
// state, on a desktop (1280x800, a mouse) and at her tablet's size (1280x800 CSS at a 1.5 device pixel ratio, touch,
// the main thread CPU-throttled 4x as the research record's stand-in for a Galaxy Tab A9+), and shoots each moment.
//
// The session, on a held forest (?seed=7&ticks=0, moved on through window.littleForest.advance): the fresh forest;
// her tap, the spirit running there, kneeling to plant and the sprout; more taps round the glade; rain over the whole
// forest from the top-left controls, and a tap in the rain still planting; a pond and a river she makes; what she
// planted growing; rabbits walking in, drinking at her pond and resting in a burrow they dug; bees and butterflies
// come, and wild flowers spreading by themselves; then the forest left to dry, browning slowly, and the rabbits
// wandering off.
//
//   node packages/tablet/capture-round-two.ts [out dir] [chrome path] [--profiles desktop,tablet]
//
// Writes <profile>-NN-*.png, prints every check, and exits non-zero if one fails.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { type CDPSession, chromium, type Page } from "playwright";
import { Vector3 } from "three";
import { build, preview } from "vite";

import { LEAVING, PLANTED_TO_ATTRACT, RESTING } from "@little-forest/animals/rabbits";
import { createTray } from "@little-forest/hands/tray";
import { buildMeadowStage } from "@little-forest/look-and-sound/meadow-stage";
import { sceneryPieces } from "@little-forest/look-and-sound/scenery";
import { TICK_HZ } from "@little-forest/meadow/clock";
import { DIRT_GROUND, MEADOW_SIZE, SPELL_SECONDS } from "@little-forest/meadow/meadow";
import { POND_RADIUS } from "@little-forest/meadow/water";

const WIDTH = 1280;
const HEIGHT = 800;
const SEED = 7;
const MINUTE = 60 * TICK_HZ;
const flag = (name: string, fallback: string): string => {
  const at = process.argv.indexOf(`--${name}`);
  return at > 0 ? process.argv[at + 1]! : fallback;
};
const positional = process.argv.slice(2).filter((arg, k, all) => !arg.startsWith("--") && !all[k - 1]?.startsWith("--"));
const out = positional[0] ?? ".";
const chrome = positional[1] ?? "/usr/bin/google-chrome";

interface Profile {
  name: string;
  scale: number;
  touch: boolean;
  throttle: number;
}
const PROFILES: Profile[] = [
  { name: "desktop", scale: 1, touch: false, throttle: 1 },
  { name: "tablet", scale: 1.5, touch: true, throttle: 4 },
];
const wanted = flag("profiles", PROFILES.map((p) => p.name).join(",")).split(",");

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-round-two-"));
await build({ root, logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const url = server.resolvedUrls?.local[0];
if (url === undefined) throw new Error("the preview server has no address");
const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ["--ignore-gpu-blocklist", "--use-gl=angle"] });

type Point = { x: number; y: number };
const stage = buildMeadowStage();
stage.resize(WIDTH, HEIGHT);
stage.camera.updateMatrixWorld();
const screen = (x: number, y: number): Point => {
  const p = new Vector3(x - MEADOW_SIZE / 2, 0, y - MEADOW_SIZE / 2).project(stage.camera);
  return { x: ((p.x + 1) / 2) * WIDTH, y: ((1 - p.y) / 2) * HEIGHT };
};
const buttons = createTray().layout(WIDTH, HEIGHT);
const middleOf = (control: string): Point => {
  const b = buttons.find((button) => button.control === control)!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};

// Where she plants and makes water: open ground in the glade, clear of the forest's still things.
const still = sceneryPieces(MEADOW_SIZE);
const open = (x: number, y: number, room: number) => still.every((piece) => Math.hypot(piece.x - x, piece.y - y) > room);
const inSight = (p: Point) => p.x > 160 && p.y > 160 && p.x < WIDTH - 120 && p.y < HEIGHT - 100;
const spots: Point[] = [];
for (let y = 4.5; y < MEADOW_SIZE - 4; y += 0.5) for (let x = 4.5; x < MEADOW_SIZE - 4; x += 0.5) if (open(x, y, 1.5) && inSight(screen(x, y))) spots.push({ x, y });
const byMiddle = (a: Point, b: Point) => Math.hypot(screen(a.x, a.y).x - WIDTH / 2, screen(a.x, a.y).y - HEIGHT / 2) - Math.hypot(screen(b.x, b.y).x - WIDTH / 2, screen(b.x, b.y).y - HEIGHT / 2);
const RIVER: Point = { x: 4.5, y: -2.5 };
const pond = spots.filter((p) => open(p.x, p.y, POND_RADIUS + 1.5) && open(p.x + RIVER.x, p.y + RIVER.y, 1.5) && open(p.x + RIVER.x / 2, p.y + RIVER.y / 2, 1.5)).sort(byMiddle)[0]!;
const river = { x: pond.x + RIVER.x, y: pond.y + RIVER.y };
const plantings = spots
  .filter((p) => Math.hypot(p.x - pond.x, p.y - pond.y) > 4 && Math.hypot(p.x - river.x, p.y - river.y) > 3)
  .sort(byMiddle)
  .reduce<Point[]>((chosen, p) => (chosen.every((q) => Math.hypot(q.x - p.x, q.y - p.y) > 2) ? [...chosen, p] : chosen), [])
  .slice(0, 13);

const failures: string[] = [];

async function session(profile: Profile): Promise<void> {
  const context = await browser.newContext({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: profile.scale, hasTouch: profile.touch, isMobile: profile.touch });
  const page: Page = await context.newPage();
  const cdp: CDPSession = await context.newCDPSession(page);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${url}?seed=${SEED}&ticks=0`);
  await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
  await page.waitForTimeout(1000);
  if (profile.throttle > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: profile.throttle });

  const check = (ok: boolean, said: string) => {
    console.log(`${ok ? "ok  " : "FAIL"} [${profile.name}] ${said}`);
    if (!ok) failures.push(`[${profile.name}] ${said}`);
  };
  const game = <T>(body: string, a: unknown = null): Promise<T> =>
    page.evaluate(([text, arg]) => new Function("g", "a", text)((window as unknown as { littleForest: unknown }).littleForest, arg), [body, a] as const) as Promise<T>;
  let n = 0;
  const shot = async (name: string): Promise<void> => {
    const file = `${profile.name}-${String(n++).padStart(2, "0")}-${name}.png`;
    writeFileSync(path.join(out, file), await page.screenshot());
  };
  async function tap(at: Point, settle = 1500, wait = true): Promise<void> {
    if (profile.touch) {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ ...at, id: 1, radiusX: 6, radiusY: 6 }] });
      await page.waitForTimeout(80);
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    } else {
      await page.mouse.click(at.x, at.y, { delay: 80 });
    }
    await page.waitForTimeout(settle);
    if (!wait) return;
    // The spirit moves by the drawing's frames, at most a tenth of a second each: on a slow headless frame rate it
    // takes longer than her eye would see, so wait until it has done what she sent it to.
    await page.waitForFunction(() => {
      const { spirit } = (window as unknown as { littleForest: { spirit: { travelling: boolean; planting: number } } }).littleForest;
      return !spirit.travelling && spirit.planting < 0;
    }, null, { timeout: 30_000 });
  }
  // Moves the held forest on, a tick at a time, until `until` holds (a function body of g) or the ticks run out.
  const advance = async (ticks: number, until = "false"): Promise<number> => {
    const ran = await game<number>(`for (let t = 0; t < a; t += 1) { g.advance(1); if ((() => { ${until} })()) return t + 1; } return a;`, ticks);
    await page.waitForTimeout(600);
    return ran;
  };
  const sown = () => game<number>("let n = 0; for (let k = 0; k < g.meadow.flowerCount; k += 1) n += g.meadow.flowerSown[k]; return n;");
  const wild = () => game<number>("let n = 0; for (let k = 0; k < g.meadow.flowerCount; k += 1) n += 1 - g.meadow.flowerSown[k]; return n;");

  // 1. A fresh forest: trees standing, dirt patches among the grass, no border.
  await shot("open");
  const dirt = await game<number>("let n = 0; for (const v of g.meadow.ground) n += v < a ? 1 : 0; return n;", DIRT_GROUND + 0.02);
  check(dirt > 0, `the fresh forest has dirt patches among its grass (${dirt} cells)`);
  check((await page.evaluate(() => document.querySelectorAll("button, input, select, a").length)) === 0, "nothing on the page to read or steer by but the picture controls");

  // 2 and 4. Plant chosen on the right-hand panel (a tap with nothing chosen only walks, ADR-0038 D2), her tap: the
  // spirit runs there, kneels to plant, and the sprout comes up.
  await tap(middleOf("plant"), 500);
  const first = screen(plantings[0]!.x, plantings[0]!.y);
  await tap(first, 250, false);
  check(await game<boolean>("return g.spirit.travelling"), "the spirit runs to her tap");
  await shot("running");
  await page.waitForFunction(() => (window as unknown as { littleForest: { spirit: { planting: number } } }).littleForest.spirit.planting > 0.3, null, { timeout: 10_000 });
  await shot("planting");
  await page.waitForTimeout(2000);
  check((await sown()) === 1, "and plants there");
  await shot("sprout");
  for (const at of plantings.slice(1, 12)) await tap(screen(at.x, at.y));
  check((await sown()) === 12, `each tap round the glade planted (${await sown()})`);
  await shot("planted");

  // 3. Rain over the whole forest from the top-left controls; a tap in the rain still plants.
  await tap(middleOf("rain"), 1500);
  check((await game<string>("return g.meadow.weather")) === "rain", "the rain control brings rain to the forest");
  await shot("rain");
  const before = await sown();
  const inRain = plantings[12]!;
  await tap(screen(inRain.x, inRain.y));
  check((await sown()) === before + 1, "a tap in the rain still plants");
  await advance(SPELL_SECONDS * TICK_HZ + 2);
  await tap(middleOf("sun"), 1500);
  check((await game<string>("return g.meadow.weather")) === "sun", "the sun control brings sun");
  await shot("sun");
  await advance(SPELL_SECONDS * TICK_HZ + 2);

  // 6. A pond, and a river from it.
  await tap(middleOf("water"), 500);
  await tap(screen(pond.x, pond.y));
  await tap(middleOf("water"), 500);
  await tap(screen(river.x, river.y));
  const waters = await game<number[]>("return g.meadow.waters.map((w) => w.points.length)");
  check(waters.length === 2 && waters[1]! > 8, `she made a pond and a river from it (${JSON.stringify(waters)} points)`);
  await shot("pond-and-river");

  // 4. What she planted grows, slowly, in sight.
  await advance(30 * TICK_HZ);
  await shot("growing-30s");
  await advance(90 * TICK_HZ);
  const kinds = await game<number[]>("const k = [0, 0, 0]; for (let f = 0; f < g.meadow.flowerCount; f += 1) if (g.meadow.flowerSown[f]) k[g.meadow.flowerKind[f]] += 1; return k;");
  console.log(`  [${profile.name}] what she planted: ${kinds[0]} flowers, ${kinds[1]} shrubs, ${kinds[2]} saplings`);
  await shot("grown-2min");

  // 7. Rabbits: in from the edge, drinking at her pond, resting in a burrow they dug.
  const rabbit = await advance(2 * MINUTE, "return g.rabbits.count > 0");
  check((await game<number>("return g.rabbits.count")) > 0, `a rabbit walks in once she has planted (${(rabbit / TICK_HZ).toFixed(0)} s on)`);
  await advance(40);
  await shot("rabbit-arriving");
  await advance(MINUTE);
  await shot("rabbits-grazing");
  await advance(4 * MINUTE, "for (let k = 0; k < g.rabbits.count; k += 1) if (g.rabbits.drinking[k] === 1) return true; return false;");
  check(await game<boolean>("for (let k = 0; k < g.rabbits.count; k += 1) if (g.rabbits.drinking[k] === 1) return true; return false;"), "a rabbit drinks at her water");
  await advance(8);
  await shot("rabbit-drinking");
  const resting = `for (let k = 0; k < g.rabbits.count; k += 1) if (g.rabbits.state[k] === ${RESTING} && g.rabbits.home[k] >= 0 && g.rabbits.hop[k] === 0) return true; return false;`;
  await advance(8 * MINUTE, resting);
  check((await game<number>("return g.meadow.burrows.length")) > 0 && (await game<boolean>(resting)), "a happy rabbit has dug a burrow and rests in it");
  await shot("burrow");

  // 8. Bees and butterflies, and wild flowers spreading by themselves.
  await advance(8 * MINUTE, "return g.bees.count > 0");
  const bees = await game<number>("return g.bees.count");
  check(bees > 0, `bees and butterflies have come (${bees})`);
  const wildBefore = await wild();
  await shot("bees");
  await advance(3 * MINUTE);
  const wildAfter = await wild();
  check(wildAfter > wildBefore, `with water, wild flowers spread by themselves (${wildBefore} → ${wildAfter})`);
  await shot("spread");

  // 5. No rain: the ground fades slowly, the forest as a whole and its driest corner in sight.
  const green = () => game<number>("let n = 0; for (const v of g.meadow.ground) n += v; return n / g.meadow.ground.length;");
  const driest = () => game<number>("return Math.min(...Array.from(g.meadow.ground))");
  const fade = [[0, await green(), await driest()]];
  for (const minutes of [2, 4, 8]) {
    await advance((minutes - fade.at(-1)![0]!) * MINUTE);
    fade.push([minutes, await green(), await driest()]);
    await shot(`no-rain-${minutes}min`);
  }
  console.log(`  [${profile.name}] no rain, the forest's mean ground (1 green, 0 brown) and its driest cell: ${fade.map(([m, a, b]) => `${m} min ${a!.toFixed(3)}/${b!.toFixed(2)}`).join(", ")}`);
  check(fade.every((f, k) => k === 0 || f[1]! < fade[k - 1]![1]!) && fade[1]![1]! > fade[0]![1]! - 0.05, "without rain the ground fades, slowly");

  // 7. A hard drought (forced, the water and sun dropped at once): the rabbits go hungry and wander off; none dies.
  await game("g.meadow.water.fill(0.05); g.meadow.restWater.fill(0.05); g.meadow.sun.fill(0.1);");
  const leaving = `for (let k = 0; k < g.rabbits.count; k += 1) if (g.rabbits.state[k] === ${LEAVING}) return true; return false;`;
  await advance(6 * MINUTE, leaving);
  check(await game<boolean>(leaving), "in a drought, a rabbit wanders off");
  await shot("rabbit-wandering-off");
  check(errors.length === 0, `no page errors${errors.length ? `: ${errors.join("; ")}` : ""}`);
  await context.close();
}

for (const profile of PROFILES) if (wanted.includes(profile.name)) await session(profile);
await browser.close();
server.httpServer.close();
rmSync(dist, { recursive: true, force: true });
if (failures.length > 0) {
  console.log(`${failures.length} check(s) failed`);
  process.exit(1);
}
