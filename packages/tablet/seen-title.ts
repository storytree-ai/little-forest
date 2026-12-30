// The title screen (ADR-0051 D5), as seen: builds the game and opens it at 1280x800 on the desktop and at her tablet's 1.5
// pixel ratio, twice each, side by side. Over a slow connection (1 Mbps, 300 ms) it shoots the title before the script has arrived,
// twice while the art comes in, ready, and the forest after her tap. Over a quicker one whose server fails one file until told to
// stop (src/faulty-server.ts), it shoots it being tried again and failing, and checks it goes back to loading and then ready. It says when each was.
//
//   node packages/tablet/seen-title.ts [out dir] [chrome path]
//
// Writes title-*.jpg (with -tablet for the tablet's) and title.json, and exits non-zero if a check fails.
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { build } from "vite";

import { openChrome } from "@little-forest/look-and-sound/capture-chrome";

import { serveFaultily } from "./src/faulty-server.ts";

const [out = ".", chrome = "/usr/bin/google-chrome"] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-title-"));
await build({ root, logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const heron = readdirSync(path.join(dist, "assets")).find((file) => file.startsWith("heron"))!;
const browser = await openChrome(chrome);
const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

const failures: string[] = [];
const times: Record<string, Record<string, number>> = {};
async function profile(tablet: boolean, faulty: boolean): Promise<void> {
  const name = `${tablet ? "tablet" : "desktop"}${faulty ? ", a file failing" : ""}`;
  const began = performance.now();
  const passed = (): number => Math.round((performance.now() - began) / 100) / 10;
  const at = (times[name] = {} as Record<string, number>);
  const check = (ok: boolean, said: string): void => {
    console.log(`${ok ? "ok  " : "FAIL"} ${passed()} s, ${name}: ${said}`);
    at[said] = passed();
    if (!ok) failures.push(said);
  };
  let failing = faulty;
  const server = await serveFaultily(dist, (file) => (failing && file === heron ? "error" : undefined), faulty ? { bytesPerSecond: 500_000, delay: 100 } : { bytesPerSecond: 125_000, delay: 300 });
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: tablet ? 1.5 : 1, hasTouch: tablet, isMobile: tablet });
  const page = await context.newPage();
  page.on("pageerror", (error) => check(false, error.message));
  // Every state the title goes through, however short.
  await page.addInitScript(() => {
    const states: string[] = [];
    Object.assign(window, { states });
    new MutationObserver(() => {
      const state = document.getElementById("title")?.dataset.state;
      if (state !== undefined && states.at(-1) !== state) states.push(state);
    }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-state"] });
  });
  const shot = async (step: string): Promise<void> => {
    writeFileSync(path.join(out, `title-${step}${tablet ? "-tablet" : ""}.jpg`), await page.screenshot({ type: "jpeg", quality: 88 }));
  };
  const now = () =>
    page.evaluate(() => {
      const title = document.getElementById("title");
      return { state: title?.dataset.state, share: Number(title?.dataset.share), arrived: window.littleForestLoading?.standing.arrived ?? 0 };
    });
  const until = async (ready: (seen: Awaited<ReturnType<typeof now>>) => boolean, said: string): Promise<void> => {
    for (let seen = await now(); !ready(seen); await wait(50), seen = await now()) if (passed() > 100) throw new Error(`${name}: never ${said}: ${JSON.stringify(seen)}`);
    check(true, said);
  };
  await page.goto(`${server.url}?seed=7`, { waitUntil: "commit" });
  if (faulty) {
    await until(({ state }) => state === "again", "a file is tried again");
    await wait(1000);
    await shot("again");
    await until(({ state }) => state === "failing", "it keeps failing");
    await wait(1000);
    await shot("failing");
    failing = false;
    await until(({ state }) => state === "ready", "it arrives, and the game is ready");
    const states = await page.evaluate(() => (window as unknown as { states: string[] }).states.join(", "));
    check(states === "loading, again, failing, loading, ready", `the title went: ${states}`);
  } else {
    await until(({ share }) => share > 0, "the title is there, and growing");
    await shot("1-opens");
    check((await now()).arrived === 0, "before the script has arrived");
    await until(({ share }) => share > 0.35, "a third has come");
    await shot("2-loading");
    await until(({ share }) => share > 0.75, "three quarters have come");
    await shot("3-most");
    await until(({ state }) => state === "ready", "ready");
    await wait(1500);
    await shot("4-ready");
    check(((await page.evaluate(() => document.body.innerText)) as string).trim() === "", "no text");
    if (tablet) await page.touchscreen.tap(640, 400);
    else await page.mouse.click(640, 400);
    await until(({ state }) => state === undefined, "one tap plays");
    await wait(3500);
    await shot("5-plays");
  }
  await context.close();
  await server.close();
}
await Promise.all([profile(false, false), profile(true, false), profile(false, true), profile(true, true)]);
await browser.close();
rmSync(dist, { recursive: true, force: true });
writeFileSync(path.join(out, "title.json"), `${JSON.stringify(times, null, 2)}\n`);
if (failures.length > 0) process.exit(1);
