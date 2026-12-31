// How slowly the rabbits warm to her in the game itself (ADR-0052 D1 to D3): builds it and opens it as she does, all desert, on a
// fixed seed, at 1280x800 with the mouse and at her tablet's size (1.5 device pixel ratio, touch), its clock run by the check.
//   alone: no hand on it, till a rabbit has curled up beside her: the minute each step was first seen, pictured.
//   taps: left alone till two rabbits are about her, for it is her standing and dancing that brings them; then a tap every four seconds
//   sending her on among them: they grow no fonder of her.
//
//   node packages/tablet/seen-fondness.ts [out dir] [chrome path]
//
// Writes fondness-<play>.jpg (with -tablet for the tablet's) and exits non-zero if a check fails. SEED=3 plays another forest; PARTS=taps
// plays only that. Some forty minutes of play a page, so a few minutes, all four pages at once.
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { build, preview } from "vite";

import { COMING, CURLS, NEARBY, SNIFFS, STARTLED, TRUST_STEPS, WATCHFUL, WATCHING } from "@little-forest/animals/rabbits";
import { openChrome } from "@little-forest/look-and-sound/capture-chrome";

const [WIDTH, HEIGHT] = [1280, 800];
const MOST_MINUTES = 60;
const TAPS_MINUTES = 12;
const out = process.argv[2] ?? ".";
const chrome = process.argv[3] ?? "/usr/bin/google-chrome";
mkdirSync(out, { recursive: true });

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-fondness-"));
await build({ root, logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const url = server.resolvedUrls?.local[0];
if (url === undefined) throw new Error("the preview server has no address");
const browser = await openChrome(chrome);
const failures: string[] = [];

// What tells each step, asked each tenth of a second of rabbits near enough to be on the screen with her.
const from = (step: number): number => TRUST_STEPS[step]!.from;
const STEPS: readonly (readonly [string, string])[] = [
  ["bolts", `is(${STARTLED})`],
  ["watches from a distance", `trust >= ${from(WATCHFUL)} && trust < ${from(NEARBY)} && is(${WATCHING})`],
  ["grazes near, no notice", `trust >= ${from(NEARBY)} && near.some((k) => rabbits.munching[k] === 1 && off(k) < 3.6)`],
  ["hops closer", `is(${COMING})`],
  ["sniffs her", `near.some((k) => rabbits.showing[k] === ${SNIFFS})`],
  ["curls up beside her", `near.some((k) => rabbits.showing[k] === ${CURLS})`],
];

async function seen(play: "alone" | "taps", touch: boolean): Promise<void> {
  const name = `${play}${touch ? "-tablet" : ""}`;
  const check = (ok: boolean, what: string): void => {
    console.log(`${ok ? "ok  " : "FAIL"} ${name}: ${what}`);
    if (!ok) failures.push(`${name}: ${what}`);
  };
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: touch ? 1.5 : 1, hasTouch: touch, isMobile: touch });
  // Held, the page draws only as it is run on; and `blind`, it runs on without the drawing itself (as seen-work.ts).
  await page.addInitScript(() => {
    const held = window as unknown as { held?: boolean; blind?: boolean; next: typeof requestAnimationFrame };
    const next = window.requestAnimationFrame.bind(window);
    held.next = next;
    window.requestAnimationFrame = (draw) => next((now) => (held.held === true ? undefined : draw(now)));
    const gl = WebGL2RenderingContext.prototype as unknown as Record<string, (...given: unknown[]) => void>;
    for (const call of ["drawArrays", "drawElements", "drawArraysInstanced", "drawElementsInstanced"]) {
      const real = gl[call]!;
      gl[call] = function (...given) {
        if (held.blind !== true) real.apply(this, given);
      };
    }
  });
  await page.goto(`${url}?seed=${process.env.SEED ?? 7}&ticks=0&opening`);
  await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
  const game = <T>(body: string): Promise<T> => page.evaluate((text) => new Function("g", text)((window as unknown as { littleForest: unknown }).littleForest), body) as Promise<T>;
  await game(`window.held = window.blind = true; for (let k = 0; k < 400 && (k < 10 || g.events.locked); k += 1) g.run(0.2, 10);
    g.tenths = 0; g.beside = 0; g.fell = false; g.was = 0;
    // Runs on till \`done\`, or this many tenths of a second have gone.
    g.play_on = (tenths, taps, done) => {
      const { rabbits, spirit } = g;
      for (let k = 0; k < tenths; k += 1) {
        // Every four seconds a tap, some way from her, round about the middle of the glade.
        if (taps && g.tenths % 40 === 0) { const a = g.tenths * 0.7, m = g.meadow.size / 2; g.play.tap({ x: m + 6 * Math.cos(a), y: m + 6 * Math.sin(a), flower: -1 }); }
        g.run(0.1, 10); g.tenths += 1;
        const off = (j) => Math.hypot(rabbits.x[j] - spirit.x, rabbits.y[j] - spirit.y);
        const near = []; for (let j = 0; j < rabbits.count; j += 1) if (off(j) < 8) near.push(j);
        if (near.length > 0) g.beside += 0.1;
        const { trust } = rabbits, is = (state) => near.some((j) => rabbits.state[j] === state);
        g.fell ||= trust < g.was; g.was = trust;
        if (done(rabbits, near, off, trust, is)) return true;
      }
      return false;
    };`);
  const frames: { shot: string; said: string }[] = [];
  const minute = async (): Promise<number> => (await game<number>("return g.tenths;")) / 600;
  const shoot = async (said: string): Promise<void> => {
    await game("window.blind = false; g.run(0.034, 30);");
    await page.evaluate(() => new Promise((done) => { const { next } = window as unknown as { next: typeof requestAnimationFrame }; next(() => next(done)); }));
    frames.push({ shot: (await page.screenshot({ type: "jpeg", quality: 85 })).toString("base64"), said });
    await game("window.blind = true;");
  };
  // A minute of play at a time, so no one call holds the page long.
  const till = async (minutes: number, done: string, taps = false): Promise<boolean> => {
    while ((await minute()) < minutes) if (await game<boolean>(`return g.play_on(600, ${taps}, (rabbits, near, off, trust, is) => ${done});`)) return true;
    return false;
  };
  if (play === "alone") {
    const came: number[] = [];
    for (const [what, tells] of STEPS) {
      if (!(await till(MOST_MINUTES, tells))) break;
      came.push(await minute());
      await shoot(`${came.at(-1)!.toFixed(1)} min: ${what}`);
    }
    const said = STEPS.map(([what], k) => `${what} ${came[k]?.toFixed(1) ?? "never"}`).join(", ");
    check(came.length === STEPS.length, `every step came, in minutes: ${said}`);
    check(came[3]! > 8 && came.at(-1)! > 25, "none comes to her early, and curling up is much later");
  } else {
    check(await till(MOST_MINUTES, "near.length >= 2"), "two rabbits are about her");
    const began = await minute();
    await shoot(`${began.toFixed(1)} min: the taps begin`);
    // The first tap is up to four seconds off.
    const was = await game<number>("g.play_on(50, true, () => false); g.beside = 0; return g.rabbits.trust;");
    for (const at of [3, 7, TAPS_MINUTES]) {
      await till(began + at, "false", true);
      await shoot(`${at} min of taps`);
    }
    const { trust, beside } = await game<{ trust: number; beside: number }>("return { trust: g.rabbits.trust, beside: g.beside };");
    check(beside > 60 && trust <= was + 0.5, `${TAPS_MINUTES} minutes of taps, a rabbit near her for ${beside.toFixed(0)} s of them, and they are no fonder of her (${was.toFixed(1)} s, then ${trust.toFixed(1)} s)`);
  }
  check(!(await game<boolean>("return g.fell;")), "it never fell");
  const [across, width, height] = [play === "alone" ? 3 : 2, 640, 400];
  const sheet = await browser.newPage({ viewport: { width: across * width, height: Math.ceil(frames.length / across) * height } });
  await sheet.setContent(`<body style="margin:0;display:flex;flex-wrap:wrap;font:bold 18px sans-serif;color:#fff">${frames.map(({ shot, said }) => `<div style="position:relative;width:${width}px;height:${height}px"><img style="width:100%" src="data:image/jpeg;base64,${shot}"><span style="position:absolute;left:8px;bottom:6px;text-shadow:0 0 4px #000">${said}</span></div>`).join("")}</body>`);
  await sheet.screenshot({ path: path.join(out, `fondness-${name}.jpg`), type: "jpeg", quality: 84 });
  await sheet.close();
  await page.close();
}

const parts = (process.env.PARTS ?? "alone,taps").split(",") as ("alone" | "taps")[];
await Promise.all(parts.flatMap((part) => [seen(part, false), seen(part, true)]));
await browser.close();
await server.close();
rmSync(dist, { recursive: true, force: true });
if (failures.length > 0) {
  console.log(`\n${failures.length} check(s) failed: ${failures.join("; ")}`);
  process.exit(1);
}
console.log("\nevery check passed");
