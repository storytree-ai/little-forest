// Rabbits as seen (increment_e985f9b0dd70, Mick's voice notes of 2026-12-17; rabbits slow to come that eat the grass,
// ADR-0038 D4, his of 2026-12-19): builds the game, opens it at 1280x800 on a fixed seed with the meadow held still,
// by touch, once at 1x and once at her tablet's 1.5 device pixel ratio, and moves the meadow on through the game's own
// state (window.littleForest.advance). A fresh forest, mostly dirt as it
// opens, draws no rabbit for a minute; a small hole is dug just off the glade, in sight, and she switches on the rain till it fills it; she
// taps once through Chrome's touch input, and where the spirit then stands the ground greens (ADR-0046 D4). One rabbit walks in from the forest's edge within
// seconds, and grazes: the grass it eats is left short, with no dirt. Minutes on it is still alone; she greens much more
// of the glade, and only a minute after that does a second come. Then rabbits go and drink at the water, and one, well
// fed and watered a while, digs a burrow and rests at home in it; and, at night, a rabbit goes down into its burrow, out
// of sight while it sleeps, and comes back up out of it (ADR-0039 D5). Then the forest dries, held dry tick by tick (its rain
// pools would green it again otherwise): the rabbits go hungry and wander off by the nearest edge, and the
// burrow stays. It shoots each moment, the rabbits shown and hidden on the same
// held frame: what differs where the rabbit it is about stands must be that rabbit. From the game's state it checks no
// rabbit before she greened, the first soon after, no second till she greened much more, the grazed patch eaten
// short and still green, each one coming in from the edge or born in a burrow, a drinking rabbit at the water's edge facing it, the burrow dug only
// after a rabbit drank, a rabbit at rest in it, and each one leaving by the edge near the nearest to where it set off,
// none dying.
//
//   node packages/tablet/seen-rabbits.ts [out dir] [chrome path]
//
// Writes rabbits-*.png (with -tablet for the tablet's), and exits non-zero if a check fails.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { Vector3 } from "three";
import { build, preview } from "vite";

import { createTray } from "@little-forest/hands/tray";
import { forestEdge } from "@little-forest/animals/edges";
import { ARRIVE_AFTER, DRINKING, LEAVING, RABBIT_GREENINGS, RESTING, SECOND_AFTER, SLEEPING } from "@little-forest/animals/rabbits";
import { openChrome } from "@little-forest/look-and-sound/capture-chrome";
import { buildMeadowStage } from "@little-forest/look-and-sound/meadow-stage";
import { TICK_HZ } from "@little-forest/meadow/clock";
import { glade, GREEN_GROUND, MEADOW_SIZE, PATCH_SECONDS } from "@little-forest/meadow/meadow";

import { stood } from "./standing.ts";

