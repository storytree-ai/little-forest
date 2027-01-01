// The girl Mick locked, as seen where the flat one stands (contract 2.24, ADR-0061): builds the game and opens it on a fixed
// forest with ?girl and without, at 1280x800 on the desktop (1x) and at her tablet's size (1.5 device pixel ratio), and sets the two
// girls beside each other, close up, by day, dusk and night, on grass, on dirt and under a tree. Then the new one alone, large, and a
// strip of her standing, a second apart.
//
//   node packages/tablet/seen-locked-girl.ts [out dir] [chrome path]
//
// Writes beside-desktop.png, beside-tablet.png, whole-*.jpg, large.png and standing.png, and exits non-zero if a check fails. Under a
// minute.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import type { Page } from "playwright";
import { build, preview } from "vite";

import { openChrome } from "@little-forest/look-and-sound/capture-chrome";
import { emblemAt } from "@little-forest/look-and-sound/emblem-tree";
import { FOREST_SIZE } from "@little-forest/meadow/meadow";
import { CYCLE_SECONDS, DAWN_SECONDS, DAY_SECONDS, DUSK_SECONDS, NIGHT_SECONDS } from "@little-forest/meadow/day";

const out = process.argv[2] ?? ".";
const chrome = process.argv[3] ?? "/usr/bin/google-chrome";
mkdirSync(out, { recursive: true });
const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-locked-girl-"));
await build({ root, logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const url = server.resolvedUrls!.local[0]!;
const browser = await openChrome(chrome);

const SIZES = { desktop: { deviceScaleFactor: 1 }, tablet: { deviceScaleFactor: 1.5, hasTouch: true, isMobile: true } } as const;
const TIMES = { day: 0.4 * DAY_SECONDS, dusk: DAY_SECONDS + 0.6 * DUSK_SECONDS, night: CYCLE_SECONDS - DAWN_SECONDS - NIGHT_SECONDS / 2 };
const PLACES = ["grass", "dirt", "tree"] as const;
const GIRLS = ["flat", "locked"] as const;
// In the emblem tree's shade, close by its trunk.
const EMBLEM = emblemAt(FOREST_SIZE);
const TREE = { x: EMBLEM.x + 1.25, y: EMBLEM.y - 0.45 };
const CLOSE = { width: 200, height: 210 };

const failures: string[] = [];
const game = <T>(page: Page, read: string): Promise<T> => page.evaluate(`(() => { const g = window.littleForest; ${read} })()`) as Promise<T>;
async function opens(girl: (typeof GIRLS)[number], options: object, size = { width: 1280, height: 800 }): Promise<Page> {
  const page = await browser.newPage({ viewport: size, ...options });
  page.on("pageerror", (error) => failures.push(String(error)));
  await page.goto(`${url}?seed=7&ticks=60${girl === "locked" ? "&girl" : ""}`);
  await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
  await game(page, "g.freeze(true); g.showRabbits(false); g.showBees(false);");
  return page;
}
// Stands her on lush grass, on bare dirt, or under the emblem tree's leaves, with the camera on her, as the time of day lights her.
async function stand(page: Page, place: (typeof PLACES)[number], time: keyof typeof TIMES): Promise<void> {
  await game(page, `
    const m = g.meadow, middle = m.size / 2;
    const at = { grass: [middle + 6, middle + 4], dirt: [middle - 7, middle + 5], tree: [${TREE.x}, ${TREE.y}] }["${place}"];
    if ("${place}" === "grass") for (let dy = -4; dy <= 4; dy += 2) for (let dx = -4; dx <= 4; dx += 2) m.green(at[0] + dx, at[1] + dy);
    g.spirit.stand(at[0], at[1]);
    g.follow.jump(at[0], at[1]);
    g.lightAt(${TIMES[time]});
    g.run(1, 30);
  `);
}
async function pictures(name: keyof typeof SIZES): Promise<void> {
  const close = Object.fromEntries(await Promise.all(GIRLS.map(async (girl) => {
    const page = await opens(girl, SIZES[name]);
    const shots: string[] = [];
    for (const time of Object.keys(TIMES) as (keyof typeof TIMES)[]) for (const place of PLACES) {
      await stand(page, place, time);
      const { x, y } = await game<{ x: number; y: number }>(page, "return g.onScreen(g.spirit.x, g.spirit.y);");
      const clip = { x: Math.round(x - CLOSE.width / 2), y: Math.round(y - CLOSE.height * 0.66), ...CLOSE };
      shots.push((await page.screenshot({ clip })).toString("base64"));
      if (girl === "locked" && place === "grass") writeFileSync(path.join(out, `whole-${time}-${name}.jpg`), await page.screenshot({ type: "jpeg", quality: 85 }));
    }
    await page.close();
    return [girl, shots];
  }))) as Record<(typeof GIRLS)[number], string[]>;
  const cells = Object.keys(TIMES).flatMap((time, t) => [`<b>${time}</b>`, ...PLACES.flatMap((_, p) => GIRLS.map((girl) => `<img src="data:image/png;base64,${close[girl][t * PLACES.length + p]}">`))]);
  await sheet(`beside-${name}.png`, ["", ...PLACES.flatMap((place) => [`${place}: flat`, `${place}: locked`])].map((said) => `<b>${said}</b>`).concat(cells), 7);
}

async function sheet(file: string, cells: string[], columns: number, zoom = 1): Promise<void> {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1.5 });
  await page.setContent(`<style>body{margin:0;display:inline-grid;grid-template-columns:repeat(${columns},auto);gap:6px;padding:8px;background:#fff;font:14px sans-serif;align-items:center}img{display:block;width:${CLOSE.width * zoom}px}b{padding:4px}</style>${cells.join("")}`);
  await page.locator("body").screenshot({ path: path.join(out, file) });
  await page.close();
}

// The new girl large, as the locked page shows her, on a screen three times as big; and standing, over six seconds.
async function alone(): Promise<void> {
  const page = await opens("locked", {}, { width: 3840, height: 2400 });
  await stand(page, "grass", "day");
  const { x, y } = await game<{ x: number; y: number }>(page, "return g.onScreen(g.spirit.x, g.spirit.y);");
  const clip = { x: Math.round(x - 250), y: Math.round(y - 360), width: 500, height: 500 };
  writeFileSync(path.join(out, "large.png"), await page.screenshot({ clip }));
  const strip: string[] = [];
  for (let k = 0; k < 6; k += 1) {
    strip.push(`<img src="data:image/png;base64,${(await page.screenshot({ clip })).toString("base64")}">`);
    await game(page, "g.run(1, 30);");
  }
  await page.close();
  await sheet("standing.png", strip, 6, 1.1);
}

await Promise.all([pictures("desktop"), pictures("tablet"), alone()]);
await browser.close();
await server.close();
rmSync(dist, { recursive: true, force: true });
for (const failure of failures) console.error(`FAIL ${failure}`);
process.exit(failures.length > 0 ? 1 : 0);
