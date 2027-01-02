// The first reward for leaving her be, as seen (ADR-0057 D4, D5; contract 2.10 of The forest spirit): builds the game and opens it on a
// fixed seed with the meadow held, at 1280x800 and at her tablet's size (1.5 device pixel ratio, touch), and with the girl Mick locked
// (?girl). She is sent with a real tap to a flower, to the river, beside a rabbit that trusts her and to open ground, and left there: each
// is pictured from the moment she stops till her greening dance has begun. First, at the flower, a run of taps, which brings nothing and leaves it as it was.
//
//   node packages/tablet/seen-first-reward.ts [out dir] [chrome path]
//
// Writes <where>.jpg, with -tablet and -girl for those, a picture every half second, and exits non-zero if a check fails. About a minute.
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { build, preview } from "vite";

import { BONDED, TRUST_STEPS } from "@little-forest/animals/rabbits";
import { REWARD_AFTER, REWARD_FOR } from "@little-forest/hands/idles";
import { openChrome } from "@little-forest/look-and-sound/capture-chrome";

const [WIDTH, HEIGHT] = [1280, 800];
const [WIDE, HIGH, ACROSS, APART] = [250, 210, 6, 0.5];
const AT_ONCE = 4;
const out = process.argv[2] ?? ".";
const chrome = process.argv[3] ?? "/usr/bin/google-chrome";
mkdirSync(out, { recursive: true });

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-reward-"));
await build({ root, logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const url = server.resolvedUrls?.local[0];
if (url === undefined) throw new Error("the preview server has no address");
const browser = await openChrome(chrome);
const failures: string[] = [];

// Each: what is set there, returning the place she is tapped to and how high over the ground her finger is; and what she is to do.
const PLACES = {
  "at-a-flower": { doing: "smells", set: "const f = m.crowdIn(mid + 2, mid - 1, 0); m.flowerGrowth[f] = m.flowerHealth[f] = 1; return { x: m.flowerX[f], y: m.flowerY[f], up: 0.46 };" },
  "by-the-water": { doing: "trails", set: "const y = mid + 6, x = m.river.courseAt(y); g.stand(x + 3, y - 2); return { x, y, up: 0 };" },
  "by-a-rabbit": { doing: "offers", set: `g.rabbits.growFond(${TRUST_STEPS[BONDED]!.from}); const k = g.rabbits.crowdIn(mid + 3, mid - 1); return { x: g.rabbits.x[k] - 0.6, y: g.rabbits.y[k] + 0.6, up: 0 };` },
  "on-open-ground": { doing: "plays", set: "return { x: mid + 2, y: mid - 1, up: 0 };" },
} as const;

async function seen(where: keyof typeof PLACES, name: string, touch: boolean): Promise<void> {
  const { doing, set } = PLACES[where];
  const scale = touch ? 1.5 : 1;
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: scale, hasTouch: touch, isMobile: touch });
  // Once held, the page draws only as it is run on.
  await page.addInitScript(() => {
    const next = window.requestAnimationFrame.bind(window);
    const held = window as unknown as { held?: boolean; next: typeof next };
    held.next = next;
    window.requestAnimationFrame = (draw) => next((now) => (held.held === true ? undefined : draw(now)));
  });
  await page.goto(`${url}?seed=7&ticks=0&foxes=0${name === "-girl" ? "&girl" : ""}`);
  await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
  const game = <T>(body: string): Promise<T> => page.evaluate((text) => new Function("g", `const m = g.meadow, mid = m.size / 2; ${text}`)((window as unknown as { littleForest: unknown }).littleForest), body) as Promise<T>;
  const check = (ok: boolean, what: string): void => {
    console.log(`${ok ? "ok  " : "FAIL"} ${where}${name}: ${what}`);
    if (!ok) failures.push(`${where}${name}: ${what}`);
  };
  await page.waitForTimeout(800);
  const place = await game<{ x: number; y: number; up: number }>(`window.held = true; g.showBees(false);
    g.stand = (x, y) => { g.spirit.stand(x, y); g.follow.jump(x, y); };
    g.keep = () => { m.grass.fill(0.9); m.ground.fill(1); g.rabbits.thirst.fill(0); };
    g.stand(mid, mid); g.keep(); g.run(0.1); const at = (() => { ${set} })(); g.run(0.1); return at;`);
  const tap = async (dx = 0): Promise<void> => {
    // A cell up is this many pixels: read off the screen a cell to one side.
    const at = await game<{ x: number; y: number }>(`const at = g.onScreen(${place.x}, ${place.y}), to = g.onScreen(${place.x} + Math.SQRT1_2, ${place.y} - Math.SQRT1_2); return { x: at.x, y: at.y - ${place.up} * 0.64 * Math.hypot(to.x - at.x, to.y - at.y) };`);
    if (touch) await page.touchscreen.tap(at.x + dx, at.y);
    else await page.mouse.click(at.x + dx, at.y);
    await page.waitForTimeout(700);
  };
  const arrive = (): Promise<unknown> => game("for (let k = 0; k < 400 && (g.spirit.travelling || g.play.called); k += 1) { g.keep(); g.run(1 / 30); }");
  if (where === "at-a-flower") {
    const plant = `Array.from({ length: m.flowerCount }, (_, k) => [m.flowerX[k], m.flowerY[k], m.flowerKind[k], m.flowerGrowth[k], m.flowerHealth[k]].join()).find((each) => each.startsWith([${place.x}, ${place.y}].join()))`;
    const was = await game<string>(`return ${plant};`);
    let idled = false;
    for (const dx of [0, 60, -40, 0]) {
      await tap(dx);
      await arrive();
      idled ||= await game<boolean>(`g.run(${REWARD_AFTER - 0.2}); return g.idles.now !== undefined;`);
    }
    check(!idled, "a run of taps brings nothing");
    check((await game<string>(`return ${plant};`)) === was, "and the flower is as it was");
  }
  await tap();
  await arrive();
  const shots: string[] = [];
  const did: (string | undefined)[] = [];
  const clip = { x: (WIDTH - WIDE) / 2, y: (HEIGHT - HIGH) / 2 - 35, width: WIDE, height: HIGH };
  const last = Math.round((REWARD_AFTER + REWARD_FOR + 1.5) / APART);
  for (let k = 0; k <= last; k += 1) {
    await page.evaluate(() => new Promise((done) => { const { next } = window as unknown as { next: typeof requestAnimationFrame }; next(() => next(done)); }));
    shots.push((await page.screenshot({ clip, type: "jpeg", quality: 90 })).toString("base64"));
    did.push(await game<string | undefined>("return g.spirit.dance ?? g.idles.now?.doing;"));
    await game(`for (let t = 0; t < ${Math.round(APART * 30)}; t += 1) { g.keep(); g.run(1 / 30); }`);
  }
  check(did[Math.round((REWARD_AFTER + 0.5) / APART)] === doing && did[Math.round(1 / APART)] === undefined, `left alone, soon she ${doing} (${did.map((each) => each ?? "-").join(" ")})`);
  check(did.at(-1) === "green" && did.slice(0, Math.round((REWARD_AFTER + REWARD_FOR - 0.5) / APART)).every((each) => each !== "green"), "and then dances");
  const [width, height] = [WIDE * scale, HIGH * scale];
  const sheet = await browser.newPage({ viewport: { width: ACROSS * width, height: Math.ceil(shots.length / ACROSS) * height } });
  await sheet.setContent(`<body style="margin:0;display:flex;flex-wrap:wrap;font:bold 14px sans-serif;color:#fff">${shots.map((shot, k) => `<div style="position:relative;width:${width}px;height:${height}px"><img style="width:100%" src="data:image/jpeg;base64,${shot}"><span style="position:absolute;right:6px;bottom:4px;text-shadow:0 0 3px #000">${(k * APART).toFixed(1)} s</span></div>`).join("")}</body>`);
  await sheet.screenshot({ path: path.join(out, `${where}${name}.jpg`), type: "jpeg", quality: 82 });
  await sheet.close();
  await page.close();
}

const jobs = (Object.keys(PLACES) as (keyof typeof PLACES)[]).flatMap((where) => [["", false], ["-tablet", true], ["-girl", false]].map(([name, touch]) => () => seen(where, name as string, touch as boolean)));
await Promise.all(Array.from({ length: AT_ONCE }, async () => {
  for (let job = jobs.shift(); job !== undefined; job = jobs.shift()) await job();
}));
await browser.close();
await server.close();
rmSync(dist, { recursive: true, force: true });
if (failures.length > 0) {
  console.log(`\n${failures.length} check(s) failed: ${failures.join("; ")}`);
  process.exit(1);
}
console.log("\nevery check passed");
