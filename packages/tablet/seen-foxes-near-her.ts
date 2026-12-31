// The foxes and her after the first scene, as seen (ADR-0052 D6; contracts 4.10 to 4.13): builds the game and opens it on a fixed seed with
// the meadow held, at 1280x800, at her tablet's size (1.5 device pixel ratio, touch) and three times nearer, all at once. Rabbits are
// brought in round her, foxes den near and the first scene goes by undrawn; then the game is run on frame by frame, a strip for each: one
// tries for a rabbit near her, the rabbits gather round her, and she shoos it off; then one comes to see her, from far off, nearer, and close by
// her, their fondness set on to each step between strips. How long the steps take in play is `pnpm balance "foxes and rabbits, and her safe space"`.
//
//   node packages/tablet/seen-foxes-near-her.ts [out dir] [chrome path] [--size desktop|tablet|close]
//
// Writes foxes-near-her-<what>.jpg (with -tablet for the tablet's and -close for the near one), and exits non-zero if a check fails.
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { build, preview } from "vite";

import { FOX_FOND_STEPS, SAFE_WITHIN, SHOOED, STALKING, VISITING } from "@little-forest/animals/foxes";
import { GATHERED, WARY } from "@little-forest/animals/rabbits";
import { openChrome } from "@little-forest/look-and-sound/capture-chrome";

