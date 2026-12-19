// The water she digs, as seen (ADR-0038 D5): builds the game and opens it on a fixed seed with the meadow held still,
// on a desktop (1280x800, a mouse) and at her tablet's size (1280x800 CSS at a 1.5 device pixel ratio, touch), and
// plays it through Chrome's input. It shoots the right-hand panel with dig among its actions and no pond-and-river
// control left; chooses dig and taps open ground near the middle of the screen, and the spirit digs a very small hole
// there, dry; taps rain in the top-left corner and moves the meadow on a spell (window.littleForest.advance), and the
// hole holds water; then taps on out from the stream's end, one cell at a time, and each hole fills from the stream at
// once, a thin channel off it. It checks the meadow (one cell lowered and dry, then wet; the channel's holes all wet
// and thin; the water no wider than the holes) and the pictures (the filled hole and the channel blue on screen).
//
//   node packages/tablet/seen-water.ts [out dir] [chrome path] [--profiles desktop,tablet]
//
// Writes <profile>-dig-*.png, and exits non-zero if a check fails.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { type CDPSession, chromium, type Page } from "playwright";
import { Vector3 } from "three";
import { build, preview } from "vite";

import { CONTROLS, createTray } from "@little-forest/hands/tray";
import { buildMeadowStage } from "@little-forest/look-and-sound/meadow-stage";
import { sceneryPieces } from "@little-forest/look-and-sound/scenery";
import { TICK_HZ } from "@little-forest/meadow/clock";
import { MEADOW_SIZE, SPELL_SECONDS } from "@little-forest/meadow/meadow";
import { HOLE_RADIUS, streamIn } from "@little-forest/meadow/water";

const WIDTH = 1280;
const HEIGHT = 800;
const SEED = 7;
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
}
const PROFILES: Profile[] = [
  { name: "desktop", scale: 1, touch: false },
  { name: "tablet", scale: 1.5, touch: true },
];
const wanted = flag("profiles", PROFILES.map((p) => p.name).join(",")).split(",");

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-seen-"));
await build({ root, logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const url = server.resolvedUrls?.local[0];
if (url === undefined) throw new Error("the preview server has no address");
const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ["--ignore-gpu-blocklist", "--use-gl=angle"] });

type Point = { x: number; y: number };
// Where each point of the meadow shows on the screen, through the game's own camera.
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
const inSight = (p: Point) => p.x > 160 && p.y > 160 && p.x < WIDTH - 160 && p.y < HEIGHT - 100;

// Where she digs: a lone hole on open ground near the middle of the screen, clear of the forest's still things and
// well off the stream; and a channel on out from the stream's end, toward the glade's middle, a cell a tap.
const still = sceneryPieces(MEADOW_SIZE);
const open = (x: number, y: number, room: number) => still.every((piece) => Math.hypot(piece.x - x, piece.y - y) > room);
const stream = streamIn(MEADOW_SIZE);
const [ex, ey] = [stream.points.at(-2)!, stream.points.at(-1)!];
const offStream = (x: number, y: number) => Math.hypot(x - ex, y - ey) > 8;
const byMiddle = (a: Point, b: Point) => Math.hypot(screen(a.x, a.y).x - WIDTH / 2, screen(a.x, a.y).y - HEIGHT / 2) - Math.hypot(screen(b.x, b.y).x - WIDTH / 2, screen(b.x, b.y).y - HEIGHT / 2);
const spots: Point[] = [];
for (let y = 4.5; y < MEADOW_SIZE - 4; y += 1) for (let x = 4.5; x < MEADOW_SIZE - 4; x += 1) if (open(x, y, 1.5) && offStream(x, y) && inSight(screen(x, y))) spots.push({ x, y });
const lone = spots.sort(byMiddle)[0]!;
const toward = { x: MEADOW_SIZE / 2 - ex, y: MEADOW_SIZE / 2 - ey };
const along = Math.hypot(toward.x, toward.y);
const channel: Point[] = [];
for (let k = 1; channel.length < 4 && k < 12; k += 1) {
  const at = { x: Math.floor(ex + (toward.x / along) * k) + 0.5, y: Math.floor(ey + (toward.y / along) * k) + 0.5 };
  if (channel.some((c) => c.x === at.x && c.y === at.y)) continue;
  if (!open(at.x, at.y, 1)) break;
  channel.push(at);
}
const cellOf = (p: Point) => Math.floor(p.y) * MEADOW_SIZE + Math.floor(p.x);
console.log(`the lone hole at (${lone.x}, ${lone.y}); the channel from the stream's end (${ex.toFixed(2)}, ${ey.toFixed(2)}) by ${JSON.stringify(channel)}`);

