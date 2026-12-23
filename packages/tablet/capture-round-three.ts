// The third round's capture (arc_b20ebd36ffb5): builds the game and plays one seeded session through the arc's end
// state, on a desktop (1280x800, a mouse) and at her tablet's size (1280x800 CSS at a 1.5 device pixel ratio, touch,
// the main thread CPU-throttled 4x as the research record's stand-in for a Galaxy Tab A9+), and shoots each moment.
//
// The session, on a held forest (?seed=7&ticks=1, moved on through window.littleForest.advance): the fresh forest,
// mostly dirt, with the thin stream flowing in from one edge; a tap with nothing chosen, and the spirit only walks
// there; green chosen on the right-hand panel, and three taps on dirt by the stream, each with her greening dance;
// dig chosen, a very small hole on open ground, and rain from the top-left filling it and the low ground; the green
// spreading by the water; the lush green growing long grass and small bushes by itself; no flowers picture on the
// panel, and flowers opening by themselves in the lush green (no tap plants anything: ADR-0039); the rabbits, counted
// as they come; a long dry spell, the water drying very slowly; and a tree, at last, among what the green grew.
//
//   node packages/tablet/capture-round-three.ts [out dir] [chrome path] [--profiles desktop,tablet]
//
// Writes <profile>-NN-*.png, prints every check, and exits non-zero if one fails.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { type CDPSession, chromium, type Page } from "playwright";
import { Vector3 } from "three";
import { build, preview } from "vite";

import { DANCE_SECONDS } from "@little-forest/hands/spirit";
import { ACTIONS, createTray } from "@little-forest/hands/tray";
import { EMBLEM_AT } from "@little-forest/look-and-sound/emblem-tree";
import { DANCES } from "@little-forest/look-and-sound/forest-spirit";
import { buildMeadowStage } from "@little-forest/look-and-sound/meadow-stage";
import { sceneryPieces } from "@little-forest/look-and-sound/scenery";
import { TICK_HZ } from "@little-forest/meadow/clock";
import { DIRT_GROUND, FLOWER, GREEN_GROUND, LONG_GRASS, MEADOW_SIZE, SHRUB, SPELL_SECONDS, TREE } from "@little-forest/meadow/meadow";
import { streamIn } from "@little-forest/meadow/water";

const WIDTH = 1280;
const HEIGHT = 800;
const SEED = 7;
const MINUTE = 60 * TICK_HZ;
const SPELL = SPELL_SECONDS * TICK_HZ;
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
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-round-three-"));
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
const panelLeft = buttons.filter((button) => button.y > 0)[0]!.x;

// Free ground in sight, clear of the forest's still things and of the controls.
const still = [...sceneryPieces(MEADOW_SIZE), EMBLEM_AT];
const open = (p: Point, room: number) => still.every((piece) => Math.hypot(piece.x - p.x, piece.y - p.y) > room);
const inSight = (p: Point) => {
  const at = screen(p.x, p.y);
  return at.x > 200 && at.x < panelLeft - 80 && at.y > 160 && at.y < HEIGHT - 110;
};
const spots: Point[] = [];
for (let y = 4.5; y < MEADOW_SIZE - 4; y += 1) for (let x = 4.5; x < MEADOW_SIZE - 4; x += 1) if (open({ x, y }, 1.6) && inSight({ x, y })) spots.push({ x, y });
const stream = streamIn(MEADOW_SIZE);
const end = { x: stream.points.at(-2)!, y: stream.points.at(-1)! };
const from = (p: Point) => (q: Point) => Math.hypot(q.x - p.x, q.y - p.y);
const byMiddle = (a: Point, b: Point) => from({ x: WIDTH / 2, y: HEIGHT / 2 })(screen(a.x, a.y)) - from({ x: WIDTH / 2, y: HEIGHT / 2 })(screen(b.x, b.y));
const cellOf = (p: Point) => Math.floor(p.y) * MEADOW_SIZE + Math.floor(p.x);

const failures: string[] = [];

