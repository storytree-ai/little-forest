// Where she stands still the ground greens, as seen (ADR-0046 D4): builds the game and opens it at 1280x800 on a fixed seed
// with the meadow held still, on the desktop (1x, the mouse) and at her tablet's size (1.5 device pixel ratio, touch), both
// at once. It shoots the screen at the start, with the weather's switch its only control; walks her past without stopping,
// which greens nothing; then has her stop, holds the clock at each frame of her greening dance for close pictures, and
// shoots the green as it spreads outward from her, up to its limit. She taps a flower, and greens where she stands by it.
// Then the sun is kept on and the land goes to desert: her green stands while she does, and once she leaves it is shot every
// few seconds as it yellows, thins and is gone; and on more desert the rain is kept on before she leaves, and her green lasts
// and grows lush. (It took over from seen-actions.ts, whose action panel is gone.)
//
//   node packages/tablet/seen-standing.ts [out dir] [chrome path]
//
// Writes standing-*.jpg, whole screens, and standing-*.png, strips of close ones (with -tablet for the tablet's), and exits
// non-zero if a check fails. About a minute and a half.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { Vector3 } from "three";
import { build, preview } from "vite";

import { DANCE_SECONDS } from "@little-forest/hands/spirit";
import { createTray } from "@little-forest/hands/tray";
import { openChrome } from "@little-forest/look-and-sound/capture-chrome";
import { buildMeadowStage } from "@little-forest/look-and-sound/meadow-stage";
import { TICK_HZ } from "@little-forest/meadow/clock";
import { DESERT_SECONDS, FADE_SECONDS, FLOWER, GREEN_GROUND, LUSH_GROUND, PATCH_MOST, PATCH_SECONDS } from "@little-forest/meadow/meadow";
import { slopeAt } from "@little-forest/meadow/river";

import { stood } from "./standing.ts";
import { keep } from "./weather-switch.ts";

