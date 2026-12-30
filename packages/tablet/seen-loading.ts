// Whether the game opens on a patchy connection: builds the game (or takes one already built), serves it from a server that
// goes wrong on purpose (src/faulty-server.ts), and opens it in Chrome at her tablet's size, once for each thing that
// can go wrong with one file, with its script, and with the whole connection. It says how long each took to open, or that the page stayed green.
//
//   node packages/tablet/seen-loading.ts [out dir] [name] [built game's folder] [chrome path]
//
// Writes loading-<name>.json. A case that has not opened after a minute with nothing asked for in the last half of it is
// taken as green for good.
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { build } from "vite";

import { openChrome } from "@little-forest/look-and-sound/capture-chrome";

import { type Fault, type FaultyServer, serveFaultily } from "./src/faulty-server.ts";

const [out = ".", name = "after", built, chrome = "/usr/bin/google-chrome"] = process.argv.slice(2);
const root = fileURLToPath(new URL(".", import.meta.url));
const made = built === undefined ? mkdtempSync(path.join(tmpdir(), "little-forest-loading-")) : undefined;
if (made !== undefined) await build({ root, logLevel: "silent", build: { outDir: made, emptyOutDir: true } });
const dist = built ?? made!;
const files = readdirSync(path.join(dist, "assets"));
const named = (start: string): string => files.find((file) => file.startsWith(start))!;
const script = files.find((file) => file.endsWith(".js"))!;

interface Case {
  title: string;
  // What goes wrong with this file, for its first so many answers (Chrome itself asks again once when a connection it was
  // reusing drops, so a refusal is two).
  file?: string;
  fault?: Fault;
  times?: number;
  slow?: { bytesPerSecond: number; delay: number };
  patchy?: boolean;
  during?: (server: FaultyServer) => Promise<void>;
}
const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
// One of each way the first view's files are asked for.
const picture = named("pine-03-colour");
const depth = named("pine-03-depth");
const ground = named("ground-normal");
const model = named("heron");
const one = (what: string, file: string): Case[] =>
  (["refused", "error", "cut", "stall", "silent", "portal"] as const).map((fault) => ({ title: `${what}: ${fault}`, file, fault, times: fault === "refused" ? 2 : 1 }));
const ROAMING = { bytesPerSecond: 250_000, delay: 300 };
const cases: Case[] = [
  { title: "nothing wrong" },
  ...one("a picture", picture),
  ...one("a depth picture", depth),
  ...one("the ground", ground),
  ...one("a model", model),
  ...one("the script", script),
  {
    title: "the connection drops for 20 s and returns",
    slow: { bytesPerSecond: 2_000_000, delay: 20 },
    during: async (server) => {
      await wait(1500);
      await server.down();
      await wait(20_000);
      await server.up();
    },
  },
  { title: "slow (2 Mbps, 300 ms), nothing lost", slow: ROAMING },
  { title: "slow, and one file in twelve goes wrong the first time", slow: ROAMING, patchy: true },
];
const FAULTS: Fault[] = ["refused", "cut", "stall", "silent", "error"];

const browser = await openChrome(chrome);
interface Result {
  case: string;
  opened: boolean;
  seconds: number | null;
  asked: number;
  errors: string[];
}
const AT_ONCE = 6;
async function open({ title, file, fault, times = 1, slow, patchy, during }: Case): Promise<Result> {
  const server = await serveFaultily(
    dist,
    (asked, nth) => {
      if (patchy) {
        const at = files.indexOf(asked);
        return nth === 1 && at % 12 === 5 ? FAULTS[((at - 5) / 12) % FAULTS.length] : undefined;
      }
      return asked === file && nth <= times ? fault : undefined;
    },
    slow,
  );
  // A context of its own, so nothing is kept from the case before.
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.5, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  const began = performance.now();
  await page.goto(`${server.url}?seed=7`, { waitUntil: "commit" });
  const drops = during?.(server);
  let opened = false;
  let last = began;
  for (let asked = 0; !opened; ) {
    await wait(50);
    opened = await page.evaluate(() => document.querySelector("canvas") !== null).catch(() => false);
    if (server.asked.length !== asked) {
      asked = server.asked.length;
      last = performance.now();
    }
    if (performance.now() - began > 60_000 && performance.now() - last > 30_000) break;
  }
  const seconds = opened ? Math.round((performance.now() - began) / 100) / 10 : null;
  console.log(`${title}: ${opened ? `opened after ${seconds} s` : "GREEN FOR GOOD"}${errors.length > 0 ? ` (${errors.join("; ")})` : ""}`);
  await drops;
  await context.close();
  await server.close();
  return { case: title, opened, seconds, asked: server.asked.length, errors };
}
// The first alone, for its time; the rest a few side by side, each on a server of its own.
const results: Result[] = [await open(cases[0]!)];
const rest = cases.slice(1);
await Promise.all(
  Array.from({ length: AT_ONCE }, async () => {
    for (let next = rest.shift(); next !== undefined; next = rest.shift()) results[cases.indexOf(next)] = await open(next);
  }),
);
await browser.close();
if (made !== undefined) rmSync(made, { recursive: true, force: true });
writeFileSync(path.join(out, `loading-${name}.json`), `${JSON.stringify(results, null, 2)}\n`);
if (results.some(({ opened }) => !opened)) process.exit(1);
