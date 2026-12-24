// The rabbits out by day and home by night, as seen (increment_05849d2561ec; ADR-0044 D1, D5; ADR-0048 D1): builds the game,
// opens it on a fixed seed at 1280x800 and at her tablet's size (1.5 device pixel ratio, touch) with the meadow held still,
// lit by its own time, and sets out seven rabbits at noon: six with a burrow, three to each of two, and one with none. The
// meadow is then moved on by its own ticks through dusk, night and dawn into the next morning, kept green and the rabbits
// watered meanwhile. It checks that all are out at noon, that they set off home in the dusk one after another, that by
// dark every one with a burrow is down it, not drawn, and the other asleep in the open, that they come up again some at
// dawn and some in the light, and that none is lost.
//
//   node packages/tablet/seen-rabbit-night.ts [out dir] [chrome path]
//
// Writes night-noon, night-dusk, night-dark, night-dawn and night-round (the whole of it, a sheet) .jpg (with -tablet for
// the tablet's), and exits non-zero if a check fails. Under a minute.
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "playwright";
import { build, preview } from "vite";

import { BURROW_REACH, SLEEPING } from "@little-forest/animals/rabbits";
import { TICK_HZ } from "@little-forest/meadow/clock";
import { CYCLE_SECONDS, DAWN_SECONDS, DAY_SECONDS, DUSK_SECONDS, NIGHT_SECONDS } from "@little-forest/meadow/day";
import { BURROW_RADIUS, glade, MEADOW_SIZE } from "@little-forest/meadow/meadow";

const [WIDTH, HEIGHT] = [1280, 800];
const out = process.argv[2] ?? ".";
const chrome = process.argv[3] ?? "/usr/bin/google-chrome";
mkdirSync(out, { recursive: true });

