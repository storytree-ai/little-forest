// Her home tree as seen (ADR-0048 D3 to D6, increment_768336189c2c): builds the game and opens it at 1280x800 on the desktop and at
// her tablet's size (1.5 device pixel ratio, touch), its time held, and runs three plays, each side by side:
//   sun: the opening, then the sun left on to the first night, which is run frame by frame; the day after, her door by day; and the
//        second dusk, from far off;
//   rain: the opening, then the rain left on to the first night;
//   grove: a pine whose door another tree would hide, and a living tree.
// It checks against the game's state that a tree stands and is the closest, that her taps and one on the weather's switch do
// nothing, that her walking is hers again, that a hidden page holds it, and that the second night is in the same tree.
//
//   node packages/tablet/seen-home.ts [out dir] [chrome path] [--only desktop|tablet] [--play sun|rain|grove]
//
// Writes home-*.jpg (with -tablet for the tablet's) and exits non-zero if a check fails. About a minute.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { build, preview } from "vite";

import { openChrome } from "@little-forest/look-and-sound/capture-chrome";
import { DAY_SECONDS, DUSK_SECONDS } from "@little-forest/meadow/day";

import { HEADS_HOME } from "./src/home-event.ts";

const [WIDTH, HEIGHT] = [1280, 800];
const FLAGS = ["--only", "--play"];
const positional = process.argv.slice(2).filter((arg, k, all) => !arg.startsWith("--") && !FLAGS.includes(all[k - 1] ?? ""));
const out = positional[0] ?? ".";
const chrome = positional[1] ?? "/usr/bin/google-chrome";
const flag = (name: string): string | undefined => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined);
const [only, play] = [flag("--only"), flag("--play")];

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-home-"));
await build({ root, logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const url = server.resolvedUrls?.local[0];
if (url === undefined) throw new Error("the preview server has no address");
const browser = await openChrome(chrome);

const failures: string[] = [];
const check = (ok: boolean, said: string): void => {
  console.log(`${ok ? "ok  " : "FAIL"} ${said}`);
  if (!ok) failures.push(said);
};
const FALLS = DAY_SECONDS + DUSK_SECONDS;

interface Seen {
  locked: boolean;
  moment: string | undefined;
  tree: { x: number; y: number } | undefined;
  grown: number;
  inside: number;
  dim: number;
  spirit: { x: number; y: number };
  weather: string;
  flowers: number;
  hour: number;
  phase: string;
}

async function open(name: string, query: string) {
  const tablet = name.includes("-tablet");
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: tablet ? 1.5 : 1, hasTouch: tablet, isMobile: tablet });
  page.on("pageerror", (error) => check(false, `the page threw: ${error.message}${name}`));
  await page.goto(`${url}?ticks=0&${query}`);
  await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
  const game = <T>(body: string): Promise<T> => page.evaluate(`(() => { const g = window.littleForest; ${body} })()`) as Promise<T>;
  await game("g.freeze(true); g.lightAt();");
  const now = (): Promise<Seen> =>
    game<Seen>(`return { locked: g.events.locked, moment: g.moment(), tree: g.home.tree, grown: g.home.grown, inside: g.home.inside, dim: g.home.dim, spirit: { x: g.spirit.x, y: g.spirit.y },
      weather: g.meadow.weather, flowers: g.meadow.flowerCount, hour: g.meadow.time.seconds, phase: g.meadow.time.phase };`);
  const runTill = async (until: (seen: Seen) => boolean, seconds: number, step = 0.2): Promise<Seen> => {
    let at = await now();
    for (let ran = 0; ran < seconds && !until(at); ran += step) {
      await game(`g.run(${step});`);
      at = await now();
    }
    return at;
  };
  // Moves its time on, unseen, to so many seconds into its day.
  const toHour = (hour: number, each = ""): Promise<void> => game(`for (let k = 0; k < 7000 && Math.abs(g.meadow.time.seconds - ${hour}) > 0.06; k += 1) { ${each} g.advance(1); }`);
  const shoot = async (called: string, barsMove = false): Promise<void> => {
    // The bars slide in real time.
    if (barsMove) await page.waitForTimeout(950);
    await page.screenshot({ path: path.join(out, `home-${called}${name}.jpg`), type: "jpeg", quality: 85 });
  };
  const tap = async (x: number, y: number): Promise<void> => {
    if (tablet) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
    await page.waitForTimeout(60);
  };
  // The closest standing tree to her, of all that stand round her.
  const closest = (): Promise<{ x: number; y: number; away: number }> =>
    game(`const s = g.spirit; return g.trees().map(({ x, y }) => ({ x, y, away: Math.hypot(x - s.x, y - s.y) })).sort((a, b) => a.away - b.away)[0];`);
  return { page, name, game, now, runTill, toHour, shoot, tap, closest };
}

