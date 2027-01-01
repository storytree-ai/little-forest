// The movements that stand in for two of the locked girl's dances till her own are made (contracts 2.26, 2.28 and 2.30; 2.1 and 2.3 of The
// forest spirit): builds the game, opens it with ?girl at 1280x800 on the desktop (1x) and at her tablet's size (1.5 device pixel ratio), and
// takes frame after frame of her skipping round at the opening, and of her happy skip on the spot as it turns to rain. Then by herself, from the
// front, the back and both sides (girl-dances-round.ts), and looked at from all round for her dress to cover her.
//
//   node packages/tablet/seen-girl-dances.ts [out dir] [chrome path]
//
// Writes <opening|rain>-<size>.jpg, whole-<opening|rain>-<size>.jpg and round-<opening|rain>.jpg, and exits non-zero if a check fails.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { build, createServer, preview } from "vite";

import { openChrome } from "@little-forest/look-and-sound/capture-chrome";

const [out = ".", chrome = "/usr/bin/google-chrome"] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const root = fileURLToPath(new URL(".", import.meta.url));
const browser = await openChrome(chrome);
const failures: string[] = [];
const SIZES = { desktop: { deviceScaleFactor: 1 }, tablet: { deviceScaleFactor: 1.5, hasTouch: true, isMobile: true } } as const;
const CLOSE = { width: 150, height: 170 };
// What is asked of the page, what she is then to be at, and how many pictures, how far apart, in seconds.
const DANCES = {
  opening: { asks: "&ticks=0&opening", begins: "g.moment() === 'wakes'", set: "", pictures: 64, apart: 2 / 15 },
  rain: { asks: "&ticks=60&foxes=0", begins: "g.spirit.dance === 'rain'", set: "g.showRabbits(false); g.showBees(false); g.spirit.stand(mid, mid); g.follow.jump(mid, mid); g.run(1, 30); g.play.switchWeather();", pictures: 40, apart: 0.1 },
} as const;
type Dance = keyof typeof DANCES;

async function sheet(name: string, shots: string[], columns: number): Promise<void> {
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  await page.setContent(`<style>body{margin:0;display:inline-grid;grid-template-columns:repeat(${columns},auto);gap:3px;background:#fff}img{display:block}</style>${shots.map((shot) => `<img src="data:image/png;base64,${shot}">`).join("")}`);
  await page.locator("body").screenshot({ path: path.join(out, `${name}.jpg`), type: "jpeg", quality: 82 });
  await page.close();
}

async function inGame(url: string, dance: Dance, size: keyof typeof SIZES): Promise<void> {
  const { asks, begins, set, pictures, apart } = DANCES[dance];
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, ...SIZES[size] });
  page.on("pageerror", (error) => failures.push(`${dance} (${size}): ${String(error)}`));
  await page.goto(`${url}?seed=7&fps=0&girl${asks}`);
  await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
  const game = <T>(body: string): Promise<T> => page.evaluate(`(() => { const g = window.littleForest, mid = g.meadow.size / 2; ${body} })()`) as Promise<T>;
  const began = await game<boolean>(`${set} for (let k = 0; k < 600; k += 1) { if (${begins}) return true; g.run(1 / 30, 30); } return false;`);
  if (!began) failures.push(`${dance} (${size}): it never began`);
  const shots: string[] = [];
  for (let k = 0; k < pictures; k += 1) {
    const { x, y } = await game<{ x: number; y: number }>("return g.onScreen(g.spirit.x, g.spirit.y);");
    shots.push((await page.screenshot({ clip: { x: Math.round(x - CLOSE.width / 2), y: Math.round(y - CLOSE.height * 0.76), ...CLOSE } })).toString("base64"));
    if (k === Math.round(pictures * 0.45)) writeFileSync(path.join(out, `whole-${dance}-${size}.jpg`), await page.screenshot({ type: "jpeg", quality: 80 }));
    await game(`g.run(${apart}, 30);`);
  }
  await page.close();
  await sheet(`${dance}-${size}`, shots, 8);
}

// Nothing of her hips or the very tops of her thighs is ever seen; of her thighs just over her hem, no more than this share of her, as in her idles.
const MOST_BARE = { hips: 0.0003, high: 0.03, low: 0.03 } as const;
async function round(url: string, name: Dance): Promise<void> {
  const page = await browser.newPage();
  page.on("pageerror", (error) => failures.push(String(error)));
  await page.route("**/blank", (route) => route.fulfill({ contentType: "text/html", body: "<canvas></canvas>" }));
  await page.goto(`${url}blank`);
  const { strip, hips, high, low } = (await page.evaluate(async (dance) => (await import("/girl-dances-round.ts" as string)).dancesRound(dance), name === "opening" ? "wakes" : "rain")) as { strip: string[]; hips: number; high: number; low: number };
  await page.close();
  const share = (of: number): string => `${(of * 100).toFixed(2)}%`;
  const said = `her dress, ${name}: her hips and the tops of her thighs are at most ${share(hips)} of what is seen of her; her legs just over her hem at most ${share(high)}, and ${share(low)} from near the ground`;
  console.log(said);
  if (hips > MOST_BARE.hips || high > MOST_BARE.high || low > MOST_BARE.low) failures.push(said);
  await sheet(`round-${name}`, strip, 20);
}

const dist = mkdtempSync(path.join(tmpdir(), "little-forest-girl-dances-"));
const dev = await createServer({ root, logLevel: "silent", server: { port: 0, hmr: false }, optimizeDeps: { entries: ["girl-dances-round.ts"] } });
await Promise.all([build({ root, logLevel: "silent", build: { outDir: dist, emptyOutDir: true } }), dev.listen()]);
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const names = Object.keys(DANCES) as Dance[];
await Promise.all(names.flatMap((name) => [round(dev.resolvedUrls!.local[0]!, name), ...(["desktop", "tablet"] as const).map((size) => inGame(server.resolvedUrls!.local[0]!, name, size))]));
await browser.close();
await Promise.all([server.close(), dev.close()]);
rmSync(dist, { recursive: true, force: true });
for (const failure of failures) console.error(`FAIL ${failure}`);
process.exit(failures.length > 0 ? 1 : 0);