const NOON = DAY_SECONDS / 2;
const DARK = DAY_SECONDS + DUSK_SECONDS;
const DAWN = CYCLE_SECONDS - DAWN_SECONDS;
// The seconds since the morning began that are shot, and the picture some are kept as.
const TIMES: readonly (readonly [string, number, string?])[] = [
  ["noon", NOON, "noon"],
  ["dusk begins", DAY_SECONDS + 20],
  ["dusk", DAY_SECONDS + 0.55 * DUSK_SECONDS, "dusk"],
  ["late dusk", DAY_SECONDS + 0.7 * DUSK_SECONDS],
  ["night", DARK + NIGHT_SECONDS / 2, "dark"],
  ["dawn", DAWN + 22, "dawn"],
  ["morning", CYCLE_SECONDS + 5],
  ["later", CYCLE_SECONDS + 40],
];

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-night-"));
await build({ root, logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const url = server.resolvedUrls?.local[0];
if (url === undefined) throw new Error("the preview server has no address");
const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-gl=angle", "--use-angle=gl-egl"] });

const failures: string[] = [];
const { min, max } = glade(MEADOW_SIZE);

interface Now {
  // By rabbit: its state, how far down its burrow it is and whether it has one.
  rabbits: { id: number; state: number; under: number; housed: boolean }[];
  drawn: number;
  // Seconds since the first morning began at which each was first seen on its way to bed, and up again.
  toBed: number[];
  up: number[];
}

async function seen(name: string, tablet: boolean): Promise<void> {
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: tablet ? 1.5 : 1, hasTouch: tablet, isMobile: tablet });
  const said = (ok: boolean, what: string): void => {
    console.log(`${ok ? "ok  " : "FAIL"} ${tablet ? "tablet" : "desktop"}: ${what}`);
    if (!ok) failures.push(what);
  };
  await page.goto(`${url}?map=48&seed=7&ticks=0`);
  await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
  const game = <T>(body: string, a: unknown = null): Promise<T> =>
    page.evaluate(([text, arg]) => new Function("g", "a", text)((window as unknown as { littleForest: unknown }).littleForest, arg), [body, a] as const) as Promise<T>;
  // On to this many ticks from the first morning, tended every minute.
  const until = (seconds: number): Promise<void> =>
    game(
      `const { meadow, rabbits } = g;
      g.beds ??= new Map(); g.ups ??= new Map();
      while (meadow.ticks < a.ticks) {
        if (meadow.ticks % 600 === 0) for (let y = -9; y <= 9; y += 2.5) for (let x = -9; x <= 9; x += 2.5) meadow.green(g.spirit.x + x, g.spirit.y + y);
        rabbits.thirst.fill(0);
        g.advance(1);
        for (let k = 0; k < rabbits.count; k += 1) {
          const id = rabbits.id[k];
          if (rabbits.state[k] === a.asleep && !g.beds.has(id)) g.beds.set(id, meadow.ticks / a.hz);
          if (rabbits.state[k] !== a.asleep && g.beds.has(id) && !g.ups.has(id)) g.ups.set(id, meadow.ticks / a.hz);
        }
      }`,
      { ticks: Math.round(seconds * TICK_HZ), asleep: SLEEPING, hz: TICK_HZ },
    );
  await game("g.lightAt(); g.showBees(false);");
  await until(NOON - 8);
  await game(
    `const [radius, reach, low, high] = a, { meadow, rabbits } = g;
    const inside = (x, y) => x >= low && y >= low && x <= high && y <= high;
    const homes = [[low + 2, low + 6], [low + 6, low + 2]].map(([x, y]) => meadow.higherGround(x, y, radius + 0.1, reach / 2, inside));
    homes.forEach((b) => meadow.dig(b.x, b.y));
    const first = meadow.burrows.length - 2;
    for (const [x, y, home] of [[1, 1, 0], [3, 4, 0], [6, 6, 0], [4, 1, 1], [7, 4, 1], [1.5, 7, 1], [5, 3.6, -1]]) rabbits.home[rabbits.crowdIn(low + x, low + y)] = home < 0 ? -1 : first + home;`,
    [BURROW_RADIUS, BURROW_REACH, min + 0.5, max - 1.5],
  );

  const at = new Map<string, Now>();
  const shots: { said: string; shot: string }[] = [];
  for (const [time, seconds, keep] of TIMES) {
    await until(seconds);
    await page.evaluate(async () => {
      const from = performance.now();
      for (let frame = 0; frame < 4 || performance.now() - from < 400; frame += 1) await new Promise((next) => requestAnimationFrame(next));
    });
    at.set(time, await game<Now>("const r = g.rabbits; return { rabbits: Array.from({ length: r.count }, (_, k) => ({ id: r.id[k], state: r.state[k], under: r.under[k], housed: r.home[k] >= 0 })), drawn: g.drawn().rabbits, toBed: [...g.beds.values()], up: [...g.ups.values()] };"));
    const jpeg = await page.screenshot({ type: "jpeg", quality: 85, ...(keep === undefined ? {} : { path: path.join(out, `night-${keep}${name}.jpg`) }) });
    shots.push({ said: `${time}, ${Math.round(seconds)} s`, shot: jpeg.toString("base64") });
  }
  const [width, height] = [560, 350];
  const sheet = await browser.newPage({ viewport: { width: 4 * width, height: 2 * height } });
  await sheet.setContent(`<body style="margin:0;display:flex;flex-wrap:wrap;font:14px sans-serif;color:#fff">${shots.map(({ said: text, shot }) => `<div style="position:relative;width:${width}px;height:${height}px"><img style="width:100%" src="data:image/jpeg;base64,${shot}"><b style="position:absolute;right:6px;bottom:4px;text-shadow:0 0 3px #000">${text}</b></div>`).join("")}</body>`);
  await sheet.screenshot({ path: path.join(out, `night-round${name}.jpg`), type: "jpeg", quality: 82 });
  await sheet.close();

  const [noon, night, later] = [at.get("noon")!, at.get("night")!, at.get("later")!];
  said(noon.rabbits.length >= 7 && noon.rabbits.every(({ state, under }) => state !== SLEEPING && under === 0) && noon.drawn === noon.rabbits.length, `at noon all ${noon.rabbits.length} are out, and drawn`);
  said(night.rabbits.every(({ state, under, housed }) => state === SLEEPING && under === (housed ? 1 : 0)), "by dark every one with a burrow is down it, and any with none asleep in the open");
  said(night.drawn === night.rabbits.filter(({ housed }) => !housed).length, `and only those in the open are drawn (${night.drawn} of ${night.rabbits.length})`);
  const { toBed, up } = later;
  const spread = (times: number[]): string => `${Math.min(...times).toFixed(1)} to ${Math.max(...times).toFixed(1)} s`;
  said(Math.max(...toBed) < DARK && Math.min(...toBed) > DAY_SECONDS && new Set(toBed).size > toBed.length / 2, `they set off home through the dusk, not all at once (${spread(toBed)})`);
  said(up.length === toBed.length && Math.min(...up) > DAWN && Math.min(...up) < CYCLE_SECONDS && Math.max(...up) > CYCLE_SECONDS, `and are up again some at dawn, some once it is day (${spread(up)})`);
  said(noon.rabbits.every(({ id }) => later.rabbits.some((rabbit) => rabbit.id === id)), "none lost");
  await page.close();
}

await Promise.all([seen("", false), seen("-tablet", true)]);
await browser.close();
await server.close();
rmSync(dist, { recursive: true, force: true });
if (failures.length > 0) {
  console.log(`\n${failures.length} check(s) failed`);
  process.exit(1);
}
console.log("\nevery check passed");