const [WIDTH, HEIGHT] = [1280, 800];
const out = process.argv[2] ?? ".";
const chrome = process.argv[3] ?? "/usr/bin/google-chrome";
mkdirSync(out, { recursive: true });

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-standing-"));
await build({ root, logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const url = server.resolvedUrls?.local[0];
if (url === undefined) throw new Error("the preview server has no address");
const browser = await openChrome(chrome);

const failures: string[] = [];
interface Point {
  x: number;
  y: number;
}
interface Frame {
  picture: Buffer;
  said: string;
}
const buttons = createTray().layout(WIDTH, HEIGHT);

async function seen(name: string, tablet: boolean): Promise<void> {
  const check = (ok: boolean, said: string): void => {
    console.log(`${ok ? "ok  " : "FAIL"} ${said}${name}`);
    if (!ok) failures.push(said + name);
  };
  const stage = buildMeadowStage();
  stage.resize(WIDTH, HEIGHT);
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: tablet ? 1.5 : 1, hasTouch: tablet, isMobile: tablet });
  await page.goto(`${url}?seed=7&ticks=60`);
  await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
  await page.waitForTimeout(500);
  const game = <T>(read: string): Promise<T> => page.evaluate(`(() => { const g = window.littleForest; return ${read}; })()`) as Promise<T>;
  const size = await game<number>("g.meadow.size");
  const middle = size / 2;
  const press = async (at: Point): Promise<void> => {
    if (tablet) await page.touchscreen.tap(at.x, at.y);
    else await page.mouse.click(at.x, at.y);
  };
  const onScreen = async (at: Point, lift = 0): Promise<Point> => {
    const [height, x, y] = await game<[number, number, number]>(`[g.meadow.heightAt(${at.x}, ${at.y}), g.follow.x, g.follow.y]`);
    stage.look(x - middle, y - middle, 1, slopeAt(2 * middle, y));
    const p = new Vector3(at.x - middle, height + lift, at.y - middle).project(stage.camera);
    return { x: ((p.x + 1) / 2) * WIDTH, y: ((1 - p.y) / 2) * HEIGHT };
  };
  const tapAt = async (at: Point, lift = 0): Promise<void> => press(await onScreen(at, lift));
  // Her switch tapped round till it keeps this weather on.
  const weather = async (wanted: "rain" | "clear"): Promise<void> => {
    await keep(page, wanted, () => press({ x: buttons[0]!.x + buttons[0]!.width / 2, y: buttons[0]!.y + buttons[0]!.height / 2 }));
    await page.waitForTimeout(300);
  };
  // Her last tap answered and the camera come to rest on her, wherever she is. A tap is given time to reach her, and she sets
  // off only once she has noticed it (ADR-0051 D2).
  const rested = async (): Promise<void> => {
    await page.waitForTimeout(200);
    await page.waitForFunction("!window.littleForest.play.called && !window.littleForest.spirit.travelling && Math.hypot(window.littleForest.follow.x - window.littleForest.spirit.x, window.littleForest.follow.y - window.littleForest.spirit.y) < 0.02", null, { timeout: 30_000 });
  };
  const advance = async (seconds: number): Promise<void> => {
    await game(`g.advance(${Math.round(seconds * TICK_HZ)})`);
    await page.waitForTimeout(250);
  };
  // How many cells round a point are green.
  const green = (at: Point, reach = 8): Promise<number> =>
    game<number>(`(() => { const m = g.meadow; let n = 0; for (let y = -${reach}; y <= ${reach}; y += 1) for (let x = -${reach}; x <= ${reach}; x += 1) if (m.ground[(Math.floor(${at.y}) + y) * m.size + Math.floor(${at.x}) + x] >= ${GREEN_GROUND}) n += 1; return n; })()`);
  const whole = (what: string): Promise<Buffer> => page.screenshot({ path: path.join(out, `standing-${what}${name}.jpg`), type: "jpeg", quality: 85 });
  const close = async (at: Point, said: string, width = 440, height = 330): Promise<Frame> => {
    const p = await onScreen(at);
    const clip = { x: Math.round(Math.min(WIDTH - width, Math.max(0, p.x - width / 2))), y: Math.round(Math.min(HEIGHT - height, Math.max(0, p.y - height * 0.6))), width, height };
    return { picture: await page.screenshot({ clip }), said };
  };
  const free = (dx: number, dy: number): Promise<Point> => game<Point>(`g.meadow.room(${middle + dx}, ${middle + dy}, 0.8)`);

  // 1. Her only control is the weather's switch, which opens on the weather's own.
  const controls = await page.evaluate(() => Array.from(document.querySelectorAll<HTMLElement>("button, input, a, [data-weather], [data-action]"), (el) => el.dataset.weather ?? el.dataset.action ?? el.tagName));
  check(controls.join(" ") === "auto", `the only control on the page is the weather's switch (${controls.join(", ")})`);
  await whole("1-start");

  // 2. Walking through greens nothing: tap after tap, each before the last walk is done.
  // To the barest ground near by.
  let spot = await free(9, 1);
  for (let k = 0; k < 24 && (await green(spot, 5)) > 0; k += 1) spot = await free((7 + Math.floor(k / 8) * 4) * Math.cos(k * 0.785), (6 + Math.floor(k / 8) * 4) * Math.sin(k * 0.785));
  await game("(g.before = g.meadow.ground.slice(), 0)");
  for (const [dx, dy] of [[9, -5], [-9, -4], [9, 5]] as const) {
    await tapAt({ x: middle + dx, y: middle + dy });
    await page.waitForTimeout(200);
  }
  check((await game<number>("g.meadow.greened")) === 0 && (await game<boolean>(`g.before.every((v, c) => Math.hypot((c % g.meadow.size) - ${middle}, Math.floor(c / g.meadow.size) - ${middle}) > 14 || g.meadow.ground[c] <= v + 1e-5)`)), "walking through greens nothing");

  // 3. She stops, and dances, and the ground greens outward from her.
  await tapAt(spot);
  await page.waitForFunction(() => {
    const g = (window as unknown as { littleForest: { spirit: { dance?: string }; freeze(held: boolean): void } }).littleForest;
    if (g.spirit.dance !== "green") return false;
    g.freeze(true);
    return true;
  }, null, { timeout: 20_000, polling: "raf" });
  // Held by hand from here, so each picture is at its moment: the walk's camera let come to rest first.
  await game("(() => { for (let k = 0; k < 90; k += 1) g.follow.step(0.05, g.spirit.x, g.spirit.y); })()");
  await page.waitForTimeout(250);
  const at = await game<Point>("({ x: g.spirit.x, y: g.spirit.y })");
  const hold = async (seconds: number): Promise<void> => {
    await game(`(() => { for (let k = 0; k < ${Math.round(seconds * 20)}; k += 1) { g.spirit.step(0.05); g.play.step(0.05); } })()`);
    await page.waitForTimeout(250);
  };
  const start = await green(at, 5);
  const spread: Frame[] = [await close(at, "she stops")];
  await hold(DANCE_SECONDS * 0.45);
  spread.push(await close(at, "dancing"));
  await whole("2-dancing");
  const wide: number[] = [await green(at, 5)];
  let stoodFor = await game<number>("g.play.greening");
  for (const until of [3, 8, PATCH_SECONDS, 40]) {
    await hold(until - stoodFor);
    stoodFor = until;
    wide.push(await green(at, 5));
    spread.push(await close(at, `${until} s`));
  }
  await whole("3-widest");
  check(wide[0]! > start && wide[1]! > wide[0]! && wide[2]! > wide[1]! && wide[3]! > wide[2]!, `the longer she stays the wider it is (${start}, then ${wide.join(", ")} green cells)`);
  check(wide[4] === wide[3], `up to its limit, ${PATCH_MOST} cells from her`);
  check((await game<number>("g.meadow.flowerCount")) === 0, "and it plants nothing");
  await game("g.freeze(false)");

  // 4. A tap on a flower walks her there, and she greens where she stands; the flower stays.
  const flower = await game<Point>(`(() => { const m = g.meadow; const k = m.plant(${at.x - 7}, ${at.y + 1}, ${FLOWER}); m.flowerGrowth[k] = 1; g.advance(1); return { x: m.flowerX[k], y: m.flowerY[k] }; })()`);
  await page.waitForTimeout(300);
  await tapAt(flower, 0.25);
  await stood(page, 4);
  await rested();
  const by = await game<number>(`Math.hypot(g.spirit.x - ${flower.x}, g.spirit.y - ${flower.y})`);
  check(by < 1 && (await green(flower)) > 8 && (await game<number>("g.meadow.flowerCount")) === 1, `a tap on a flower walks her to it (${by.toFixed(2)} cells), the ground greens there, and the flower stands`);
  await whole("4-by-a-flower");

  // 5. Desert, by a long drought, the sun kept on so no rain comes by itself: green while she stands there, then fading
  // behind her.
  await weather("clear");
  await advance(1.6 * DESERT_SECONDS);
  // To where it is all desert round her: the green she stands on by the flower has stood with her.
  const sand = await game<Point>(`(() => { const m = g.meadow; let [best, most] = [g.spirit, -1]; for (let k = 0; k < 16; k += 1) { const x = g.spirit.x + 8 * Math.cos(k * 0.393), y = g.spirit.y + 5.5 * Math.sin(k * 0.393); let n = 0; for (let dy = -4; dy <= 7; dy += 1) for (let dx = -4; dx <= 10; dx += 1) n += m.desert[(Math.floor(y) + dy) * m.size + Math.floor(x) + dx] === 1 ? 1 : 0; if (n > most) [best, most] = [m.room(x, y, 0.8) ?? best, n]; } return { x: best.x, y: best.y }; })()`);
  check((await game<number>(`g.meadow.desert[Math.floor(${sand.y}) * g.meadow.size + Math.floor(${sand.x})]`)) === 1, "left long without rain, it is desert");
  await tapAt(sand);
  await stood(page, 12);
  await rested();
  await advance(60);
  const stands = await green(sand);
  check(stands > 25, `on desert her green stands as long as she does (${stands} cells, a minute on)`);
  await whole("5-on-desert");
  const fading: Frame[] = [await close(sand, "she stands")];
  const away = { x: sand.x + 6, y: sand.y + 3 };
  await tapAt(away);
  await rested();
  const left: number[] = [];
  let gone = 0;
  for (const after of [2, 8, 13, 18, 22, FADE_SECONDS + 5]) {
    await advance(after - gone);
    gone = after;
    left.push(await game<number>(`g.meadow.ground[Math.floor(${sand.y}) * g.meadow.size + Math.floor(${sand.x})]`));
    fading.push(await close(sand, `${after} s after`));
  }
  check(left[0]! > 0.8 && left.every((v, k) => k === 0 || v <= left[k - 1]!) && left[4]! > 0 && left[5] === 0, `once she leaves it thins, never at once, and is gone by ${FADE_SECONDS + 5} s (${left.map((v) => v.toFixed(2)).join(", ")})`);
  await stood(page, 4);
  check((await green(away)) > 5, "while it greens where she stands now");

  // 6. Rained on, it lasts, and grows on to lush.
  await weather("rain");
  await advance(60);
  await weather("clear");
  const kept: Frame[] = [await close(away, "a minute's rain")];
  await tapAt({ x: away.x - 6, y: away.y + 2 });
  await rested();
  await advance(FADE_SECONDS + 30);
  kept.push(await close(away, `${FADE_SECONDS + 30} s after she left`));
  check((await green(away)) > 8, "rained on, it stays green though she has left and the sun is back");
  await weather("rain");
  await advance(120);
  await weather("clear");
  await advance(30);
  kept.push(await close(away, "two minutes more rain"));
  await whole("6-rained-on");
  // The most of a few cells, for the rabbits may have grazed one.
  const [lush, flowers] = await game<[number, number]>(`[Math.max(...[-2, -1, 0, 1, 2].map((d) => g.meadow.ground[Math.floor(${away.y}) * g.meadow.size + Math.floor(${away.x}) + d])), g.meadow.flowerCount]`);
  check(lush >= LUSH_GROUND && flowers > 0, `and rain takes it on to lush, and to plants (${flowers})`);
  for (const [what, frames] of [["spread", spread], ["fading", fading], ["kept", kept]] as const) writeFileSync(path.join(out, `standing-${what}${name}.png`), await strip(frames));
  await page.close();
}

// Pictures in a row, each with a word under it for Mick.
async function strip(items: Frame[]): Promise<Buffer> {
  const sheet = await browser.newPage({ viewport: { width: 330 * items.length, height: 280 }, deviceScaleFactor: 1 });
  const cells = items.map(({ picture, said }) => `<figure><img src="data:image/png;base64,${picture.toString("base64")}"><figcaption>${said}</figcaption></figure>`).join("");
  await sheet.setContent(`<style>body{margin:0;display:flex;background:#222;font:16px sans-serif;color:#eee}figure{margin:5px;width:320px;text-align:center}img{width:320px;height:240px}</style>${cells}`);
  const picture = await sheet.screenshot();
  await sheet.close();
  return picture;
}

await Promise.all([seen("", false), seen("-tablet", true)]);
await browser.close();
server.httpServer.close();
rmSync(dist, { recursive: true, force: true });
if (failures.length > 0) {
  console.log(`\n${failures.length} check(s) failed`);
  process.exit(1);
}
console.log("\nevery check passed");
