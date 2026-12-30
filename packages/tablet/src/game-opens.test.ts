// The built game, opened in Chrome at her tablet's size from a server that goes wrong on purpose. More cases, each by
// itself and timed, are in seen-loading.ts.
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { build } from "vite";

import { openChrome } from "@little-forest/look-and-sound/capture-chrome";

import { type Fault, type FaultyServer, serveFaultily } from "./faulty-server.ts";
import type { Standing } from "./loading.ts";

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

  async function opens(server: FaultyServer, meanwhile?: () => Promise<void>): Promise<Standing> {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true, isMobile: true });
    try {
      const page = await context.newPage();
      await page.goto(`${server.url}?seed=7&ticks=0`, { waitUntil: "commit" });
      await meanwhile?.();
      await page.waitForSelector("canvas", { timeout: 60_000 });
      return await page.evaluate(() => window.littleForestLoading!.standing);
    } finally {
      await context.close();
      await server.close();
    }
  }

  test("1.3 after a file of every kind, and the script, has failed or stalled once", async () => {
    const wrong = new Map<string, Fault>([
      [files.find((file) => file.endsWith(".js"))!, "cut"],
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
});
