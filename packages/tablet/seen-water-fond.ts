// The frogs, the fish and the herons grow fond of her, as seen (ADR-0052 D1 to D3, D5; contract 5.1): builds the game and opens it on a
// fixed seed with the meadow held, at 1280x800, at her tablet's size (1.5 device pixel ratio, touch) and three times nearer, all at once.
// She is by a slow bend of the river, rained on till it has lasted, with frogs on its lilies and fish in it, and the game is run on
// frame by frame, a strip for each step, their fondness set on to it between strips: frogs dive at her step, stay on their lilies,
// then one hops out beside her; fish dart off, then gather by her; a heron flies off as she comes, stands its ground, then comes
// down to fish near her. How long the steps take in play is `pnpm balance "frogs, fish and herons grow fond of her"`.
//
//   node packages/tablet/seen-water-fond.ts [out dir] [chrome path] [--size desktop|tablet|close]
//
// Writes water-fond-<what>.jpg (with -tablet for the tablet's and -close for the near one), and exits non-zero if a check fails.
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { build, preview } from "vite";

import { FISH_FOND_STEPS } from "@little-forest/animals/fish";
import { BESIDE, FROG_FOND_STEPS } from "@little-forest/animals/frogs";
import { COMING, GOING, HERON_FOND_STEPS, STANDING } from "@little-forest/animals/herons";
import { openChrome } from "@little-forest/look-and-sound/capture-chrome";

