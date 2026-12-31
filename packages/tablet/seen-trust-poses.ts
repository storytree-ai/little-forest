// What the rabbits' bodies tell of their trust, as seen (ADR-0047 D4, D5): builds the game and opens it on a fixed seed with
// the meadow held, at 1280x800, at her tablet's size (1.5 device pixel ratio, touch) and three times nearer, all at once.
// Three rabbits, one of them young, are set out in a green glade by her, their grass and water kept by hand; she stands
// still, and at each step of their trust the game is run on frame by frame as they show it: one stands up on its back legs;
// one sniffs her and rubs its chin on her; one leaps for joy, one flops on its side, and one curls up beside her.
//
//   node packages/tablet/seen-trust-poses.ts [out dir] [chrome path]
//
// Writes pose-<what>.jpg (with -tablet for the tablet's and -close for the near one), a strip for each, cut from the screen
// at its own size, and pose-screen.jpg, the whole screen; exits non-zero if a check fails. Under a minute.
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { build, preview } from "vite";

import { BONDED, CURIOUS, CURLS, FLOPS, LEAPS, RUBS, SNIFFS, STANDS_UP, TRUST_STEPS, TRUSTING } from "@little-forest/animals/rabbits";
import { openChrome } from "@little-forest/look-and-sound/capture-chrome";

