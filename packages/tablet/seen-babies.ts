// Baby rabbits as seen (ADR-0040 D8, increment_70ffe5f4dbe8): builds the game and opens it at 1280x800 on the desktop
// and at her tablet's size (1.5 device pixel ratio, touch), on a fixed seed with its time held, and moves it on as a
// well-kept forest: every ten seconds she greens round the glade, or, one time in nine, it rains there. It shoots the
// first babies up out of the burrow beside grown rabbits, the same ones half grown, and the glade once eight rabbits
// live there, and checks each against the game's state.
//
//   node packages/tablet/seen-babies.ts [out dir] [chrome path]
//
// Writes babies-*.jpg (with -tablet for the tablet's) and exits non-zero if a check fails. About half a minute.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "playwright";
import { Vector3 } from "three";
import { build, preview } from "vite";

import { buildMeadowStage } from "@little-forest/look-and-sound/meadow-stage";
import { slopeAt } from "@little-forest/meadow/river";

const [WIDTH, HEIGHT] = [1280, 800];
const out = process.argv[2] ?? ".";
const chrome = process.argv[3] ?? "/usr/bin/google-chrome";

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-babies-"));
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
const stage = buildMeadowStage();
stage.resize(WIDTH, HEIGHT);

interface Rabbit {
  x: number;
  y: number;
  land: number;
  grown: number;
  under: number;
}

async function seen(name: string, tablet: boolean): Promise<void> {
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: tablet ? 1.5 : 1, hasTouch: tablet, isMobile: tablet });
  await page.goto(`${url}?seed=7&ticks=0`);
  await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
  const game = <T>(body: string): Promise<T> => page.evaluate(`(() => { const g = window.littleForest; ${body} })()`) as Promise<T>;
  await game("g.freeze(true);");
  const size = await game<number>("return g.meadow.size;");
  // Keeps the forest well till `until` holds, for at most this many minutes; how many minutes in all the game has run.
  // `rains` false puts the rain off, for in it every rabbit is down its burrow (ADR-0044 D1) and there is none to see.
  const keep = (minutes: number, until: string, rains = true): Promise<number> =>
    game<number>(`const m = g.meadow, r = g.rabbits, min = m.glade.min;
      for (let t = 0; t < ${minutes * 600} && !(${until}); t += 1) {
        if (m.ticks % 100 === 0) { const k = m.ticks / 100; const sky = ${rains} && k % 18 >= 8 && k % 18 < 12 ? "rain" : "clear"; if (m.weather !== sky) m.switchTo(sky); else m.green(min + 1.2 + ((k * 3.7) % 7.5), min + 1.2 + ((k * 2.3) % 7.5)); }
        g.advance(1);
      }
      return m.ticks / 600;`);
  const rabbits = (): Promise<Rabbit[]> =>
    game<Rabbit[]>("const r = g.rabbits; return Array.from({ length: r.count }, (_, k) => ({ x: r.x[k], y: r.y[k], land: g.meadow.heightAt(r.x[k], r.y[k]), grown: r.grown[k], under: r.under[k] }));");
  const shoot = async (called: string, at?: Rabbit): Promise<void> => {
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(out, `babies-${called}${name}.jpg`), type: "jpeg", quality: 85 });
    if (at === undefined) return;
    const from = await game<{ x: number; y: number }>("return { x: g.follow.x, y: g.follow.y };");
    stage.look(from.x - size / 2, from.y - size / 2, 1, slopeAt(size, from.y));
    const p = new Vector3(at.x - size / 2, at.land, at.y - size / 2).project(stage.camera);
    const [x, y] = [((p.x + 1) / 2) * WIDTH, ((1 - p.y) / 2) * HEIGHT];
    const clip = { x: Math.max(0, Math.min(WIDTH - 420, x - 210)), y: Math.max(0, Math.min(HEIGHT - 280, y - 150)), width: 420, height: 280 };
    await page.screenshot({ path: path.join(out, `babies-${called}-close${name}.jpg`), type: "jpeg", quality: 90, clip });
  };
  const small = "Array.from(r.grown.slice(0, r.count)).filter((grown, k) => grown < 1 && r.under[k] === 0).length";

  const bornAt = await keep(15, `${small} >= 2`);
  const first = await rabbits();
  const babies = first.filter((rabbit) => rabbit.grown < 1);
  const burrows = await game<{ x: number; y: number }[]>("return g.meadow.burrows.map(({ x, y }) => ({ x, y }));");
  check(babies.length === 2 && first.length - babies.length >= 2, `${babies.length} babies of ${first.length} rabbits, at ${bornAt.toFixed(1)} minutes${name}`);
  check(babies.every((baby) => burrows.some((burrow) => Math.hypot(burrow.x - baby.x, burrow.y - baby.y) < 2)), `just up out of the burrow${name}`);
  await shoot("1-born", babies[0]);

  await keep(1, "r.grown.slice(0, r.count).some((grown, k) => grown >= 0.5 && grown < 0.6 && r.under[k] === 0)", false);
  const half = (await rabbits()).find((rabbit) => rabbit.grown >= 0.5 && rabbit.grown < 1 && rabbit.under === 0);
  check(half !== undefined, `half grown a minute on${name}`);
  await shoot("2-half-grown", half);

  const eightAt = await keep(15, "Array.from(r.under.slice(0, r.count)).filter((under) => under < 1).length >= 8");
  const many = await rabbits();
  const drawn = await game<number>("return g.drawn().rabbits;");
  check(many.length >= 8, `${many.length} rabbits at ${eightAt.toFixed(1)} minutes${name}`);
  check(drawn === many.filter((rabbit) => rabbit.under < 1).length, `every one above ground drawn (${drawn})${name}`);
  await shoot("3-eight");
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
