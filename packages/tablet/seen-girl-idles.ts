// What the girl Mick locked does on her feet, left alone (contracts 2.31, 2.32, 2.33 and 2.30): builds the game, opens it with ?girl at 1280x800 on
// the desktop (1x) and at her tablet's size (1.5 device pixel ratio), and takes frame after frame of her: looking about and playing with
// nothing near, smelling a flower, trailing her fingers in the river, with a rabbit beside her by day and at dusk, a butterfly coming to her
// hand, and watching a rabbit, a butterfly and a heron; and a real tap ending one. Then large, by herself (girl-idles-round.ts), and looked at from all
// round for her dress to cover her.
//
//   node packages/tablet/seen-girl-idles.ts [out dir] [chrome path] [game|large|all] [which ones]
//
// Writes <what>-<size>.jpg, whole-<what>-<size>.jpg, large-<what>.jpg and dress-at-its-least.jpg, and exits non-zero if a check fails. About a minute.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import type { Page } from "playwright";
import { build, createServer, preview } from "vite";

import { BUTTERFLY, FOND_STEPS } from "@little-forest/animals/bees";
import { GOING } from "@little-forest/animals/herons";
import { BONDED, TRUST_STEPS, TRUSTING } from "@little-forest/animals/rabbits";
import { openChrome } from "@little-forest/look-and-sound/capture-chrome";
import { DAY_SECONDS, DUSK_SECONDS } from "@little-forest/meadow/day";

const out = process.argv[2] ?? ".";
const chrome = process.argv[3] ?? "/usr/bin/google-chrome";
const only = process.argv[4];
const named = process.argv.slice(5);
mkdirSync(out, { recursive: true });
const root = fileURLToPath(new URL(".", import.meta.url));
const browser = await openChrome(chrome);
const failures: string[] = [];
// How many pages at once.
const AT_ONCE = 5;
const SIZES = { desktop: { deviceScaleFactor: 1 }, tablet: { deviceScaleFactor: 1.5, hasTouch: true, isMobile: true } } as const;
const CLOSE = { width: 210, height: 190 };
// For what she watches to be seen as well.
const WIDE = { width: 460, height: 300 };

async function sheet(name: string, shots: string[], width: number, columns = 8): Promise<void> {
  const page = await browser.newPage({ viewport: { width: 1700, height: 900 } });
  await page.setContent(`<style>body{margin:0;display:inline-grid;grid-template-columns:repeat(${columns},auto);gap:3px;background:#fff}img{display:block;width:${width}px}</style>${shots.map((shot) => `<img src="data:image/png;base64,${shot}">`).join("")}`);
  await page.locator("body").screenshot({ path: path.join(out, `${name}.jpg`), type: "jpeg", quality: 82 });
  await page.close();
}

// Each: how it is set up, what she is to be at, how far into it the pictures begin, and how far apart they are, in seconds.
interface Place {
  readonly set: string;
  readonly doing: string;
  readonly apart?: number;
  readonly holds?: string;
  readonly taps?: boolean;
  readonly wide?: boolean;
}
const NOTHING = "g.showBees(false); g.stand(mid, mid);";
const TRUST = (step: number): string => `g.stand(mid, mid); g.rabbits.growFond(${TRUST_STEPS[step]!.from});`;
const RABBIT = (across: number, nearer: number): string => `{ const at = g.meadow.room(mid + ${across} * s + ${nearer} * s, mid - ${across} * s + ${nearer} * s, 0.5); g.rabbits.crowdIn(at.x, at.y); }`;
// At a river's bank, its water to her side on the screen.
const BANK = `g.showBees(false); find: for (let y = mid; y < mid + 24; y += 2) for (const over of [-0.6, 0.6]) {
  const x = m.river.courseAt(y); g.stand(x, y); g.run(0.1, 30); g.play.tap({ x: x + over, y, flower: -1 }); g.run(4, 30);
  if (m.open[Math.floor(g.spirit.y) * m.size + Math.floor(g.spirit.x)] === 1) continue;
  for (const a of [0.45, -0.45, 0.7, -0.7]) if (m.open[Math.floor(g.spirit.y - s * a) * m.size + Math.floor(g.spirit.x + s * a)] === 1) break find; }`;
