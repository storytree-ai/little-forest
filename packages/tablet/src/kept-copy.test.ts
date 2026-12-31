// The copy the published page keeps on the tablet (keeper.ts, keep.ts), in Chrome, on the built game served from a
// sub-path of an address that is not this computer's own, as GitHub Pages serves it.
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import type { BrowserContext, Page } from "playwright";
import { build } from "vite";

import { openChrome } from "@little-forest/look-and-sound/capture-chrome";

import { type Fault, type FaultyServer, serveFaultily } from "./faulty-server.ts";
import { keepCopy, keepsCopy } from "./keep.ts";

const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

type Version = "one" | "two";
const HOST = "http://forest.test";
const GAME = `${HOST}/little-forest/`;

test("3.7 only the published address, opened plainly, keeps a copy", () => {
  const keeps = (address: string): boolean => keepsCopy(new URL(address));
  assert.ok(keeps("https://storytree-ai.github.io/little-forest/"));
  assert.ok(!keeps("https://storytree-ai.github.io/little-forest/?perf"));
  for (const here of ["localhost:5173", "127.0.0.1:4173", "[::1]:4173"]) assert.ok(!keeps(`http://${here}/`), here);
});

// Chrome now and then leaves a whole new version waiting though the one before it is idle, too seldom for a browser test to
// catch: here is one that takes over only when it is asked again.
test("3.4 a whole new version that is left waiting is asked again to take over", async (t) => {
  const page = new EventTarget();
  for (const name of ["addEventListener", "removeEventListener"] as const) {
    const had = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value: page[name].bind(page) });
    t.after(() => (had === undefined ? Reflect.deleteProperty(globalThis, name) : Object.defineProperty(globalThis, name, had)));
  }
  let asked = 0;
  const its = {
    active: {},
    installing: null,
    waiting: { postMessage: () => void ((asked += 1) === 2 && (its.waiting = null)) } as { postMessage(): void } | null,
    update: async () => {},
  };
  await keepCopy({ register: async () => its } as unknown as ServiceWorkerContainer);
  assert.equal(asked, 2, "asked till it takes over, and then no more");
});

// How long a wait lasts before the test gives up on it, as in game-opens.test.ts: CI is slow, and that is not what is tested.
const GIVE_UP = 180_000;

