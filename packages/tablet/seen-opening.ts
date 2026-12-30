// How a forest opens, as seen (ADR-0051 D6): builds the game and opens it as she gets it, all desert with her opening to play, at
// 1280x800 on the desktop and at her tablet's 1.5 pixel ratio. It runs the opening through on a held clock, tapping all the while, and
// takes a picture at each part of it: the desert and its riverbed, her walking in over the edge, her feet planted, her dance as she
// skips round (a strip of it close up too), the green spread, the river filling without rain, and her forest as it is hers. It checks the game's state: that all is desert first and
// no rain ever falls; that she is off the screen till she walks in over its edge; that nothing she taps does anything till it is over, and a tap then walks her; that it plays once,
// and again for the next forest; and that no text shows.
//
//   node packages/tablet/seen-opening.ts [out dir] [chrome path] [--profiles desktop|tablet] [--seeds 7,2]
//
// Writes opening-<seed>-*.jpg (with -tablet for the tablet's), and exits non-zero if a check fails.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import type { Page } from "playwright";
import { build, preview } from "vite";

import { openChrome } from "@little-forest/look-and-sound/capture-chrome";

const [WIDTH, HEIGHT] = [1280, 800];
const { positionals, values } = parseArgs({ allowPositionals: true, options: { profiles: { type: "string" }, seeds: { type: "string", default: "7,2" } } });
const out = positionals[0] ?? ".";
const chrome = positionals[1] ?? "/usr/bin/google-chrome";
mkdirSync(out, { recursive: true });

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-opening-"));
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

interface State {
  locked: boolean;
  x: number;
  y: number;
  weather: string;
  river: number;
  green: number;
  sand: number;
}

