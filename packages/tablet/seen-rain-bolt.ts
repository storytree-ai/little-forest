// The rabbits bolting from the rain, frame by frame (increment_33ba892ecc69, ADR-0044 D1): builds the game, opens it on a
// fixed seed at 1280x800 and at her tablet's size (1.5 device pixel ratio, touch) with the meadow held still, and sets out
// five rabbits, three with a burrow and two with none. She taps the switch; the meadow is moved on tick by tick, from the
// tap till all are out of the rain; then she taps it back to the sun, till all are out again. It checks that every rabbit
// bolts on the first tick, that all find shelter, and that they come out, each in its own time.
//
//   node packages/tablet/seen-rain-bolt.ts [out dir] [chrome path]
//
// Writes bolt-in, bolt-mouth (close on the burrow, every tick) and bolt-out .jpg (with -tablet for the tablet's), and exits
// non-zero if a check fails. Under a minute.
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "playwright";
import { Vector3 } from "three";
import { build, preview } from "vite";

import { BURROW_REACH, SHELTERING } from "@little-forest/animals/rabbits";
import { createTray } from "@little-forest/hands/tray";
import { buildMeadowStage } from "@little-forest/look-and-sound/meadow-stage";
import { BURROW_RADIUS, glade, MEADOW_SIZE } from "@little-forest/meadow/meadow";

