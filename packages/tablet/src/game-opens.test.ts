// The built game, opened in Chrome at her tablet's size from a server that goes wrong on purpose. More cases, each by
// itself and timed, are in seen-loading.ts.
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";

import type { Page } from "playwright";
import { build } from "vite";

import { openChrome } from "@little-forest/look-and-sound/capture-chrome";

import { type Fault, type FaultyServer, serveFaultily } from "./faulty-server.ts";
import type { Standing } from "./loading.ts";

// How long a wait lasts before the test gives up on it. It says nothing of how fast the game opens: these all run at once,
// drawn without a graphics card in CI, where an opening that works has taken a minute.
const GIVE_UP = 180_000;

const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

describe("the game opens on a patchy connection", { concurrency: true }, () => {
  const dist = mkdtempSync(path.join(tmpdir(), "little-forest-opens-"));
  let browser: Awaited<ReturnType<typeof openChrome>>;
  let files: string[];
  const named = (start: string): string => files.find((file) => file.startsWith(start))!;
  before(async () => {
    await build({ root: fileURLToPath(new URL("..", import.meta.url)), logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
    files = readdirSync(path.join(dist, "assets"));
    browser = await openChrome("/usr/bin/google-chrome");
  });
  after(async () => {
    await browser?.close();
    rmSync(dist, { recursive: true, force: true });
  });

  async function opens(server: FaultyServer, meanwhile?: () => Promise<void>, asks = ""): Promise<Standing> {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true, isMobile: true });
    try {
      const page = await context.newPage();
      await page.goto(`${server.url}?seed=7&ticks=0${asks}`, { waitUntil: "commit" });
      await meanwhile?.();
      await page.waitForSelector("canvas", { timeout: GIVE_UP });
      return await page.evaluate(() => window.littleForestLoading!.standing);
    } finally {
      await context.close();
      await server.close();
    }
  }

  test("1.3 after a file of every kind, and the script, has failed or stalled once", async () => {
    const wrong = new Map<string, Fault>([
      [named("index"), "cut"],
      [named("pine-01-colour"), "refused"],
      [named("pine-02-normal"), "error"],
      [named("pine-03-depth"), "cut"],
      [named("ground-normal"), "stall"],
      [named("ground-colour"), "portal"],
      [named("heron"), "silent"],
      [named("proxies"), "error"],
      [named("forest-spirit"), "cut"],
    ]);
    // Chrome itself asks again once when a connection it was reusing drops.
    const server = await serveFaultily(dist, (file, nth) => (nth <= (wrong.get(file) === "refused" ? 2 : 1) ? wrong.get(file) : undefined));
    const standing = await opens(server);
    assert.equal(standing.arrived, standing.files);
    assert.equal(standing.again, 0);
    for (const file of new Set(server.asked)) if (!wrong.has(file) && file !== "favicon.ico") assert.equal(server.asked.filter((name) => name === file).length, 1, `1.4 ${file} is fetched once`);
  });

  test("1.4 what she waits for before the first view is at most half of what it was, 5.6 MB", async () => {
    const server = await serveFaultily(dist);
    await opens(server);
    // As GitHub Pages sends them: the script and the models gzipped, the pictures as they are.
    const sent = [...new Set(server.asked)].filter((file) => file !== "index.html" && file !== "favicon.ico" && !file.endsWith(".mp3")).map((file) => {
      const body = readFileSync(path.join(dist, "assets", file));
      return /\.(js|glb)$/.test(file) ? gzipSync(body).length : body.length;
    });
    const total = sent.reduce((sum, bytes) => sum + bytes, 0);
    assert.ok(sent.length > 80 && total <= 2_800_000, `${sent.length} files, ${total} bytes`);
  });

  // The names of hers, from her files as Mick locked them, and a word only the library that reads them has.
  const HERS = /^(girl|stand|walk|run|jump)-[\w-]+\.(vrm|json)$/;
  const LIBRARY = "VRMC_springBone";
  const scriptsOf = (server: FaultyServer): string[] => [...new Set(server.asked)].filter((file) => file.endsWith(".js"));
  const holds = (file: string): boolean => readFileSync(path.join(dist, "assets", file)).includes(LIBRARY);

  test("2.27 without the parent's word, nothing of the locked girl is fetched or kept on the tablet", async () => {
    const server = await serveFaultily(dist);
    await opens(server);
    assert.deepEqual(server.asked.filter((file) => HERS.test(file)), []);
    assert.deepEqual(scriptsOf(server).map(holds), [false], "one script, without the library that reads her");
    const kept = Object.keys(JSON.parse(/^const KEPT = (.*);$/m.exec(readFileSync(path.join(dist, "keeper.js"), "utf8"))![1]!).files).map((file) => path.basename(file));
    assert.ok(kept.length > 80);
    assert.deepEqual(kept.filter((file) => HERS.test(file) || (file.endsWith(".js") && holds(file))), []);
  });

  test("2.24, 2.27 with the word, the game opens with the girl Mick locked, byte for byte, from a script of its own", async () => {
    const server = await serveFaultily(dist);
    const standing = await opens(server, undefined, "&girl");
    assert.equal(standing.arrived, standing.files);
    const hers = new Map([...new Set(server.asked)].filter((file) => HERS.test(file)).map((file) => [file.replace(/-[\w-]+(?=\.)/, ""), file]));
    assert.deepEqual([...hers.keys()].sort(), ["girl.json", "girl.vrm", "jump.json", "run.json", "stand.json", "walk.json"]);
    for (const [name, file] of hers) assert.ok(readFileSync(path.join(dist, "assets", file)).equals(readFileSync(new URL(`../../look-and-sound/art/girl/${/^girl/.test(name) ? "" : "movements/"}${name}`, import.meta.url))), name);
    assert.deepEqual(scriptsOf(server).map(holds), [true], "one script, and not the other one too");
  });

  test("1.5 after the connection drops part-way and comes back, without a reload", async () => {
    const server = await serveFaultily(dist, undefined, { bytesPerSecond: 2_000_000, delay: 20 });
    await opens(server, async () => {
      while (server.asked.length < 20) await wait(20);
      await server.down();
      await wait(4000);
      await server.up();
    });
    assert.equal(server.asked.filter((file) => file === "index.html").length, 1);
  });

  test("1.6 from a page whose build is no longer published, on the one that is", async () => {
    const now = readFileSync(path.join(dist, "index.html"));
    const old = Buffer.from(now.toString().replace(/index-[\w-]+\.js/, "index-longgone.js"));
    let pages = 0;
    const server = await serveFaultily((file) => {
      if (file === "index.html") return (pages += 1) === 1 ? old : now;
      return files.includes(file) ? readFileSync(path.join(dist, "assets", file)) : undefined;
    });
    await opens(server);
    assert.ok(server.asked.includes("index-longgone.js"));
  });

  const SIZES = { desktop: { deviceScaleFactor: 1 }, tablet: { deviceScaleFactor: 1.5, hasTouch: true, isMobile: true } };
  for (const [size, options] of Object.entries(SIZES)) {
    // The page as she gets it, counting what the forest draws: each drawing of it clears its canvas first.
    async function title(server: FaultyServer, run: (page: Page) => Promise<void>): Promise<void> {
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, ...options });
      try {
        const page = await context.newPage();
        await page.addInitScript(() => {
          const { clear } = WebGL2RenderingContext.prototype;
          const count = { drawings: 0, sounds: 0 };
          const states: string[] = [];
          Object.assign(window, { count, states });
          // Every state the title goes through, however short.
          new MutationObserver(() => {
            const state = document.getElementById("title")?.dataset.state;
            if (state !== undefined && states.at(-1) !== state) states.push(state);
          }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-state"] });
          WebGL2RenderingContext.prototype.clear = function (mask) {
            count.drawings += 1;
            clear.call(this, mask);
          };
          window.AudioContext = class extends AudioContext {
            constructor() {
              super();
              count.sounds += 1;
            }
          };
        });
        await page.goto(`${server.url}?seed=7`, { waitUntil: "commit" });
        await run(page);
      } finally {
        await context.close();
        await server.close();
      }
    }
    const state = (page: Page): Promise<string | undefined> => page.evaluate(() => document.getElementById("title")?.dataset.state);
    const counted = (page: Page): Promise<{ drawings: number; sounds: number }> => page.evaluate(() => ({ ...(window as unknown as { count: { drawings: number; sounds: number } }).count }));
    const until = async (page: Page, wanted: string | undefined): Promise<void> => {
      for (const from = Date.now(); (await state(page)) !== wanted; await wait(30)) assert.ok(Date.now() - from < GIVE_UP, `the title is ${wanted ?? "gone"}, not ${await state(page)}`);
    };
    const tap = (page: Page, x: number, y: number): Promise<void> => (size === "tablet" ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));

    test(`1.8 the title is on the screen before the script has arrived, and its wreath grows as files do (${size})`, async () => {
      // 1 Mbps and 300 ms.
      const server = await serveFaultily(dist, undefined, { bytesPerSecond: 125_000, delay: 300 });
      await title(server, async (page) => {
        await page.waitForFunction(() => performance.getEntriesByName("first-contentful-paint").length > 0 && document.getElementById("title")?.dataset.state === "loading");
        assert.equal(await page.evaluate(() => window.littleForestLoading!.standing.arrived), 0, "the script is still on its way");
        const grown = (): Promise<number> => page.evaluate(() => Number(document.getElementById("title")!.dataset.share));
        const first = await grown();
        await wait(1500);
        const later = await grown();
        assert.ok(later > first && later < 1, `${first}, then ${later}`);
      });
    });

    test(`1.9, 1.10 a failing file shows till it arrives; the button plays once the game is ready, and no other tap does anything (${size})`, async () => {
      let held = true;
      const server = await serveFaultily(dist, (file) => (held && file === named("heron") ? "error" : undefined));
      await title(server, async (page) => {
        await until(page, "again");
        await until(page, "failing");
        await tap(page, 640, 400);
        held = false;
        await until(page, "ready");
        assert.deepEqual(await page.evaluate(() => (window as unknown as { states: string[] }).states), ["loading", "again", "failing", "loading", "ready"], "1.9");
        const { standing, total } = await page.evaluate(() => ({ standing: window.littleForestLoading!.standing, total: Number(document.querySelector<HTMLElement>("script[data-bytes]")!.dataset.bytes) }));
        assert.ok(Math.abs(standing.bytes / total - 1) < 0.01, `the page knows how much there is to come: ${total}, and ${standing.bytes} came`);
        const before = await counted(page);
        for (const [x, y] of [[50, 50], [640, 90], [200, 400], [1000, 650], [640, 640]] as const) await tap(page, x, y);
        await wait(700);
        assert.equal(await state(page), "ready");
        assert.deepEqual(await counted(page), { drawings: before.drawings, sounds: 0 }, "the forest waits, and is silent");
        await tap(page, 640, 400);
        await until(page, undefined);
        // However slowly this machine draws, it goes on being drawn; a forest that waits is never drawn again.
        for (const from = Date.now(); (await counted(page)).drawings <= before.drawings + 5; await wait(30)) assert.ok(Date.now() - from < GIVE_UP, "the forest runs");
        assert.equal((await counted(page)).sounds, 1, "the tap let the sound begin");
      });
    });
  }

  test("1.11 a held meadow opens straight into the forest", async () => {
    const server = await serveFaultily(dist);
    const page = await browser.newPage();
    try {
      await page.goto(`${server.url}?seed=7&ticks=0`);
      await page.waitForFunction(() => "littleForest" in window, null, { timeout: GIVE_UP });
      assert.equal(await page.evaluate(() => document.getElementById("title")), null);
    } finally {
      await page.close();
      await server.close();
    }
  });
});
