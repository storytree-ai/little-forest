import { test } from "node:test";
import assert from "node:assert/strict";

import { type FoxScene, GIVE_AFTER, type ScenePhase } from "@little-forest/animals/foxes";
import { createEvents, EVENT_MOST } from "@little-forest/hands/events";
import { createSpirit } from "@little-forest/hands/spirit";
import { TICK_HZ } from "@little-forest/meadow/clock";

import { createForest } from "./forest.ts";
import { createFoxEvent } from "./fox-event.ts";

const FRAMES = 3;

// A forest kept lush with many rabbits in it, run till its first fox's scene, and through that as the game does, frame by
// frame; tapping as told.
function scene(seed: number, tap: (phase: ScenePhase, since: number) => "near" | "far" | undefined) {
  const forest = createForest(seed, { audience: () => !events.locked });
  const { meadow, rabbits, foxes } = forest;
  const middle = meadow.size / 2;
  const spirit = createSpirit(middle, middle);
  const events = createEvents(() => spirit.stand(spirit.x, spirit.y));
  for (let k = 0; k < 10; k += 1) rabbits.crowdIn(meadow.glade.min + 3 + (k % 4) * 1.5, meadow.glade.min + 3 + Math.floor(k / 4) * 1.5);
  const tick = (): void => {
    forest.tick();
    meadow.ground.fill(1);
    meadow.grass.fill(0.9);
    rabbits.thirst.fill(0);
  };
  let waited = 0;
  while (foxes.scene === undefined && waited++ < 20 * 60 * TICK_HZ) tick();
  assert.ok(foxes.scene !== undefined, "the first fox hunts");
  const event = createFoxEvent(foxes, rabbits, spirit);
  events.begin(event);
  const phases: ScenePhase[] = [];
  const moments = new Map<ScenePhase, Set<string | undefined>>();
  let [asked, seconds, nearest] = [0, 0, Infinity];
  while (events.locked && seconds < EVENT_MOST * 2) {
    tick();
    seconds += 1 / TICK_HZ;
    for (let frame = 0; frame < FRAMES; frame += 1) {
      const now: FoxScene | undefined = foxes.scene;
      const from = { x: spirit.x, y: spirit.y };
      events.step(1 / TICK_HZ / FRAMES);
      spirit.step(1 / TICK_HZ / FRAMES);
      assert.ok(Math.hypot(spirit.x - from.x, spirit.y - from.y) < 0.6, "she runs, never jumps");
      if (now === undefined) continue;
      if (phases.at(-1) !== now.phase) phases.push(now.phase);
      if (!moments.has(now.phase)) moments.set(now.phase, new Set());
      moments.get(now.phase)!.add(event.moment);
      if (now.phase === "drop") nearest = Math.min(nearest, Math.hypot(spirit.x - now.rabbit.x, spirit.y - now.rabbit.y));
      if (now.phase === "ask") asked = now.since;
      const does = tap(now.phase, now.since);
      if (does !== undefined) assert.equal(events.tap(does === "near" ? now.rabbit : { x: now.rabbit.x + 7, y: now.rabbit.y }), true);
    }
  }
  assert.ok(!events.locked, "her walking is hers again");
  return { phases, moments, asked, seconds, nearest, foxes, tick };
}

const WHOLE: ScenePhase[] = ["warning", "hunt", "caught", "carry", "drop", "cubs", "ask", "give", "take", "thanks", "others"];

test("ADR-0046 D7 the first fox plays through as an event: she is upset, catches it up, looks, and gives the rabbit at her tap", () => {
  const { phases, moments, asked, nearest, foxes, tick } = scene(7, (phase, since) => (phase === "ask" ? (since > 2 ? "near" : "far") : "near"));
  assert.deepEqual(phases, WHOLE, "her taps in the rest of it change nothing");
  assert.ok(asked >= 2 && asked < 2.5, `only a tap by them gives it (${asked.toFixed(1)} s)`);
  assert.ok(moments.get("caught")!.has("dismay") && moments.get("cubs")!.has("looks") && moments.get("give")!.has("gives"));
  assert.ok(nearest < 2, `she has caught it up as it drops the rabbit (${nearest.toFixed(1)} cells)`);
  // Once a forest: never again, however long.
  for (let t = 0; t < 8 * 60 * TICK_HZ; t += 1) {
    tick();
    assert.equal(foxes.scene, undefined);
  }
});

test("ADR-0046 D7 with no tap from her the spirit gives it by herself after a while, and it ends", () => {
  const { phases, asked, seconds } = scene(8, () => undefined);
  assert.deepEqual(phases, WHOLE);
  assert.ok(Math.abs(asked - GIVE_AFTER) < 0.3);
  assert.ok(seconds < 80, `the whole scene is short (${seconds.toFixed(0)} s)`);
});