const FLOWERS = `for (let k = 0; k < 14; k += 1) { const f = m.crowdIn(mid + 1.9 * Math.cos(k * 0.45), mid + 1.9 * Math.sin(k * 0.45), 0); if (f >= 0) m.flowerGrowth[f] = m.flowerHealth[f] = 1; }`;
const PLACES: Readonly<Record<string, Place>> = {
  "looks-about": { set: NOTHING, doing: "about" },
  plays: { set: NOTHING, doing: "plays" },
  "smells-a-flower": { set: `${NOTHING} const f = m.crowdIn(mid + 0.45, mid - 0.45, 0); m.flowerGrowth[f] = m.flowerHealth[f] = 1;`, doing: "smells" },
  "trails-her-fingers": { set: BANK, doing: "trails" },
  "rabbit-by-day": { set: `g.showBees(false); ${TRUST(BONDED)} ${RABBIT(1.6, 0.3)}`, doing: "offers", holds: "near" },
  "rabbit-at-dusk": { set: `g.showBees(false); g.lightAt(${DAY_SECONDS + 0.6 * DUSK_SECONDS}); ${TRUST(TRUSTING)} ${RABBIT(-1.6, 0.3)}`, doing: "offers", holds: "near" },
  "watches-a-rabbit": { set: `g.showBees(false); g.stand(mid, mid); g.rabbits.growFond(${TRUST_STEPS[BONDED]!.from}); ${RABBIT(-2.6, 0.5)}`, doing: "watches" },
  "watches-a-butterfly": { set: `g.stand(mid, mid); let k = -1; for (let n = 0; n < 40 && k < 0; n += 1) { const one = g.bees.crowdIn(mid + 1, mid - 1); if (g.bees.kind[one] === ${BUTTERFLY}) k = one; } const which = g.bees.id[k], keep = g.keep; g.keep = () => { keep(); const b = g.bees, t = g.at(); for (let n = 0; n < b.count; n += 1) { const here = b.id[n] === which, far = here ? 1.5 * Math.sin(t * 0.55) : 30 + n, near = here ? 0.25 * Math.sin(t * 1.3) - 0.5 : 30; [b.lastX[n], b.lastY[n]] = [b.x[n], b.y[n]]; b.x[n] = mid + (far + near) * s; b.y[n] = mid + (near - far) * s; } };`, doing: "watches", holds: "flier" },
  "watches-a-heron": { set: `${NOTHING} g.herons.crowdIn(mid, mid); const keep = g.keep, from = g.at(); g.keep = () => { keep(); const h = g.herons.heron, t = ((g.at() - from) / 8) % 1, far = -3.2 + 6.4 * t; Object.assign(h, { state: ${GOING}, heading: -Math.PI / 4, high: 1.9, lastHigh: 1.9, lastX: h.x, lastY: h.y, x: mid + (far - 0.9) * s, y: mid - (far + 0.9) * s }); };`, doing: "watches", holds: "heron", wide: true },
  "butterfly-to-her-hand": { set: `g.showBees(true); g.stand(mid, mid); g.bees.growFond(${BUTTERFLY}, ${FOND_STEPS[BUTTERFLY].at(-1)!.from}); ${FLOWERS}`, doing: "sits", holds: "guest", apart: 0.2 },
  "tap-ends-it": { set: `${NOTHING} const f = m.crowdIn(mid + 0.45, mid - 0.45, 0); m.flowerGrowth[f] = m.flowerHealth[f] = 1;`, doing: "smells", taps: true, apart: 1 / 15 },
};
const HOLDS: Readonly<Record<string, string>> = {
  near: "g.idles.now.at !== undefined && Math.hypot(g.idles.now.at.x - g.spirit.x, g.idles.now.at.y - g.spirit.y) < 0.75",
  flier: "g.idles.now.high > 0.2",
  heron: "g.idles.now.high > 0.9",
  guest: "g.idles.guest !== undefined",
};