describe("the tablet's copy of the game", { concurrency: 2 }, () => {
  const made = mkdtempSync(path.join(tmpdir(), "little-forest-kept-"));
  const scripts = {} as Record<Version, string>;
  before(async () => {
    for (const version of ["one", "two"] as const) {
      const outDir = path.join(made, version);
      const says = { name: "says-its-version", transform: (code: string, id: string) => (id.endsWith("/src/main.ts") ? `${code}\nObject.assign(window, { version: ${JSON.stringify(version)} });` : undefined) };
      await build({ root: fileURLToPath(new URL("..", import.meta.url)), logLevel: "silent", plugins: [says], build: { outDir, emptyOutDir: true } });
      scripts[version] = readdirSync(path.join(outDir, "assets")).find((file) => file.endsWith(".js"))!;
    }
    assert.notEqual(scripts.one, scripts.two);
  });
  after(() => rmSync(made, { recursive: true, force: true }));

  interface Tablet {
    server: FaultyServer;
    context: BrowserContext;
    published: Version;
    fault: (file: string, nth: number) => Fault | undefined;
    /** Opens the game afresh, with nothing in the browser's own cache, runs `then` in it once it is ready, and closes it. */
    opens(then?: (page: Page) => Promise<void>, query?: string): Promise<string>;
  }
  async function onTablet(run: (tablet: Tablet) => Promise<void>): Promise<void> {
    const server = await serveFaultily(
      (file) => [path.join(made, tablet.published, file), path.join(made, tablet.published, "assets", file)].filter((at) => existsSync(at)).map((at) => readFileSync(at))[0],
      (file, nth) => tablet.fault(file, nth),
    );
    const browser = await openChrome("/usr/bin/google-chrome", [`--host-resolver-rules=MAP forest.test:80 ${new URL(server.url).host}`, `--unsafely-treat-insecure-origin-as-secure=${HOST}`]);
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true, isMobile: true });
    const tablet: Tablet = {
      server,
      context,
      published: "one",
      fault: () => undefined,
      async opens(then, query = "") {
        const page = await context.newPage();
        try {
          await (await context.newCDPSession(page)).send("Network.clearBrowserCache");
          await page.goto(GAME + query, { waitUntil: "commit" });
          await page.waitForFunction(() => "version" in window, null, { timeout: GIVE_UP });
          const version = await page.evaluate(() => (window as unknown as { version: string }).version);
          await then?.(page);
          return version;
        } finally {
          await page.close();
        }
      },
    };
    try {
      await run(tablet);
    } finally {
      await browser.close();
      await server.close();
    }
  }

  // Every file kept, by the copy it is in.
  const copies = (page: Page): Promise<Record<string, string[]>> =>
    page.evaluate(async () => Object.fromEntries(await Promise.all((await caches.keys()).map(async (name) => [name, (await (await caches.open(name)).keys()).map(({ url }) => url)] as const))));
  const has = (kept: Record<string, string[]>, version: Version): boolean => Object.values(kept).some((files) => files.some((file) => file.endsWith(scripts[version])));
  async function until(what: string, holds: () => Promise<boolean>): Promise<void> {
    for (const from = Date.now(); !(await holds()); await wait(50)) assert.ok(Date.now() - from < GIVE_UP, what);
  }
  // A whole copy of this version is what the next opening will use.
  const kept = (version: Version) => (page: Page): Promise<void> =>
    until(`version ${version} is kept`, async () => has(await copies(page), version) && (await page.evaluate(async () => {
      const its = await navigator.serviceWorker.getRegistration();
      return its !== undefined && its.active?.state === "activated" && its.installing === null && its.waiting === null;
    })));

  test("3.3 after one full load it opens and plays with no connection, sounds included", () =>
    onTablet(async ({ server, opens }) => {
      await opens(kept("one"));
      // The browser throws a file away to make room: the game still opens, and the copy is made whole again.
      await opens(async (page) => {
        await page.evaluate(async (script) => (await caches.open((await caches.keys())[0]!)).delete(`assets/${script}`), scripts.one);
        assert.ok(!has(await copies(page), "one"));
      });
      assert.equal(await opens((page) => until("the copy is whole again", async () => has(await copies(page), "one"))), "one");
      await server.down();
      const version = await opens(async (page) => {
        const heard = await page.evaluate(() => performance.getEntriesByType("resource").filter(({ name }) => name.endsWith(".mp3")).map(({ name }) => name));
        assert.equal(heard.length, 4);
        for (const sound of heard) assert.ok(await page.evaluate(async (url) => (await (await fetch(url)).arrayBuffer()).byteLength > 1000, sound), sound);
        await page.waitForSelector('#title[data-state="ready"]');
        await page.touchscreen.tap(640, 400);
        await page.waitForSelector("#title", { state: "detached" });
      });
      assert.equal(version, "one");
    }));

  test("3.4 a newer version is fetched behind the game and opened next, whole, and the old copy goes; 3.6 nothing outside the game's folder is touched", () =>
    onTablet(async (tablet) => {
      const { server, context, opens } = tablet;
      const beside = await context.newPage();
      // Another page of the same host (one that is not there will do).
      await beside.goto(`${HOST}/other/page`);
      await beside.evaluate(async () => (await caches.open("someone else's")).put("/other/thing", new Response("theirs")));
      await opens(kept("one"));

      tablet.published = "two";
      assert.equal(await opens(kept("two")), "one", "the opening under way stays on the version it began with");
      await server.down();
      await opens(async (page) => {
        assert.equal(await page.evaluate(() => (window as unknown as { version: string }).version), "two");
        await until("the old copy goes", async () => !has(await copies(page), "one"));
        const { "someone else's": theirs, ...ours } = await copies(page);
        assert.deepEqual(theirs, [`${HOST}/other/thing`]);
        assert.equal(Object.keys(ours).length, 1);
        const wanted = readdirSync(path.join(made, "two", "assets")).map((file) => `${GAME}assets/${file}`);
        for (const file of Object.values(ours)[0]!) assert.ok(wanted.includes(file), `${file} is the game's own`);
      });
      await server.up();
      await beside.reload();
      assert.ok(await beside.evaluate(() => navigator.serviceWorker.controller === null), "a page beside the game is not the keeper's");
    }));

  test("3.5 a new version cut off part-way leaves the old one working, and nothing wrong is kept", () =>
    onTablet(async (tablet) => {
      const { server, opens } = tablet;
      await opens(kept("one"));

      // The new script is answered with a hotspot's page, then an error, and then always cut off half-way.
      tablet.published = "two";
      tablet.fault = (file, nth) => (file !== scripts.two ? undefined : nth === 1 ? "portal" : nth === 2 ? "error" : "cut");
      await opens(() => until("the new version is begun and cut off", async () => server.asked.filter((file) => file === scripts.two).length > 3));
      assert.equal(await opens(), "one");
      await server.down();
      assert.equal(await opens(), "one", "with no connection either");

      await server.up();
      tablet.fault = () => undefined;
      await opens(async (page) => {
        await kept("two")(page);
        const sizes = await page.evaluate(async () => {
          const sizes: [string, number][] = [];
          for (const name of await caches.keys()) {
            const copy = await caches.open(name);
            for (const request of await copy.keys()) if (request.url.includes("/assets/")) sizes.push([request.url.split("/").at(-1)!, (await (await copy.match(request))!.arrayBuffer()).byteLength]);
          }
          return sizes;
        });
        const size = (file: string): number => readFileSync(path.join(made, file === scripts.one ? "one" : "two", "assets", file)).length;
        for (const [file, bytes] of sizes) assert.equal(bytes, size(file), `${file} is whole`);
      });
      assert.equal(await opens(), "two");
    }));

  test("3.7 a check on the published address neither makes a copy nor runs from one", () =>
    onTablet(async ({ server, opens }) => {
      await opens(async (page) => {
        await wait(1500);
        assert.deepEqual(await copies(page), {});
        assert.equal(await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length), 0);
      }, "?seed=7&ticks=0");
      await opens(kept("one"));
      const before = server.asked.length;
      await opens(undefined, "?seed=7&ticks=0");
      const asked = server.asked.slice(before);
      assert.ok(asked.includes("index.html") && asked.includes(scripts.one) && asked.length > 80, `${asked.length} files came from the server`);
    }));
});
