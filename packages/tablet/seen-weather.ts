// The one switch for the whole map's weather, as seen (ADR-0043 D3, D4): builds the game and opens it on a fixed seed at
// 1280x800 on the desktop and at her tablet's size (1.5 device pixel ratio, touch), the meadow held still and moved on
// between pictures. The land round her is set green, and she taps the switch: the sky just after the tap, and a second on; three minutes of rain; the switch
// tapped back, the sun just after; then the land as the rain stopped and one, two, three and five minutes later. It checks
// that the sky turns at once and the switch shows it, that the ground's colour on the screen holds for the first minute and has
// paled by the second and more by the third, and that land a long walk off has had the same weather. Then rain left on for
// ten minutes, which floods nothing away.
//
//   node packages/tablet/seen-weather.ts [out dir] [chrome path]
//
// Writes weather-*.jpg (with -tablet for the tablet's), and exits non-zero if a check fails. Under a minute.
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "playwright";
import { build, preview } from "vite";

import { createTray } from "@little-forest/hands/tray";
import { TICK_HZ } from "@little-forest/meadow/clock";

const [WIDTH, HEIGHT] = [1280, 800];
const out = process.argv[2] ?? ".";
const chrome = process.argv[3] ?? "/usr/bin/google-chrome";
mkdirSync(out, { recursive: true });

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-weather-"));
await build({ root, logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const url = server.resolvedUrls?.local[0];
if (url === undefined) throw new Error("the preview server has no address");
const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-gl=angle", "--use-angle=gl-egl"] });

const failures: string[] = [];
const check = (ok: boolean, said: string): void => {
  console.log(`${ok ? "ok  " : "FAIL"} ${said}`);
  if (!ok) failures.push(said);
};
const button = createTray().layout(WIDTH, HEIGHT).find(({ control }) => control === "weather")!;
const at = { x: button.x + button.width / 2, y: button.y + button.height / 2 };

async function seen(name: string, tablet: boolean): Promise<void> {
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: tablet ? 1.5 : 1, hasTouch: tablet, isMobile: tablet });
  const said = (ok: boolean, what: string): void => check(ok, `${tablet ? "tablet" : "desktop"}: ${what}`);
  await page.goto(`${url}?seed=7&ticks=60`);
  await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
  await page.waitForTimeout(500);
  const game = <T>(read: string): Promise<T> => page.evaluate(`(() => { const g = window.littleForest; return ${read}; })()`) as Promise<T>;
  const press = async (): Promise<void> => (tablet ? page.touchscreen.tap(at.x, at.y) : page.mouse.click(at.x, at.y));
  const shown = () => page.evaluate(() => document.querySelector<HTMLElement>("[data-weather]")?.dataset.weather);
  const minutes = async (many: number): Promise<void> => {
    for (let left = Math.round(many * 60 * TICK_HZ); left > 0; left -= 600) await game(`g.advance(${Math.min(600, left)})`);
    await page.waitForTimeout(500);
  };
  const picture = async (stage: string): Promise<void> => {
    await page.screenshot({ path: path.join(out, `weather-${stage}${name}.jpg`), type: "jpeg", quality: 82 });
  };
  // How green the screen is, clear of the controls: green's lead over red, on average, of 255. The plants are left out, so it
  // is the ground's own colour.
  const greenness = async (): Promise<number> => {
    await game("(g.showPlants(false), 0)");
    await page.waitForTimeout(250);
    const png = await page.screenshot({ clip: { x: 200, y: 150, width: 850, height: 550 } });
    await game("(g.showPlants(true), 0)");
    return page.evaluate(async (data) => {
      const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
      const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d")!;
      context.drawImage(bitmap, 0, 0);
      const pixels = context.getImageData(0, 0, bitmap.width, bitmap.height).data;
      let sum = 0;
      for (let k = 0; k < pixels.length; k += 4) sum += pixels[k + 1]! - pixels[k]!;
      return sum / (pixels.length / 4);
    }, png.toString("base64"));
  };
  const open = () => game<number>("(() => { const m = g.meadow, { minX, minY, maxX, maxY } = m.live; let n = 0; for (let y = minY; y < maxY; y += 1) for (let x = minX; x < maxX; x += 1) n += m.open[y * m.size + x]; return n / ((maxX - minX) * (maxY - minY)); })()");

  await game("(() => { const { x, y } = g.spirit; for (let dy = -12; dy <= 12; dy += 2) for (let dx = -12; dx <= 12; dx += 2) g.meadow.green(x + dx, y + dy); })()");
  await page.waitForTimeout(400);
  said((await game<string>("g.meadow.weather")) === "clear" && (await shown()) === "clear", "a forest starts sunny, and the switch shows the sun");
  await picture("1-sunny");

  await press();
  await page.waitForFunction(() => document.querySelector<HTMLElement>("[data-weather]")?.dataset.weather === "rain", null, { timeout: 1000, polling: "raf" });
  await picture("2-just-tapped");
  said((await game<string>("g.meadow.weather")) === "rain", "tapped, it rains at once");
  await page.waitForTimeout(1000);
  await picture("3-raining");
  await minutes(3);
  await page.waitForTimeout(1800);
  said((await shown()) === "rain", `three minutes on it still rains (${((await open()) * 100).toFixed(0)}% of the land under pools)`);
  await picture("4-rained-three-minutes");

  await press();
  await page.waitForFunction(() => document.querySelector<HTMLElement>("[data-weather]")?.dataset.weather === "clear", null, { timeout: 1000, polling: "raf" });
  await page.waitForTimeout(700);
  await picture("5-sun-just-tapped");
  // The sun in the sky goes its way before the land is read.
  await page.waitForTimeout(13_000);
  const greens: number[] = [];
  for (const [minute, wait] of [[0, 0], [1, 1], [2, 1], [3, 1], [5, 2]] as const) {
    if (wait > 0) await minutes(wait);
    greens.push(await greenness());
    await page.waitForTimeout(300);
    await picture(`6-dry-${minute}-min`);
  }
  const [none, one, two, three, five] = greens as [number, number, number, number, number];
  const read = greens.map((green) => green.toFixed(1)).join(", ");
  said(Math.abs(one - none) < 0.06 * none, `for a minute after the rain the land looks as it did (green's lead over red at 0, 1, 2, 3 and 5 minutes: ${read})`);
  said(two < one - 0.03 * none, "by two it has begun to pale");
  said(three < two - 0.05 * none && five < three - 0.05 * none, "and goes on, more and more");

  // A long walk off, where she has never been: the same weather.
  const dry = "(() => { const m = g.meadow, { x, y } = m.focus; let [sum, n] = [0, 0]; for (let j = Math.floor(y) - 10; j < y + 10; j += 1) for (let i = Math.floor(x) - 10; i < x + 10; i += 1) { sum += m.dry[j * m.size + i]; n += 1; } return sum / n; })()";
  const here = await game<number>(dry);
  for (let leg = 1; leg <= 4; leg += 1) {
    await game(`g.spirit.goTo(g.meadow.size / 2 + ${15 * leg}, g.meadow.size / 2, () => {})`);
    await page.waitForFunction("!window.littleForest.spirit.travelling", null, { timeout: 30_000 });
  }
  await page.waitForFunction("Math.hypot(window.littleForest.follow.x - window.littleForest.spirit.x, window.littleForest.follow.y - window.littleForest.spirit.y) < 0.1", null, { timeout: 30_000 });
  await page.waitForTimeout(500);
  const there = await game<number>(dry);
  said(Math.abs(there - here) < 0.2, `60 cells off, the land has dried as it has by her (${there.toFixed(2)}, ${here.toFixed(2)})`);
  await picture("7-a-long-walk-off");

  await press();
  await minutes(10);
  const flooded = await open();
  said(flooded > 0.05 && flooded < 0.35, `rain left on for ten minutes pools, and never floods the land away (${(flooded * 100).toFixed(0)}% under water)`);
  await page.waitForTimeout(800);
  await picture("8-rained-ten-minutes");
  // Mashed, the switch shows the weather it is.
  for (let tap = 0; tap < 5; tap += 1) {
    await press();
    await page.waitForTimeout(120);
  }
  await page.waitForTimeout(200);
  said((await shown()) === (await game<string>("g.meadow.weather")), `mashed, it shows the weather it is (${await shown()})`);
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