async function profile(seed: number, tablet: boolean): Promise<void> {
  const tail = tablet ? "-tablet" : "";
  const said = `seed ${seed}${tail}`;
  const context = await browser.newContext({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: tablet ? 1.5 : 1, hasTouch: tablet });
  const page: Page = await context.newPage();
  page.on("pageerror", (error) => check(false, `${said}: ${error.message}`));
  await page.goto(`${url}?seed=${seed}&ticks=0&opening&fps=0`);
  await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
  const game = <T>(read: string): Promise<T> => page.evaluate(`(() => { const g = window.littleForest; return ${read}; })()`) as Promise<T>;
  let clock = 0;
  const run = async (to: number): Promise<void> => {
    await game(`(g.run(${to - clock}, 20), 0)`);
    clock = to;
  };
  const shot = async (name: string): Promise<void> => {
    writeFileSync(path.join(out, `opening-${seed}-${name}${tail}.jpg`), await page.screenshot({ type: "jpeg", quality: 88, timeout: 120_000 }));
  };
  const state = (): Promise<State> =>
    game<State>("(() => { const m = g.meadow; const { minX, minY, maxX, maxY } = m.live; let green = 0, sand = 0, all = 0; for (let y = minY; y < maxY; y += 1) for (let x = minX; x < maxX; x += 1) { if (m.river.within(x + 0.5, y + 0.5)) continue; const c = y * m.size + x; all += 1; sand += m.desert[c]; if (m.ground[c] >= 0.8) green += 1; } return { locked: g.events.locked, x: g.spirit.x, y: g.spirit.y, weather: m.weather, river: m.riverLevel, green, sand: sand / all }; })()");

  await run(0.5);
  const first = await state();
  check(first.locked && first.green === 0 && first.sand > 0.99 && first.river === 0, `${said}: all desert, the river nearly dry`);
  await shot("1-desert");
  // Where she is across the screen, in pixels, till she stops: off it, then in over its edge.
  const seenAt = (): Promise<{ x: number; y: number }> => game("g.onScreen(g.spirit.x, g.spirit.y)");
  let [was, entered, walking] = [NaN, NaN, true];
  while (walking && clock < 14) {
    const { x } = await seenAt();
    if (Number.isNaN(entered) && x > 0 && x < WIDTH) {
      entered = clock;
      check((was <= 0 && was > -60) || (was >= WIDTH && was < WIDTH + 60), `${said}: just off the screen before (at ${was.toFixed(0)} px)`);
      check(Math.min(x, WIDTH - x) < 60, `${said}: she walks in over its edge (at ${x.toFixed(0)} px, ${clock.toFixed(1)} s)`);
    }
    was = x;
    if (!Number.isNaN(entered) && clock - entered > 0.99 && clock - entered < 1.09) await shot("2-walks-in");
    await run(clock + 0.1);
    walking = Number.isNaN(entered) || (await game<boolean>("g.spirit.travelling"));
  }
  await run(clock + 0.6);
  await shot("3-stands");
  // Her dance, held at ten moments of it.
  while ((await game<string>("String(g.moment())")) !== "wakes" && clock < 16) await run(clock + 0.1);
  const strip: string[] = [];
  const from = clock;
  for (let k = 0; k < 10; k += 1) {
    await run(from + 0.35 + k * 0.8);
    const at = await seenAt();
    strip.push((await page.screenshot({ clip: { x: at.x - 60, y: at.y - 105, width: 120, height: 150 } })).toString("base64"));
    if (k === 2) await shot("4-skips");
    if (k === 5) await shot("5-green-follows");
    if (k === 9) await shot("6-arms-up");
  }
  const sheet = await context.newPage();
  await sheet.setContent(`<body style="margin:0;height:150px;display:grid;grid-template-columns:repeat(10,120px);width:1200px">${strip.map((data) => `<img width=120 src="data:image/png;base64,${data}">`).join("")}</body>`);
  writeFileSync(path.join(out, `opening-${seed}-dance${tail}.jpg`), await sheet.locator("body").screenshot({ type: "jpeg", quality: 90 }));
  await sheet.close();
  const danced = await state();
  check(danced.green >= 30 && danced.weather === "clear" && danced.river === 0, `${said}: green spreads from her feet in a clear sky (${danced.green} cells)`);
  // Taps all over, the switch among them, while it goes on.
  for (const [x, y] of [[50, 50], [900, 300], [400, 500]] as const) await page.mouse.click(x, y);
  await run(from + 10.2);
  await shot("7-river-rises");
  check((await state()).weather === "clear", `${said}: still no rain`);
  await run(from + 13);
  await shot("8-river-fills");
  check((await state()).weather === "clear", `${said}: the river fills without rain`);
  let over = clock;
  while ((await state()).locked && over < 40) await run((over += 0.3));
  const hers = await state();
  check(!hers.locked && over < 26, `${said}: it is over in ${over.toFixed(1)} s`);
  check(hers.weather === "clear" && hers.river > 0.7 && hers.sand > 0.5 && hers.green >= danced.green, `${said}: under a clear sky, by a full river, green in the desert (${hers.green} cells, ${(hers.sand * 100).toFixed(0)}% of the sand left)`);
  check(hers.x === 120 && hers.y === 120, `${said}: and none of her taps moved her`);
  await run(over + 1.5);
  await shot("9-hers");
  check(((await page.evaluate(() => document.body.innerText)) as string).trim() === "", `${said}: no text`);
  await page.waitForTimeout(700);
  await page.mouse.click(WIDTH * 0.62, HEIGHT * 0.6);
  await page.waitForTimeout(100);
  await run(over + 5);
  const walked = await state();
  check(Math.hypot(walked.x - 120, walked.y - 120) > 1, `${said}: a tap then walks her`);
  check(!walked.locked, `${said}: and it does not play again`);
  await game("(g.restart(), g.run(0.1), 0)");
  const next = await state();
  check(next.locked && next.sand > 0.99, `${said}: but does for the next forest`);
  await context.close();
}

const seeds = values.seeds.split(",").map(Number);
await Promise.all(seeds.flatMap((seed) => (["desktop", "tablet"] as const).filter((name) => values.profiles === undefined || values.profiles === name).map((name) => profile(seed, name === "tablet"))));
await browser.close();
await server.close();
rmSync(dist, { recursive: true, force: true });
if (failures.length > 0) {
  console.log(`\n${failures.length} check(s) failed`);
  process.exit(1);
}
console.log("\nevery check passed");
