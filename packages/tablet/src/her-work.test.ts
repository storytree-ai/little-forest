import { test } from "node:test";
import assert from "node:assert/strict";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";

import { createEvents, type GameEvent } from "@little-forest/hands/events";
import { createIdles } from "@little-forest/hands/idles";
import { createPlay } from "@little-forest/hands/play";
import { createSpirit } from "@little-forest/hands/spirit";
import { createWork } from "@little-forest/hands/work";
import { TICK_HZ } from "@little-forest/meadow/clock";
import { GREEN_GROUND } from "@little-forest/meadow/meadow";

import { aroundHer } from "./around-her.ts";
import { createForest } from "./forest.ts";
import { createFoxEvent } from "./fox-event.ts";
import { surroundHer } from "./her-work.ts";
import { createHomeTree, livingTrees } from "./home-event.ts";
import { createOpening } from "./opening.ts";
import { createFirstTrust } from "./trust-event.ts";

// A forest nobody touches (ADR-0051 D1): opened as the game opens it, all desert, and left for ten minutes, her own work and the
// weather doing the rest, wired as main.ts wires them.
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
  const forest = createForest(seed, {
    desert: true,
    audience: () => !events.locked,
    her: () => (events.locked && !(scene !== undefined && "idling" in scene) ? undefined : { x: spirit.x, y: spirit.y, works: work.doing !== "stays", plays: work.playmate }),
  });
  const { meadow, rabbits, foxes } = forest;
  let state = seed * 77 + 5;
  const random = (): number => (state = (state * 16807) % 2147483647) / 2147483647;
  const middle = meadow.size / 2;
  const spirit = createSpirit(middle, middle);
  const play = createPlay(meadow, spirit, () => {});
  const around = aroundHer(forest);
  const watched = new Set<string>();
  const idles = createIdles({ ...around, animal: (x, y, id) => {
    const at = around.animal(x, y, id);
    if (at !== undefined) watched.add(at.id.split(" ")[0]!);
    return at;
  } });
  const work = createWork(spirit, surroundHer(forest, () => idles.guest !== undefined, random), random);
  let scene: GameEvent | undefined;
  const events = createEvents(
    () => {
      spirit.stand(spirit.x, spirit.y);
      play.pause();
    },
    () => {
      scene = undefined;
      spirit.stand(spirit.x, spirit.y);
    },
  );
  const home = createHomeTree(meadow, spirit, () => [...livingTrees(meadow), { x: middle + 4, y: middle - 6 }]);
  const trust = createFirstTrust(meadow, rabbits, spirit, () => idles.now);
  events.begin(createOpening(meadow, spirit));
  play.startOver();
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
    if (foxes.scene !== undefined && !events.locked) events.begin((scene = createFoxEvent(foxes, rabbits, spirit)));
    else if (!events.locked && !forest.health.collapsed) {
      const due = home.due() ?? trust.due();
      if (due !== undefined) events.begin((scene = due));
    }
    events.step(STEP);
    spirit.step(STEP);
    if (!events.locked) play.step(STEP);
    work.step(STEP, !events.locked && !play.called && !forest.health.collapsed);
    idles.step(STEP, !events.locked && !spirit.travelling && spirit.dance === undefined, spirit.x, spirit.y);
    const { x, y } = events.look ?? spirit;
    meadow.follow(x, y);
    forest.tick();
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
