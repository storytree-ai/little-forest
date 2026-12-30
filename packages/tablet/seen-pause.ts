// When she stops she simply stands, and dances only after a pause; green shows at her feet as she walks, and fades (ADR-0055).
// Builds the game and opens it at 1280x800 on a desktop (the mouse) and at her tablet's size (1.5 device pixel ratio, touch), both
// at once, on a fixed seed all gone to desert, its clock run on by the check. It taps her about with a child's gaps, then leaves
// her: she stands, and after the pause dances, and the ground greens.
//
//   node packages/tablet/seen-pause.ts [out dir] [chrome path]
//
// Writes pause-walking.png (tapped about), pause-fading.png (one walk, the green going behind her) and pause-dances.png (left
// alone), strips of close pictures, and pause-screen.jpg, a whole screen as she walks (each with -tablet for the tablet's);
// exits non-zero if a check fails. A minute or two.
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { build, preview } from "vite";

import { SETTLE_SECONDS } from "@little-forest/hands/play";
import { openChrome } from "@little-forest/look-and-sound/capture-chrome";
import { FOOT_GREEN_SECONDS } from "@little-forest/look-and-sound/foot-green";
import { GREEN_GROUND } from "@little-forest/meadow/meadow";

const [WIDTH, HEIGHT] = [1280, 800];
const [WIDE, HIGH] = [440, 300];
// Frames a second of the game's own time: enough to see by, and half the drawing.
const FPS = 15;
const out = process.argv[2] ?? ".";
const chrome = process.argv[3] ?? "/usr/bin/google-chrome";
mkdirSync(out, { recursive: true });

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-pause-"));
await build({ root, logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const url = server.resolvedUrls?.local[0];
if (url === undefined) throw new Error("the preview server has no address");
const browser = await openChrome(chrome);
const failures: string[] = [];

interface Frame {
  picture: Buffer;
  said: string;
}
interface Now {
  x: number;
  y: number;
  travelling: boolean;
  dance?: string;
  greening?: number;
  green: number;
  greened: number;
  plants: number;
}

async function seen(name: string, tablet: boolean): Promise<void> {
  const check = (ok: boolean, said: string): void => {
    console.log(`${ok ? "ok  " : "FAIL"} ${name.slice(1) || "desktop"}: ${said}`);
    if (!ok) failures.push(said + name);
  };
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: tablet ? 1.5 : 1, hasTouch: tablet, isMobile: tablet });
  await page.goto(`${url}?seed=7&ticks=0&foxes=0`);
  await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
  const game = <T>(body: string): Promise<T> => page.evaluate((text) => new Function("g", text)((window as unknown as { littleForest: unknown }).littleForest), body) as Promise<T>;
  // A touch just after a page opens is not taken.
  await page.waitForTimeout(800);
  // Desert wherever she goes, so any green is hers.
  await game("const m = g.meadow; m.ground.fill(0); m.desert.fill(1); m.grass.fill(0.05); g.freeze(true); g.run(0.1);");
  const now = (): Promise<Now> =>
    game<Now>(`const { spirit: s, meadow: m, play } = g;
      // How many cells within four of her are green: the river greens its banks by itself, and plants come up there. And how many plants stand within two.
      const near = () => { let n = 0; for (let y = -4; y <= 4; y += 1) for (let x = -4; x <= 4; x += 1) if (m.ground[(Math.floor(s.y) + y) * m.size + Math.floor(s.x) + x] >= ${GREEN_GROUND}) n += 1; return n; };
      return { x: s.x, y: s.y, travelling: s.travelling, dance: s.dance, greening: play.greening, green: near(), greened: m.greened, plants: Array.from(m.flowerX.slice(0, m.flowerCount)).filter((x, k) => Math.hypot(x - s.x, m.flowerY[k] - s.y) < 2).length };`);
  let danced = false;
  const run = async (seconds: number): Promise<void> => {
    danced = (await game<boolean>(`let danced = false; for (let k = 0; k < ${Math.round(seconds * FPS)}; k += 1) { g.run(1 / ${FPS}, ${FPS}); danced ||= g.spirit.dance !== undefined; } return danced;`)) || danced;
  };
  // A real tap, this far from the middle of the screen; the clock is held, so it is given real time only to be taken.
  const tap = async (dx: number, dy: number): Promise<void> => {
    if (tablet) await page.touchscreen.tap(WIDTH / 2 + dx, HEIGHT / 2 + dy);
    else await page.mouse.click(WIDTH / 2 + dx, HEIGHT / 2 + dy);
    // The next is not taken for a repeat of this one.
    await page.waitForTimeout(700);
  };
  const close = async (said: string): Promise<Frame> => ({
    picture: await page.screenshot({ clip: { x: (WIDTH - WIDE) / 2, y: (HEIGHT - HIGH) / 2 - 20, width: WIDE, height: HIGH } }),
    said,
  });

  // 1. Tapped about, the gaps between a child's taps: she walks and stands, and never dances.
  const start = await now();
  const walking: Frame[] = [];
  for (const [k, [dx, dy, gap]] of ([[260, -60, 0.4], [-300, 90, 1.5], [200, 130, 0.8], [-240, -110, 2.5], [280, 40, SETTLE_SECONDS - 0.3]] as const).entries()) {
    await tap(dx, dy);
    await run(1);
    walking.push(await close(`tap ${k + 1}, walking`));
    if (k === 1) await page.screenshot({ path: path.join(out, `pause-screen${name}.jpg`), type: "jpeg", quality: 85 });
    for (let waited = 0; waited < 5 && (await now()).travelling; waited += 0.1) await run(0.1);
    await run(gap);
    walking.push(await close(`stands ${gap.toFixed(1)} s`));
  }
  const tapped = await now();
  check(Math.hypot(tapped.x - start.x, tapped.y - start.y) > 0.5 && !danced, "tapped about, she walks and stands, and never dances");
  check(tapped.green === 0 && tapped.greened === 0 && tapped.plants === 0, `and the ground is as it was: nothing grown, planted or counted toward rabbits`);

  // 2. One long walk: green at her feet, going behind her, and gone soon after she stops.
  const fading: Frame[] = [];
  await tap(-330, 60);
  for (const at of [0.3, 0.8, 1.3]) {
    await run(at === 0.3 ? 0.3 : 0.5);
    fading.push(await close(`${at.toFixed(1)} s, walking`));
  }
  while ((await now()).travelling) await run(1 / FPS);
  fading.push(await close("she stops"));
  let stood = 0;
  for (const after of [FOOT_GREEN_SECONDS / 2, FOOT_GREEN_SECONDS + 0.1]) {
    await run(after - stood);
    stood = after;
    fading.push(await close(`${after.toFixed(1)} s on`));
  }
  check((await now()).green === 0 && !danced, "her walking green is gone, and has left nothing");

  // 3. Left alone: she stands out the pause, then dances, and the ground greens.
  const dances: Frame[] = [];
  for (const at of [2.2, 3, SETTLE_SECONDS - 0.3]) {
    await run(at - stood);
    stood = at;
    dances.push(await close(`stands, ${at.toFixed(1)} s`));
  }
  const waited = await now();
  check(!danced && waited.green === 0, `she stands idle out the pause of ${SETTLE_SECONDS} s`);
  for (const at of [0.4, 1.4, 2.4, 3.6, 8]) {
    await run(SETTLE_SECONDS + at - stood);
    stood = SETTLE_SECONDS + at;
    dances.push(await close(`${at < 5 ? "dances, " : ""}${stood.toFixed(1)} s`));
    if (at === 0.4) check((await now()).dance === "green", "then she dances");
  }
  const after = await now();
  check(after.green > 8 && after.greened > 0, `and the ground greens (${after.green} cells)`);

  for (const [what, frames] of [["walking", walking], ["fading", fading], ["dances", dances]] as const) await strip(`pause-${what}${name}.png`, frames);
  await page.close();
}

// Pictures in rows of five, each with a word under it for Mick.
async function strip(file: string, frames: Frame[]): Promise<void> {
  const across = Math.min(5, frames.length);
  const sheet = await browser.newPage({ viewport: { width: 340 * across, height: 260 * Math.ceil(frames.length / across) } });
  const cells = frames.map(({ picture, said }) => `<figure><img src="data:image/png;base64,${picture.toString("base64")}"><figcaption>${said}</figcaption></figure>`).join("");
  await sheet.setContent(`<style>body{margin:0;display:flex;flex-wrap:wrap;background:#222;font:16px sans-serif;color:#eee}figure{margin:5px;width:330px;height:250px;text-align:center}img{width:330px;height:225px}</style>${cells}`);
  await sheet.screenshot({ path: path.join(out, file) });
  await sheet.close();
}

await Promise.all([seen("", false), seen("-tablet", true)]);
await browser.close();
await server.close();
rmSync(dist, { recursive: true, force: true });
if (failures.length > 0) {
  console.log(`\n${failures.length} check(s) failed: ${failures.join("; ")}`);
  process.exit(1);
}
console.log("\nevery check passed");
