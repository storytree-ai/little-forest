// The foxes as seen (ADR-0046 D7, increment_6ed071776438): builds the game and opens it at 1280x800 on the desktop and at her
// tablet's size (1.5 device pixel ratio, touch), on a fixed seed with its time held, moves it on as a well-kept forest till
// foxes den there, and then runs it frame by frame through the first fox's scene and a later, plain hunt, shooting each part.
// It checks against the game's state: that the camera and the bars open the scene, that her taps in it do nothing and are not
// kept, that her tap gives the rabbit to the cubs (on the desktop) and that it goes on without one (on the tablet), that her
// walking is hers again after it, and that the rabbits warn before the plain hunt, which has no scene.
//
//   node packages/tablet/seen-foxes.ts [out dir] [chrome path] [--only desktop|tablet]
//
// Writes foxes-*.jpg (with -tablet for the tablet's) and exits non-zero if a check fails. About a minute.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { Vector3 } from "three";
import { build, preview } from "vite";

import { COMING_OUT, SAFE_WITHIN } from "@little-forest/animals/foxes";
import { openChrome } from "@little-forest/look-and-sound/capture-chrome";
import { buildMeadowStage } from "@little-forest/look-and-sound/meadow-stage";
import { slopeAt } from "@little-forest/meadow/river";