// The whole night, from her setting off, shot part by part.
async function night(at: Awaited<ReturnType<typeof open>>, called: string): Promise<void> {
  const { game, runTill, shoot, tap, now, name } = at;
  await runTill((seen) => seen.locked, 3, 0.1);
  await game("g.run(0.9);");
  await shoot(`${called}-01-sets-off`, true);
  await runTill((seen) => seen.moment === "touches", 9);
  await game("g.run(0.5);");
  await shoot(`${called}-02-touches`);
  const was = await now();
  await tap(900, 300);
  await tap(50, 50);
  const tapped = await now();
  check(tapped.weather === was.weather && tapped.spirit.x === was.spirit.x, `${called}: her taps do nothing, the switch's among them${name}`);
  await runTill((seen) => seen.grown > 0.6, 4, 0.1);
  await shoot(`${called}-03-the-door-comes`);
  await runTill((seen) => seen.moment === "enters", 4, 0.1);
  await game("g.run(0.5);");
  await shoot(`${called}-04-goes-in`);
  const asleep = await runTill((seen) => seen.moment === "sleeps", 4);
  check(asleep.phase === "dusk", `${called}: she is in before night falls${name}`);
  await runTill((seen) => seen.phase === "night" && seen.hour > FALLS + 5, 14);
  await shoot(`${called}-05-asleep`);
  await runTill((seen) => seen.moment === "leaves", 14);
  await game("g.run(0.6);");
  await shoot(`${called}-06-comes-out`);
  await runTill((seen) => seen.moment === "stretches", 4, 0.1);
  await game("g.run(1.1);");
  await shoot(`${called}-07-stretches`);
  const over = await runTill((seen) => !seen.locked, 8);
  check(!over.locked, `${called}: her walking is hers again${name}`);
  await game("g.run(1);");
  await shoot(`${called}-08-morning`, true);
}

async function sun(name: string): Promise<void> {
  const at = await open(name, "seed=7&opening");
  const { page, game, now, runTill, toHour, shoot, tap, closest } = at;
  await game("g.run(1);");
  await runTill((seen) => !seen.locked, 40, 1);
  await toHour(FALLS - HEADS_HOME - 1);
  const tree = await closest();
  check(tree !== undefined, `sun left on: a tree stands at the first night, ${tree.away.toFixed(1)} cells off${name}`);
  await night(at, "sun");
  const settled = await now();
  check(Math.hypot(settled.tree!.x - tree.x, settled.tree!.y - tree.y) < 1e-3, `it is the closest${name}`);
  await page.waitForTimeout(700);
  await tap(900, 620);
  await game("g.run(3);");
  const walked = await now();
  check(Math.hypot(walked.spirit.x - settled.spirit.x, walked.spirit.y - settled.spirit.y) > 1, `a tap walks her again${name}`);
  await toHour(DAY_SECONDS / 2, "if (g.meadow.ticks % 300 === 0) g.meadow.switchTo(g.meadow.weather === 'rain' ? 'clear' : 'rain');");
  await game("g.meadow.switchTo('clear'); g.spirit.stand(g.home.tree.x + 3, g.home.tree.y - 0.5); g.follow.jump(g.spirit.x, g.spirit.y); g.run(8);");
  await shoot("door-by-day", true);
  // Far off at the second dusk, right beside another tree.
  await game("g.spirit.stand(g.home.tree.x + 26, g.home.tree.y - 14); g.follow.jump(g.spirit.x, g.spirit.y); g.run(0.3);");
  await toHour(FALLS - HEADS_HOME);
  check((await closest()).away < 20, `another tree is nearer on the second night${name}`);
  await runTill((seen) => seen.locked, 2, 0.1);
  await runTill((seen) => seen.dim > 0.4, 4, 0.1);
  await shoot("far-01-dims", true);
  await runTill((seen) => seen.dim === 0, 3, 0.1);
  await game("g.run(0.3);");
  await shoot("far-02-almost-home");
  const asleep = await runTill((seen) => seen.moment === "sleeps", 12);
  check(asleep.phase === "dusk" && asleep.tree!.x === settled.tree!.x && asleep.tree!.y === settled.tree!.y, `she sleeps in the same tree${name}`);
  // The page hidden and shown again while she sleeps: it is held, and goes on.
  await game("Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange'));");
  await page.waitForTimeout(400);
  await game("delete document.visibilityState; document.dispatchEvent(new Event('visibilitychange'));");
  const over = await runTill((seen) => !seen.locked, 40, 0.5);
  check(!over.locked, `after the page was hidden her walking comes back too${name}`);
  await page.close();
}

