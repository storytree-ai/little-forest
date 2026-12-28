// The first rabbit to trust her as seen (ADR-0047 D3, D4, increment_84c5c5ddcfd2): builds the game and opens it at 1280x800 on the
// desktop and at her tablet's size (1.5 device pixel ratio, touch), its time held, with rabbits in a green glade that nearly trust her
// so far, their grass and water kept by hand. She stands still till the first comes right up to her, and the event is run frame by
// frame, from just before it to her walking again; once with her standing as it begins and once with her sitting in the grass.
// It checks that the bars and the camera open and close it, that her taps and one on the weather's switch do nothing and none is
// kept, that a page hidden in it holds it and it goes on, that a tap after it walks her, and that it does not come twice.
//
//   node packages/tablet/seen-first-trust.ts [out dir] [chrome path]
//
// Writes first-trust-*.jpg (with -tablet for the tablet's) and exits non-zero if a check fails. About a minute.
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { build, preview } from "vite";

import { TRUST_STEPS, TRUSTING } from "@little-forest/animals/rabbits";
import { openChrome } from "@little-forest/look-and-sound/capture-chrome";

const [WIDTH, HEIGHT] = [1280, 800];
const out = process.argv[2] ?? ".";
const chrome = process.argv[3] ?? "/usr/bin/google-chrome";
mkdirSync(out, { recursive: true });

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-first-trust-"));
await build({ root, logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const url = server.resolvedUrls?.local[0];
if (url === undefined) throw new Error("the preview server has no address");
const browser = await openChrome(chrome);

const failures: string[] = [];
interface Seen {
  locked: boolean;
  shown: boolean;
  nearer: number;
  idle: string | undefined;
  showing: number[];
  spirit: { x: number; y: number };
  weather: string;
}
interface Frame {
  shot: string;
  said: string;
}

async function seen(called: "standing" | "sitting", tablet: boolean): Promise<void> {
  const name = `${called}${tablet ? "-tablet" : ""}`;
  const check = (ok: boolean, what: string): void => {
    console.log(`${ok ? "ok  " : "FAIL"} ${name}: ${what}`);
    if (!ok) failures.push(what);
  };
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: tablet ? 1.5 : 1, hasTouch: tablet, isMobile: tablet });
  page.on("pageerror", (error) => check(false, `the page threw: ${error.message}`));
  await page.goto(`${url}?seed=7&ticks=0&foxes=0&trust`);
  await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
  const game = <T>(body: string): Promise<T> => page.evaluate(`(() => { const g = window.littleForest; ${body} })()`) as Promise<T>;
  await game(`g.freeze(true); const { meadow, rabbits } = g; const m = meadow.size / 2;
    g.keep = () => { meadow.grass.fill(0.9); meadow.ground.fill(1); rabbits.thirst.fill(0); };
    g.keep(); g.spirit.stand(m, m); g.follow.jump(m, m);
    for (const [x, y] of [[3.5, -2], [-4, 2], [1.5, -4.5], [-3, -3], [4, 3]]) { const at = meadow.room(m + x, m + y, 0.5); rabbits.crowdIn(at.x, at.y); }`);
  const now = (): Promise<Seen> => game<Seen>(`return { locked: g.events.locked, shown: g.events.shown, nearer: g.nearer(), idle: g.idles.now?.doing, showing: Array.from(g.rabbits.showing.slice(0, g.rabbits.count)), spirit: { x: g.spirit.x, y: g.spirit.y }, weather: g.meadow.weather };`);
  const step = async (seconds: number): Promise<Seen> => {
    await game(`g.keep(); g.run(${seconds});`);
    return now();
  };
  const shoot = async (): Promise<string> => (await page.screenshot({ type: "jpeg", quality: 85 })).toString("base64");
  const tap = async (x: number, y: number): Promise<void> => {
    if (tablet) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
    await page.waitForTimeout(60);
  };
  // Unseen, till they trust her so far; then she takes a step, so that the next comes to her afresh, and stands.
  await game(`for (let k = 0; k < 4000 && g.rabbits.trust < ${TRUST_STEPS[TRUSTING]!.from - (called === "sitting" ? 36 : 0)}; k += 1) { g.keep(); g.advance(1); }
    g.play.tap({ x: g.spirit.x + 0.8, y: g.spirit.y, flower: -1 });`);
  const frames: Frame[] = [];
  let at = await step(0.1);
  let before = "";
  let idled: string | undefined;
  for (let ran = 0; ran < 90 && !at.locked; ran += 0.1) {
    before = await (ran % 0.5 < 0.1 ? shoot() : before);
    idled = at.idle;
    at = await step(0.1);
  }
  const down = idled === "sits" || idled === "lies";
  check(at.locked && down === (called === "sitting"), `it begins by itself, she ${idled ?? "stands"}`);
  frames.push({ shot: before, said: "before" });
  const was = at;
  let [lasted, nearest, tapped] = [0, 1, false];
  const shows = new Set<number>();
  while (at.locked && lasted < 20) {
    for (let k = 0; k < 5 && at.locked; k += 1) {
      at = await step(0.1);
      lasted += 0.1;
      nearest = Math.max(nearest, at.nearer);
      for (const what of at.showing) if (what !== 0) shows.add(what);
    }
    // The bars slide in real time.
    if (lasted < 1 || !at.shown) await page.waitForTimeout(950);
    frames.push({ shot: await shoot(), said: `${lasted.toFixed(1)} s` });
    if (tapped || lasted < 2.5) continue;
    tapped = true;
    await page.screenshot({ path: path.join(out, `first-trust-${name}-screen.jpg`), type: "jpeg", quality: 85 });
    await tap(1000, 300);
    await tap(50, 50);
    const after = await step(0.1);
    lasted += 0.1;
    check(after.weather === was.weather && after.spirit.x === was.spirit.x && after.spirit.y === was.spirit.y, "her taps do nothing, the switch's among them");
    await game("Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange'));");
    await page.waitForTimeout(400);
    await game("delete document.visibilityState; document.dispatchEvent(new Event('visibilitychange'));");
  }
  check(!at.locked && at.nearer === 1, `her walking is hers again, the camera as it was, ${lasted.toFixed(1)} s after it began, the page hidden in it`);
  check(nearest > 1.5, `the camera came in nearer (${nearest.toFixed(2)})`);
  check(shows.has(2) && shows.has(3), "it sniffs her and rubs its chin on her");
  const over = await step(1);
  check(over.spirit.x === was.spirit.x && over.weather === was.weather, "no tap was kept");
  let twice = false;
  for (let ran = 0; ran < 40; ran += 0.5) twice ||= (await step(0.5)).locked;
  check(!twice, "it does not come twice");
  await page.waitForTimeout(700);
  await tap(1000, 300);
  const walked = await step(2);
  check(Math.hypot(walked.spirit.x - was.spirit.x, walked.spirit.y - was.spirit.y) > 1, "a tap walks her again");
  const [across, width, height] = [4, 480, 300];
  const sheet = await browser.newPage({ viewport: { width: across * width, height: Math.ceil(frames.length / across) * height } });
  await sheet.setContent(`<body style="margin:0;display:flex;flex-wrap:wrap;font:15px sans-serif;color:#fff">${frames.map(({ shot, said }) => `<div style="position:relative;width:${width}px;height:${height}px;box-shadow:inset 0 0 0 1px #fff"><img style="width:100%" src="data:image/jpeg;base64,${shot}"><b style="position:absolute;right:6px;bottom:4px;text-shadow:0 0 3px #000">${said}</b></div>`).join("")}</body>`);
  await sheet.screenshot({ path: path.join(out, `first-trust-${name}.jpg`), type: "jpeg", quality: 82 });
  await sheet.close();
  await page.close();
}

await Promise.all([seen("standing", false), seen("standing", true), seen("sitting", false), seen("sitting", true)]);
await browser.close();
await server.close();
rmSync(dist, { recursive: true, force: true });
if (failures.length > 0) {
  console.log(`\n${failures.length} check(s) failed`);
  process.exit(1);
}
console.log("\nevery check passed");