const [WIDTH, HEIGHT] = [1280, 800];
// How far she stands from the rabbit a later hunt is for, in cells.
const WATCHES_FROM = SAFE_WITHIN + 3;
const positional = process.argv.slice(2).filter((arg, k, all) => !arg.startsWith("--") && all[k - 1] !== "--only");
const out = positional[0] ?? ".";
const chrome = positional[1] ?? "/usr/bin/google-chrome";
const only = process.argv.includes("--only") ? process.argv[process.argv.indexOf("--only") + 1] : undefined;

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-foxes-"));
await build({ root, logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const url = server.resolvedUrls?.local[0];
if (url === undefined) throw new Error("the preview server has no address");
const browser = await openChrome(chrome);

const failures: string[] = [];
const check = (ok: boolean, said: string): void => {
  console.log(`${ok ? "ok  " : "FAIL"} ${said}`);
  if (!ok) failures.push(said);
};
const stage = buildMeadowStage();
stage.resize(WIDTH, HEIGHT);

interface Seen {
  phase: string | undefined;
  since: number;
  locked: boolean;
  shown: boolean;
  spirit: { x: number; y: number };
  camera: { x: number; y: number };
  nearer: number;
  rabbit: { x: number; y: number } | undefined;
  rabbits: number;
  wary: number;
  weather: string;
  fox: { x: number; y: number; state: number } | undefined;
}

async function seen(name: string, tablet: boolean): Promise<void> {
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: tablet ? 1.5 : 1, hasTouch: tablet, isMobile: tablet });
  page.on("pageerror", (error) => check(false, `the page threw: ${error.message}${name}`));
  await page.goto(`${url}?seed=7&ticks=0`);
  await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
  const game = <T>(body: string): Promise<T> => page.evaluate(`(() => { const g = window.littleForest; ${body} })()`) as Promise<T>;
  await game("g.freeze(true);");
  const size = await game<number>("return g.meadow.size;");
  const now = (): Promise<Seen> =>
    game<Seen>(`const s = g.foxes.scene, f = g.foxes.foxes[0], r = g.rabbits;
      return { phase: s?.phase, since: s?.since ?? 0, locked: g.events.locked, shown: g.events.shown, spirit: { x: g.spirit.x, y: g.spirit.y }, camera: { x: g.follow.x, y: g.follow.y }, nearer: g.nearer(),
        rabbit: s?.rabbit, rabbits: r.count, wary: Array.from(r.state.slice(0, r.count)).filter((state) => state === 11).length, weather: g.meadow.weather, fox: f && { x: f.x, y: f.y, state: f.state } };`);
  // Keeps the forest well, unseen, till this holds, for at most this many minutes.
  const keep = (minutes: number, until: string): Promise<number> =>
    game<number>(`const m = g.meadow, r = g.rabbits, f = g.foxes, min = m.glade.min;
      for (let t = 0; t < ${minutes * 600} && !(${until}); t += 1) {
        if (m.ticks % 100 === 0) { const k = m.ticks / 100; if (k % 18 === 8) m.switchTo("rain"); else if (k % 18 === 12) m.switchTo("clear"); else m.green(min + 1.2 + ((k * 3.7) % 7.5), min + 1.2 + ((k * 2.3) % 7.5)); }
        g.advance(1);
      }
      return m.ticks / 600;`);
  // Runs it as she would see it, a third of a second at a time, till this holds.
  const runTill = async (until: (seen: Seen) => boolean, seconds: number): Promise<Seen> => {
    let at = await now();
    for (let ran = 0; ran < seconds && !until(at); ran += 0.3) {
      await game("g.run(0.3);");
      at = await now();
    }
    return at;
  };
  // Hungry again, the fox sets out for a rabbit, and she is stood to watch it: to one side of its way, the side with fewer rabbits
  // by, in sight of it but far enough off that it hunts (none does within SAFE_WITHIN of her, contract 4.10).
  const setsOut = async (minutes: number): Promise<void> => {
    await game("g.foxes.foxes[0].hunger = 1000; g.foxes.foxes[0].rests = 0;");
    await keep(minutes, `r.within(f.foxes[0].den.x, f.foxes[0].den.y, 18) > 5 && f.foxes[0].state === ${COMING_OUT} && f.foxes[0].prey >= 0 && !f.foxes[0].tries`);
    await game(`const r = g.rabbits, f = g.foxes.foxes[0], k = r.indexOf(f.prey);
      if (k < 0) return;
      const [x, y] = [r.x[k], r.y[k]], way = Math.atan2(y - f.den.y, x - f.den.x);
      const sides = [1, -1].map((side) => ({ x: x + ${WATCHES_FROM} * Math.cos(way + side * Math.PI / 2), y: y + ${WATCHES_FROM} * Math.sin(way + side * Math.PI / 2) }));
      const clear = (at) => Math.min(...Array.from({ length: r.count }, (_, n) => Math.hypot(r.x[n] - at.x, r.y[n] - at.y)));
      const at = clear(sides[0]) >= clear(sides[1]) ? sides[0] : sides[1];
      g.spirit.stand(at.x, at.y); g.follow.jump(at.x, at.y);`);
  };
  const point = (at: Seen, x: number, y: number): { x: number; y: number } => {
    stage.look(at.camera.x - size / 2, at.camera.y - size / 2, at.nearer, slopeAt(size, at.camera.y));
    const p = new Vector3(x - size / 2, 0.1, y - size / 2).project(stage.camera);
    return { x: ((p.x + 1) / 2) * WIDTH, y: ((1 - p.y) / 2) * HEIGHT };
  };
  const tap = async (x: number, y: number): Promise<void> => {
    if (tablet) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
    await page.waitForTimeout(60);
  };
  const shoot = async (called: string): Promise<void> => {
    // The bars slide in real time.
    await page.waitForTimeout(950);
    await page.screenshot({ path: path.join(out, `foxes-${called}${name}.jpg`), type: "jpeg", quality: 85 });
  };

  const cameAt = await keep(30, "f.foxes.length > 0");
  check((await now()).fox !== undefined, `foxes den there, at ${cameAt.toFixed(1)} minutes, with ${(await now()).rabbits} rabbits${name}`);
  await keep(12, "f.foxes[0].state === 10");
  const before = await runTill((at) => at.phase !== undefined, 60);
  check(before.phase === "warning" && before.wary > 0, `the scene opens with the warning: ${before.wary} rabbits stare${name}`);
  await game("g.run(1.2);");
  const warned = await now();
  check(warned.locked && warned.shown, `it has her walking${name}`);
  await shoot("01-warning");
  // Her taps there and on the weather's switch do nothing.
  await tap(900, 300);
  await tap(60, 60);
  await game("g.run(0.3);");
  const tapped = await now();
  check(Math.hypot(tapped.spirit.x - warned.spirit.x, tapped.spirit.y - warned.spirit.y) < 1e-6 && tapped.weather === "clear", `taps in it do nothing${name}`);
  await runTill((at) => at.phase === "hunt" && at.since > 0.8, 5);
  await shoot("02-hunt");
  await game("for (let k = 0; k < 90 && g.foxes.foxes[0].state !== 4; k += 1) g.run(0.05, 20); g.run(0.2);");
  await shoot("03-pounce");
  await runTill((at) => at.phase === "caught" && at.since > 0.9, 5);
  await shoot("04-caught");
  await runTill((at) => at.phase === "carry" && at.since > 1.8, 8);
  await shoot("05-chase");
  await runTill((at) => at.phase === "drop" && at.since > 1.2, 15);
  await shoot("06-dropped");
  await runTill((at) => at.phase === "cubs" && at.since > 1, 5);
  await shoot("07-looks-at-the-rabbit");
  await runTill((at) => at.phase === "cubs" && at.since > 3, 5);
  await shoot("08-looks-at-the-cubs");
  const asked = await runTill((at) => at.phase === "ask" && at.since > 1, 5);
  await shoot("09-asking");
  if (tablet) {
    await runTill((at) => at.phase !== "ask", 20);
    check((await now()).phase === "give", `with no tap she gives it after a while${name}`);
  } else {
    const far = { x: 1240, y: 640 };
    await tap(far.x, far.y);
    await game("g.run(0.1);");
    check((await now()).phase === "ask", `a tap elsewhere does nothing${name}`);
    const at = point(asked, asked.rabbit!.x, asked.rabbit!.y);
    await tap(at.x, at.y);
    await game("g.run(0.1);");
    check((await now()).phase === "give", `her tap on the rabbit gives it to them${name}`);
  }
  await runTill((at) => at.phase === "give" && at.since > 1.1, 5);
  await shoot("10-giving");
  await runTill((at) => at.phase === "take" && at.since > 0.9, 5);
  await shoot("11-carried-in");
  await runTill((at) => at.phase === "thanks" && at.since > 1.2, 5);
  await shoot("12-looks-back");
  await runTill((at) => at.phase === "others" && at.since > 2.4, 6);
  await shoot("13-the-others");
  const over = await runTill((at) => !at.locked, 12);
  check(!over.locked && !over.shown, `her walking is hers again${name}`);
  await game("g.run(2);");
  const back = await now();
  check(Math.hypot(back.camera.x - back.spirit.x, back.camera.y - back.spirit.y) < 0.5, `the camera is back with her${name}`);
  await shoot("14-hers-again");
  await page.waitForTimeout(700);
  await tap(640, 620);
  await game("g.run(2);");
  const walked = await now();
  check(Math.hypot(walked.spirit.x - back.spirit.x, walked.spirit.y - back.spirit.y) > 1, `and a tap walks her${name}`);

  // A later hunt, hungry again: no scene.
  await setsOut(16);
  const again = await runTill((at) => at.fox?.state === 2, 60);
  check(again.fox?.state === 2 && again.wary > 0, `they warn before a later hunt too (${again.wary})${name}`);
  check(again.phase === undefined && !again.locked, `which has no scene${name}`);
  await game("g.run(1.5);");
  await shoot("15-later-warning");
  await runTill((at) => at.fox?.state === 3, 4);
  await game("g.run(1);");
  await shoot("16-later-hunt");
  let ended = await runTill((at) => at.fox?.state === 6 || at.fox?.state === 7, 12);
  await game("g.run(0.6);");
  await shoot("17-later-end");
  // And on till one of its hunts ends in a catch, seen plainly and with no scene.
  for (let hunts = 0; hunts < 8 && ended.fox?.state !== 6; hunts += 1) {
    await setsOut(6);
    await keep(1, "f.foxes[0].state === 3");
    ended = await runTill((at) => at.fox?.state === 6 || at.fox?.state === 7, 12);
  }
  check(ended.fox?.state === 6 && ended.phase === undefined && !ended.locked, `a later hunt ends in a catch, with no scene${name}`);
  await game("const f = g.foxes.foxes[0]; g.spirit.stand(f.x - 2, f.y + 1); g.follow.jump(f.x, f.y); g.run(0.4);");
  await shoot("18-later-catch");
  await page.close();
}

const views: [string, boolean][] = [["", false], ["-tablet", true]];
await Promise.all(views.filter(([, tablet]) => only === undefined || (only === "tablet") === tablet).map(([name, tablet]) => seen(name, tablet)));
await browser.close();
await server.close();
rmSync(dist, { recursive: true, force: true });
if (failures.length > 0) {
  console.log(`\n${failures.length} check(s) failed`);
  process.exit(1);
}
console.log("\nevery check passed");