const WIDTH = 1280;
const HEIGHT = 800;
const SEED = 7;
const out = process.argv[2] ?? ".";
const chrome = process.argv[3] ?? "/usr/bin/google-chrome";

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-seen-"));
await build({ root, logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const url = server.resolvedUrls?.local[0];
if (url === undefined) throw new Error("the preview server has no address");

// Drawn by the box's GPU (as capture.ts): in software a frame takes half a second and more, and her walk and dance outlast the waits.
const browser = await openChrome(chrome);

type Point = { x: number; y: number };
type Rabbit = { id: number; x: number; y: number; lastX: number; lastY: number; state: number; heading: number; drinking: number; home: number; hop: number; target: number; munching: number; under: number; grown: number };
type Seen = { rabbits: Rabbit[]; burrows: { x: number; y: number }[]; drank: boolean; ticks: number; gone: { id: number; x: number; y: number }[]; down?: number };

const failures: string[] = [];
const report = (ok: boolean, said: string) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${said}`);
  if (!ok) failures.push(said);
};

const stage = buildMeadowStage();
stage.resize(WIDTH, HEIGHT);
stage.camera.updateMatrixWorld();
const screen = (x: number, y: number, lift = 0): Point => {
  const p = new Vector3(x - MEADOW_SIZE / 2, lift, y - MEADOW_SIZE / 2).project(stage.camera);
  return { x: ((p.x + 1) / 2) * WIDTH, y: ((1 - p.y) / 2) * HEIGHT };
};
const onScreen = (p: Point) => p.x > 30 && p.y > 30 && p.x < WIDTH - 30 && p.y < HEIGHT - 30;
// The weather's switch, top left, turns the whole map's weather to rain and back.
const tray = createTray().layout(WIDTH, HEIGHT);
const middleOf = (control: string): Point => {
  const button = tray.find((each) => each.control === control)!;
  return { x: button.x + button.width / 2, y: button.y + button.height / 2 };
};
const { min, max } = glade(MEADOW_SIZE);
const edge = forestEdge(MEADOW_SIZE);
// Where the small hole may go: just off the glade, by its far corner first, and in sight clear of the controls, so a
// rabbit drinking there is seen.
const holeSpots: Point[] = [];
for (let y = min - 4; y <= max + 4; y += 1) for (let x = min - 4; x <= max + 4; x += 1) holeSpots.push({ x: x + 0.5, y: y + 0.5 });
const holes = holeSpots
  .filter(({ x, y }) => x < min - 1 || y < min - 1 || x > max + 1 || y > max + 1)
  .filter(({ x, y }) => {
    const at = screen(x, y);
    return at.x > 260 && at.x < WIDTH - 200 && at.y > 140 && at.y < HEIGHT - 140;
  })
  .sort((a, b) => Math.hypot(a.x - min, a.y - min) - Math.hypot(b.x - min, b.y - min));

// Both sizes at once, each on its own page.
await Promise.all([watch("", 1), watch("-tablet", 1.5)]);

async function watch(name: string, scale: number): Promise<void> {
  const check = (ok: boolean, said: string) => report(ok, `${said}${name}`);
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: scale, hasTouch: true, isMobile: true });
  const touch = await page.context().newCDPSession(page);
  await page.goto(`${url}?map=48&seed=${SEED}&ticks=0`);
  await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
  await page.waitForTimeout(800);
  // Runs a function body in the page with the game as g and the given value as a.
  const game = <T>(body: string, a: unknown = null): Promise<T> =>
    page.evaluate(([text, arg]) => new Function("g", "a", text)((window as unknown as { littleForest: unknown }).littleForest, arg), [body, a] as const) as Promise<T>;

  // Waits till the page has drawn the game as it now is, however slow its frames: a few of them, over longer than the
  // drawing's 30 a second leaves between two.
  const settled = (): Promise<void> =>
    page.evaluate(async () => {
      const from = performance.now();
      for (let frame = 0; frame < 5 || performance.now() - from < 150; frame += 1) await new Promise((next) => requestAnimationFrame(next));
    });
  // Taps where she is to green, and waits till the spirit has walked there, stood, and greened as many times in all.
  async function green(at: Point, times: number): Promise<void> {
    await tap(at, 0);
    await stood(page);
    await page.waitForFunction((least) => {
      const { meadow, play } = (window as unknown as { littleForest: { meadow: { greened: number }; play: { greening?: number } } }).littleForest;
      return meadow.greened >= least || play.greening! >= 10;
    }, times, { timeout: 120_000 });
  }

  async function tap(at: Point, settle: number): Promise<void> {
    await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ ...at, id: 1, radiusX: 6, radiusY: 6 }] });
    await page.waitForTimeout(80);
    await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await page.waitForTimeout(settle);
  }
  // Moves the held meadow on a tick at a time, noting where each rabbit first came from, where each one was last seen
  // before it left, and whether any rabbit drank before the first burrow; stops once `until` holds. In a drought it holds
  // the forest dry each tick before it moves on.
  const firsts = new Map<number, Point>();
  // Those born here, not come in from the forest, and whether each was first seen in a burrow (ADR-0040 D8).
  const born = new Map<number, boolean>();
  const setOff = new Map<number, Point>();
  const left: { id: number; x: number; y: number }[] = [];
  let drankBeforeBurrow = false;
  // The most rabbits in the forest at once since this was last set to 0.
  let most = 0;
  const READ = `
    const r = g.rabbits;
    return {
      rabbits: Array.from({ length: r.count }, (_, k) => ({ id: r.id[k], x: r.x[k], y: r.y[k], lastX: r.lastX[k], lastY: r.lastY[k], state: r.state[k], heading: r.heading[k], drinking: r.drinking[k], home: r.home[k], hop: r.hop[k], target: r.target[k], munching: r.munching[k], under: r.under[k], grown: r.grown[k] })),
      burrows: g.meadow.burrows.map((b) => ({ x: b.x, y: b.y })),
    };
  `;
  let drought = false;
  // The grown rabbit seen going down its burrow, once advance has stopped for one.
  let down: number | undefined;
  async function advance(ticks: number, until = "", cell = -1): Promise<number> {
    const seen = await game<Seen[]>(
      `
      const [n, stop, cell, dry] = a;
      const steps = [];
      // How far down its burrow each rabbit was the tick before.
      let sunk = new Map();
      const read = () => { ${READ} };
      let before = new Map();
      for (let t = 0; t < n; t += 1) {
        if (dry) {
          g.meadow.water.fill(0.05);
          g.meadow.restWater.fill(0.05);
          g.meadow.sun.fill(0.1);
        }
        g.advance(1);
        const now = read();
        const here = new Map(now.rabbits.map((r) => [r.id, r]));
        const gone = [...before.values()].filter((r) => !here.has(r.id)).map((r) => ({ id: r.id, x: r.x, y: r.y }));
        before = here;
        steps.push({ ...now, drank: now.rabbits.some((r) => r.drinking === 1), ticks: g.meadow.ticks, gone });
        if (stop === "rabbit" && now.rabbits.length > 0) break;
        if (stop === "second" && now.rabbits.length > 1) break;
        if (stop === "munching" && now.rabbits.some((r) => r.munching === 1 && g.meadow.ground[r.target] >= ${GREEN_GROUND})) break;
        if (stop === "eaten" && !now.rabbits.some((r) => r.target === cell)) break;
        if (stop === "drinking" && now.rabbits.some((r) => r.drinking === 1)) break;
        if (stop === "home" && now.rabbits.some((r) => r.grown === 1 && r.state === ${RESTING} && r.home >= 0 && r.hop === 0 && Math.hypot(now.burrows[r.home].x - r.x, now.burrows[r.home].y - r.y) < 0.05)) break;
        // A grown one, going down: a newborn on its way up is still hidden by the burrow's own mound as far down as that.
        const down = now.rabbits.find((r) => r.grown === 1 && r.under > 0.35 && r.under < 0.6 && r.under > (sunk.get(r.id) ?? 1));
        sunk = new Map(now.rabbits.map((r) => [r.id, r.under]));
        if (stop === "going-down" && down !== undefined) {
          steps.at(-1).down = down.id;
          break;
        }
        // Asleep down its burrow with no other rabbit by it, but one asleep there too (two may share a burrow), so nothing should show there.
        if (stop === "asleep" && now.rabbits.some((r) => r.state === ${SLEEPING} && r.under === 1 && now.rabbits.every((o) => o === r || (o.state === ${SLEEPING} && o.under === 1) || Math.hypot(o.x - r.x, o.y - r.y) > 1.5))) break;
        if (stop === "back-up" && now.rabbits.some((r) => r.id === cell && r.under === 0 && r.state !== ${SLEEPING})) break;
        if (stop === "leaving" && now.rabbits.some((r) => r.state === ${LEAVING})) break;
        if (stop === "gone" && now.rabbits.length === 0) break;
      }
      return steps;
    `,
      [ticks, until, cell, drought],
    );
    for (const step of seen) {
      for (const rabbit of step.rabbits) {
        if (!firsts.has(rabbit.id) && !born.has(rabbit.id)) {
          if (rabbit.grown < 1) born.set(rabbit.id, step.burrows.some((b) => Math.hypot(b.x - rabbit.x, b.y - rabbit.y) < 0.05));
          else firsts.set(rabbit.id, { x: rabbit.lastX, y: rabbit.lastY });
        }
        if (rabbit.state === LEAVING && !setOff.has(rabbit.id)) setOff.set(rabbit.id, { x: rabbit.x, y: rabbit.y });
      }
      if (step.burrows.length === 0 && step.drank) drankBeforeBurrow = true;
      most = Math.max(most, step.rabbits.length);
      left.push(...step.gone);
      down = step.down ?? down;
    }
    return seen.length;
  }
  const now = (): Promise<{ rabbits: Rabbit[]; burrows: { x: number; y: number }[] }> => game(READ);

  // Where a rabbit is seen: it stands on the land, which rises and falls, so at the land's height under it.
  const seenAt = async (at: Point, lift = 0): Promise<Point> => screen(at.x, at.y, (await game<number>("return g.meadow.heightAt(a.x, a.y)", { x: at.x, y: at.y })) + lift);

  // How many CSS pixels within reach of a point differ between two pictures: counted in the page, for a whole picture's
  // pixels take a minute to bring out of it.
  const differing = (shown: Buffer, hidden: Buffer, around: Point, near = 22): Promise<number> =>
    page.evaluate(
      async ([one, other, x, y, k, reach]) => {
        const read = async (data: string) => {
          const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
          const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d")!;
          context.drawImage(bitmap, 0, 0);
          return context.getImageData(0, 0, bitmap.width, bitmap.height);
        };
        const [{ data: a, width, height }, { data: b }] = [await read(one), await read(other)];
        let differs = 0;
        for (let row = Math.max(0, y - reach); row < Math.min(height / k, y + reach); row += 1) {
          for (let column = Math.max(0, x - reach); column < Math.min(width / k, x + reach); column += 1) {
            const at = (Math.floor(row * k) * width + Math.floor(column * k)) * 4;
            if (Math.abs(a[at]! - b[at]!) + Math.abs(a[at + 1]! - b[at + 1]!) + Math.abs(a[at + 2]! - b[at + 2]!) > 60) differs += 1;
          }
        }
        return differs;
      },
      [shown.toString("base64"), hidden.toString("base64"), Math.round(around.x), Math.round(around.y), scale, near] as const,
    );

  // Shoots the held frame, and the same frame with the rabbits hidden: the rabbit it is about must be what differs where
  // it stands; or, `gone`, it is down its burrow and nothing differs there. With a clip, a close picture of that part of
  // the screen too.
  async function shoot(what: string, about?: Rabbit, close?: Point, gone = false): Promise<void> {
    // Drawn as it now is first: freezing holds the drawing's clock, and what it was easing toward with it.
    await settled();
    await game("g.freeze(true)");
    await settled();
    const shown = await page.screenshot();
    writeFileSync(path.join(out, `rabbits-${what}${name}.png`), shown);
    if (close !== undefined) {
      const clip = { x: Math.round(Math.min(WIDTH - 480, Math.max(0, close.x - 240))), y: Math.round(Math.min(HEIGHT - 300, Math.max(0, close.y - 150))), width: 480, height: 300 };
      writeFileSync(path.join(out, `rabbits-${what}-close${name}.png`), await page.screenshot({ clip }));
    }
    if (about !== undefined) {
      await game("g.showRabbits(false)");
      await settled();
      const hidden = await page.screenshot();
      await game("g.showRabbits(true)");
      // One going in at home, on its way down, or just back up is drawn at the burrow's mouth, a little off its middle.
      const differs = await differing(shown, hidden, await seenAt(about, 0.2), ["burrow", "going-down", "back-up"].includes(what) ? 44 : 22);
      if (gone) check(differs <= 5, `${what}: rabbit ${about.id} is down its burrow, out of sight (${differs} pixels differ there)`);
      else check(differs >= 40, `${what}: rabbit ${about.id} is drawn where the game holds it (${differs} pixels differ there)`);
    }
    await game("g.freeze(false)");
  }

  // 1. A fresh forest, left a minute: mostly dirt, and no rabbit, for she has greened nothing.
  await advance(600);
  check((await now()).rabbits.length === 0 && firsts.size === 0, "a fresh forest left a minute draws no rabbit");
  await shoot("none-at-start");

  // 2. A small hole is dug just off the glade, in sight, where there is room clear of the forest's things, so its water
  // greens little of the glade, and she switches on the rain till it fills the hole. She taps once in the glade, and
  // where the spirit stands the ground greens.
  const dugAt = await game<Point | undefined>("for (const at of a) if (g.meadow.lower(at.x, at.y) && g.meadow.lower(at.x, at.y) && g.meadow.lower(at.x, at.y)) return at;", holes);
  check(dugAt !== undefined, `a small hole by the glade (${JSON.stringify(dugAt)})`);
  const holeCell = dugAt === undefined ? -1 : Math.floor(dugAt.y) * MEADOW_SIZE + Math.floor(dugAt.x);
  // It rains till the hole holds water, a few minutes at most.
  await tap(middleOf("weather"), 300);
  for (let left = 12; left > 0 && (await game<number>("return g.meadow.open[a]", holeCell)) !== 1; left -= 1) await advance(15 * TICK_HZ);
  await tap(middleOf("weather"), 300);
  check((await game<number>("return g.meadow.open[a]", holeCell)) === 1 && (await now()).rabbits.length === 0, "rain fills it, and still no rabbit");
  await green(screen(min + 4, max - 3), 1);
  check((await game<number>("return g.meadow.greened")) === 1, "she greened once, a greening's worth of ground");

  // 3. One rabbit walks in from the forest's edge, soon after.
  const toFirst = await advance(1200, "rabbit");
  check(toFirst > 0 && toFirst <= (ARRIVE_AFTER + 1) * TICK_HZ && (await now()).rabbits.length === 1, `soon after she first greened, one rabbit comes (${(toFirst / TICK_HZ).toFixed(1)} s on)`);
  const greenedAt = await game<number>("return g.meadow.ticks") - toFirst;
  // On until the rabbit that came last is well in sight on its way in; that rabbit.
  async function inSight(): Promise<Rabbit> {
    for (let k = 0; k < 40; k += 1) {
      const last = (await now()).rabbits.reduce((a, b) => (b.id > a.id ? b : a));
      const near = edge.nearest(last.x, last.y);
      if (onScreen(await seenAt(last)) && Math.hypot(near.x - last.x, near.y - last.y) > 2.5) break;
      await advance(5);
    }
    return (await now()).rabbits.reduce((a, b) => (b.id > a.id ? b : a));
  }
  const arriving = await inSight();
  await shoot("arriving", arriving);

  // 4. It grazes, and the grass it eats is left short, with no dirt (ADR-0051 D7): the cell of green it sets to munching, once it
  // has moved on; and the ground round it, shot as it starts and minutes on, the rabbits hidden so the ground shows.
  async function patch(what: string, at: Point): Promise<void> {
    await game("g.freeze(true); g.showRabbits(false)");
    await settled();
    const clip = { x: Math.round(Math.min(WIDTH - 480, Math.max(0, at.x - 240))), y: Math.round(Math.min(HEIGHT - 300, Math.max(0, at.y - 150))), width: 480, height: 300 };
    writeFileSync(path.join(out, `rabbits-${what}${name}.png`), await page.screenshot({ clip }));
    await game("g.showRabbits(true); g.freeze(false)");
  }
  // Her patch is let grow as wide as it will first: she stands in real time while the meadow is moved on at once, so a
  // patch still growing would grow again what the rabbit has only just eaten.
  await page.waitForFunction((most) => (window as unknown as { littleForest: { play: { greening?: number } } }).littleForest.play.greening! > most, PATCH_SECONDS, { timeout: 180_000 });
  await advance(1200, "munching");
  const munching = (await now()).rabbits.find((r) => r.munching === 1);
  check(munching !== undefined, "a rabbit munches the grass");
  const grazedAt = munching === undefined ? undefined : await seenAt({ x: (munching.target % MEADOW_SIZE) + 0.5, y: Math.floor(munching.target / MEADOW_SIZE) + 0.5 });
  if (munching !== undefined && grazedAt !== undefined) {
    const cell = munching.target;
    const groundAt = () => game<number>("return g.meadow.ground[a]", cell);
    const grassAt = () => game<number>("return g.meadow.grass[a]", cell);
    const [before, tall] = [await groundAt(), await grassAt()];
    await shoot("grazing", munching, grazedAt);
    await patch("patch-grass", grazedAt);
    await advance(400, "eaten", cell);
    await advance(20);
    const [after, short] = [await groundAt(), await grassAt()];
    check(short < 0.6 * tall && after > before - 0.05, `the cell it grazed was eaten short, and left no dirt (its grass ${tall.toFixed(2)} to ${short.toFixed(2)}, its ground ${before.toFixed(2)} to ${after.toFixed(2)})`);
  }

  // 5. Minutes on, it is still alone: the second rabbit is hard to earn.
  most = 0;
  await advance(Math.max(0, greenedAt + 4 * 60 * TICK_HZ - (await game<number>("return g.meadow.ticks"))));
  check(most === 1, `four minutes after her first greening, one rabbit, never a second (${most} at the most)`);
  await shoot("one-alone");
  if (grazedAt !== undefined) await patch("patch-dirt", grazedAt);

  // 6. She greens more of the glade, as often as the second wants, and a while after that, a second comes.
  const more: Point[] = [];
  for (let k = 0; k < RABBIT_GREENINGS[1] - 1; k += 1) more.push({ x: min + 1.2 + ((k * 3.7) % 7.5), y: min + 1.2 + ((k * 2.3) % 7.5) });
  for (const at of more) if ((await game<number>("return g.meadow.greened")) < RABBIT_GREENINGS[1]) await green(screen(at.x, at.y), RABBIT_GREENINGS[1]);
  const greened = await game<number>("return g.meadow.greened");
  check(greened >= RABBIT_GREENINGS[1] && greened < RABBIT_GREENINGS[2], `she greened more of the glade (${greened} greenings' worth in all)`);
  await shoot("greened-much-more");
  const toSecond = await advance(3000, "second");
  check((await now()).rabbits.length === 2 && toSecond >= (SECOND_AFTER - 5) * TICK_HZ, `then, and only a while after, a second comes (${(toSecond / TICK_HZ).toFixed(0)} s on)`);
  if ((await now()).rabbits.length === 2) await shoot("second-arriving", await inSight());
  await advance(300);
  await shoot("two");

  // 7. A thirsty rabbit drinks at the water, in sight (the rain's pools are water too, and some out of sight). A drink
  // out of sight, or one all but done as it is come upon and over before it can be shot, is passed over for the next.
  let drinker: Rabbit | undefined;
  for (let k = 0; k < 6 && drinker === undefined; k += 1) {
    await advance(1800, "drinking");
    await advance(8);
    for (const rabbit of (await now()).rabbits) if (rabbit.drinking === 1 && onScreen(await seenAt(rabbit))) drinker ??= rabbit;
    if (drinker === undefined) await advance(60);
  }
  check(drinker !== undefined, "a rabbit drinks");
  if (drinker !== undefined) {
    const shore = await game<{ x: number; y: number; distance: number }>("return g.meadow.nearestWater(a.x, a.y)", drinker);
    check(shore.distance > 0 && shore.distance < 0.6, `at the water's edge, not in it (${shore.distance.toFixed(2)} cells)`);
    check(Math.cos(Math.atan2(shore.y - drinker.y, shore.x - drinker.x) - drinker.heading) > 0.7, "facing the water");
    await shoot("drinking", drinker, await seenAt(drinker));
  }

  // 8. Well fed and watered a while, a rabbit digs a burrow, and rests at home in it.
  await advance(3600, "home");
  const home = await now();
  const resting = home.rabbits.find((r) => r.grown === 1 && r.state === RESTING && r.home >= 0 && r.hop === 0);
  check(home.burrows.length > 0, `a burrow was dug (${home.burrows.length})`);
  check(drankBeforeBurrow, "only after a rabbit had drunk");
  check(home.burrows.every((b) => b.x >= min && b.y >= min && b.x <= max && b.y <= max), "in the glade");
  check(resting !== undefined, "and a rabbit rests at home in it");
  if (resting !== undefined) await shoot("burrow", resting, await seenAt(resting));

  // 8b. At night a rabbit goes down into its burrow, is out of sight while it sleeps, and comes back up out of it.
  await advance(3600, "going-down");
  const goingDown = (await now()).rabbits.find((r) => r.id === down);
  check(goingDown !== undefined, "a rabbit goes down into its burrow");
  if (goingDown !== undefined) await shoot("going-down", goingDown, await seenAt(goingDown));
  await advance(6600, "asleep");
  const asleep = await now();
  const sleeper = asleep.rabbits.find((r) => r.state === SLEEPING && r.under === 1 && asleep.rabbits.every((o) => o === r || (o.state === SLEEPING && o.under === 1) || Math.hypot(o.x - r.x, o.y - r.y) > 1.5));
  check(sleeper !== undefined, "a rabbit sleeps down in its burrow");
  if (sleeper !== undefined) {
    // A second on into its sleep.
    await advance(TICK_HZ);
    const still = (await now()).rabbits.find((r) => r.id === sleeper.id);
    check(still?.under === 1, "still asleep down its burrow");
    await shoot("asleep", sleeper, await seenAt(sleeper), true);
    await advance(3600, "back-up", sleeper.id);
    const up = (await now()).rabbits.find((r) => r.id === sleeper.id);
    check(up !== undefined && up.under === 0 && up.state !== SLEEPING, "and comes back up out of it");
    if (up !== undefined) await advance(6);
    const after = (await now()).rabbits.find((r) => r.id === sleeper.id);
    if (after !== undefined) await shoot("back-up", after, await seenAt(after));
  }

  // 9. The forest dries: the grass dies back, the rabbits go hungry and wander off by the nearest edge; the burrow stays.
  drought = true;
  const { burrows: dugBefore } = await now();
  await advance(4000, "leaving");
  const going = (await now()).rabbits.find((r) => r.state === LEAVING);
  check(going !== undefined, "a rabbit wanders off");
  if (going !== undefined) await shoot("wandering-off", going);
  await advance(6000, "gone");
  check((await now()).rabbits.length === 0, "every rabbit has gone");
  const dug = home.burrows[0];
  await shoot("burrow-stays", undefined, dug === undefined ? undefined : await seenAt(dug));
  // By place, not by number: the grown family may dig another before the forest is dry.
  const { burrows: after } = await now();
  check(dugBefore.length > 0 && dugBefore.every((b) => after.some((a) => a.x === b.x && a.y === b.y)), `the burrow stays, for rabbits that come again (${dugBefore.length} before the drought, all still there of ${after.length})`);

  // Where pines stand on the edge, a rabbit comes in from (and goes out by) the nearest open ground there: on the edge,
  // or just past it out of sight, or within a cell inside it.
  const atEdge = (p: Point): boolean => {
    const near = edge.nearest(p.x, p.y);
    return edge.beyond(p.x, p.y) || Math.hypot(near.x - p.x, near.y - p.y) < 1;
  };
  for (const [id, from] of firsts) check(atEdge(from), `rabbit ${id} came in from the forest's edge (${from.x.toFixed(2)}, ${from.y.toFixed(2)})`);
  for (const [id, inBurrow] of born) check(inBurrow, `rabbit ${id} was born in a burrow`);
  for (const gone of left) {
    const from = setOff.get(gone.id);
    check(from !== undefined, `rabbit ${gone.id} wandered off rather than vanish`);
    if (from === undefined) continue;
    const near = edge.nearest(from.x, from.y);
    const [nearest, went] = [Math.hypot(near.x - from.x, near.y - from.y), Math.hypot(gone.x - from.x, gone.y - from.y)];
    check(atEdge(gone) && went <= nearest + 3, `rabbit ${gone.id} left by the edge, near the nearest (${went.toFixed(1)} cells off where the nearest is ${nearest.toFixed(1)})`);
  }
  check(firsts.size >= 2, `rabbits came (${firsts.size})`);
  await page.close();
}

await browser.close();
server.httpServer.close();
rmSync(dist, { recursive: true, force: true });
if (failures.length > 0) {
  console.log(`${failures.length} check(s) failed`);
  process.exit(1);
}