const [WIDTH, HEIGHT] = [1280, 800];
// What each picture shows of the screen, about her in its middle, and how many stand in a row.
const [WIDE, HIGH, ACROSS] = [420, 300, 4];
const FRAMES = 8;
const { positionals, values } = parseArgs({ allowPositionals: true, options: { size: { type: "string" } } });
const out = positionals[0] ?? ".";
const chrome = positionals[1] ?? "/usr/bin/google-chrome";
mkdirSync(out, { recursive: true });

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-water-fond-"));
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
  await game(`window.held = true; const { meadow: m, frogs, fish, herons, spirit, follow, play } = g;
    // The nearest slow bend, and a dry place on its bank with the most water by it.
    let bend, best = -Infinity;
    for (let y = m.live.minY + 8; y < m.live.maxY - 8; y += 1) for (let x = m.live.minX + 8; x < m.live.maxX - 8; x += 1) {
      if (!m.river.slow(x + 0.5, y + 0.5)) continue;
      const score = -Math.hypot(x - spirit.x, y - spirit.y);
      if (score > best) [bend, best] = [{ x, y }, score];
    }
    spirit.stand(bend.x + 5, bend.y); follow.jump(bend.x + 5, bend.y);
    for (let minute = 0; minute < 12; minute += 1) { m.switchTo(minute % 4 < 2 ? "rain" : "clear"); g.advance(600); }
    m.switchTo("clear");
    while (m.time.phase !== "day") g.advance(100);
    const wet = (x, y) => m.open[Math.floor(y) * m.size + Math.floor(x)] === 1;
    const lasts = (x, y) => m.lasted[Math.floor(y) * m.size + Math.floor(x)] >= 480 && m.depth[Math.floor(y) * m.size + Math.floor(x)] >= 0.14;
    best = -Infinity;
    for (let y = bend.y - 8; y < bend.y + 8; y += 1) for (let x = bend.x - 8; x < bend.x + 8; x += 1) {
      const at = m.room(x + 0.5, y + 0.5, 0.45);
      if (!at || wet(at.x, at.y)) continue;
      let [many, near] = [0, false];
      for (let j = -4; j <= 4; j += 1) for (let i = -4; i <= 4; i += 1) if (Math.hypot(i, j) <= 4 && lasts(at.x + i, at.y + j)) { many += 1; if (Math.hypot(i, j) < 1.6) near = true; }
      // Clear of stones and trees, which would hide what comes to her.
      many -= 12 * m.still.filter((thing) => Math.hypot(thing.x - at.x, thing.y - at.y) < 2.2).length;
      if (near && many > best) [g.bank, best] = [at, many];
    }
    const { bank } = g;
    g.water = [];
    for (let j = -6; j <= 6; j += 0.7) for (let i = -6; i <= 6; i += 0.7) if (lasts(bank.x + i, bank.y + j)) g.water.push({ x: bank.x + i, y: bank.y + j, off: Math.hypot(i, j) });
    g.water.sort((p, q) => p.off - q.off);
    // Where she comes from: dry, and a few cells back from the water.
    best = -Infinity;
    for (let turn = 0; turn < 24; turn += 1) { const at = { x: bank.x + 5 * Math.cos(turn * 0.262), y: bank.y + 5 * Math.sin(turn * 0.262) }; if (wet(at.x, at.y)) continue; const clear = Math.min(...g.water.map((w) => Math.hypot(w.x - at.x, w.y - at.y))); if (clear > best) [g.back, best] = [at, clear]; }
    for (let k = 0; k < g.water.length; k += 3) m.floatIn(g.water[k].x, g.water[k].y);
    g.off = (one) => Math.hypot(one.x - spirit.x, one.y - spirit.y);
    // Her back from the water, frogs on the lilies near it, and fish in it, as many as there should be.
    g.set = (frogStep, fishStep, heronStep) => {
      spirit.stand(g.back.x, g.back.y); follow.jump(g.back.x, g.back.y); play.startOver();
      for (const lily of m.lilies) Object.assign(lily, { growth: 1, flower: 0, health: 1 });
      for (const { id } of [...frogs.frogs]) frogs.take(id);
      for (const { id } of [...fish.fish]) fish.take(id);
      const by = g.water.filter(({ off }) => off < 4.5);
      for (let k = 0; k < 5; k += 1) { const lily = m.lilies.filter((l) => Math.hypot(l.x - bank.x, l.y - bank.y) < 5)[k * 2]; if (lily) frogs.crowdIn(lily.x, lily.y); }
      for (let k = 0; k < 6; k += 1) fish.crowdIn(by[Math.floor(k * by.length / 6)].x, by[Math.floor(k * by.length / 6)].y);
      frogs.growFond(frogStep); fish.growFond(fishStep); herons.growFond(heronStep);
    };
    g.go = () => { play.tap({ x: bank.x, y: bank.y, flower: -1 }); };
    g.on = (seconds) => { for (let k = 0; k < seconds * 20; k += 1) g.run(0.05, 20); };
    g.run(0.1);`);
  const fond = (step: number, heron = step): Promise<void> => game(`g.set(${FROG_FOND_STEPS[step]!.from}, ${FISH_FOND_STEPS[step]!.from}, ${HERON_FOND_STEPS[heron]!.from});`);
  // Lives on, undrawn, till this is so.
  const till = async (so: string, what: string): Promise<void> => check(await game<boolean>(`for (let k = 0; k < 2400; k += 1) { if (${so}) return true; g.advance(1); } return false;`), what);
  const drawn = (): Promise<unknown> => page.evaluate(() => new Promise((done) => { const { next } = window as unknown as { next: typeof requestAnimationFrame }; next(() => next(done as () => void)); }));
  const small = { x: ((WIDTH - WIDE) / 2) * nearer, y: ((HEIGHT - HIGH) / 2 - 30) * nearer, width: WIDE * nearer, height: HIGH * nearer };
  // For the heron, twice as much of the screen, as small.
  const wide = { x: ((WIDTH - 2 * WIDE) / 2) * nearer, y: ((HEIGHT - 2 * HIGH) / 2 - 30) * nearer, width: 2 * WIDE * nearer, height: 2 * HIGH * nearer };
  // A strip, and what \`tell\` said at each frame of it.
  const strip = async <T>(what: string, apart: number, tell: string, clip = small): Promise<T[]> => {
    await game("g.on(0.1);");
    const [shots, told]: [string[], T[]] = [[], []];
    for (let frame = 0; frame < FRAMES; frame += 1) {
      await drawn();
      shots.push((await page.screenshot({ clip, type: "jpeg", quality: 88 })).toString("base64"));
      told.push(await game<T>(`const said = ${tell}; g.on(${apart}); return said;`));
    }
    const [width, height] = [WIDE * scale * (nearer > 1 ? 1.75 : 1), HIGH * scale * (nearer > 1 ? 1.75 : 1)];
    const sheet = await browser.newPage({ viewport: { width: ACROSS * width, height: Math.ceil(FRAMES / ACROSS) * height } });
    await sheet.setContent(`<body style="margin:0;display:flex;flex-wrap:wrap;font:bold 14px sans-serif;color:#fff">${shots.map((shot, k) => `<div style="position:relative;width:${width}px;height:${height}px"><img style="width:100%" src="data:image/jpeg;base64,${shot}"><span style="position:absolute;right:6px;bottom:4px;text-shadow:0 0 3px #000">${(k * apart).toFixed(1)} s</span></div>`).join("")}</body>`);
    await sheet.screenshot({ path: path.join(out, `water-fond-${what}${name}.jpg`), type: "jpeg", quality: 82 });
    await sheet.close();
    return told;
  };
  const screen = async (what: string): Promise<void> => {
    if (nearer > 1) return;
    await drawn();
    await page.screenshot({ path: path.join(out, `water-fond-screen-${what}${name}.jpg`), type: "jpeg", quality: 82 });
  };

  const [NEW, USED, FOND] = [0, 1, 2] as const;
  // New to her: she walks up to the bank.
  await fond(NEW);
  await game("g.on(6); g.go(); g.on(1);");
  type Seen = { under: number; near: number; fast: number };
  const tell = "({ under: g.frogs.frogs.filter((f) => f.under > 0.5).length, near: g.fish.fish.filter((f) => g.off(f) < 2).length, fast: Math.max(...g.fish.fish.map((f) => Math.hypot(f.x - f.lastX, f.y - f.lastY) * 10)) })";
  const first = await strip<Seen>("1-frogs-dive-fish-dart", 0.5, tell);
  check(first.some(({ under }) => under > 0), `at her step frogs dive (${Math.max(...first.map(({ under }) => under))} under at once)`);
  check(first.some(({ fast }) => fast > 1.4), `and fish dart off (${Math.max(...first.map(({ fast }) => fast)).toFixed(1)} cells a second)`);
  await screen("1-frogs-dive-fish-dart");
  // Used to her: she comes again.
  await fond(USED);
  await game("g.on(6); g.go(); g.on(1);");
  const second = await strip<Seen>("2-they-stay", 0.5, tell);
  check(second.every(({ under, fast }) => under === 0 && fast < 1.2), "used to her, the frogs stay on their lilies and the fish swim on");
  // Fond of her: a frog comes out, and the fish gather.
  await fond(FOND);
  await game("g.go(); g.on(6);");
  await till(`g.frogs.frogs.some((f) => f.state === ${BESIDE})`, "fond of her, a frog sets out for her");
  await strip("3-frog-comes-out", 0.6, "0");
  check(await game<boolean>(`return g.frogs.frogs.some((f) => f.state === ${BESIDE} && g.off(f) < 1);`), "and sits beside her");
  await screen("3-frog-beside-her");
  const by = await game<number>("let sum = 0; for (let k = 0; k < 300; k += 1) { g.advance(1); sum += g.fish.fish.filter((f) => g.off(f) < 3.5).length / g.fish.fish.length; } return sum / 300;");
  await strip("4-fish-gather", 0.8, "0");
  check(by > 0.4, `the fish gather in the water by her (${Math.round(by * 100)}% of them)`);
  await screen("4-fish-gather");

  // The heron, the frogs and fish at their ease.
  const heron = async (step: number, her: "back" | "bank"): Promise<void> => {
    await fond(USED, step);
    await game(`g.herons.reset(5); g.herons.growFond(${HERON_FOND_STEPS[step]!.from}); if ("${her}" === "bank") { g.spirit.stand(g.bank.x, g.bank.y); g.follow.jump(g.bank.x, g.bank.y); } while (g.meadow.time.phase !== "day") g.advance(100);`);
    await till(`g.herons.heron?.state === ${STANDING}`, `a heron comes (step ${step})`);
  };
  const at = "({ state: g.herons.heron?.state, off: g.herons.heron && g.off(g.herons.heron), high: g.herons.heron?.high ?? 0 })";
  type Bird = { state?: number; off?: number; high: number };
  // From somewhere dry a few cells off it she walks to where it stands.
  const toIt = `{ const h = g.herons.heron, m = g.meadow; let from, best = Infinity;
    for (let turn = 0; turn < 24; turn += 1) for (const far of [4, 5, 6]) { const at = m.room(h.x + far * Math.cos(turn * 0.262), h.y + far * Math.sin(turn * 0.262), 0.45); if (!at || m.open[Math.floor(at.y) * m.size + Math.floor(at.x)] === 1) continue; const off = Math.abs(Math.hypot(at.x - h.x, at.y - h.y) - 5); if (off < best) [from, best] = [at, off]; }
    g.spirit.stand(from.x, from.y); g.follow.jump(from.x, from.y); g.on(0.2); g.play.tap({ x: h.x, y: h.y, flower: -1 }); }`;
  await heron(NEW, "back");
  await game(toIt);
  const flown = await strip<Bird>("5-heron-flies-off", 0.4, at, wide);
  const [rose, up] = [flown.findIndex(({ state }) => state === COMING || state === GOING), flown.findIndex(({ high }) => high > 0.8)];
  check(flown[0]!.state !== undefined && rose >= 0 && up >= rose, `new to her, it takes off as she comes (${flown.map(({ off = 0, high }) => `${off.toFixed(1)} off, ${high.toFixed(1)} up`).join("; ")})`);
  await screen("5-heron-flies-off");
  await heron(USED, "back");
  await game(toIt);
  const stood = await strip<Bird>("6-heron-stands", 0.5, at, wide);
  check(stood.every(({ state }) => state !== undefined && state !== COMING && state !== GOING) && Math.min(...stood.map(({ off }) => off!)) < 3, "used to her, it stands its ground as she comes right up");
  await heron(FOND, "bank");
  const near = await strip<Bird>("7-heron-near-her", 0.8, at, wide);
  check(near[0]!.off! < 4.5, `fond of her, it comes down to fish near her (${near[0]!.off!.toFixed(1)} cells)`);
  await screen("7-heron-near-her");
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
