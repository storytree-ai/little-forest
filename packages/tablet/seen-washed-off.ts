// What a flood washes away in ordinary play, as seen (Mick, voice.note_c07908278bfa: "I didn't notice it wash anything away"):
// builds the game and opens it as she gets it, on a desktop (1280x800, a mouse) and at her tablet's size (the same at a 1.5 device
// pixel ratio, touch). Her opening runs through, she stays by the river while the forest greens and flowers by itself for some
// minutes, nothing planted; then she taps the switch to rain, and three minutes of it run. It shoots the first plant on her screen that the water
// takes: before the rain, drooping, coming loose, floating off, and gone; and counts all that go on her screen.
//
//   node packages/tablet/seen-washed-off.ts [out dir] [chrome path] [--seed 3] [--minutes 6]
//
// Writes washed-off-<profile>.jpg, the five round that plant side by side, and washed-off-<profile>-floating.jpg, whole; exits
// non-zero if a check fails.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { build, preview } from "vite";

import { createTray } from "@little-forest/hands/tray";
import { openChrome } from "@little-forest/look-and-sound/capture-chrome";
import { TICK_HZ } from "@little-forest/meadow/clock";
import { DROWNING, TREE } from "@little-forest/meadow/meadow";

const [WIDTH, HEIGHT] = [1280, 800];
// The cut round the plant.
const [WIDE, HIGH] = [320, 260];
const RAIN = 180;
const { positionals, values } = parseArgs({ allowPositionals: true, options: { seed: { type: "string", default: "3" }, minutes: { type: "string", default: "6" } } });
const out = positionals[0] ?? ".";
const chrome = positionals[1] ?? "/usr/bin/google-chrome";
mkdirSync(out, { recursive: true });

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-washed-off-"));
await build({ root, logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const url = server.resolvedUrls!.local[0]!;
const browser = await openChrome(chrome);
const failures: string[] = [];

interface Plant { x: number; y: number; sx: number; sy: number; drowns: boolean; health: number }

async function profile(name: string, tablet: boolean): Promise<void> {
  const check = (ok: boolean, said: string): void => {
    console.log(`${ok ? "ok  " : "FAIL"} ${name}: ${said}`);
    if (!ok) failures.push(said);
  };
  const context = await browser.newContext({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: tablet ? 1.5 : 1, hasTouch: tablet, isMobile: tablet });
  const page = await context.newPage();
  page.on("pageerror", (error) => check(false, `the page threw: ${error.message}`));
  await page.goto(`${url}?seed=${values.seed}&ticks=0&opening&fps=0`);
  await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
  const game = <T>(body: string): Promise<T> => page.evaluate(`(() => { const g = window.littleForest, m = g.meadow; ${body} })()`) as Promise<T>;
  const shot = (): Promise<Buffer> => page.screenshot({ type: "jpeg", quality: 90 });
  await game("for (let k = 0; k < 60 && (k < 2 || g.events.locked); k += 1) g.run(0.5, 10);");
  check(!(await game<boolean>("return g.events.locked;")), "her opening is over");
  // On its bank, straight across from where she starts.
  await game("const y = m.size / 2, at = m.river.courseAt(y), x = at + Math.sign(m.size / 2 - at) * 5; g.spirit.stand(x, y); g.follow.jump(x, y);");
  await game(`g.advance(${Number(values.minutes) * 60 * TICK_HZ}); g.lightAt(120); g.run(1, 10);`);

  // Every plant that is no tree well within her screen.
  const plants = (): Promise<Plant[]> =>
    game(`const seen = []; for (let p = 0; p < m.flowerCount; p += 1) { if (m.flowerKind[p] === ${TREE}) continue; const at = g.onScreen(m.flowerX[p], m.flowerY[p]); if (at.x > ${WIDE / 2} && at.x < ${WIDTH - WIDE / 2} && at.y > ${HIGH / 2} && at.y < ${HEIGHT - HIGH / 2}) seen.push({ x: m.flowerX[p], y: m.flowerY[p], sx: at.x, sy: at.y, drowns: m.harm(p) === ${DROWNING}, health: m.flowerHealth[p] }); } return seen;`);
  const same = (a: Plant, b: Plant): boolean => a.x === b.x && a.y === b.y;
  const before = await shot();
  const button = createTray().layout(WIDTH, HEIGHT).find(({ control }) => control === "weather")!;
  for (let tap = 0; tap < 3 && (await game<string>("return m.weather;")) !== "rain"; tap += 1) {
    const [x, y] = [button.x + button.width / 2, button.y + button.height / 2];
    await (tablet ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
    await game("g.run(0.3, 10);");
  }
  check((await game<string>("return m.weather;")) === "rain", "she taps the switch and it rains");

  let was = await plants();
  let [drooping, took, first, all] = [undefined as Buffer | undefined, undefined as Plant | undefined, 0, 0];
  const strip = [before];
  for (let second = 1; second <= RAIN; second += 1) {
    // Drawn just often enough for the drawing to see one go; and once one has, for the count alone, not at all.
    await game(took === undefined ? "g.run(1, 2);" : `g.advance(${TICK_HZ});`);
    const now = await plants();
    const gone = was.filter((plant) => plant.drowns && !now.some((other) => same(plant, other)));
    all += gone.length;
    was = now;
    if (took === undefined) {
      if (gone[0] === undefined) {
        // The last picture before it goes.
        if (now.some(({ drowns, health }) => drowns && health < 0.2)) drooping = await shot();
        continue;
      }
      [took, first] = [gone[0], second];
      strip.push(drooping!, await shot());
      await game("g.run(3, 10);");
      const floating = await shot();
      writeFileSync(path.join(out, `washed-off-${name}-floating.jpg`), floating);
      await game("g.run(6, 10);");
      strip.push(floating, await shot());
      second += 9;
    }
  }
  check(took !== undefined, `the water takes a plant on her screen, the first after ${first} s of rain, ${all} in ${RAIN / 60} minutes`);
  if (took !== undefined) {
    const sheet = await context.newPage();
    const cut = (picture: Buffer): string => `<div style="width:${WIDE}px;height:${HIGH}px;background:url(data:image/jpeg;base64,${picture.toString("base64")}) ${WIDE / 2 - took!.sx}px ${HIGH / 2 - took!.sy}px / ${WIDTH}px ${HEIGHT}px"></div>`;
    await sheet.setContent(`<!doctype html><body style="margin:0;display:flex;gap:4px;width:${5 * WIDE + 16}px;background:#fff">${strip.map(cut).join("")}</body>`);
    await sheet.setViewportSize({ width: 5 * WIDE + 16, height: HIGH });
    await sheet.waitForTimeout(300);
    writeFileSync(path.join(out, `washed-off-${name}.jpg`), await sheet.screenshot({ type: "jpeg", quality: 88 }));
  }
  await context.close();
}

await Promise.all([profile("desktop", false), profile("tablet", true)]);
await browser.close();
server.httpServer.close();
rmSync(dist, { recursive: true, force: true });
if (failures.length > 0) {
  console.log(`${failures.length} check(s) failed`);
  process.exit(1);
}
console.log("every check passed");