const [WIDTH, HEIGHT] = [1280, 800];
const out = process.argv[2] ?? ".";
const chrome = process.argv[3] ?? "/usr/bin/google-chrome";
mkdirSync(out, { recursive: true });

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-bolt-"));
await build({ root, logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const url = server.resolvedUrls?.local[0];
if (url === undefined) throw new Error("the preview server has no address");
const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-gl=angle", "--use-angle=gl-egl"] });

const failures: string[] = [];
const button = createTray().layout(WIDTH, HEIGHT).find(({ control }) => control === "weather")!;
const at = { x: button.x + button.width / 2, y: button.y + button.height / 2 };
const stage = buildMeadowStage();
stage.resize(WIDTH, HEIGHT);
stage.camera.updateMatrixWorld();
const { min, max } = glade(MEADOW_SIZE);
const middle = (min + max) / 2;

interface Frame {
  shot: string;
  said: string;
}
interface Rabbit {
  id: number;
  state: number;
  under: number;
  tucked: number;
  step: number;
}

async function seen(name: string, tablet: boolean): Promise<void> {
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: tablet ? 1.5 : 1, hasTouch: tablet, isMobile: tablet });
  const said = (ok: boolean, what: string): void => {
    console.log(`${ok ? "ok  " : "FAIL"} ${tablet ? "tablet" : "desktop"}: ${what}`);
    if (!ok) failures.push(what);
  };
  await page.goto(`${url}?map=48&seed=7&ticks=0`);
  await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
  await page.waitForTimeout(800);
  const game = <T>(body: string, a: unknown = null): Promise<T> =>
    page.evaluate(([text, arg]) => new Function("g", "a", text)((window as unknown as { littleForest: unknown }).littleForest, arg), [body, a] as const) as Promise<T>;
  const press = async (): Promise<void> => (tablet ? page.touchscreen.tap(at.x, at.y) : page.mouse.click(at.x, at.y));
  const step = () =>
    game<Rabbit[]>("g.advance(1); const r = g.rabbits; return Array.from({ length: r.count }, (_, k) => ({ id: r.id[k], state: r.state[k], under: r.under[k], tucked: r.tucked[k], step: Math.hypot(r.x[k] - r.lastX[k], r.y[k] - r.lastY[k]) }));");
  const burrow = await game<{ x: number; y: number; h: number }>(
    `const [m, radius, reach, low, high] = a;
    g.showBees(false);
    const { meadow, rabbits } = g;
    meadow.grass.fill(0.9);
    const b = meadow.higherGround(m + 1, m + 1, radius + 0.1, reach, (x, y) => x >= low && y >= low && x <= high && y <= high);
    meadow.dig(b.x, b.y);
    const s = 0.3, h = (x, y) => meadow.heightAt(x, y);
    const dx = h(b.x - s, b.y) - h(b.x + s, b.y), dy = h(b.x, b.y - s) - h(b.x, b.y + s), long = Math.hypot(dx, dy) || 1;
    const [ux, uy] = [dx / long, dy / long];
    // From before the mouth, from behind the bank and from its side; and two with no burrow.
    for (const [on, by, home] of [[4, 0.6, 0], [-3, 0.2, 0], [0.5, -3.4, 0], [2.4, 3, -1], [3, -1.8, -1]])
      rabbits.home[rabbits.crowdIn(Math.min(high, Math.max(low, b.x + ux * on - uy * by)), Math.min(high, Math.max(low, b.y + uy * on + ux * by)))] = home;
    return { ...b, h: h(b.x, b.y) };`,
    [middle, BURROW_RADIUS, BURROW_REACH, min + 0.5, max - 1.5],
  );
  const p = new Vector3(burrow.x - MEADOW_SIZE / 2, burrow.h + 0.1, burrow.y - MEADOW_SIZE / 2).project(stage.camera);
  const mouth = { x: Math.round(((p.x + 1) / 2) * WIDTH) - 65, y: Math.round(((1 - p.y) / 2) * HEIGHT) - 65, width: 130, height: 130 };
  const wide = { x: 0, y: 0, width: WIDTH, height: HEIGHT };
  const shoot = async (clip: typeof wide): Promise<string> => {
    await page.evaluate(async () => {
      for (let frame = 0; frame < 3; frame += 1) await new Promise((next) => requestAnimationFrame(next));
    });
    return (await page.screenshot({ clip, type: "jpeg", quality: 85 })).toString("base64");
  };
  const strip = async (what: string, frames: Frame[], across: number, width: number, height: number): Promise<void> => {
    const sheet = await browser.newPage({ viewport: { width: across * width, height: Math.ceil(frames.length / across) * height } });
    await sheet.setContent(`<body style="margin:0;display:flex;flex-wrap:wrap;font:14px sans-serif;color:#fff">${frames.map(({ shot, said: text }) => `<div style="position:relative;width:${width}px;height:${height}px;box-shadow:inset 0 0 0 1px #fff"><img style="width:100%" src="data:image/jpeg;base64,${shot}"><b style="position:absolute;right:6px;bottom:4px;text-shadow:0 0 3px #000">${text}</b></div>`).join("")}</body>`);
    await sheet.screenshot({ path: path.join(out, `bolt-${what}${name}.jpg`), type: "jpeg", quality: 82 });
    await sheet.close();
  };

  for (let k = 0; k < 5; k += 1) await step();
  const into: Frame[] = [{ shot: await shoot(wide), said: "before the tap" }];
  const close: Frame[] = [];
  await press();
  await page.waitForFunction(() => document.querySelector<HTMLElement>("[data-weather]")?.dataset.weather === "rain", null, { timeout: 1000, polling: "raf" });
  let now: Rabbit[] = [];
  let settledAt = 0;
  for (let tick = 1; tick <= 60 && settledAt === 0; tick += 1) {
    now = await step();
    if (tick === 1) said(now.length === 5 && now.every(({ state }) => state === SHELTERING), "every rabbit bolts on the first tick after the tap");
    if (now.every(({ under, tucked }) => under === 1 || tucked === 1)) settledAt = tick;
    if ([1, 3, 5, 8, 11, 15, 20].includes(tick) || settledAt > 0) into.push({ shot: await shoot(wide), said: `${(tick / 10).toFixed(1)} s` });
    if (close.length < 28) close.push({ shot: await shoot(mouth), said: `${(tick / 10).toFixed(1)}` });
  }
  said(settledAt > 0 && now.filter(({ under }) => under === 1).length === 3 && now.filter(({ tucked }) => tucked === 1).length === 2, `three down the burrow and two sat tight, ${settledAt / 10} s after the tap`);
  await strip("in", into, 3, 640, 400);
  await strip("mouth", close, 7, 260, 260);

  await game("g.advance(600)");
  await press();
  await page.waitForFunction(() => document.querySelector<HTMLElement>("[data-weather]")?.dataset.weather === "clear", null, { timeout: 1000, polling: "raf" });
  const back: Frame[] = [{ shot: await shoot(wide), said: "the sun, tapped" }];
  const outAt = new Map<number, number>();
  for (let tick = 1; tick <= 80; tick += 1) {
    now = await step();
    for (const { id, state } of now) if (state !== SHELTERING && !outAt.has(id)) outAt.set(id, tick / 10);
    if (tick % 10 === 0) back.push({ shot: await shoot(wide), said: `${(tick / 10).toFixed(1)} s` });
  }
  said(outAt.size === 5 && new Set(outAt.values()).size === 5, `a minute on in the sun they come out, each in its own time (${[...outAt.values()].join(", ")} s)`);
  await strip("out", back, 3, 640, 400);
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