async function rain(name: string): Promise<void> {
  const at = await open(name, "seed=11&opening");
  const { game, runTill, toHour, closest, page, now } = at;
  await game("g.run(1);");
  await runTill((seen) => !seen.locked, 40, 1);
  await game("g.meadow.switchTo('rain');");
  await toHour(FALLS - HEADS_HOME - 1);
  const tree = await closest();
  check(tree !== undefined, `rain left on: a tree stands at the first night, ${tree.away.toFixed(1)} cells off${name}`);
  await night(at, "rain");
  const { tree: home } = await now();
  check(Math.hypot(home!.x - tree.x, home!.y - tree.y) < 1e-3, `it is the closest${name}`);
  await page.close();
}

async function grove(name: string): Promise<void> {
  const [hidden, living] = await Promise.all([open(name, "seed=7&home"), open(name, "seed=7&home")]);
  await Promise.all([
    (async () => {
      // Up the screen from a pine with another just down the screen from it.
      await hidden.toHour(FALLS - HEADS_HOME - 0.5);
      const found = await hidden.game<boolean>(`g.run(0.1); const pines = g.trees();
        const t = pines.find((a) => pines.some((b) => { const d = (b.x - a.x + b.y - a.y) * 0.707, u = (b.x - a.x - b.y + a.y) * 0.707; return d > 0.6 && d < 1.8 && Math.abs(u) < 0.5; }));
        if (t === undefined) return false; g.spirit.stand(t.x - 0.5, t.y - 0.5); g.follow.jump(t.x, t.y); return true;`);
      check(found, `a pine with another before it${name}`);
      await hidden.shoot("grove-0-before", true);
      await hidden.runTill((seen) => seen.moment === "sleeps", 14);
      await hidden.game("g.run(1.5);");
      await hidden.shoot("grove-1-home", true);
      await hidden.page.close();
    })(),
    (async () => {
      await living.game("const h = g.meadow.size / 2; g.meadow.green(h, h); g.meadow.plant(h + 1.5, h - 1.5, 2);");
      await living.toHour(FALLS - HEADS_HOME - 0.5);
      await living.runTill((seen) => seen.moment === "sleeps", 14);
      await living.game("g.run(1.5);");
      await living.shoot("living-tree", true);
      await living.page.close();
    })(),
  ]);
}

const plays = { sun, rain, grove };
await Promise.all(
  ["", "-tablet"]
    .filter((name) => only === undefined || (only === "tablet") === (name !== ""))
    .flatMap((name) => Object.entries(plays).filter(([which]) => play === undefined || play === which).map(([, run]) => run(name))),
);
await browser.close();
await server.close();
rmSync(dist, { recursive: true, force: true });
if (failures.length > 0) {
  console.log(`\n${failures.length} check(s) failed`);
  process.exit(1);
}
console.log("\nevery check passed");
