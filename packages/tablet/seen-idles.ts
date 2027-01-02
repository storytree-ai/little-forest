// What she does left alone, as seen (ADR-0047 D2): builds the game and opens it on a fixed seed with the meadow held, at 1280x800,
// at her tablet's size (1.5 device pixel ratio, touch) and three times nearer, all at once. She is stood with nothing near, by a
// rabbit, by a flower and by the river, and the game is run on frame by frame through what she does there; then on to her sitting
// down among the rabbits, a butterfly coming to her hand, and lying down. In each a real tap ends it and she walks.
//
//   node packages/tablet/seen-idles.ts [out dir] [chrome path]
//
// Writes idle-<what>.jpg (with -tablet for the tablet's and -close for the near one), a strip for each, cut from the screen
// at its own size, and idle-screen.jpg, the whole screen as she sits; exits non-zero if a check fails.
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { build, preview } from "vite";

import { BUTTERFLY, FOND_STEPS } from "@little-forest/animals/bees";
import { BONDED, TRUST_STEPS, TRUSTING } from "@little-forest/animals/rabbits";
import { openChrome } from "@little-forest/look-and-sound/capture-chrome";

const [WIDTH, HEIGHT] = [1280, 800];
// What each picture shows of the screen, about her in its middle, and how many stand in a row.
const [WIDE, HIGH, ACROSS] = [240, 200, 6];
const out = process.argv[2] ?? ".";
const chrome = process.argv[3] ?? "/usr/bin/google-chrome";
mkdirSync(out, { recursive: true });

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-idles-"));
await build({ root, logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const url = server.resolvedUrls?.local[0];
if (url === undefined) throw new Error("the preview server has no address");
const browser = await openChrome(chrome);

const failures: string[] = [];

// What of it one page goes through: all are run at once, each on a page of its own.
type Part = "alone" | "water" | "rabbits";
async function seen(part: Part, name: string, { scale = 1, nearer = 1, touch = false }): Promise<void> {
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
  const check = (ok: boolean, what: string): void => {
    console.log(`${ok ? "ok  " : "FAIL"} ${name.slice(1) || "desktop"}: ${what}`);
    if (!ok) failures.push(`${name.slice(1) || "desktop"}: ${what}`);
  };
  await game(`window.held = true; const { meadow, rabbits, spirit, follow } = g;
    // Nor is a tap she was on her way to still waiting for her.
    g.stand = (x, y) => { g.play.pause(); spirit.stand(x, y); follow.jump(x, y); };
    g.keep = () => { meadow.grass.fill(0.9); meadow.ground.fill(1); rabbits.thirst.fill(0); };
    g.keep(); g.run(0.1);`);
  // Runs on, unseen, till she is at this, this far into it.
  const till = async (doing: string, into = 0): Promise<void> => {
    const found = await game<boolean>(`for (let k = 0; k < 2400; k += 1) {
      const { now } = g.idles; if (now !== undefined && now.doing === "${doing}" && now.seconds >= ${into}) return true;
      g.keep(); g.run(0.05, 40);
    } return false;`);
    check(found, `she ${doing === "about" ? "looks about" : doing}`);
  };
  const clip = { x: ((WIDTH - WIDE) / 2) * nearer, y: ((HEIGHT - HIGH) / 2 - 45) * nearer, width: WIDE * nearer, height: HIGH * nearer };
  // Every picture of it is of her at this, and not at what comes next or in her dance.
  const strip = async (what: string, doing: string, frames: number, apart: number): Promise<void> => {
    const shots: string[] = [];
    let other = "";
    for (let frame = 0; frame < frames; frame += 1) {
      await page.evaluate(() => new Promise((done) => { const { next } = window as unknown as { next: typeof requestAnimationFrame }; next(() => next(done)); }));
      const at = await game<string>('return g.spirit.dance === undefined ? g.idles.now?.doing ?? "nothing" : "dances";');
      if (at !== doing && other === "") other = `, but ${at} at ${(frame * apart).toFixed(2)} s`;
      shots.push((await page.screenshot({ clip, type: "jpeg", quality: 90 })).toString("base64"));
      await game(`g.keep(); g.run(${apart}, 60);`);
    }
    check(other === "", `the strip ${what} shows that all through${other}`);
    // At the size of the screen's own pixels; the near one at two thirds of its.
    const [width, height] = [WIDE * scale * (nearer > 1 ? 2 : 1), HIGH * scale * (nearer > 1 ? 2 : 1)];
    const sheet = await browser.newPage({ viewport: { width: ACROSS * width, height: Math.ceil(frames / ACROSS) * height } });
    await sheet.setContent(`<body style="margin:0;display:flex;flex-wrap:wrap;font:bold 14px sans-serif;color:#fff">${shots.map((shot, k) => `<div style="position:relative;width:${width}px;height:${height}px"><img style="width:100%" src="data:image/jpeg;base64,${shot}"><span style="position:absolute;right:6px;bottom:4px;text-shadow:0 0 3px #000">${(k * apart).toFixed(2)} s</span></div>`).join("")}</body>`);
    await sheet.screenshot({ path: path.join(out, `idle-${what}${name}.jpg`), type: "jpeg", quality: 85 });
    await sheet.close();
  };
  // A real tap, off to one side: the next frame she has noticed, whatever she was at, and a moment later she is on her way. Then she stands where she was again.
  const tapEnds = async (what: string): Promise<void> => {
    const back = await game<{ x: number; y: number }>("return { x: g.spirit.x, y: g.spirit.y };");
    const [x, y] = [WIDTH * 0.62 * nearer, HEIGHT * 0.6 * nearer];
    if (touch) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
    await page.waitForTimeout(100);
    check(await game<boolean>("g.run(0.034, 30); const over = g.idles.now === undefined && g.play.noticed !== undefined; g.run(0.7, 30); return over && g.spirit.travelling;"), `a tap ends it at once: ${what}`);
    // The next tap is not taken for a repeat of this one.
    await page.waitForTimeout(700);
    await game(`g.stand(${back.x}, ${back.y}); g.run(0.1);`);
  };

  if (part === "alone") {
    // Nothing near.
    await game("g.stand(g.meadow.size / 2, g.meadow.size / 2); g.showBees(false); g.run(0.1);");
    // First her reward, and then her dance (play.ts): only after it does she look about, not just for a moment before.
    check(await game<boolean>("for (let k = 0; k < 400 && g.spirit.dance === undefined; k += 1) { g.keep(); g.run(0.05, 40); } return g.spirit.dance !== undefined;"), "she dances");
    await till("about");
    await strip("1-looks-about", "about", 12, 0.5);
    await tapEnds("looking about");
    await till("plays");
    await strip("2-plays", "plays", 12, 0.25);
    await tapEnds("playing");
    // A flower by her.
    await game("const f = g.meadow.crowdIn(g.spirit.x + 0.45, g.spirit.y - 0.45, 0); g.meadow.flowerGrowth[f] = 1; g.meadow.flowerHealth[f] = 1;");
    await till("smells");
    await strip("3-smells-a-flower", "smells", 12, 0.4);
    await tapEnds("smelling a flower");
  }
  if (part === "water") {
    // On the river's bank, the water at her side on the screen.
    // As she comes to it in play: a tap on the river itself, which leaves her on the nearest bank. The first such place down it
    // whose water is to her side on the screen, not before or behind her.
    const bank = await game<boolean>(`const { meadow } = g; const m = meadow.size;
      for (let y = m / 2; y < m / 2 + 24; y += 2) for (const over of [-0.6, 0.6]) {
        const x = meadow.river.courseAt(y);
        g.stand(x, y); g.run(0.1); g.play.tap({ x: x + over, y }); g.run(4);
        if (meadow.open[Math.floor(g.spirit.y) * m + Math.floor(g.spirit.x)] === 1) continue;
        const s = Math.SQRT1_2; const wet = (a) => meadow.open[Math.floor(g.spirit.y - s * a) * m + Math.floor(g.spirit.x + s * a)] === 1;
        if (wet(0.45) || wet(-0.45) || wet(0.7) || wet(-0.7)) return true;
      } return false;`);
    check(bank, "there is a bank to stand on");
    await till("trails");
    await strip("4-trails-her-fingers", "trails", 12, 0.4);
    await tapEnds("trailing her fingers");
  }
  if (part === "rabbits") {
    // Rabbits about her, which trust her; flowers for the butterflies, fond enough of her to come to her hand.
    await game(`const { meadow, rabbits } = g; const m = { x: meadow.size / 2, y: meadow.size / 2 }; g.stand(m.x, m.y);
      g.showBees(true); g.bees.growFond(${BUTTERFLY}, ${FOND_STEPS[BUTTERFLY].at(-1)!.from});
      for (const [x, y] of [[-1, 2.6], [2.8, -1], [2.6, 2.6]]) { const at = meadow.room(m.x + x, m.y + y, 0.5); rabbits.crowdIn(at.x, at.y); }
      for (let k = 0; k < 14; k += 1) { const f = meadow.crowdIn(m.x + 3.4 * Math.cos(k * 0.45), m.y + 3.4 * Math.sin(k * 0.45), 0); if (f >= 0) meadow.flowerGrowth[f] = meadow.flowerHealth[f] = 1; }`);
    const trusted = (step: number): Promise<void> => game(`g.rabbits.growFond(${TRUST_STEPS[step]!.from});`);
    await trusted(TRUSTING);
    await till("offers");
    await strip("5-holds-out-a-hand", "offers", 12, 0.4);
    await tapEnds("holding out a hand");
    await trusted(BONDED);
    await till("sits");
    await strip("6-sits-down", "sits", 12, 0.25);
    check(await game<boolean>("for (let k = 0; k < 400 && g.idles.guest === undefined; k += 1) { g.keep(); g.run(0.05, 40); } return g.idles.guest !== undefined;"), "a butterfly comes to her hand");
    await strip("7-a-butterfly-comes", "sits", 12, 0.4);
    if (nearer === 1) await page.screenshot({ path: path.join(out, `idle-screen${name}.jpg`), type: "jpeg", quality: 85 });
    const place = (): Promise<string> => game<string>("return JSON.stringify([...g.rabbits.x.slice(0, g.rabbits.count)].map((x, k) => Math.hypot(x - g.spirit.x, g.rabbits.y[k] - g.spirit.y)));");
    check((JSON.parse(await place()) as number[]).some((away) => away < 1.6), "rabbits gather by her as she sits");
    await till("lies");
    await strip("8-lies-down", "lies", 12, 0.3);
    await tapEnds("lying in the grass");
    await till("sits", 3);
    await tapEnds("sitting");
  }
  await page.close();
}

const parts: readonly Part[] = ["alone", "water", "rabbits"];
await Promise.all(parts.flatMap((part) => [seen(part, "", {}), seen(part, "-tablet", { scale: 1.5, touch: true }), seen(part, "-close", { nearer: 3 })]));
await browser.close();
await server.close();
rmSync(dist, { recursive: true, force: true });
if (failures.length > 0) {
  console.log(`\n${failures.length} check(s) failed: ${failures.join("; ")}`);
  process.exit(1);
}
console.log("\nevery check passed");
