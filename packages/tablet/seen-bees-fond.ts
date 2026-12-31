// The bees and butterflies grow fond of her, as seen (ADR-0052 D1 to D3, D5; contract 2.4): builds the game and opens it on a fixed
// seed with the meadow held, at 1280x800, at her tablet's size (1.5 device pixel ratio, touch) and three times nearer, all at once.
// She stands among flowers in bloom with four bees and four butterflies at work round her, and the game is run on frame by frame, a
// strip for each step, their fondness set on to it between strips: they keep off her; they are at the flowers close by her; a bee
// circles her, then settles on her hair; a butterfly circles her, then comes to her hand as she sits. A real tap sends the bee off.
// How long the steps take in play is `pnpm balance "bees and butterflies grow fond of her"`.
//
//   node packages/tablet/seen-bees-fond.ts [out dir] [chrome path]
//
// Writes bees-fond-<what>.jpg (with -tablet for the tablet's and -close for the near one), and exits non-zero if a check fails.
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { build, preview } from "vite";

import { BEE, type BeeKind, BUTTERFLY, CIRCLING, FOND_STEPS, SETTLED } from "@little-forest/animals/bees";
import { openChrome } from "@little-forest/look-and-sound/capture-chrome";

const [WIDTH, HEIGHT] = [1280, 800];
// What each picture shows of the screen, about her in its middle, and how many stand in a row.
const [WIDE, HIGH, ACROSS] = [320, 240, 4];
const FRAMES = 8;
const out = process.argv[2] ?? ".";
const chrome = process.argv[3] ?? "/usr/bin/google-chrome";
mkdirSync(out, { recursive: true });

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-bees-fond-"));
await build({ root, logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const url = server.resolvedUrls?.local[0];
if (url === undefined) throw new Error("the preview server has no address");
const browser = await openChrome(chrome);
const failures: string[] = [];

async function seen(name: string, { scale = 1, nearer = 1, touch = false }): Promise<void> {
  const page = await browser.newPage({ viewport: { width: WIDTH * nearer, height: HEIGHT * nearer }, deviceScaleFactor: scale, hasTouch: touch, isMobile: touch });
  const check = (ok: boolean, what: string): void => {
    console.log(`${ok ? "ok  " : "FAIL"} ${name.slice(1) || "desktop"}: ${what}`);
    if (!ok) failures.push(`${name.slice(1) || "desktop"}: ${what}`);
  };
  // Once held, the page draws only as it is run on.
  await page.addInitScript(() => {
    const next = window.requestAnimationFrame.bind(window);
    const held = window as unknown as { held?: boolean; next: typeof next };
    held.next = next;
    window.requestAnimationFrame = (draw) => next((now) => (held.held === true ? undefined : draw(now)));
  });
  await page.goto(`${url}?seed=7&ticks=0&foxes=0`);
  await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
  const game = <T>(body: string): Promise<T> => page.evaluate((text) => new Function("g", text)((window as unknown as { littleForest: unknown }).littleForest), body) as Promise<T>;
  await game(`window.held = true; const { meadow, bees, spirit, follow } = g; const m = meadow.size / 2;
    spirit.stand(m, m); follow.jump(m, m);
    for (let k = 0; k < 26; k += 1) { const away = 1 + k / 26 * 4.6, turn = k * 2.4; const f = meadow.crowdIn(m + away * Math.cos(turn), m + away * Math.sin(turn), 0); if (f >= 0) meadow.flowerGrowth[f] = meadow.flowerHealth[f] = 1; }
    for (let k = 0; k < 8; k += 1) { const bee = bees.crowdIn(m + 4 * Math.cos(k * 0.8), m + 4 * Math.sin(k * 0.8)); bees.kind[bee] = k % 2; }
    g.keep = () => { meadow.ground.fill(1); meadow.grass.fill(0.6); };
    g.off = (kind) => { const all = []; for (let k = 0; k < bees.count; k += 1) if (bees.kind[k] === kind) all.push(Math.hypot(bees.x[k] - spirit.x, bees.y[k] - spirit.y)); return all; };
    g.is = (kind, state) => [...Array(bees.count).keys()].some((k) => bees.kind[k] === kind && bees.state[k] === state);
    g.on = (seconds) => { for (let k = 0; k < seconds * 20; k += 1) { g.keep(); g.run(0.05, 20); } };
    g.keep(); g.run(0.1);`);
  const fond = (kind: BeeKind, step: number): Promise<void> => game(`g.bees.growFond(${kind}, ${FOND_STEPS[kind][step]!.from});`);
  // Runs on, unseen, till this is so.
  const till = async (so: string, what: string): Promise<void> => check(await game<boolean>(`for (let k = 0; k < 2400; k += 1) { if (${so}) return true; g.on(0.05); } return false;`), what);
  const drawn = (): Promise<unknown> => page.evaluate(() => new Promise((done) => { const { next } = window as unknown as { next: typeof requestAnimationFrame }; next(() => next(done as () => void)); }));
  const clip = { x: ((WIDTH - WIDE) / 2) * nearer, y: ((HEIGHT - HIGH) / 2 - 30) * nearer, width: WIDE * nearer, height: HIGH * nearer };
  // A strip, and what \`tell\` said at each frame of it.
  const strip = async <T>(what: string, apart: number, tell: string): Promise<T[]> => {
    const [shots, told]: [string[], T[]] = [[], []];
    for (let frame = 0; frame < FRAMES; frame += 1) {
      await drawn();
      shots.push((await page.screenshot({ clip, type: "jpeg", quality: 88 })).toString("base64"));
      told.push(await game<T>(`const said = ${tell}; g.on(${apart}); return said;`));
    }
    const [width, height] = [WIDE * scale * (nearer > 1 ? 1.75 : 1), HIGH * scale * (nearer > 1 ? 1.75 : 1)];
    const sheet = await browser.newPage({ viewport: { width: ACROSS * width, height: Math.ceil(FRAMES / ACROSS) * height } });
    await sheet.setContent(`<body style="margin:0;display:flex;flex-wrap:wrap;font:bold 14px sans-serif;color:#fff">${shots.map((shot, k) => `<div style="position:relative;width:${width}px;height:${height}px"><img style="width:100%" src="data:image/jpeg;base64,${shot}"><span style="position:absolute;right:6px;bottom:4px;text-shadow:0 0 3px #000">${(k * apart).toFixed(1)} s</span></div>`).join("")}</body>`);
    await sheet.screenshot({ path: path.join(out, `bees-fond-${what}${name}.jpg`), type: "jpeg", quality: 82 });
    await sheet.close();
    return told;
  };
  const screen = async (what: string): Promise<void> => {
    if (nearer > 1) return;
    await drawn();
    await page.screenshot({ path: path.join(out, `bees-fond-screen-${what}${name}.jpg`), type: "jpeg", quality: 82 });
  };

  await game("g.on(4);");
  const away = await strip<number[][]>("1-keep-off", 1, `[g.off(${BEE}), g.off(${BUTTERFLY})]`);
  check(away.every(([bees, butterflies]) => Math.min(...bees!) > FOND_STEPS[BEE][0]!.keeps - 0.3 && Math.min(...butterflies!) > FOND_STEPS[BUTTERFLY][0]!.keeps - 0.3), "at first they all keep off her");
  await screen("1-keep-off");
  await fond(BEE, 1);
  await fond(BUTTERFLY, 1);
  await till(`Math.min(...g.off(${BEE})) < 1.8 && Math.min(...g.off(${BUTTERFLY})) < 2.2`, "then they are at the flowers close by her");
  await strip("2-at-ease", 1, "0");
  await fond(BEE, 2);
  await till(`g.is(${BEE}, ${CIRCLING}) && Math.min(...g.off(${BEE})) < 0.9`, "then a bee comes and circles her");
  await strip("3-bee-circles", 0.5, "0");
  await fond(BEE, 3);
  await till(`g.is(${BEE}, ${SETTLED})`, "then one settles on her");
  await strip("4-bee-settles", 0.6, "0");
  await screen("4-bee-settles");
  // A real tap, off to one side: she walks, and it flies off.
  const [x, y] = [WIDTH * 0.62 * nearer, HEIGHT * 0.6 * nearer];
  if (touch) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
  await page.waitForTimeout(100);
  check(await game<boolean>(`g.on(1.2); return g.spirit.travelling && !g.is(${BEE}, ${SETTLED});`), "a tap has her walking, and it leaves her");
  await game(`for (let k = 0; k < 200 && g.spirit.travelling; k += 1) g.on(0.1); const m = g.meadow.size / 2; g.spirit.stand(m, m); g.follow.jump(m, m); g.bees.growFond(${BEE}, ${FOND_STEPS[BEE][1]!.from});`);
  await fond(BUTTERFLY, 2);
  await till(`g.is(${BUTTERFLY}, ${CIRCLING}) && Math.min(...g.off(${BUTTERFLY})) < 1.2`, "a butterfly comes and circles her");
  await strip("5-butterfly-circles", 0.8, "0");
  check(await game<boolean>("for (let k = 0; k < 600; k += 1) { g.on(0.1); if (g.idles.guest !== undefined) return false; } return true;"), "none comes to her hand yet, sit as she may");
  await fond(BUTTERFLY, 3);
  await till("g.idles.guest !== undefined", "last, one comes to her hand as she sits");
  await strip("6-butterfly-on-her-hand", 0.7, "0");
  await screen("6-butterfly-on-her-hand");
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
