// The girl Mick locked as she goes (contracts 2.28, 2.29, 2.30 and 2.9): builds the game, opens it with ?girl at 1280x800 on the desktop (1x) and
// at her tablet's size (1.5 device pixel ratio), and takes frame after frame of her: to a tap across the glade, to one close by, after
// a rabbit, walking in from the edge at the opening, and noticing a tap. Then side on, as no player sees her, for her feet. And it times a
// short, a middling and the longest trip, as the flat girl takes them and as she does; and looks for her thighs from all round, at every
// pace, for her dress to cover them.
//
//   node packages/tablet/seen-girl-goes.ts [out dir] [chrome path]
//
// Writes <place>-<size>.jpg, side-<place>.jpg and trips.json, and exits non-zero if a check fails. About a minute.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import type { Page } from "playwright";
import { build, createServer, preview } from "vite";

import { openChrome } from "@little-forest/look-and-sound/capture-chrome";
import { createSpirit, GIRL_TRIPS, type Trips } from "@little-forest/hands/spirit";

const out = process.argv[2] ?? ".";
const chrome = process.argv[3] ?? "/usr/bin/google-chrome";
mkdirSync(out, { recursive: true });
const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-girl-goes-"));
await build({ root, logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const url = server.resolvedUrls!.local[0]!;
const browser = await openChrome(chrome);

const SIZES = { desktop: { deviceScaleFactor: 1 }, tablet: { deviceScaleFactor: 1.5, hasTouch: true, isMobile: true } } as const;
const CLOSE = { width: 150, height: 160 };
const failures: string[] = [];
const game = <T>(page: Page, read: string): Promise<T> => page.evaluate(`(() => { const g = window.littleForest, m = g.meadow, mid = m.size / 2; ${read} })()`) as Promise<T>;

async function opens(asks: string, options: object): Promise<Page> {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, ...options });
  // The same luck every time.
  await page.addInitScript("{ let seed = 11; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647; }");
  page.on("pageerror", (error) => failures.push(String(error)));
  await page.goto(`${url}?seed=7&ticks=60&girl${asks}`);
  await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
  return page;
}

// Her close up, frame after frame, `apart` seconds from one to the next, and the whole screen once.
async function strip(page: Page, name: string, frames: number, apart: number, each = ""): Promise<void> {
  const shots: string[] = [];
  for (let k = 0; k < frames; k += 1) {
    await game(page, `for (let k = 0; k < ${Math.round(apart * 30)}; k += 1) { ${each}; g.run(1 / 30, 30); }`);
    const { x, y } = await game<{ x: number; y: number }>(page, "return g.onScreen(g.spirit.x, g.spirit.y);");
    const clip = { x: Math.round(x - CLOSE.width / 2), y: Math.round(y - CLOSE.height * 0.72), ...CLOSE };
    if (clip.x < 0 || clip.x + clip.width > 1280) continue;
    shots.push((await page.screenshot({ clip })).toString("base64"));
    if (k === Math.floor(frames / 2)) writeFileSync(path.join(out, `whole-${name}.jpg`), await page.screenshot({ type: "jpeg", quality: 80 }));
  }
  await sheet(`${name}.jpg`, shots);
}
async function sheet(file: string, shots: string[], columns = 8): Promise<void> {
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 1.5 });
  await page.setContent(`<style>body{margin:0;display:inline-grid;grid-template-columns:repeat(${columns},auto);gap:3px;background:#fff}img{display:block;width:${CLOSE.width}px}</style>${shots.map((shot) => `<img src="data:image/png;base64,${shot}">`).join("")}`);
  await page.locator("body").screenshot({ path: path.join(out, file), type: "jpeg", quality: 85 });
  await page.close();
}

