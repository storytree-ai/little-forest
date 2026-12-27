// The fish and the heron, as seen (ADR-0040 D7): builds the game and opens it at 1280x800 on the desktop and at her tablet's 1.5 pixel
// ratio, the meadow held, with her beside a slow bend of the river, rained on now and again as in seen-swamp.ts. It shoots the
// flood with no fish in it, the river once it has lasted with its fish, one leaping, and a heron's visit part by part: flying in, standing, the
// strike, its catch in its bill, and flying off. Then it lives on for `--long` minutes and counts frogs and fish: neither is ever
// wiped out by the herons. Last, with no more rain, the fish as their water goes.
//
//   node packages/tablet/seen-water-life.ts [out dir] [chrome path] [--profiles desktop|tablet] [--seed 7] [--long 20]
//
// Writes water-life-*.jpg (with -tablet for the tablet's), and exits non-zero if a check fails.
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
const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { profiles: { type: "string" }, seed: { type: "string", default: "7" }, long: { type: "string", default: "20" } },
});
const out = positionals[0] ?? ".";
const chrome = positionals[1] ?? "/usr/bin/google-chrome";
mkdirSync(out, { recursive: true });

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-water-life-"));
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
  // `near`, its middle, twice as close, for what is small.
  const shot = async (stage: string, near?: { x: number; y: number }): Promise<void> => {
    writeFileSync(path.join(out, `water-life-${stage}${tail}.jpg`), await page.screenshot({ type: "jpeg", quality: 88 }));
    if (near === undefined) return;
    const [w, h] = [420, 300];
    const clip = { x: Math.min(WIDTH - w, Math.max(0, near.x - w / 2)), y: Math.min(HEIGHT - h, Math.max(0, near.y - h / 2)), width: w, height: h };
    writeFileSync(path.join(out, `water-life-${stage}-close${tail}.jpg`), await page.screenshot({ type: "jpeg", quality: 92, clip }));
  };
  // Where (x, y) of the meadow is on the screen: the camera looks down 50 degrees from the corner, 22 cells across.
  const screen = async (at: { x: number; y: number }): Promise<{ x: number; y: number }> => {
    const { x, y } = await game<{ x: number; y: number }>("({ x: g.follow.x, y: g.follow.y })");
    const [dx, dy, cell] = [at.x - x, at.y - y, WIDTH / 22];
    return { x: WIDTH / 2 + (dx - dy) * Math.SQRT1_2 * cell, y: HEIGHT / 2 + (dx + dy) * Math.SQRT1_2 * Math.sin((50 * Math.PI) / 180) * cell };
  };
  // The nearest slow bend to where she starts, and a spot on its bank.
  const bend = await game<{ x: number; y: number }>(`(() => { let best; for (let y = m.live.minY; y < m.live.maxY; y += 1) for (let x = m.live.minX; x < m.live.maxX; x += 1) {
    if (!m.river.slow(x + 0.5, y + 0.5)) continue;
    let many = 0; for (let j = -4; j <= 4; j += 1) for (let i = -3; i <= 3; i += 1) if (m.river.slow(x + i + 0.5, y + j + 0.5)) many += 1;
    const score = many - 0.4 * Math.hypot(x - 120, y - 120);
    if (best === undefined || score > best.score) best = { x: x + 0.5, y: y + 0.5, score };
  } return best; })()`);
  await game(`(g.spirit.stand(${bend.x + (bend.x > 120 ? -4 : 4)}, ${bend.y + 1}), g.follow.jump(${bend.x + (bend.x > 120 ? -4 : 4)}, ${bend.y + 1}), 0)`);
  await page.waitForTimeout(300);

  let lived = 0;
  interface State {
    fish: number;
    frogs: number;
    caught: number;
  }
  // Lives on, rained on for a minute and a half in every four and a half, and tells the fewest of either and what was caught.
  const live = async (seconds: number, rains = true): Promise<State> => {
    const all: State = { fish: Infinity, frogs: Infinity, caught: 0 };
    for (let gone = 0; gone < seconds; gone += 30) {
      const raining = rains && lived % (4.5 * MINUTE) < 1.5 * MINUTE;
      const now = await game<State>(`(() => { m.switchTo("${raining ? "rain" : "clear"}"); let caught = 0, held; const s = { fish: Infinity, frogs: Infinity };
        for (let k = 0; k < ${30 * TICK_HZ}; k += 1) { g.advance(1); s.fish = Math.min(s.fish, g.fish.fish.length); s.frogs = Math.min(s.frogs, g.frogs.frogs.length); const prey = g.herons.heron?.prey; if (prey && !held) caught += 1; held = prey; }
        return { ...s, caught }; })()`);
      all.fish = Math.min(all.fish, now.fish);
      all.frogs = Math.min(all.frogs, now.frogs);
      all.caught += now.caught;
      lived += 30;
    }
    return all;
  };
  const clear = async (): Promise<void> => {
    await game(`(m.switchTo("clear"), g.advance(${TICK_HZ}), 0)`);
    await page.waitForTimeout(7000);
  };
  const said = (): string => `${name}, ${(lived / MINUTE).toFixed(1)} min`;

  await live(4 * MINUTE);
  const flood = await game<{ open: number; fish: number }>("({ open: m.open.reduce((sum, open) => sum + open, 0), fish: g.fish.fish.length })");
  check(flood.open > 150 && flood.fish === 0, `${said()}: ${flood.open} cells of water, none of it lasting yet, and ${flood.fish} fish`);
  await shot("1-flood");
  await live(8 * MINUTE);
  const swims = await game<{ fish: number; young: boolean }>(`({ fish: g.fish.fish.length, young: g.fish.fish.every((f) => m.lasted[Math.floor(f.y) * m.size + Math.floor(f.x)] >= 480 || m.river.within(f.x, f.y)) })`);
  check(swims.fish >= 3 && swims.young, `${said()}: ${swims.fish} fish, all in water that has lasted`);
  await clear();
  // Runs the game on with its drawing till `what` holds, for `most` seconds.
  const until = async (what: string, most: number): Promise<boolean> => game<boolean>(`(() => { for (let k = 0; k < ${most * 10}; k += 1) { g.run(0.1, 30); const h = g.herons.heron, f = g.fish.fish; if (${what}) return true; } return false; })()`);
  const seen = "Math.abs(f.x - f.y - g.follow.x + g.follow.y) < 12 && Math.abs(f.x + f.y - g.follow.x - g.follow.y) < 9";
  const fishAt = (): Promise<{ x: number; y: number } | undefined> => game(`g.fish.fish.filter((f) => ${seen}).sort((a, b) => b.growth - a.growth).map(({ x, y }) => ({ x, y }))[0]`);
  const one = await fishAt();
  await shot("2-fish", one && (await screen(one)));
  if (await until(`f.some((f) => f.leap > 0.4 && f.leap < 0.65 && ${seen})`, 90)) {
    const leaper = await game<{ x: number; y: number }>("g.fish.fish.filter((f) => f.leap > 0.3).map(({ x, y }) => ({ x, y }))[0]");
    await shot("3-leap", await screen(leaper));
  } else check(false, `${name}: no fish leapt in her sight`);

  // The heron, part by part.
  let came = false;
  for (let k = 0; k < 60 && !came; k += 1) {
    came = await game<boolean>(`(() => { for (let k = 0; k < 300; k += 1) { if (g.herons.heron) return true; g.advance(1); } return false; })()`);
    lived += 30;
  }
  check(came, `${said()}: a heron comes`);
  const heronAt = async (): Promise<{ x: number; y: number }> => {
    const at = await game<{ x: number; y: number; high: number }>("({ x: g.herons.heron.x, y: g.herons.heron.y, high: g.herons.heron.high })");
    const on = await screen(at);
    return { x: on.x, y: on.y - (at.high + 0.7) * Math.cos((50 * Math.PI) / 180) * (WIDTH / 22) };
  };
  for (const [stage, what, most] of [
    ["4-heron-comes", "h && h.state === 0 && h.high < 3.2 && h.high > 1.4", 30],
    ["5-heron-stands", "h && h.state === 1 && h.stood > 3", 30],
    ["6-heron-strikes", "h && h.state === 3 && h.through > 0.6", 100],
    ["7-heron-catch", "h && h.state === 4 && h.through > 0.12", 60],
    ["8-heron-goes", "h && h.state === 5 && h.high > 1", 60],
  ] as const) {
    const ok = await until(what, most);
    check(ok, `${name}: ${stage.slice(2)}`);
    if (ok) await shot(stage, await heronAt());
  }

  const long = await live(Number(values.long) * MINUTE);
  check(long.caught > 0 && long.fish >= 2, `${said()}: in ${values.long} minutes herons caught ${long.caught}, and there were never fewer than ${long.fish} fish; frogs, ${long.frogs}`);
  // No more rain: the river falls to a trickle.
  let sad: { x: number; y: number } | undefined;
  for (let k = 0; k < 120 && sad === undefined; k += 1) {
    sad = await game<{ x: number; y: number } | undefined>(`(() => { m.switchTo("clear"); for (let k = 0; k < 100; k += 1) { g.advance(1); const s = g.fish.fish.filter((f) => f.state === 1 && f.sad < 6 && ${seen}); if (s.length) return { x: s[0].x, y: s[0].y }; } })()`);
    lived += 10;
  }
  check(sad !== undefined, `${said()}: a fish whose water is going shows it`);
  if (sad !== undefined) {
    // The drawing's clock is held by run() since the leap: on a little, so its colours have dulled.
    await game("(g.run(2.5), 0)");
    await shot("9-fish-sad", await screen(sad));
  }
  await live(4 * MINUTE, false);
  const left = await game<{ river: number; heron: boolean }>("({ river: g.fish.fish.filter((f) => m.river.within(f.x, f.y)).length, heron: g.herons.heron !== undefined })");
  check(left.river === 0, `${said()}: ${left.river} fish left in the river, a trickle`);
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
