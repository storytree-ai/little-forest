// The swamp, as seen (ADR-0040 D7, ADR-0046 D3): builds the game and opens it at 1280x800 on the desktop and at her tablet's 1.5 pixel
// ratio, the meadow held, with her beside a slow bend of the river. It lives twenty minutes there, rained on for a minute and a half
// in every four and a half, and is shot at each stage: before anything shows, the first lilies, their flowers, and the frogs; a
// hollow of the land kept full as long; then with no more rain, as the river's lilies droop, as a
// frog leaves, and once all is gone. It checks the
// game's state at each: no swamp for the first minutes, then swamp, then lilies, then frogs, all of them in her sight; and none of
// them left when the river has long run dry.
//
//   node packages/tablet/seen-swamp.ts [out dir] [chrome path] [--profiles desktop|tablet] [--seed 7]
//
// Writes swamp-*.jpg (with -tablet for the tablet's), and exits non-zero if a check fails.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { chromium, type Page } from "playwright";
import { build, preview } from "vite";

import { TICK_HZ } from "@little-forest/meadow/clock";

const [WIDTH, HEIGHT] = [1280, 800];
const MINUTE = 60;
const { positionals, values } = parseArgs({ allowPositionals: true, options: { profiles: { type: "string" }, seed: { type: "string", default: "7" } } });
const out = positionals[0] ?? ".";
const chrome = positionals[1] ?? "/usr/bin/google-chrome";
mkdirSync(out, { recursive: true });

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-swamp-"));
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

interface State {
  swamp: number;
  lilies: number;
  flowers: number;
  drooping: number;
  frogs: number;
  leaving: number;
}