const READY = "g.freeze(true); g.showBees(false); g.spirit.stand(mid, mid); g.follow.jump(mid, mid); g.run(0.5, 30);";
const PLACES: Record<string, (page: Page, name: string) => Promise<void>> = {
  async across(page, name) {
    await game(page, `${READY} g.showRabbits(false); g.play.tap({ x: mid + 7, y: mid - 7, flower: -1 }); g.run(0.55, 30);`);
    await strip(page, name, 32, 1 / 15);
  },
  async near(page, name) {
    await game(page, `${READY} g.showRabbits(false); g.play.tap({ x: mid - 0.4, y: mid + 2, flower: -1 }); g.run(0.55, 30);`);
    await strip(page, name, 32, 0.1);
  },
  async noticing(page, name) {
    await game(page, `${READY} g.showRabbits(false); g.play.tap({ x: mid + 2, y: mid - 2, flower: -1 });`);
    await strip(page, name, 16, 1 / 15);
  },
  async chasing(page, name) {
    // Left alone by rabbits, as hands' work.ts has her chase one.
    await game(page, READY);
    await game(page, "for (let k = 0; k < 4000 && g.work.doing !== 'chases'; k += 1) g.run(1 / 30, 30); g.run(0.5, 30);");
    if ((await game<string>(page, "return g.work.doing;")) !== "chases") failures.push(`${name}: no rabbit came near enough to chase`);
    await strip(page, name, 24, 1 / 15);
  },
  async opening(page, name) {
    await game(page, "g.run(5.4, 30);");
    await strip(page, name, 32, 0.1);
  },
};
const ASKS: Record<string, string> = { chasing: "&work", opening: "&opening" };

// Side on, and the dress looked at from all round, drawn by themselves (girl-round.ts).
async function round(): Promise<void> {
  const dev = await createServer({ root, logLevel: "silent", server: { port: 0, hmr: false }, optimizeDeps: { entries: ["girl-round.ts"] } });
  await dev.listen();
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  page.on("pageerror", (error) => failures.push(String(error)));
  await page.route("**/blank", (route) => route.fulfill({ contentType: "text/html", body: "<canvas></canvas>" }));
  await page.goto(`${dev.resolvedUrls!.local[0]}blank`);
  const { strips, bare } = await page.evaluate(async () => (await import("/girl-round.ts" as string)).round()) as { strips: Record<string, string[]>; bare: { pace: number; private: number; low: number; high: number; said: string }[] };
  for (const [name, shots] of Object.entries(strips)) await sheet(`side-${name}.jpg`, shots);
  for (const { pace, said, ...shows } of bare) {
    console.log(`her dress at ${pace} cells a second: ${said}`);
    if (shows.private > MOST_BARE.private || shows.high > MOST_BARE.high || shows.low > MOST_BARE.low) failures.push(`her dress does not cover her at ${pace} cells a second: ${said}`);
  }
  await page.close();
  await dev.close();
}
// How much of what is seen of her may be what her dress is to cover: nothing of her hips and the tops of her thighs, and of the rest no more
// than her hem bounces off as she comes down on a foot, which from near the ground, where no one looks from, is a little more.
const MOST_BARE = { private: 0.0003, high: 0.008, low: 0.015 } as const;

await Promise.all([round(), ...Object.keys(SIZES).flatMap((size) => Object.keys(PLACES).map(async (place) => {
  const page = await opens(ASKS[place] ?? "", SIZES[size as keyof typeof SIZES]);
  await PLACES[place]!(page, `${place}-${size}`);
  await page.close();
}))]);

// How far off a tap can be: from her, at the middle of the screen, to its furthest corner.
const page = await opens("", SIZES.desktop);
const furthest = await game<number>(page, `${READY}
  let most = 0;
  for (let a = 0; a < 360; a += 1) for (let r = 1; r < 40; r += 0.25) {
    const [x, y] = [mid + Math.cos(a * Math.PI / 180) * r, mid + Math.sin(a * Math.PI / 180) * r], at = g.onScreen(x, y);
    if (at.x >= 0 && at.x <= 1280 && at.y >= 0 && at.y <= 800) most = Math.max(most, r);
  }
  return most;`);
await page.close();
if (furthest > GIRL_TRIPS.furthest) failures.push(`a tap can be ${furthest} cells off, further than her longest trip is reckoned for`);
const takes = (distance: number, trips?: Trips): number => {
  const spirit = createSpirit(0, 0, trips);
  spirit.goTo(distance, 0, () => {});
  let seconds = 0;
  for (; spirit.travelling; seconds += 1 / 60) spirit.step(1 / 60);
  return Number(seconds.toFixed(2));
};
const trips = Object.fromEntries(Object.entries({ short: 2, middling: 8, longest: furthest }).map(([name, cells]) => [name, { cells, before: takes(cells), after: takes(cells, GIRL_TRIPS) }]));
writeFileSync(path.join(out, "trips.json"), `${JSON.stringify(trips, null, 2)}\n`);
console.log(JSON.stringify(trips));

await browser.close();
await server.close();
rmSync(dist, { recursive: true, force: true });
for (const failure of failures) console.error(`FAIL ${failure}`);
process.exit(failures.length > 0 ? 1 : 0);
