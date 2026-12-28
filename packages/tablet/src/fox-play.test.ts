import { test } from "node:test";
import assert from "node:assert/strict";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";

import { CARRYING, DASHING, FOX_LEAVES } from "@little-forest/animals/foxes";
import { createEvents } from "@little-forest/hands/events";
import { createPlay } from "@little-forest/hands/play";
import { createSpirit } from "@little-forest/hands/spirit";
import { TICK_HZ } from "@little-forest/meadow/clock";

import { createForest } from "./forest.ts";
import { createFoxEvent } from "./fox-event.ts";
import { createOpening } from "./opening.ts";

// A new forest played as capture-round-five.ts's settler plays it, by taps alone and with no page: from its opening on she keeps
// near where she began, a tap within five cells of it every 10 to 22 seconds, and rain for a minute in every four or five.
const MINUTES = 32;

function chance(seed: number): (from: number, to: number) => number {
  let a = seed;
  return (from, to) => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return from + (((t ^ (t >>> 14)) >>> 0) / 2 ** 32) * (to - from);
  };
}

interface Played {
  // When foxes first denned and the first scene began, in seconds; how many scenes there were; and of the hunts after them, how many
  // ran at a rabbit, how many caught one, and the fewest rabbits left near a den by a catch.
  denned: number;
  scene: number;
  scenes: number;
  ran: number;
  caught: number;
  fewest: number;
}

function played(seed: number): Played {
  const forest = createForest(seed, { desert: true, audience: () => !events.locked, her: () => (events.locked ? undefined : spirit) });
  const { meadow, rabbits, foxes } = forest;
  const middle = meadow.size / 2;
  const spirit = createSpirit(middle, middle);
  const play = createPlay(meadow, spirit, () => {});
  const events = createEvents(() => {
    spirit.stand(spirit.x, spirit.y);
    play.pause();
  });
  events.begin(createOpening(meadow, spirit));
  const rand = chance(seed * 31 + 1);
  const seen: Played = { denned: Infinity, scene: Infinity, scenes: 0, ran: 0, caught: 0, fewest: Infinity };
  const was = new Map<number, number>();
  let [taps, flip, taken] = [20, 40, 0];
  for (let tick = 0; tick < MINUTES * 60 * TICK_HZ; tick += 1) {
    const at = tick / TICK_HZ;
    if (foxes.scene !== undefined && !events.locked) {
      events.begin(createFoxEvent(foxes, rabbits, spirit));
      seen.scenes += 1;
      seen.scene = Math.min(seen.scene, at);
    }
    if (!events.locked && at >= taps) {
      taps = at + rand(10, 22);
      if (at >= flip) {
        flip = at + (meadow.weather === "rain" ? rand(180, 260) : rand(50, 75));
        play.switchWeather();
      } else play.tap({ x: middle + rand(-5, 5), y: middle + rand(-5, 5), flower: -1 });
    }
    events.step(1 / TICK_HZ);
    spirit.step(1 / TICK_HZ);
    if (!events.locked) play.step(1 / TICK_HZ);
    const look = events.look ?? spirit;
    meadow.follow(look.x, look.y);
    const inScene = foxes.scene !== undefined;
    forest.tick();
    if (foxes.foxes.length > 0) seen.denned = Math.min(seen.denned, at);
    for (const fox of foxes.foxes) {
      const before = was.get(fox.id);
      was.set(fox.id, fox.state);
      if (inScene || before === fox.state) continue;
      if (fox.state === DASHING) seen.ran += 1;
      if (fox.state === CARRYING) seen.caught += 1;
    }
    if (foxes.taken > taken) {
      taken = foxes.taken;
      seen.fewest = Math.min(seen.fewest, rabbits.near);
    }
  }
  return seen;
}

// Each forest is played in a thread of its own, all at once.
function playedApart(seed: number): Promise<Played> {
  return new Promise((done, fail) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: seed });
    worker.once("message", done);
    worker.once("error", fail);
    worker.once("exit", (code) => fail(new Error(`seed ${seed}: the play ended with ${code} and told nothing`)));
  });
}

if (!isMainThread) parentPort!.postMessage(played(workerData as number));
else
  test("4.4 4.8 played from new by taps, the first fox's scene comes soon after foxes den, once, and later hunts catch a rabbit now and then", async (t) => {
    let [ran, caught] = [0, 0];
    const seeds = [3, 4, 7];
    const plays = await Promise.all(seeds.map(playedApart));
    for (const [k, seen] of plays.entries()) {
      const said = `seed ${seeds[k]}`;
      t.diagnostic(`${said}: ${JSON.stringify(seen)}`);
      assert.ok(seen.denned < 20 * 60, `${said}: foxes den (${seen.denned} s)`);
      assert.ok(seen.scene - seen.denned < 5 * 60, `${said}: the scene comes within a few minutes of it (${seen.scene - seen.denned} s)`);
      assert.equal(seen.scenes, 1, `${said}: once`);
      assert.ok(seen.fewest >= FOX_LEAVES, `${said}: none taken from the last few (${seen.fewest})`);
      [ran, caught] = [ran + seen.ran, caught + seen.caught];
    }
    assert.ok(caught >= 2, `later hunts catch one now and then (${caught} of ${ran})`);
    assert.ok(caught <= ran / 2, `and most rabbits get away (${caught} of ${ran})`);
  });
