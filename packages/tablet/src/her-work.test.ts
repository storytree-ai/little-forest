import { test } from "node:test";
import assert from "node:assert/strict";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";

import { TICK_HZ } from "@little-forest/meadow/clock";
import { GREEN_GROUND } from "@little-forest/meadow/meadow";

import { leaveAlone } from "./left-alone.ts";

// A forest nobody touches (ADR-0051 D1): opened as the game opens it, all desert, and left for ten minutes, her own work and the
// weather doing the rest (left-alone.ts).
const MINUTES = 10;

interface Left {
  // As it is hers after the opening, and ten minutes on: green cells round where she was left, and plants.
  readonly began: { readonly green: number; readonly plants: number };
  readonly ends: { readonly green: number; readonly plants: number };
  readonly strolls: number;
  readonly chases: number;
  readonly dances: number;
  // Seconds she spent at each idle, and which kinds of animal she watched.
  readonly idled: Record<string, number>;
  readonly watched: readonly string[];
  // How long she ever stood in water, and how far she strayed from where the last event or the opening left her.
  readonly wet: number;
  readonly strayed: number;
  readonly collapsed: boolean;
  readonly rabbits: number;
  readonly lost: number;
}

function left(seed: number): Left {
  const alone = leaveAlone(seed);
  const { forest, spirit, work, idles, events, watched } = alone;
  const { meadow, rabbits, foxes } = forest;
  const middle = meadow.size / 2;
  const now = () => {
    let green = 0;
    for (let y = middle - 15; y < middle + 15; y += 1) for (let x = middle - 15; x < middle + 15; x += 1) if (meadow.ground[y * meadow.size + x]! >= GREEN_GROUND) green += 1;
    return { green, plants: meadow.flowerCount };
  };
  let began: Left["began"] | undefined;
  let [strolls, chases, dances, wet, strayed, doing, dance] = [0, 0, 0, 0, 0, "stays", false];
  let anchor = { x: middle, y: middle };
  const idled: Record<string, number> = {};
  const STEP = 1 / TICK_HZ;
  for (let ticks = 0; ticks < MINUTES * 60 * TICK_HZ; ) {
    alone.tick();
    if (events.locked) {
      anchor = { x: spirit.x, y: spirit.y };
      if (began === undefined) continue;
    }
    began ??= now();
    ticks += 1;
    strayed = Math.max(strayed, Math.hypot(spirit.x - anchor.x, spirit.y - anchor.y));
    if (work.doing !== doing && work.doing === "strolls") strolls += 1;
    if (work.doing !== doing && work.doing === "chases") chases += 1;
    if (spirit.dance !== undefined && !dance) dances += 1;
    [doing, dance] = [work.doing, spirit.dance !== undefined];
    if (idles.now !== undefined) idled[idles.now.doing] = (idled[idles.now.doing] ?? 0) + STEP;
    if (!spirit.travelling && !events.locked && meadow.open[Math.floor(spirit.y) * meadow.size + Math.floor(spirit.x)] === 1) wet += STEP;
  }
  return { began: began!, ends: now(), strolls, chases, dances, idled, watched: [...watched], wet, strayed, collapsed: forest.health.collapsed, rabbits: rabbits.count, lost: foxes.taken };
}

// Each forest in a thread of its own, all at once.
function leftApart(seed: number): Promise<Left> {
  return new Promise((done, fail) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: seed });
    worker.once("message", done);
    worker.once("error", fail);
  });
}

if (!isMainThread) parentPort!.postMessage(left(workerData as number));
else {
  const SEEDS = (process.env.SEEDS ?? "1,2,7").split(",").map(Number);
  const forests = SEEDS.map(leftApart);
  test("ADR-0051 D1 ten hands-off minutes grow more green and plants than they began with, and there is plenty of hers to watch", async () => {
    for (const [k, forest] of forests.entries()) {
      const at = await forest;
      const said = `seed ${SEEDS[k]}: ${JSON.stringify(at)}`;
      if (process.env.SAY) console.log(said);
      assert.ok(at.ends.green >= at.began.green * 1.3, `greener: ${said}`);
      assert.ok(at.ends.plants >= at.began.plants + 5, `more plants: ${said}`);
      assert.ok(at.strolls >= 5 && at.dances >= 5, `she goes about and dances: ${said}`);
      assert.ok(at.chases >= 2, `she plays: ${said}`);
      assert.ok((at.idled.watches ?? 0) >= 20 && at.watched.length >= 2, `she watches what comes, of more than one kind: ${said}`);
      assert.ok(at.wet < 5, `out of the water: ${said}`);
      assert.ok(at.strayed < 20, `about where she was left: ${said}`);
      assert.equal(at.collapsed, false, said);
    }
  });
}