async function inGame(url: string, what: string, size: keyof typeof SIZES): Promise<void> {
  const { set, doing, apart = 0.25, holds, taps = false, wide = false } = PLACES[what]!;
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, ...SIZES[size] });
  page.on("pageerror", (error) => failures.push(`${what}: ${String(error)}`));
  await page.addInitScript("{ let seed = 11; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647; }");
  await page.goto(`${url}?seed=7&ticks=0&foxes=0&girl`);
  await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
  const game = <T>(body: string): Promise<T> => page.evaluate(`(() => { const g = window.littleForest, m = g.meadow, mid = m.size / 2, s = Math.SQRT1_2; ${body} })()`) as Promise<T>;
  await game(`g.freeze(true); g.stand = (x, y) => { g.spirit.stand(x, y); g.follow.jump(x, y); }; let clock = 0; const run = g.run; g.run = (length, fps) => { clock += length; run(length, fps); }; g.at = () => clock; g.keep = () => { m.grass.fill(0.9); m.ground.fill(1); g.rabbits.thirst.fill(0); }; g.keep(); g.run(0.1, 30); ${set} g.run(0.1, 30);`);
  const found = await game<boolean>(`for (let k = 0; k < 800; k += 1) { const { now } = g.idles; if (now?.doing === "${doing}" && now.left > ${taps ? 2 : 4.5} ${taps ? "&& now.seconds > 2.5" : ""} && (${holds === undefined ? "true" : HOLDS[holds]})) return true; g.keep(); g.run(0.1, 10); } return false;`);
  if (!found) failures.push(`${what} (${size}): it never came`);
  const at = await game<{ x: number; y: number }>("return g.onScreen(g.spirit.x, g.spirit.y);");
  const close = wide ? WIDE : CLOSE;
  const clip = { x: Math.round(at.x - close.width / 2), y: Math.round(at.y - close.height * 0.72), ...close };
  const shots: string[] = [];
  const furthest: number[] = [];
  for (let k = 0; k < 24; k += 1) {
    if (taps && k === 3) {
      if (size === "tablet") await page.touchscreen.tap(900, 560);
      else await page.mouse.click(900, 560);
      await page.waitForFunction(() => (window as unknown as { littleForest: { play: { called: boolean } } }).littleForest.play.called, null, { timeout: 5000 }).catch(() => failures.push(`${what} (${size}): the tap did not end it`));
    }
    shots.push((await page.screenshot({ clip })).toString("base64"));
    if (k === 10 && /^rabbit|^butterfly/.test(what)) writeFileSync(path.join(out, `whole-${what}-${size}.jpg`), await page.screenshot({ type: "jpeg", quality: 78 }));
    // How far her hand is from the thing, as it is seen.
    const away = await game<number | undefined>(`const { now } = g.idles; if (now?.at === undefined || now.doing === "watches" || now.left < 0.8 || now.seconds < 2.6) return undefined;
      // Once it has kept still for three pictures: one just hopping off is not in her hand.
      const was = g.was; g.was = { ...now.at };
      g.still = was !== undefined && Math.hypot(was.x - now.at.x, was.y - now.at.y) < 0.01 ? (g.still ?? 0) + 1 : 0;
      if (g.still < 3) return undefined;
      const e = ${(50 * Math.PI) / 180}, half = mid, d = [g.hand.x + half - now.at.x, g.hand.y - now.at.high, g.hand.z + half - now.at.y];
      return Math.hypot((d[0] - d[2]) * s, d[1] * Math.cos(e) - (d[0] + d[2]) * s * Math.sin(e));`);
    if (away !== undefined && away !== null) furthest.push(away);
    await game(`for (let t = 0; t < ${Math.round(apart * 30)}; t += 1) { g.keep(); g.run(1 / 30, 30); }`);
  }
  if (["smells", "trails", "offers"].includes(doing) && !taps) {
    const most = Math.max(...furthest);
    console.log(`${what} (${size}): her hand is at most ${most.toFixed(3)} cells from it, as seen, in ${furthest.length} pictures`);
    if (!(most < 0.1)) failures.push(`${what} (${size}): her hand is ${most.toFixed(3)} cells from it`);
  }
  await page.close();
  await sheet(`${what}-${size}`, shots, wide ? 280 : CLOSE.width, wide ? 6 : 8);
}

