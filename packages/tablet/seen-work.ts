// What she does left alone and how she takes a tap, as seen (ADR-0051 D1, D2; ADR-0052 D4): builds the game and opens it on a fixed
// seed with its clock held by the check, at 1280x800 with the mouse and at her tablet's size (1.5 device pixel ratio, touch).
//   alone: the game as it opens, all desert, then ten minutes with no hand on it, pictured whole as they begin and end.
//   tap: a real tap as she stands, and one as she dances: her noticing it, and her going.
//   watch and chase: a rabbit going by, a butterfly over her, and a run after a rabbit, played till it is over.
//
//   node packages/tablet/seen-work.ts [out dir] [chrome path]
//
// Writes work-<what>.jpg (with -tablet for the tablet's); exits non-zero if a check fails.
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { build, preview } from "vite";

import { openChrome } from "@little-forest/look-and-sound/capture-chrome";

const [WIDTH, HEIGHT] = [1280, 800];
// What each picture shows of the screen, about her, and how many stand in a row: more for the run after a rabbit.
const CLOSE = { WIDE: 300, HIGH: 220, ACROSS: 5 };
const RUN = { WIDE: 640, HIGH: 260, ACROSS: 3 };
const out = process.argv[2] ?? ".";
const chrome = process.argv[3] ?? "/usr/bin/google-chrome";
mkdirSync(out, { recursive: true });

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-work-"));
await build({ root, logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const url = server.resolvedUrls?.local[0];
if (url === undefined) throw new Error("the preview server has no address");
const browser = await openChrome(chrome);
const failures: string[] = [];

type Part = "alone" | "tap" | "watch" | "chase";
async function seen(part: Part, touch: boolean): Promise<void> {
  const name = touch ? "-tablet" : "";
  const scale = touch ? 1.5 : 1;
  const { WIDE, HIGH, ACROSS } = part === "chase" ? RUN : CLOSE;
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: scale, hasTouch: touch, isMobile: touch });
  // Held, the page draws only as it is run on; and `blind`, it runs on without the drawing itself, to pass minutes in seconds.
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
  await page.goto(`${url}?seed=7&ticks=0&${part === "alone" ? "opening" : part === "chase" ? "work&foxes=0" : "foxes=0"}`);
  await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
  const game = <T>(body: string): Promise<T> => page.evaluate((text) => new Function("g", text)((window as unknown as { littleForest: unknown }).littleForest), body) as Promise<T>;
  // Runs on, drawing only the last frame of it.
  await game("g.go = (length, fps) => { const last = 1 / fps; window.blind = true; if (length > last * 1.5) g.run(length - last, fps); window.blind = false; g.run(last, fps); };");
  const check = (ok: boolean, what: string): void => {
    const said = `${touch ? "tablet" : "desktop"}: ${what}`;
    console.log(`${ok ? "ok  " : "FAIL"} ${said}`);
    if (!ok) failures.push(said);
  };
  const painted = (): Promise<unknown> => page.evaluate(() => new Promise((done) => { const { next } = window as unknown as { next: typeof requestAnimationFrame }; next(() => next(done)); }));
  const frames: { shot: string; said: string }[] = [];
  const shoot = async (said: string): Promise<void> => {
    await painted();
    // About her, wherever the camera is by then.
    const at = await game<{ x: number; y: number }>("return g.onScreen(g.spirit.x, g.spirit.y);");
    const clip = { x: Math.min(WIDTH - WIDE, Math.max(0, at.x - WIDE / 2)), y: Math.min(HEIGHT - HIGH, Math.max(0, at.y - HIGH * 0.62)), width: WIDE, height: HIGH };
    frames.push({ shot: (await page.screenshot({ clip, type: "jpeg", quality: 90 })).toString("base64"), said });
  };
  const strip = async (what: string): Promise<void> => {
    const [width, height] = [WIDE * scale, HIGH * scale];
    const sheet = await browser.newPage({ viewport: { width: ACROSS * width, height: Math.ceil(frames.length / ACROSS) * height } });
    await sheet.setContent(`<body style="margin:0;display:flex;flex-wrap:wrap;font:bold 14px sans-serif;color:#fff">${frames.map(({ shot, said }) => `<div style="position:relative;width:${width}px;height:${height}px"><img style="width:100%" src="data:image/jpeg;base64,${shot}"><span style="position:absolute;left:6px;bottom:4px;text-shadow:0 0 3px #000">${said}</span></div>`).join("")}</body>`);
    await sheet.screenshot({ path: path.join(out, `work-${what}${name}.jpg`), type: "jpeg", quality: 85 });
    await sheet.close();
    frames.length = 0;
  };
  const whole = async (what: string): Promise<void> => {
    // The event bars slide away by the page's own clock, not the held one.
    await page.waitForTimeout(1500);
    await painted();
    await page.screenshot({ path: path.join(out, `work-${what}${name}.jpg`), type: "jpeg", quality: 82 });
  };

  if (part === "alone") {
    const holds = (): Promise<{ green: number; plants: number }> =>
      game(`const { meadow, spirit } = g; let green = 0; const m = meadow.size / 2;
        for (let y = m - 15; y < m + 15; y += 1) for (let x = m - 15; x < m + 15; x += 1) if (meadow.ground[y * meadow.size + x] >= 0.6) green += 1;
        return { green, plants: meadow.flowerCount };`);
    await game("window.held = window.blind = true; for (let k = 0; k < 400 && (k < 10 || g.events.locked); k += 1) g.run(0.2, 10); window.blind = false; g.run(0.034, 30);");
    const began = await holds();
    await whole("alone-begins");
    // Ten minutes, no hand on it: what she does, by the second.
    const did = await game<Record<string, number>>(`window.blind = true; const did = {}; let was = "";
      for (let k = 0; k < 6000; k += 1) { g.run(0.1, 10); const now = g.work.doing; if (now !== was) did[now] = (did[now] ?? 0) + 1; was = now; const i = g.idles.now?.doing; if (i !== undefined) did[i + " (s)"] = (did[i + " (s)"] ?? 0) + 0.1; }
      window.blind = false; g.run(0.034, 30); return did;`);
    const ends = await holds();
    await whole("alone-ends");
    console.log(`${touch ? "tablet" : "desktop"}: ${JSON.stringify({ began, ends, did })}`);
    check(ends.green > began.green * 1.3 && ends.plants > began.plants + 5, `ten hands-off minutes: green ${began.green} to ${ends.green} cells, plants ${began.plants} to ${ends.plants}`);
    check((did.strolls ?? 0) >= 5 && (did.chases ?? 0) >= 1, `she strolls ${did.strolls ?? 0} times and chases ${did.chases ?? 0}`);
    await page.close();
    return;
  }

  await game(`window.held = true; const { meadow, rabbits, spirit, follow } = g;
    g.keep = () => { meadow.grass.fill(0.9); meadow.ground.fill(1); rabbits.thirst.fill(0); };
    g.m = meadow.size / 2; g.keep(); g.showBees(${part === "watch"}); g.run(0.1, 30);`);
  const on = (seconds: number): Promise<void> => game(`g.keep(); g.go(${seconds}, 60);`);

  if (part === "tap") {
    // Off to her left and nearer us, a real one.
    const tap = async (): Promise<void> => {
      if (touch) await page.touchscreen.tap(WIDTH * 0.3, HEIGHT * 0.62);
      else await page.mouse.click(WIDTH * 0.3, HEIGHT * 0.62);
      await page.waitForTimeout(80);
    };
    for (const as of ["standing", "dancing"] as const) {
      if (as === "dancing") {
        await game("g.play.tap({ x: g.m, y: g.m, flower: -1 }); window.blind = true; for (let k = 0; k < 300 && g.spirit.dance === undefined; k += 1) { g.keep(); g.run(0.05, 40); } g.go(1.5, 60);");
        await page.waitForTimeout(700);
      } else await on(1);
      await shoot(`${as}, the tap`);
      const { x, y } = await game<{ x: number; y: number }>("return { x: g.spirit.x, y: g.spirit.y };");
      await tap();
      await on(0.1);
      await shoot("0.10 s");
      const lit = await game<{ glow: boolean; stood: boolean }>(`return { glow: g.play.noticed !== undefined, stood: g.spirit.x === ${x} && g.spirit.y === ${y} };`);
      check(lit.glow && lit.stood, `${as}, she has noticed a tenth of a second on, where she is`);
      let gone = 0;
      for (const at of [0.2, 0.35, 0.5, 0.8, 1.1, 1.5, 1.9, 2.4]) {
        await on(at - (gone || 0.1));
        gone = at;
        await shoot(`${at.toFixed(2)} s`);
      }
      check(await game<boolean>("return g.spirit.travelling || !g.play.called;"), `${as}, and is on her way`);
      await on(3);
      await strip(`tap-${as}`);
    }
  }
  if (part === "watch") {
    // A rabbit hopping by from one side of her to the other, along the screen.
    await game(`const at = (a) => [g.m + 0.7071 * a + 0.35, g.m - 0.7071 * a + 0.35]; g.k = g.rabbits.crowdIn(...at(-3)); g.pass = (a) => { [g.rabbits.x[g.k], g.rabbits.y[g.k]] = at(a); g.rabbits.lastX[g.k] = g.rabbits.x[g.k]; g.rabbits.lastY[g.k] = g.rabbits.y[g.k]; g.rabbits.heading[g.k] = -Math.PI / 4; };
      window.blind = true; for (let k = 0; k < 100 && g.idles.now?.doing !== "watches"; k += 1) { g.pass(-3); g.keep(); g.run(0.05, 40); } g.go(0.02, 60);`);
    check(await game<boolean>("return g.idles.now?.doing === 'watches' && g.idles.now.side === -1;"), "a rabbit to her left, she watches it");
    let a = -3;
    for (let k = 0; k < 15; k += 1) {
      await shoot(`${(k * 0.45).toFixed(1)} s`);
      await game(`let a = ${a}; for (let j = 0; j < 9; j += 1) { a = Math.min(3, a + 0.05); g.pass(a); g.keep(); if (j < 8) { window.blind = true; g.run(0.05, 40); } else g.go(0.05, 40); }`);
      a = Math.min(3, a + 0.45);
    }
    check(await game<boolean>("return g.idles.now?.side === 1;"), "and has turned round to it as it went by");
    await strip("watches-a-rabbit");
  }
  if (part === "chase") {
    await game(`for (const [x, y] of [[-3, 3], [3.4, -2.6]]) { const at = g.meadow.room(g.m + x, g.m + y, 0.5); g.rabbits.crowdIn(at.x, at.y); }`);
    const began = await game<boolean>("window.blind = true; for (let k = 0; k < 1600; k += 1) { if (g.work.doing === 'chases') { g.go(0.02, 60); return true; } g.keep(); g.run(0.05, 40); } return false;");
    check(began, "she runs after a rabbit");
    const count = await game<number>("return g.rabbits.count;");
    for (let k = 0; k < 15; k += 1) {
      await shoot(`${(k * 0.45).toFixed(1)} s`);
      if (k === 5) await whole("chase-screen");
      await on(0.45);
    }
    check(await game<boolean>(`return g.work.doing === "stays" && g.rabbits.count === ${count};`), "it gets away, none is lost, and she stops");
    await strip("chases-a-rabbit");
  }
  await page.close();
}

const parts = (process.env.PARTS ?? "alone,tap,watch,chase").split(",") as Part[];
// Two pages at once, no more: a software GPU draws them all.
for (const part of parts) await Promise.all([seen(part, false), seen(part, true)]);
await browser.close();
await server.close();
rmSync(dist, { recursive: true, force: true });
if (failures.length > 0) {
  console.log(`\n${failures.length} check(s) failed: ${failures.join("; ")}`);
  process.exit(1);
}
console.log("\nevery check passed");