const failures: string[] = [];

async function session(profile: Profile): Promise<void> {
  const context = await browser.newContext({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: profile.scale, hasTouch: profile.touch, isMobile: profile.touch });
  const page: Page = await context.newPage();
  const cdp: CDPSession = await context.newCDPSession(page);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${url}?seed=${SEED}&ticks=60`);
  await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
  await page.waitForTimeout(1000);

  const check = (ok: boolean, said: string) => {
    console.log(`${ok ? "ok  " : "FAIL"} [${profile.name}] ${said}`);
    if (!ok) failures.push(`[${profile.name}] ${said}`);
  };
  const game = <T>(body: string, a: unknown = null): Promise<T> =>
    page.evaluate(([text, arg]) => new Function("g", "a", text)((window as unknown as { littleForest: unknown }).littleForest, arg), [body, a] as const) as Promise<T>;
  // Shoots the game as she sees it (or a clip of it, in CSS pixels), and returns its pixels for their colours to be read.
  const shot = async (name: string, clip?: { x: number; y: number; width: number; height: number }): Promise<{ data: number[]; width: number }> => {
    const png = await page.screenshot(clip === undefined ? {} : { clip });
    writeFileSync(path.join(out, `${profile.name}-dig-${name}.png`), png);
    return page.evaluate(async (data) => {
      const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const context = canvas.getContext("2d")!;
      context.drawImage(bitmap, 0, 0);
      return { data: Array.from(context.getImageData(0, 0, bitmap.width, bitmap.height).data), width: bitmap.width };
    }, png.toString("base64"));
  };
  // Blue's share of the pixels' colour in a disc of the screen, in CSS pixels.
  const blue = (pixels: { data: number[]; width: number }, at: Point, radius: number): number => {
    const s = profile.scale;
    let [sum, n] = [0, 0];
    for (let y = Math.round((at.y - radius) * s); y <= (at.y + radius) * s; y += 1) {
      for (let x = Math.round((at.x - radius) * s); x <= (at.x + radius) * s; x += 1) {
        if ((x / s - at.x) ** 2 + (y / s - at.y) ** 2 > radius * radius) continue;
        const k = (y * pixels.width + x) * 4;
        sum += pixels.data[k + 2]! / (pixels.data[k]! + pixels.data[k + 1]! + pixels.data[k + 2]! + 1);
        n += 1;
      }
    }
    return sum / n;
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
      const { spirit } = (window as unknown as { littleForest: { spirit: { travelling: boolean; planting: number } } }).littleForest;
      return !spirit.travelling && spirit.planting < 0;
    }, null, { timeout: 30_000 });
  }
  const advance = async (ticks: number): Promise<void> => {
    await game("g.advance(a)", ticks);
    await page.waitForTimeout(600);
  };
  const clipAt = (p: Point, width = 440, height = 280) => ({ x: Math.max(0, p.x - width / 2), y: Math.max(0, p.y - height / 2), width, height });

  // 1. The panel: dig among her actions, and no pond-and-river control left.
  check(CONTROLS.includes("dig") && !CONTROLS.includes("water" as never), `the panel's controls: ${CONTROLS.join(", ")}`);
  const fresh = await shot("01-panel");
  await shot("01-panel-close", { x: WIDTH - 200, y: 0, width: 200, height: HEIGHT });

  // 2. Dig chosen, a tap on open ground: the spirit digs a very small hole there, dry until it rains.
  await tap(middleOf("dig"), 400, false);
  const loneCell = cellOf(lone);
  const heightBefore = await game<number>("return g.meadow.height[a]", loneCell);
  await tap(screen(lone.x, lone.y), 800);
  await shot("02-digging", clipAt(screen(lone.x, lone.y)));
  await page.waitForTimeout(1500);
  check((await game<number>("return g.meadow.holes.length")) === 1, "dig and a tap dug one hole");
  const heightAfter = await game<number>("return g.meadow.height[a]", loneCell);
  check(heightAfter < heightBefore, `its cell's ground is lower (${heightBefore.toFixed(2)} → ${heightAfter.toFixed(2)})`);
  check((await game<number>("return g.meadow.open[a]", loneCell)) === 0, "and it is dry");
  const spiritOut = await game<boolean>("const h = g.meadow.holes[0]; return Math.hypot(g.spirit.x - h.points[0], g.spirit.y - h.points[1]) > h.radius");
  check(spiritOut, "the spirit stands clear of the hole she dug");
  await shot("03-hole-dry", clipAt(screen(lone.x, lone.y)));

  // 3. Rain over the forest: the hole fills, and holds water after.
  await tap(middleOf("rain"), 400, false);
  await advance(SPELL);
  check((await game<number>("return g.meadow.open[a]", loneCell)) === 1, "after a spell of rain the hole holds water");
  check((await game<number>("return g.meadow.holes.filter((h) => g.meadow.allWater.includes(h)).length")) === 1, "her hole is among the forest's water");
  await advance(SPELL);
  const filled = await shot("04-hole-filled", clipAt(screen(lone.x, lone.y)));
  const holeAt = screen(lone.x, lone.y);
  const fromClip = { x: holeAt.x - clipAt(holeAt).x, y: holeAt.y - clipAt(holeAt).y };
  const freshBlue = blue(fresh, holeAt, 5);
  const filledBlue = blue(filled, fromClip, 5);
  check(filledBlue > freshBlue + 0.04, `the filled hole shows blue (${freshBlue.toFixed(3)} → ${filledBlue.toFixed(3)} blue's share)`);
  await shot("05-after-rain");

  // 4. A channel dug on out from the stream's end, a cell a tap: each hole fills from the stream at once.
  const openBefore = await game<number>("return g.meadow.open.reduce((s, o) => s + o, 0)");
  for (const [k, at] of channel.entries()) {
    await tap(screen(at.x, at.y), 800);
    await page.waitForTimeout(1200);
    check((await game<number>("return g.meadow.open[a]", cellOf(at))) === 1, `channel hole ${k + 1} fills from the stream`);
  }
  const holes = await game<{ points: number[]; radius: number }[]>("return g.meadow.holes.map((h) => ({ points: [...h.points], radius: h.radius }))");
  check(holes.length === 1 + channel.length, `${channel.length} more holes dug (${holes.length} in all)`);
  check(holes.every((h) => h.radius <= HOLE_RADIUS), "every hole is thin");
  check(holes.slice(1).every((h) => h.points.length === 4), "each of the channel's holes runs from the water it was dug from");
  const openAfter = await game<number>("return g.meadow.open.reduce((s, o) => s + o, 0)");
  check(openAfter - openBefore <= channel.length + 4, `the water stays thin: ${openAfter - openBefore} more open cells for ${channel.length} holes`);
  const mouth = screen((ex + channel.at(-1)!.x) / 2, (ey + channel.at(-1)!.y) / 2);
  const dug = await shot("06-channel", clipAt(mouth, 520, 340));
  const last = channel.at(-1)!;
  const lastAt = screen(last.x, last.y);
  const lastBlue = blue(dug, { x: lastAt.x - clipAt(mouth, 520, 340).x, y: lastAt.y - clipAt(mouth, 520, 340).y }, 4);
  check(lastBlue > blue(fresh, lastAt, 4) + 0.04, `the channel's end shows blue (${blue(fresh, lastAt, 4).toFixed(3)} → ${lastBlue.toFixed(3)})`);
  await shot("07-whole");

  check(errors.length === 0, `no page errors${errors.length > 0 ? `: ${errors.join("; ")}` : ""}`);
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