// Nothing of her hips or the very tops of her thighs is ever seen; of her thighs just over her hem, no more than this share of her.
const MOST_BARE = { hips: 0.0003, high: 0.03, low: 0.03 } as const;
const LARGE = ["about", "offers-right", "offers-left", "offers-far", "smells-right", "smells-left", "smells-behind", "trails", "trails-left", "plays", "watches-rabbit", "watches-by", "watches-butterfly", "watches-heron", "butterfly"];

// Each as she is where the most of her legs over her hem shows, in LARGE's order.
const leasts = new Map<string, string>();
const jobs: (() => Promise<void>)[] = [];
const closes: (() => Promise<unknown>)[] = [];
if (only !== "large") {
  const dist = mkdtempSync(path.join(tmpdir(), "little-forest-girl-idles-"));
  await build({ root, logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
  const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
  for (const what of Object.keys(PLACES).filter((each) => named.length === 0 || named.includes(each))) for (const size of ["desktop", "tablet"] as const) jobs.push(() => inGame(server.resolvedUrls!.local[0]!, what, size));
  closes.push(() => server.close(), async () => rmSync(dist, { recursive: true, force: true }));
}
if (only !== "game") {
  const dev = await createServer({ root, logLevel: "silent", server: { port: 0, hmr: false }, optimizeDeps: { entries: ["girl-idles-round.ts"] } });
  await dev.listen();
  closes.push(() => dev.close());
  for (const name of LARGE.filter((each) => named.length === 0 || named.includes(each))) jobs.push(async () => {
    const page = await browser.newPage();
    page.on("pageerror", (error) => failures.push(String(error)));
    await page.route("**/blank", (route) => route.fulfill({ contentType: "text/html", body: "<canvas></canvas>" }));
    await page.goto(`${dev.resolvedUrls!.local[0]}blank`);
    const { strip, hips, high, low, where, least } = (await page.evaluate(async (asked) => (await import("/girl-idles-round.ts" as string)).idlesRound(asked), name)) as { strip: string[]; hips: number; high: number; low: number; where: string; least: string };
    await page.close();
    const share = (of: number): string => `${(of * 100).toFixed(2)}%`;
    const said = `her dress, ${name}: her hips and the tops of her thighs are at most ${share(hips)} of what is seen of her; her legs just over her hem at most ${share(high)}, and ${share(low)} from near the ground${where === "" ? "" : ` (the most: ${where})`}`;
    console.log(said);
    if (hips > MOST_BARE.hips || high > MOST_BARE.high || low > MOST_BARE.low) failures.push(said);
    await sheet(`large-${name}`, strip, 200);
    if (least !== "") leasts.set(name, least);
  });
}
await Promise.all(Array.from({ length: AT_ONCE }, async () => {
  for (let job = jobs.shift(); job !== undefined; job = jobs.shift()) await job();
}));
if (leasts.size > 0) await sheet("dress-at-its-least", LARGE.flatMap((name) => leasts.get(name) ?? []), 200);
await browser.close();
for (const close of closes) await close();
for (const failure of failures) console.error(`FAIL ${failure}`);
process.exit(failures.length > 0 ? 1 : 0);