const [WIDTH, HEIGHT] = [1280, 800];
// What each picture shows of the screen, about her in its middle, and how many stand in a row.
const [WIDE, HIGH, ACROSS] = [240, 200, 6];
const out = process.argv[2] ?? ".";
const chrome = process.argv[3] ?? "/usr/bin/google-chrome";
mkdirSync(out, { recursive: true });

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-poses-"));
await build({ root, logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const url = server.resolvedUrls?.local[0];
if (url === undefined) throw new Error("the preview server has no address");
const browser = await openChrome(chrome);

const failures: string[] = [];

async function seen(name: string, { scale = 1, nearer = 1, touch = false }): Promise<void> {
  const page = await browser.newPage({ viewport: { width: WIDTH * nearer, height: HEIGHT * nearer }, deviceScaleFactor: scale, hasTouch: touch, isMobile: touch });
  // Once held, the page draws only as it is run on: drawn twice at one moment, a rabbit is at once whole in its new pose.
  await page.addInitScript(() => {
    const next = window.requestAnimationFrame.bind(window);
    const held = window as unknown as { held?: boolean; next: typeof next };
    held.next = next;
    window.requestAnimationFrame = (draw) => next((now) => (held.held === true ? undefined : draw(now)));
  });
  await page.goto(`${url}?seed=7&ticks=0&foxes=0`);
  await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
  const game = <T>(body: string): Promise<T> => page.evaluate((text) => new Function("g", text)((window as unknown as { littleForest: unknown }).littleForest), body) as Promise<T>;
  // The clear ground nearest the middle that has room for them all, her on it, and the rabbits on the side toward the camera.
  await game(`const { meadow, rabbits } = g; const m = meadow.size / 2;
    g.keep = () => { meadow.grass.fill(0.9); meadow.ground.fill(1); rabbits.thirst.fill(0); };
    g.keep(); g.showBees(false);
    g.spirit.stand(m, m); g.follow.jump(m, m);
    for (const [x, y] of [[-1, 2.6], [2.8, -1], [2.6, 2.6]]) { const at = meadow.room(m + x, m + y, 0.5); rabbits.crowdIn(at.x, at.y); }`);
  const showing = (): Promise<number[]> => game<number[]>("return Array.from(g.rabbits.showing.slice(0, g.rabbits.count));");
  // Runs on, unseen, till they trust her this much; then till one begins to show this.
  const till = async (step: number, what: number): Promise<void> => {
    await game(`if (g.rabbits.trust < ${TRUST_STEPS[step]!.from}) g.rabbits.growFond(${TRUST_STEPS[step]!.from});`);
    const found = await game<boolean>(`for (let k = 0; k < 1200; k += 1) {
      g.keep(); g.run(0.05, 40);
      for (let r = 0; r < g.rabbits.count; r += 1) if (g.rabbits.showing[r] === ${what} && g.rabbits.shown[r] < 0.05) return true;
    } return false;`);
    if (!found) failures.push(`${name || "desktop"}: none showed ${what}`);
  };
  const clip = { x: ((WIDTH - WIDE) / 2) * nearer, y: ((HEIGHT - HIGH) / 2) * nearer, width: WIDE * nearer, height: HIGH * nearer };
  const strip = async (what: string, frames: number, apart: number): Promise<Set<number>> => {
    const [shots, saw]: [string[], Set<number>] = [[], new Set()];
    for (let frame = 0; frame < frames; frame += 1) {
      for (const one of await showing()) saw.add(one);
      await page.evaluate(() => new Promise((done) => { const { next } = window as unknown as { next: typeof requestAnimationFrame }; next(() => next(done)); }));
      shots.push((await page.screenshot({ clip, type: "jpeg", quality: 90 })).toString("base64"));
      await game(`g.keep(); g.run(${apart}, 60);`);
    }
    // At the size of the screen's own pixels; the near one at two thirds of its.
    const [width, height] = [WIDE * scale * (nearer > 1 ? 2 : 1), HIGH * scale * (nearer > 1 ? 2 : 1)];
    const sheet = await browser.newPage({ viewport: { width: ACROSS * width, height: Math.ceil(frames / ACROSS) * height } });
    await sheet.setContent(`<body style="margin:0;display:flex;flex-wrap:wrap;font:bold 14px sans-serif;color:#fff">${shots.map((shot, k) => `<div style="position:relative;width:${width}px;height:${height}px"><img style="width:100%" src="data:image/jpeg;base64,${shot}"><span style="position:absolute;right:6px;bottom:4px;text-shadow:0 0 3px #000">${(k * apart).toFixed(2)} s</span></div>`).join("")}</body>`);
    await sheet.screenshot({ path: path.join(out, `pose-${what}${name}.jpg`), type: "jpeg", quality: 85 });
    await sheet.close();
    return saw;
  };
  const check = (saw: Set<number>, wanted: number[], what: string): void => {
    const ok = wanted.every((one) => saw.has(one));
    console.log(`${ok ? "ok  " : "FAIL"} ${name.slice(1) || "desktop"}: ${what}`);
    if (!ok) failures.push(what);
  };

  await game("window.held = true; g.run(1.2, 20);");
  await till(CURIOUS, STANDS_UP);
  check(await strip("1-stands-up", 18, 0.25), [STANDS_UP], "curious, one stops and stands up on its back legs");
  // From here on, one of them young.
  await game("g.rabbits.grown[2] = 0.1;");
  await till(TRUSTING, SNIFFS);
  check(await strip("2-sniffs-and-rubs", 18, 0.3), [SNIFFS, RUBS], "trusting, one sniffs her, then rubs its chin on her");
  await till(BONDED, LEAPS);
  check(await strip("3-leaps", 24, 0.05), [LEAPS], "bonded, one leaps for joy");
  await till(BONDED, FLOPS);
  check(await strip("4-flops", 18, 0.1), [FLOPS], "bonded, one flops on its side by her");
  await till(BONDED, CURLS);
  check(await strip("5-curls-up", 12, 0.3), [CURLS], "bonded, one curls up beside her");
  if (nearer === 1) await page.screenshot({ path: path.join(out, `pose-screen${name}.jpg`), type: "jpeg", quality: 85 });
  await page.close();
}

await Promise.all([seen("", {}), seen("-tablet", { scale: 1.5, touch: true }), seen("-close", { nearer: 3 })]);
await browser.close();
await server.close();
rmSync(dist, { recursive: true, force: true });
if (failures.length > 0) {
  console.log(`\n${failures.length} check(s) failed: ${failures.join("; ")}`);
  process.exit(1);
}
console.log("\nevery check passed");