async function profile(tablet: boolean): Promise<void> {
  const tail = tablet ? "-tablet" : "";
  const name = tablet ? "tablet" : "desktop";
  const context = await browser.newContext({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: tablet ? 1.5 : 1, hasTouch: tablet });
  const page: Page = await context.newPage();
  page.on("pageerror", (error) => check(false, `${name}: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error" && !/404|radius is NaN/.test(message.text())) check(false, `${name}: ${message.text()}`);
  });
  await page.goto(`${url}?seed=${values.seed}&ticks=20&fps=0&foxes=0`);
  await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
  const game = <T>(read: string): Promise<T> => page.evaluate(`(() => { const g = window.littleForest, m = g.meadow; return ${read}; })()`) as Promise<T>;
  const shot = async (stage: string): Promise<void> => {
    // Its drawing's clock runs a moment, so her walk is done and every droop has settled.
    await page.waitForTimeout(700);
    writeFileSync(path.join(out, `swamp-${stage}${tail}.jpg`), await page.screenshot({ type: "jpeg", quality: 88 }));
  };
  // The nearest slow bend to where she starts, and a spot on its bank.
  const bend = await game<{ x: number; y: number }>(`(() => { let best; for (let y = m.live.minY; y < m.live.maxY; y += 1) for (let x = m.live.minX; x < m.live.maxX; x += 1) {
    if (!m.river.slow(x + 0.5, y + 0.5)) continue;
    let many = 0; for (let j = -4; j <= 4; j += 1) for (let i = -3; i <= 3; i += 1) if (m.river.slow(x + i + 0.5, y + j + 0.5)) many += 1;
    const score = many - 0.4 * Math.hypot(x - 120, y - 120);
    if (best === undefined || score > best.score) best = { x: x + 0.5, y: y + 0.5, score };
  } return best; })()`);
  const stand = (x: number, y: number): Promise<number> => game(`(g.spirit.stand(${x}, ${y}), g.follow.jump(${x}, ${y}), 0)`);
  await stand(bend.x + (bend.x > 120 ? -4 : 4), bend.y + 1);
  await page.waitForTimeout(300);

  let lived = 0;
  const live = async (seconds: number, rains = true): Promise<void> => {
    for (let gone = 0; gone < seconds; gone += 30) {
      const raining = rains && lived % (4.5 * MINUTE) < 1.5 * MINUTE;
      await game(`(m.switchTo("${raining ? "rain" : "clear"}"), g.advance(${30 * TICK_HZ}), 0)`);
      lived += 30;
    }
  };
  // What is in her sight.
  const state = (): Promise<State> =>
    game(`(() => { const near = (x, y) => Math.abs(x - y - (g.follow.x - g.follow.y)) < 14 && Math.abs(x + y - g.follow.x - g.follow.y) < 11;
      let swamp = 0; for (let y = m.live.minY; y < m.live.maxY; y += 1) for (let x = m.live.minX; x < m.live.maxX; x += 1) if (near(x, y) && m.swamp[y * m.size + x] > 0.1) swamp += 1;
      const lilies = m.lilies.filter((l) => near(l.x, l.y)), frogs = g.frogs.frogs.filter((f) => near(f.x, f.y));
      return { swamp, lilies: lilies.length, flowers: lilies.filter((l) => l.flower > 0.5).length, drooping: lilies.filter((l) => l.health < 0.65).length, frogs: frogs.length, leaving: frogs.filter((f) => f.state >= 2).length }; })()`);
  const said = (now: State): string => `${name}, ${(lived / MINUTE).toFixed(1)} min: ${JSON.stringify(now)}`;
  // Fair weather for the picture.
  const clear = async (): Promise<void> => {
    await game(`(m.switchTo("clear"), g.advance(${TICK_HZ}), 0)`);
    await page.waitForTimeout(9000);
  };

  await live(7.5 * MINUTE);
  const before = await state();
  check(before.swamp === 0 && before.lilies === 0 && before.frogs === 0, `nothing yet: ${said(before)}`);
  await shot("1-before");
  await live(4 * MINUTE);
  const lilies = await state();
  check(lilies.swamp > 5 && lilies.lilies > 0 && lilies.flowers === 0 && lilies.frogs === 0, `swampy, and its first lilies: ${said(lilies)}`);
  await clear();
  await shot("2-first-lilies");
  await live(5 * MINUTE);
  const flowers = await state();
  check(flowers.lilies > lilies.lilies && flowers.flowers > 0, `more of them, and flowers: ${said(flowers)}`);
  await clear();
  await shot("3-flowers-and-frogs");
  await live(4 * MINUTE);
  const frogs = await state();
  check(frogs.frogs >= 2 && frogs.leaving === 0, `and frogs: ${said(frogs)}`);
  await clear();
  await shot("4-frogs");
  // A frog in the middle of a hop, close to.
  const hopping = await game<boolean>("(() => { for (let k = 0; k < 1200; k += 1) { g.advance(1); if (g.frogs.frogs.some((f) => f.hop > 0.4 && f.hop < 0.6)) return true; } return false; })()");
  check(hopping, `${name}: a frog hops`);
  await shot("5-hop");
  // A hollow of the land, with the most lilies near.
  const home = await game<{ x: number; y: number }>("({ x: g.spirit.x, y: g.spirit.y })");
  const hollow = await game<{ x: number; y: number } | undefined>("m.lilies.filter((l) => !m.river.within(l.x, l.y, 1.5)).map((l) => ({ x: l.x, y: l.y, many: m.lilies.filter((o) => Math.hypot(o.x - l.x, o.y - l.y) < 4).length })).sort((a, b) => b.many - a.many)[0]");
  if (hollow !== undefined) {
    await stand(hollow.x - 1, hollow.y + 3);
    await shot("6-hollow");
    await stand(home.x, home.y);
  }
  // No more rain: the river falls to a trickle.
  let dry: State | undefined;
  for (let k = 0; k < 40 && dry === undefined; k += 1) {
    await live(30, false);
    const now = await state();
    if (now.drooping > now.lilies / 2) dry = now;
  }
  check(dry !== undefined, `the river a trickle, its lilies droop: ${dry === undefined ? "never" : said(dry)}`);
  await shot("7-drooping");
  // The frogs live on by the hollows while those hold water, and go as they dry; she stands by the one that does.
  const leaver = await game<{ x: number; y: number } | undefined>(`(() => { m.switchTo("clear"); for (let k = 0; k < ${40 * MINUTE * TICK_HZ}; k += 1) { g.advance(1); const f = g.frogs.frogs.find((f) => f.state >= 2); if (f) return { x: f.x, y: f.y }; } })()`);
  check(leaver !== undefined, `${name}: a frog whose water has gone is sad, and leaves`);
  if (leaver !== undefined) {
    await stand(leaver.x - 1, leaver.y + 3);
    await shot("8-frog-sad");
    await stand(home.x, home.y);
  }
  // Till the last of the land's hollows is dry too, where the frogs may have moved to.
  let gone = await state();
  for (let k = 0; k < 90 && gone.lilies + gone.frogs > 0; k += 1) {
    await live(30, false);
    gone = await state();
  }
  check(gone.lilies === 0 && gone.frogs === 0, `and then are gone: ${said(gone)}`);
  await shot("9-gone");
  await context.close();
}

await Promise.all((["desktop", "tablet"] as const).filter((name) => values.profiles === undefined || values.profiles === name).map((name) => profile(name === "tablet")));
await browser.close();
await server.close();
rmSync(dist, { recursive: true, force: true });
if (failures.length > 0) {
  console.log(`\n${failures.length} check(s) failed`);
  process.exit(1);
}
console.log("\nevery check passed");