async function session(profile: Profile): Promise<void> {
  const context = await browser.newContext({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: profile.scale, hasTouch: profile.touch, isMobile: profile.touch });
  const page: Page = await context.newPage();
  const cdp: CDPSession = await context.newCDPSession(page);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${url}?map=48&seed=${SEED}&ticks=1`);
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
  const shot = async (name: string, near?: Point): Promise<void> => {
    const file = `${profile.name}-${String(n++).padStart(2, "0")}-${name}.png`;
    const clip = near === undefined ? undefined : { x: Math.min(WIDTH - 320, Math.max(0, near.x - 160)), y: Math.min(HEIGHT - 240, Math.max(0, near.y - 150)), width: 320, height: 240 };
    writeFileSync(path.join(out, file), await page.screenshot(clip === undefined ? {} : { clip }));
  };
  const spiritOnScreen = async () => {
    const at = await game<Point>("return { x: g.spirit.x, y: g.spirit.y }");
    return screen(at.x, at.y);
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
    // The spirit moves by the drawing's frames: wait until it has done what she sent it to.
    await page.waitForFunction(() => {
      const { spirit } = (window as unknown as { littleForest: { spirit: { travelling: boolean; dancing: number } } }).littleForest;
      return !spirit.travelling && spirit.dancing < 0;
    }, null, { timeout: 30_000 });
  }
  // The rabbits, counted every tick the forest is moved on: the most at once, and the tick each new count first came.
  const rabbitsCame: [number, number][] = [];
  const advance = async (ticks: number, until = "false"): Promise<number> => {
    const [ran, came] = await game<[number, [number, number][]]>(
      `const came = []; let most = a[1]; for (let t = 0; t < a[0]; t += 1) { g.advance(1); if (g.rabbits.count > most) { most = g.rabbits.count; came.push([most, g.meadow.ticks]); } if ((() => { ${until} })()) return [t + 1, came]; } return [a[0], came];`,
      [ticks, rabbitsCame.at(-1)?.[0] ?? 0],
    );
    rabbitsCame.push(...came);
    await page.waitForTimeout(600);
    return ran;
  };
  const ground = () => game<number[]>("return Array.from(g.meadow.ground)");
  const kinds = () => game<number[]>("return Array.from(g.meadow.flowerKind.slice(0, g.meadow.flowerCount))");
  const count = (list: number[], kind: number) => list.filter((each) => each === kind).length;
  const wet = () => game<number>("return g.meadow.open.reduce((s, o) => s + o, 0)");

  // 3 and 5. The fresh forest: mostly dirt, the thin stream flowing in from one edge with green round it.
  const fresh = await ground();
  const dirt = fresh.filter((v) => v <= DIRT_GROUND + 0.02).length;
  const green = fresh.filter((v) => v >= GREEN_GROUND).length;
  check(dirt > 2 * green, `the forest opens mostly dirt: ${dirt} cells dirt, ${green} green, of ${fresh.length}`);
  const banks = fresh.filter((v, cell) => v >= GREEN_GROUND && from(end)({ x: (cell % MEADOW_SIZE) + 0.5, y: Math.floor(cell / MEADOW_SIZE) + 0.5 }) < 4).length;
  check(banks > 0, `the stream flows in from the edge with green round it (${banks} green cells round its end)`);
  const freshWet = await wet();
  check(freshWet < 0.05 * fresh.length, `the water is a thin part of the land (${freshWet} open-water cells of ${fresh.length})`);
  check((await game<number>("return g.rabbits.count")) === 0 && (await game<number>("return g.meadow.flowerCount")) === 0, "nothing grows and no rabbit has come yet");
  check((await page.evaluate(() => document.querySelectorAll("button, input, select, a").length)) === 0, "nothing on the page to read or steer by but the picture controls");
  await shot("open");

  // 2. A tap with nothing chosen: the spirit only walks there.
  check((await game<string>("return g.play.action")) === "walk", "walk is chosen at the start");
  const walkTo = spots.filter((p) => fresh[cellOf(p)]! <= DIRT_GROUND + 0.02).sort(byMiddle)[0]!;
  await tap(screen(walkTo.x, walkTo.y), 300, false);
  check(await game<boolean>("return g.spirit.travelling"), "a tap sends the spirit walking there");
  await shot("walking");
  await tap(screen(walkTo.x, walkTo.y), 300);
  const walked = await ground();
  const at = await game<Point>("return { x: g.spirit.x, y: g.spirit.y }");
  check(from(walkTo)(at) < 0.8, `she stands where she was sent (${at.x.toFixed(1)}, ${at.y.toFixed(1)})`);
  check((await game<number>("return g.meadow.flowerCount")) === 0 && walked.every((v, k) => Math.abs(v - fresh[k]!) < 1e-6) && (await wet()) === freshWet, "and nothing was planted, greened or dug");
  await shot("walked");

  // 2 and 3. Green chosen: three taps on dirt by the stream, each with her greening dance; greening plants nothing.
  await tap(middleOf("green"), 400, false);
  check((await game<string>("return g.play.action")) === "green", "the panel's green picture chooses green");
  const byStream = spots
    .filter((p) => fresh[cellOf(p)]! <= DIRT_GROUND + 0.02 && from(end)(p) > 2 && from(end)(p) < 6)
    .sort((a, b) => from(end)(a) - from(end)(b))
    .reduce<Point[]>((chosen, p) => (chosen.every((q) => from(q)(p) > 2.2) ? [...chosen, p] : chosen), [])
    .slice(0, 3);
  check(byStream.length === 3, `dirt in sight by the stream to green (${JSON.stringify(byStream)})`);
  for (const [k, p] of byStream.entries()) {
    await tap(screen(p.x, p.y), 250, false);
    if (k === 0) {
      // Held twice in her twirl, the drawing frozen and the spirit's clock stepped exactly.
      await page.waitForFunction(() => {
        const g = (window as unknown as { littleForest: { spirit: { dancing: number }; freeze(held: boolean): void } }).littleForest;
        if (g.spirit.dancing < 0) return false;
        g.freeze(true);
        return true;
      }, null, { timeout: 15_000 });
      for (const through of [0.19, 0.58]) {
        await game("g.spirit.step(Math.max(0, a[0] - g.spirit.dancing) * a[1]);", [through, DANCE_SECONDS]);
        await page.waitForTimeout(250);
        const turned = DANCES.green(await game<number>("return g.spirit.dancing")).spin / (2 * Math.PI);
        check((await game<string>("return g.spirit.dance")) === "green" && turned > 0 && (await game<number>("return g.meadow.flowerCount")) === 0, `greening dances her twirl (${turned.toFixed(2)} turns round)`);
        if (through === 0.19) await shot("greening");
        await shot(`greening-${through}-close`, await spiritOnScreen());
      }
      await game("g.freeze(false)");
    }
    await page.waitForFunction(() => {
      const { spirit } = (window as unknown as { littleForest: { spirit: { travelling: boolean; dancing: number } } }).littleForest;
      return !spirit.travelling && spirit.dancing < 0;
    }, null, { timeout: 30_000 });
    await page.waitForTimeout(300);
  }
  const greened = await ground();
  check(byStream.every((p) => greened[cellOf(p)]! >= GREEN_GROUND), "each spot she greened is green");
  check((await game<number>("return g.meadow.flowerCount")) === 0, "greening plants nothing");
  await shot("greened");

  // 5. Dig chosen: a very small hole on open ground, dry; rain from the top-left fills it and pools in low ground.
  await tap(middleOf("dig"), 400, false);
  const hole = spots.filter((p) => from(end)(p) > 8 && fresh[cellOf(p)]! <= DIRT_GROUND + 0.02).sort(byMiddle)[2]!;
  const heightThere = () => game<number>("return g.meadow.heightAt(a.x, a.y)", hole);
  const high = await heightThere();
  await tap(screen(hole.x, hole.y));
  const low = await heightThere();
  check(low < high && (await game<number>("return g.meadow.open[a]", cellOf(hole))) === 0, `dig and a tap lower the land there (${high.toFixed(2)} to ${low.toFixed(2)}), dry`);
  await shot("hole-dry", screen(hole.x, hole.y));
  await tap(middleOf("rain"), 1200, false);
  check((await game<string>("return g.meadow.weather")) === "rain", "the rain control brings rain");
  await advance(SPELL);
  await shot("raining");
  await advance(SPELL, `return g.meadow.weather !== "rain";`);
  const rainEnded = await game<number>("return g.meadow.ticks");
  console.log(`  [${profile.name}] the rain stopped by itself at ${Math.round(rainEnded / TICK_HZ)} s (weather ${await game<string>("return g.meadow.weather")})`);
  const rained = await wet();
  check((await game<number>("return g.meadow.open[a]", cellOf(hole))) === 1, "the rain fills her hole");
  check(rained > freshWet && rained < 0.08 * fresh.length, `and pools in low ground, still thin (${freshWet} → ${rained} open-water cells)`);
  await shot("rain-filled");
  await shot("hole-filled", screen(hole.x, hole.y));

  // 3. The green spreads from green where there is water, and the lush green grows long grass and bushes by itself.
  const greenCount = (cells: number[]) => cells.filter((v) => v >= GREEN_GROUND).length;
  await advance(3 * MINUTE);
  const spread = await ground();
  check(greenCount(spread) > greenCount(greened), `three minutes on, the green has spread (${greenCount(greened)} → ${greenCount(spread)} green cells)`);
  await shot("spread-3min");
  await advance(3 * MINUTE, `return g.meadow.flowerKind.slice(0, g.meadow.flowerCount).some((k) => k === ${SHRUB});`);
  const lush = await kinds();
  check(count(lush, LONG_GRASS) + count(lush, SHRUB) > 0 && count(lush, TREE) === 0, `the lush green grows long grass (${count(lush, LONG_GRASS)}) and small bushes (${count(lush, SHRUB)}) by itself, no tree yet (${count(lush, FLOWER)} flowers)`);
  await advance(30 * TICK_HZ);
  await shot("lush");

  // 4. A rabbit munching green grass in sight: the grass it eats goes back to dirt.
  const munch = `const inSight = ${JSON.stringify(spots.map(cellOf))}; for (let k = 0; k < g.rabbits.count; k += 1) { const cell = Math.floor(g.rabbits.y[k]) * ${MEADOW_SIZE} + Math.floor(g.rabbits.x[k]); if (g.rabbits.munching[k] === 1 && g.meadow.ground[cell] >= 0.9 && inSight.includes(cell)) return cell; } return -1;`;
  await advance(2 * MINUTE, `return (() => { ${munch} })() >= 0;`);
  const grazed = await game<number>(munch);
  check(grazed >= 0, "a rabbit in sight munches green grass");
  if (grazed >= 0) {
    const cellAt = { x: (grazed % MEADOW_SIZE) + 0.5, y: Math.floor(grazed / MEADOW_SIZE) + 0.5 };
    const grassBefore = await game<number>("return g.meadow.ground[a]", grazed);
    await shot("grazing-close", screen(cellAt.x, cellAt.y));
    await advance(30 * TICK_HZ, `return g.meadow.ground[${grazed}] <= ${DIRT_GROUND + 0.2};`);
    const grassAfter = await game<number>("return g.meadow.ground[a]", grazed);
    check(grassAfter < 0.3, `the grass it ate is dirt again (the cell's ground ${grassBefore.toFixed(2)} → ${grassAfter.toFixed(2)})`);
    await game("g.showRabbits(false)");
    await page.waitForTimeout(400);
    await shot("grazed-to-dirt-close", screen(cellAt.x, cellAt.y));
    await game("g.showRabbits(true)");
  }

  // 3. No flowers picture on the panel: flowers open by themselves in the lush green, none planted by a tap.
  const actions = await page.evaluate(() => Array.from(document.querySelectorAll<HTMLElement>("[data-action]"), (el) => el.dataset.action));
  check(actions.join(" ") === ACTIONS.join(" "), `the panel holds her actions, and no flowers picture (${actions.join(", ")})`);
  await advance(40 * TICK_HZ);
  const flowers = await game<(Point & { sown: number })[]>(`return Array.from({ length: g.meadow.flowerCount }, (_, k) => k).filter((k) => g.meadow.flowerKind[k] === ${FLOWER}).map((k) => ({ x: g.meadow.flowerX[k], y: g.meadow.flowerY[k], sown: g.meadow.flowerSown[k] }))`);
  check(flowers.length > 0 && flowers.every(({ sown }) => sown === 0), `flowers open by themselves in the lush green (${flowers.length}), none of them planted`);
  await shot("flowers-on-green");
  const seenFlower = flowers.filter((p) => inSight(p)).sort((a, b) => from(end)(a) - from(end)(b))[0];
  if (seenFlower !== undefined) await shot("flowers-on-green-close", screen(seenFlower.x, seenFlower.y));

  // 4. The rabbits, so far: one can come early.
  console.log(`  [${profile.name}] rabbits so far (the count, the second it came): ${JSON.stringify(rabbitsCame.map(([c, t]) => [c, Math.round(t / TICK_HZ)]))}`);

  // 5. A long dry spell: the water dries, very slowly; the forest grows on, and a tree comes at last, rarely.
  // Each minute since the rain stopped: the forest's open-water cells, and whether her hole still holds water.
  const dry: [number, number, number][] = [];
  for (let minute = 1; minute <= 12; minute += 1) {
    await advance(MINUTE);
    const since = ((await game<number>("return g.meadow.ticks")) - rainEnded) / MINUTE;
    dry.push([since, await wet(), await game<number>("return g.meadow.open[a]", cellOf(hole))]);
    if (minute === 4 || minute === 8) await shot(`dry-${minute}min-more`);
    if (minute === 11) {
      await shot("dry-11min-more");
      await shot("hole-still-wet", screen(hole.x, hole.y));
    }
  }
  console.log(`  [${profile.name}] after the rain, minutes since it stopped: open-water cells (her hole wet?): ${dry.map(([m, w, h]) => `${m.toFixed(1)} min ${w}${h ? " hole" : ""}`).join(", ")}`);
  const holeDried = dry.find(([, , h]) => h === 0);
  check(dry[0]![1]! > freshWet, `${dry[0]![0].toFixed(0)} minutes after the rain, rain water still stands (${dry[0]![1]} cells to the stream's ${freshWet})`);
  // Mick (voice.note_07a3646ccda7): "make the drying up really really slow" (increment_aaab1dd8297e): one spell of rain
  // still wets her hole and the pools well past a play session.
  const long = dry.find(([m]) => m >= 15);
  check(long !== undefined && long[1] > freshWet && long[2] === 1, `${long ? long[0].toFixed(0) : "-"} minutes after the rain, her hole and the pools still hold water (${long?.[1] ?? "-"} cells to the stream's ${freshWet})`);
  console.log(`  [${profile.name}] her hole dried ${holeDried === undefined ? "not within the spell" : `${holeDried[0].toFixed(1)} min after the rain stopped`}`);
  await advance(10 * MINUTE, `return g.meadow.flowerKind.slice(0, g.meadow.flowerCount).some((k) => k === ${TREE});`);
  const later = await kinds();
  const seconds = await game<number>("return g.meadow.ticks / a", TICK_HZ);
  check(count(later, TREE) > 0, `a tree at last, among what the green grew (${count(later, TREE)} at ${Math.round(seconds / 60)} min, among ${count(later, LONG_GRASS)} long grass, ${count(later, SHRUB)} bushes and ${count(later, FLOWER)} flowers)`);
  await shot("tree");
  const trees = await game<Point[]>(`return Array.from({ length: g.meadow.flowerCount }, (_, k) => k).filter((k) => g.meadow.flowerKind[k] === ${TREE}).map((k) => ({ x: g.meadow.flowerX[k], y: g.meadow.flowerY[k] }))`);
  const seenTree = trees.find((p) => inSight(p));
  console.log(`  [${profile.name}] trees the green grew, at: ${JSON.stringify(trees.map((p) => [Number(p.x.toFixed(1)), Number(p.y.toFixed(1))]))}`);
  if (seenTree !== undefined) await shot("tree-close", screen(seenTree.x, seenTree.y));

  // 4. Rabbits over the whole session: never a horde.
  const came = rabbitsCame.map(([c, t]) => [c, Math.round(t / TICK_HZ)]);
  console.log(`  [${profile.name}] rabbits over the session (the count, the second it came): ${JSON.stringify(came)}`);
  const most = rabbitsCame.at(-1)?.[0] ?? 0;
  check(most >= 1, "a rabbit came");
  check(most <= 3, `never a horde: at most ${most} at once over ${Math.round(seconds / 60)} minutes`);
  const second = rabbitsCame.find(([c]) => c === 2);
  const first = rabbitsCame.find(([c]) => c === 1);
  // Her three greenings, one hole and one tap of rain are not the real effort a second wants (increment_abea1f9c6697).
  check(first !== undefined && (second === undefined || second[1] - first[1] > 5 * MINUTE), `no second within five minutes of the first (${first ? Math.round(first[1] / TICK_HZ) : "-"} s, ${second ? Math.round(second[1] / TICK_HZ) : "never"} s)`);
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