const [WIDTH, HEIGHT] = [1280, 800];
// What each picture shows of the screen, about her in its middle, and how large, and how many stand in a row.
const [WIDE, HIGH, SHOWN, ACROSS, FRAMES] = [840, 600, 0.5, 4, 8];
const { positionals, values } = parseArgs({ allowPositionals: true, options: { size: { type: "string" } } });
const out = positionals[0] ?? ".";
mkdirSync(out, { recursive: true });

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-foxes-near-her-"));
await build({ root, logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const url = server.resolvedUrls?.local[0];
if (url === undefined) throw new Error("the preview server has no address");
const chrome = positionals[1] ?? "/usr/bin/google-chrome";
const browser = await openChrome(chrome);
const failures: string[] = [];

async function seen(name: string, { scale = 1, nearer = 1, touch = false }): Promise<void> {
  const page = await browser.newPage({ viewport: { width: WIDTH * nearer, height: HEIGHT * nearer }, deviceScaleFactor: scale, hasTouch: touch, isMobile: touch });
  const check = (ok: boolean, what: string): void => {
    console.log(`${ok ? "ok  " : "FAIL"} ${name.slice(1) || "desktop"}: ${what}`);
    if (!ok) failures.push(`${name.slice(1) || "desktop"}: ${what}`);
  };
  page.on("pageerror", (error) => check(false, `the page threw: ${error.message}`));
  // Once held, the page draws only as it is run on.
  await page.addInitScript(() => {
    const next = window.requestAnimationFrame.bind(window);
    const held = window as unknown as { held?: boolean; next: typeof next };
    held.next = next;
    window.requestAnimationFrame = (draw) => next((now) => (held.held === true ? undefined : draw(now)));
  });
  await page.goto(`${url}?seed=7&ticks=0&work`);
  await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
  const game = <T>(body: string): Promise<T> => page.evaluate((text) => new Function("g", text)((window as unknown as { littleForest: unknown }).littleForest), body) as Promise<T>;
  await game(`window.held = true; const { meadow: m, rabbits, foxes, spirit } = g;
    m.switchTo("clear");
    for (let k = 0; k < 10; k += 1) rabbits.crowdIn(spirit.x + (2 + k % 3) * Math.cos(k * 0.63), spirit.y + (2 + k % 3) * Math.sin(k * 0.63));
    g.off = (one) => Math.hypot(one.x - spirit.x, one.y - spirit.y);
    g.on = (seconds) => { for (let k = 0; k < seconds * 20; k += 1) g.run(0.05, 20); };
    // Kept well, unseen: lush round her, no rabbit thirsty, and rabbits enough for a fox to stay.
    g.keep = () => {
      if (m.ticks % 50 === 0) { const k = m.ticks / 50; m.green(spirit.x + 7 * Math.cos(k * 2.4), spirit.y + 7 * Math.sin(k * 2.4)); rabbits.thirst.fill(0); }
      if (rabbits.count < 9 && m.ticks % 20 === 0) rabbits.crowdIn(spirit.x + 3 * Math.cos(m.ticks), spirit.y + 3 * Math.sin(m.ticks));
      g.advance(1);
    };
    g.fox = () => foxes.foxes.find((f) => f.state === ${SHOOED} || f.state === ${VISITING}) ?? foxes.foxes[0];
    g.tell = () => { const f = g.fox(); return { state: f?.state, off: f && g.off(f), doing: g.work.doing, gathered: Array.from(rabbits.state.slice(0, rabbits.count)).filter((s) => s === ${GATHERED}).length, wary: Array.from(rabbits.state.slice(0, rabbits.count)).filter((s) => s === ${WARY}).length, rabbits: rabbits.count }; };`);
  const till = async (so: string, what: string): Promise<void> => check(await game<boolean>(`for (let k = 0; k < 6000; k += 1) { if (${so}) return true; g.keep(); } return false;`), what);
  await till("g.foxes.scene !== undefined", "the first fox's scene comes");
  await till("g.foxes.taken === 1 && g.foxes.scene === undefined", "and goes by");
  const drawn = (): Promise<unknown> => page.evaluate(() => new Promise((done) => { const { next } = window as unknown as { next: typeof requestAnimationFrame }; next(() => next(done as () => void)); }));
  const clip = { x: ((WIDTH - WIDE) / 2) * nearer, y: ((HEIGHT - HIGH) / 2 - 30) * nearer, width: WIDE * nearer, height: HIGH * nearer };
  interface Seen { state?: number; off?: number; doing: string; gathered: number; wary: number; rabbits: number }
  const strip = async (what: string, apart: number): Promise<Seen[]> => {
    const [shots, told]: [string[], Seen[]] = [[], []];
    for (let frame = 0; frame < FRAMES; frame += 1) {
      await drawn();
      shots.push((await page.screenshot({ clip, type: "jpeg", quality: 88 })).toString("base64"));
      told.push(await game<Seen>(`const said = g.tell(); g.on(${apart}); return said;`));
    }
    const size = SHOWN * scale * (nearer > 1 ? 1.5 : 1);
    const [width, height] = [WIDE * size, HIGH * size];
    const sheet = await browser.newPage({ viewport: { width: ACROSS * width, height: Math.ceil(FRAMES / ACROSS) * height } });
    await sheet.setContent(`<body style="margin:0;display:flex;flex-wrap:wrap;font:bold 14px sans-serif;color:#fff">${shots.map((shot, k) => `<div style="position:relative;width:${width}px;height:${height}px"><img style="width:100%" src="data:image/jpeg;base64,${shot}"><span style="position:absolute;right:6px;bottom:4px;text-shadow:0 0 3px #000">${(k * apart).toFixed(1)} s</span></div>`).join("")}</body>`);
    await sheet.screenshot({ path: path.join(out, `foxes-near-her-${what}${name}.jpg`), type: "jpeg", quality: 82 });
    await sheet.close();
    return told;
  };
  const screen = async (what: string): Promise<void> => {
    if (nearer > 1) return;
    await drawn();
    await page.screenshot({ path: path.join(out, `foxes-near-her-screen-${what}${name}.jpg`), type: "jpeg", quality: 82 });
  };

  // One tries: hungry, and the grass round her full of rabbits.
  await game("for (const f of g.foxes.foxes) { f.hunger = 400; f.rests = 0; f.calls = 1000; }");
  await till(`g.foxes.foxes.some((f) => f.state === ${STALKING} && f.tries && g.off(f) < 8)`, "a fox tries for a rabbit near her");
  await game("g.on(0.6);");
  const shooed = await strip("1-shooed", 0.8);
  check(shooed.some(({ state }) => state === SHOOED), `it stops as she sees it (${shooed.map(({ off = 0 }) => off.toFixed(1)).join(", ")} cells off)`);
  check(shooed.some(({ doing }) => doing === "shoos"), "she runs at it");
  check(shooed.at(-1)!.off! > SAFE_WITHIN, "and it is off home");
  check(Math.max(...shooed.map(({ gathered }) => gathered)) >= 3, `the rabbits gather round her (${Math.max(...shooed.map(({ gathered }) => gathered))})`);
  check(shooed.every(({ wary, rabbits }) => wary === 0 && rabbits === shooed[0]!.rabbits), "none is frightened, or lost");

  // It comes to see her, at each step of its fondness.
  for (const [step, what] of ["2-looks-on", "3-sits-nearer", "4-sits-by-her"].entries()) {
    const { from, keeps } = FOX_FOND_STEPS[step]!;
    await game(`g.foxes.growFond(${from}); for (const f of g.foxes.foxes) { f.hunger = 0; f.calls = 0; }`);
    await till(`g.foxes.foxes.every((f) => f.state !== ${VISITING})`, "none is with her");
    await game("for (const f of g.foxes.foxes) f.calls = 0;");
    await till(`g.foxes.foxes.some((f) => f.state === ${VISITING} && g.off(f) < ${keeps + 3})`, `step ${step}: a fox comes to see her`);
    // She has only just come to where she stands, and strolls on after the strip.
    await game("g.work.startOver();");
    const visit = await strip(what, 0.9);
    const nearest = Math.min(...visit.map(({ off = Infinity }) => off));
    check(Math.abs(nearest - keeps) < 1.6 && visit.at(-1)!.state === VISITING, `and sits ${nearest.toFixed(1)} cells from her`);
    check(visit.every(({ wary }) => wary === 0), "and hunts nothing");
    await screen(what);
  }
  await page.close();
}

const sizes = { desktop: () => seen("", {}), tablet: () => seen("-tablet", { scale: 1.5, touch: true }), close: () => seen("-close", { nearer: 3 }) };
await Promise.all(Object.entries(sizes).filter(([name]) => values.size === undefined || values.size === name).map(([, size]) => size()));
await browser.close();
await server.close();
rmSync(dist, { recursive: true, force: true });
if (failures.length > 0) {
  console.log(`\n${failures.length} check(s) failed: ${failures.join("; ")}`);
  process.exit(1);
}
console.log("\nevery check passed");
