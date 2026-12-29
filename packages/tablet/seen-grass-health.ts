// The grass's hidden health as seen (increment_f853ba2f81f1, ADR-0051 D7): builds the game, opens it on a fixed seed with the
// meadow held still, greens the land she sees and lets ordinary weather go over it, and sets four rabbits grazing in it.
// It shoots the grass before they graze and after ten minutes of it, at 1280x800 and at her tablet's 1.5 device pixel ratio.
//
//   node packages/tablet/seen-grass-health.ts [out dir] [chrome path]
//
// Writes grass-before.jpg and grass-grazed.jpg, both again with -tablet; exits non-zero if the grass is not shorter for the
// grazing, or if any ground in the glade is dirt that is grass in the same forest, run beside it, where they eat nothing.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { build, preview } from "vite";

import { openChrome } from "@little-forest/look-and-sound/capture-chrome";
import { TICK_HZ } from "@little-forest/meadow/clock";
import { GREEN_GROUND } from "@little-forest/meadow/meadow";

const [out = ".", chrome = "/usr/bin/google-chrome"] = process.argv.slice(2);
const MINUTE = 60 * TICK_HZ;
mkdirSync(out, { recursive: true });

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-seen-"));
await build({ root, logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const url = server.resolvedUrls?.local[0];
if (url === undefined) throw new Error("the preview server has no address");
const browser = await openChrome(chrome);
const failures: string[] = [];

async function forest(scale: number, touch: boolean, grazed: boolean) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: scale, hasTouch: touch, isMobile: touch });
  await page.goto(`${url}?seed=7&ticks=0`);
  await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
  if (!grazed) await page.evaluate(() => void ((window as unknown as { littleForest: { meadow: { graze(): void } } }).littleForest.meadow.graze = () => {}));
  // Ordinary weather: 45 seconds of rain every three minutes. What the glade is after it.
  const live = (minutes: number, grazers: number) =>
    page.evaluate(
      ([minutes, grazers, MINUTE, green]) => {
        type Game = { meadow: import("@little-forest/meadow/meadow").Meadow; rabbits: import("@little-forest/animals/rabbits").Rabbits; advance(ticks: number): void };
        const { meadow: m, rabbits, advance } = (window as unknown as { littleForest: Game }).littleForest;
        const { min, max } = m.glade;
        if (m.ticks === 0) for (let y = min - 6; y < max + 6; y += 2) for (let x = min - 6; x < max + 6; x += 2) m.green(x, y);
        for (let k = 0; k < grazers; k += 1) rabbits.crowdIn(min + 2 + k * 1.5, min + 5);
        for (let t = 0; t < minutes * 12; t += 1) {
          if (t % 36 === 24) m.switchTo("rain");
          if (t % 36 === 33) m.switchTo("clear");
          advance(MINUTE / 12);
        }
        let [grass, short] = [0, 0];
        const dirt: number[] = [];
        for (let y = min; y < max; y += 1) for (let x = min; x < max; x += 1) {
          const cell = y * m.size + x;
          grass += m.grass[cell]!;
          if (m.grass[cell]! < 0.45) short += 1;
          if (m.ground[cell]! < green) dirt.push(cell);
        }
        return { grass: grass / (max - min) ** 2, short, dirt, rabbits: rabbits.count };
      },
      [minutes, grazers, MINUTE, GREEN_GROUND] as const,
    );
  return { page, live };
}

async function shoot(name: string, scale: number, touch: boolean): Promise<void> {
  const [{ page, live }, twin] = await Promise.all([forest(scale, touch, true), forest(scale, touch, false)]);
  const picture = async (which: string): Promise<void> => {
    await page.waitForTimeout(1300);
    writeFileSync(path.join(out, `grass-${which}${name}.jpg`), await page.screenshot({ type: "jpeg", quality: 90 }));
  };
  const before = await live(1, 0);
  await picture("before");
  const after = await live(10, 4);
  await twin.live(1, 0);
  const left = await twin.live(10, 4);
  await picture("grazed");
  console.log(`${name || "-desktop"}: before ${JSON.stringify(before)}, grazed ${JSON.stringify(after)}, not grazed ${JSON.stringify(left)}`);
  if (after.short < left.short + 5) failures.push(`the grazed grass is no shorter${name}`);
  if (after.dirt.some((cell) => !left.dirt.includes(cell))) failures.push(`grazing left dirt${name}`);
}

await Promise.all([shoot("", 1, false), shoot("-tablet", 1.5, true)]);

await browser.close();
await new Promise<void>((resolve) => server.httpServer.close(() => resolve()));
rmSync(dist, { recursive: true, force: true });
if (failures.length > 0) {
  console.error(failures.join("\n"));
  process.exit(1);
}
console.log("shot");
