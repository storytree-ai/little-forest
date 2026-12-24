// The forest's health wherever she is, as seen: builds the game and opens it on a fixed seed at 1280x800 on the desktop
// and at her tablet's size (1.5 device pixel ratio, touch). Where she starts, the emblem tree stands in the forest and the
// corner is empty. Then at two places far apart on the map, the emblem tree out of sight from both, the land is greened
// and grown (stable), and then left without water until the forest wobbles; each is shot.
//
// Each picture's corner is set against the same frozen frame with the emblem hidden: the tree in it must be green when
// the health reading is stable, and straw and thinner when it is wobbling.
//
//   node packages/tablet/seen-emblem.ts [out dir] [chrome path]
//
// Writes emblem-*.jpg (with -tablet for the tablet's) and exits non-zero if a check fails.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "playwright";
import { build, preview } from "vite";

import { badgeSquare } from "@little-forest/look-and-sound/emblem-badge";

import { pixelsOf } from "./pixels.ts";

const [WIDTH, HEIGHT] = [1280, 800];
const out = process.argv[2] ?? ".";
const chrome = process.argv[3] ?? "/usr/bin/google-chrome";
// The two places, in cells from the map's middle.
const PLACES = { east: [55, -55], west: [-60, 50] } as const;

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-emblem-"));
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

async function seen(name: string, tablet: boolean): Promise<void> {
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: tablet ? 1.5 : 1, hasTouch: tablet, isMobile: tablet });
  const game = <T>(read: string): Promise<T> => page.evaluate(`(() => { const g = window.littleForest; return ${read}; })()`) as Promise<T>;
  const open = async (): Promise<void> => {
    await page.goto(`${url}?seed=7&ticks=1`);
    await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
    await page.waitForTimeout(500);
  };
  // The corner's pixels that are the emblem's: those that differ with it hidden, by colour.
  const shoot = async (shot: string): Promise<{ changed: number; green: number; straw: number }> => {
    await page.waitForTimeout(400);
    await game("g.freeze(true)");
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(out, `emblem-${shot}${name}.jpg`), type: "jpeg", quality: 85 });
    const { x, y, size } = badgeSquare(WIDTH, HEIGHT);
    const corner = { clip: { x, y, width: size, height: size }, scale: "css" } as const;
    const shown = await pixelsOf(page, await page.screenshot(corner));
    await game("g.showEmblem(false)");
    await page.waitForTimeout(150);
    const hidden = await pixelsOf(page, await page.screenshot(corner));
    await game("g.showEmblem(true)");
    await game("g.freeze(false)");
    let [changed, green, straw] = [0, 0, 0];
    for (let k = 0; k < shown.length; k += 4) {
      const [r, g, b] = [shown[k]!, shown[k + 1]!, shown[k + 2]!];
      if (Math.abs(r - hidden[k]!) + Math.abs(g - hidden[k + 1]!) + Math.abs(b - hidden[k + 2]!) < 25) continue;
      changed += 1;
      // Its leaves are in the picture's upper part, over the sky; the grass along its foot is always green.
      if (k / 4 / size > size * 0.68) continue;
      if (g > r * 1.12 && g > b * 1.12) green += 1;
      else if (r >= g && g > b * 1.2 && g > 90) straw += 1;
    }
    return { changed, green, straw };
  };

  await open();
  check((await shoot("start")).changed === 0, `${name || "desktop"}: where she starts the tree is in sight, and the corner empty`);

  for (const [place, [dx, dy]] of Object.entries(PLACES)) {
    const said = `${name || "desktop"} ${place}`;
    await open();
    await game(`(() => { const at = g.meadow.room(g.meadow.size / 2 + ${dx}, g.meadow.size / 2 + ${dy}, 0.4); g.spirit.stand(at.x, at.y); g.follow.jump(at.x, at.y); })()`);
    await page.waitForTimeout(500);
    await game("(() => { for (let y = -12; y <= 12; y += 2) for (let x = -12; x <= 12; x += 2) g.meadow.green(g.spirit.x + x, g.spirit.y + y); g.advance(600); })()");
    const calm = await game<{ health: number; wobbling: boolean }>("({ health: g.health.health, wobbling: g.health.wobbling })");
    const stable = await shoot(`${place}-stable`);
    check(!calm.wobbling && calm.health > 0.85, `${said}: tended, the forest is stable (${calm.health.toFixed(2)})`);
    check(stable.green > 1500 && stable.green > 10 * stable.straw, `${said}: and the tree in the corner green (${stable.green} px green, ${stable.straw} straw)`);

    // Left without water until it has wobbled a while.
    let waited = 0;
    for (; waited < 1500 && (await game<number>("g.health.health")) > 0.35; waited += 10) await game("g.advance(100)");
    const upset = await game<{ health: number; wobbling: boolean; dusk: number }>("({ health: g.health.health, wobbling: g.health.wobbling, dusk: g.health.dusk })");
    const wobbling = await shoot(`${place}-wobbling`);
    check(upset.wobbling && upset.dusk === 0, `${said}: left ${waited} s, it wobbles (${upset.health.toFixed(2)})`);
    check(wobbling.straw > 500 && wobbling.straw > 3 * wobbling.green, `${said}: and the tree straw (${wobbling.straw} px straw, ${wobbling.green} green)`);
    check(wobbling.straw + wobbling.green < 0.85 * (stable.green + stable.straw), `${said}: and thinner`);
  }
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
