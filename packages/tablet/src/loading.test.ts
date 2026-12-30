import { type TestContext, test } from "node:test";
import assert from "node:assert/strict";

import { type Fault, type FaultyServer, serveFaultily } from "./faulty-server.ts";
import { createLoading, type Loading, type LoadingOptions, type Standing } from "./loading.ts";

// Quick enough for a test: silent for 300 ms is stalled, and it is tried again after 20 ms.
// Node's own global hears no events, as a page's does.
const QUICK: LoadingOptions = { connection: new EventTarget(), tick: 30, patience: 10, pause: 20, longestPause: 40 };
const BODY = Buffer.from("a little picture of a tree ".repeat(4000));
const text = (file: ArrayBuffer): string => new TextDecoder().decode(file);
const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

async function serving(t: TestContext, fault?: (file: string, nth: number) => Fault | undefined, slow?: { bytesPerSecond: number; delay: number }): Promise<FaultyServer> {
  const server = await serveFaultily((file) => (file.endsWith(".png") ? BODY : undefined), fault, slow);
  t.after(() => server.close());
  return server;
}
const until = async (loading: Loading, is: (standing: Standing) => boolean): Promise<void> => {
  while (!is(loading.standing)) await wait(5);
};

for (const fault of ["refused", "error", "cut", "stall", "silent", "portal"] as const) {
  test(`1.3 a file is tried again until it arrives: ${fault}`, async (t) => {
    const server = await serving(t, (_, nth) => (nth <= 2 ? fault : undefined));
    assert.equal(await createLoading(QUICK).load(`${server.url}tree.png`, text), BODY.toString());
    assert.equal(server.asked.length, 3);
  });
}

test("1.3 a file that arrives but cannot be read is asked for afresh, not from the browser's own copy", async () => {
  const kept: (RequestCache | undefined)[] = [];
  let reads = 0;
  const loading = createLoading({ ...QUICK, get: async (_, init) => (kept.push(init.cache), new Response("a tree")) });
  const read = (file: ArrayBuffer): string => {
    reads += 1;
    if (reads === 1) throw new Error("not a picture");
    return text(file);
  };
  assert.equal(await loading.load("tree.png", read), "a tree");
  assert.deepEqual(kept, ["default", "reload"]);
});

test("1.3 the pause between tries grows, up to its longest", async () => {
  const at: number[] = [];
  const loading = createLoading({
    ...QUICK,
    pause: 40,
    longestPause: 160,
    get: async () => {
      at.push(performance.now());
      if (at.length < 6) throw new TypeError("Failed to fetch");
      return new Response("a tree");
    },
  });
  await loading.load("tree.png", text);
  const pauses = at.slice(1).map((time, k) => time - at[k]!);
  for (const [k, least] of [40, 80, 160, 160, 160].entries()) assert.ok(pauses[k]! >= least - 2, `pause ${k + 1} is ${pauses[k]} ms`);
  assert.ok(pauses[4]! < 320, "it has stopped growing");
});

test("1.4 a slow file still arriving is never given up on, nor one waiting its turn behind it", async (t) => {
  // Two files at 80 KB/s, over two seconds: many times the 300 ms that is a stall.
  const server = await serving(t, undefined, { bytesPerSecond: 80_000, delay: 0 });
  const loading = createLoading(QUICK);
  const slow = loading.load(`${server.url}slow.png`, text);
  // This one says nothing at all while the first arrives.
  let answer = (): void => {};
  const waiting = createLoading({
    ...QUICK,
    get: (url, init) => (url === "waiting" ? new Promise((done, failed) => ((answer = () => done(new Response("in turn"))), init.signal!.addEventListener("abort", () => failed(new Error("given up on"))))) : fetch(url, init)),
  });
  const both = Promise.all([waiting.load("waiting", text), waiting.load(`${server.url}other.png`, text).then(() => answer())]);
  assert.equal(await slow, BODY.toString());
  assert.equal((await both)[0], "in turn");
  assert.deepEqual([...server.asked].sort(), ["other.png", "slow.png"]);
  assert.equal(waiting.standing.again, 0);
});

test("1.4 a stalled file is tried again even while another keeps being cut off", async (t) => {
  const server = await serving(t, (file, nth) => (file === "cut.png" && nth < 40 ? "cut" : file === "stalled.png" && nth === 1 ? "stall" : undefined));
  const loading = createLoading(QUICK);
  let cut = true;
  const never = loading.load(`${server.url}cut.png`, text).then(() => (cut = false));
  await loading.load(`${server.url}stalled.png`, text);
  assert.ok(cut, "it did not wait for the other");
  await never;
});

test("1.4 a file that has arrived is not fetched again when others fail", async (t) => {
  const server = await serving(t, (file, nth) => (file === "bad.png" && nth <= 3 ? "error" : undefined));
  const loading = createLoading(QUICK);
  await Promise.all(["good.png", "bad.png"].map((file) => loading.load(server.url + file, text)));
  assert.equal(server.asked.filter((file) => file === "good.png").length, 1);
});

test("1.5 it keeps trying while the connection is gone, and has everything once it is back", async (t) => {
  const server = await serving(t);
  await server.down();
  const loading = createLoading(QUICK);
  const all = Promise.all(["a.png", "b.png"].map((file) => loading.load(server.url + file, text)));
  await until(loading, ({ failing }) => failing === 2);
  await server.up();
  assert.deepEqual(await all, [BODY.toString(), BODY.toString()]);
});

test("1.5 the browser saying it is online again ends the pause", async () => {
  const connection = new EventTarget();
  let gone = true;
  const loading = createLoading({
    connection,
    pause: 60_000,
    longestPause: 60_000,
    get: async () => {
      if (gone) throw new TypeError("Failed to fetch");
      return new Response("a tree");
    },
  });
  const loaded = loading.load("tree.png", text);
  await until(loading, ({ again }) => again === 1);
  gone = false;
  connection.dispatchEvent(new Event("online"));
  assert.equal(await loaded, "a tree");
});

test("1.6 a file that is no longer there is told of, and still tried again", async (t) => {
  const server = await serving(t, (_, nth) => (nth <= 2 ? "missing" : undefined));
  let missing = 0;
  await createLoading({ ...QUICK, missing: () => (missing += 1) }).load(`${server.url}tree.png`, text);
  assert.equal(missing, 2);
});

test("1.7 it tells how the loading stands, and it never goes back", async (t) => {
  const server = await serving(t, (file, nth) => (file === "bad.png" && nth <= 4 ? "cut" : undefined));
  const loading = createLoading(QUICK);
  const told: Standing[] = [];
  const leave = loading.watch((standing) => told.push(standing));
  assert.deepEqual(told, [{ files: 0, arrived: 0, bytes: 0, again: 0, failing: 0 }], "it is told at once");
  await Promise.all(["good.png", "bad.png"].map((file) => loading.load(server.url + file, text)));
  for (const [k, now] of told.entries()) if (k > 0) assert.ok(now.bytes >= told[k - 1]!.bytes && now.arrived >= told[k - 1]!.arrived);
  assert.ok(told.some(({ arrived, bytes }) => arrived === 0 && bytes > 0), "it moves before a whole file is in");
  assert.ok(told.some(({ again, failing }) => again === 1 && failing === 0), "being tried again");
  assert.ok(told.some(({ failing }) => failing === 1), "failing time after time");
  assert.deepEqual(loading.standing, { files: 2, arrived: 2, bytes: BODY.length * 2, again: 0, failing: 0 });
  leave();
  const count = told.length;
  await loading.load(`${server.url}more.png`, text);
  assert.equal(told.length, count, "no longer told");
});
