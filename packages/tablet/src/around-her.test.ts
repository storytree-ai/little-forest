import { test } from "node:test";
import assert from "node:assert/strict";

import { BUTTERFLY, FOND_STEPS } from "@little-forest/animals/bees";
import { BESIDE, FROG_FOND_STEPS } from "@little-forest/animals/frogs";
import { GRAZING, SLEEPING } from "@little-forest/animals/rabbits";
import { FLOWER, MEADOW_SIZE } from "@little-forest/meadow/meadow";

import { aroundHer } from "./around-her.ts";
import { createForest } from "./forest.ts";
import { surroundHer } from "./her-work.ts";

// The screen's right, over the ground.
const RIGHT = [Math.SQRT1_2, -Math.SQRT1_2] as const;
const at = (across: number): [number, number] => [24 + RIGHT[0] * across, 24 + RIGHT[1] * across];
const forest = () => createForest(7, { size: MEADOW_SIZE, foxes: false, landWater: false });

test("ADR-0047 D2 she finds the rabbit beside her, on the side of the screen it is on, awake and near enough for her hand", () => {
  const { rabbits, ...rest } = forest();
  const around = aroundHer({ rabbits, ...rest });
  assert.equal(around.rabbit(24, 24), undefined);
  const rabbit = rabbits.crowdIn(...at(-1));
  assert.equal(rabbits.state[rabbit], GRAZING);
  assert.equal(around.rabbit(24, 24), -1);
  assert.equal(around.rabbit(24, 24, 1), undefined, "none on the other side");
  rabbits.state[rabbit] = SLEEPING;
  assert.equal(around.rabbit(24, 24), undefined, "nor one asleep in its burrow");
  rabbits.state[rabbit] = GRAZING;
  [rabbits.x[rabbit], rabbits.y[rabbit]] = at(-4);
  assert.equal(around.rabbit(24, 24), undefined, "nor one far off");
});

test("ADR-0047 D2 she finds a flower in bloom within reach, and water at her side, and neither where there is none", () => {
  const { meadow, ...rest } = forest();
  const around = aroundHer({ meadow, ...rest });
  assert.equal(around.flower(24, 24), undefined);
  assert.equal(around.water(24, 24), undefined);
  const flower = meadow.crowdIn(...at(0.6), FLOWER);
  assert.equal(around.flower(24, 24), undefined, "a seedling is nothing to smell");
  meadow.flowerGrowth[flower] = 1;
  assert.equal(around.flower(24, 24), 1);
  const [wx, wy] = at(-0.7);
  meadow.open[Math.floor(wy) * meadow.size + Math.floor(wx)] = 1;
  assert.equal(around.water(24, 24), -1);
});

test("ADR-0047 D2 only a butterfly that is near and well comes to her hand, and none before they are fond enough of her (ADR-0052 D5)", () => {
  const { bees, ...rest } = forest();
  const butterflies = { ...bees, count: 2, id: Int32Array.of(4, 5), kind: Uint8Array.of(BUTTERFLY, BUTTERFLY + 1), x: Float32Array.of(27, 24), y: Float32Array.of(24, 24), state: new Uint8Array(2).fill(1) };
  const around = aroundHer({ bees: butterflies, ...rest });
  bees.growFond(BUTTERFLY, FOND_STEPS[BUTTERFLY].at(-1)!.from - 1);
  assert.equal(around.butterfly(24, 24), undefined, "not fond enough yet");
  bees.growFond(BUTTERFLY, FOND_STEPS[BUTTERFLY].at(-1)!.from);
  assert.equal(around.butterfly(24, 24), 4);
  assert.equal(around.butterfly(24, 24, 4), 4);
  assert.equal(around.butterfly(24, 24, 9), undefined, "that one is gone");
  assert.equal(around.butterfly(40, 40), undefined);
});

test("ADR-0052 D4 any kind of animal near is one she can watch: which side it is on, high or low, and the same one as it goes by", () => {
  const { rabbits, ...rest } = forest();
  const around = aroundHer({ rabbits, ...rest });
  assert.equal(around.animal(24, 24), undefined);
  const rabbit = rabbits.crowdIn(...at(-3));
  const seen = around.animal(24, 24)!;
  assert.ok(seen.across < -2.9 && seen.across > -3.1 && seen.high < 0, `on the ground to her left (${JSON.stringify(seen)})`);
  [rabbits.x[rabbit], rabbits.y[rabbit]] = at(2);
  assert.ok(around.animal(24, 24, seen.id)!.across > 1.9, "gone by");
  rabbits.under[rabbit] = 1;
  assert.equal(around.animal(24, 24, seen.id), undefined, "gone down its burrow");
  rabbits.under[rabbit] = 0;
  [rabbits.x[rabbit], rabbits.y[rabbit]] = at(12);
  assert.equal(around.animal(24, 24), undefined, "too far off");
  for (const kind of ["fox", "frog", "heron", "bee"] as const) {
    const own = forest();
    ({ fox: own.foxes, frog: own.frogs, heron: own.herons, bee: own.bees })[kind].crowdIn(...at(3));
    const id = aroundHer(own).animal(24, 24)?.id;
    assert.ok(id?.startsWith(kind), `${kind}: ${id}`);
  }
});

test("2.31 she is told where the rabbit's head, the flower's bloom and the top of the water are, on the side she turned to, and where the animal she watches is", () => {
  const own = forest();
  const { meadow, rabbits, bees } = own;
  const around = aroundHer(own);
  const near = (place: { x: number; y: number } | undefined, [x, y]: readonly [number, number], within = 0.01): boolean => place !== undefined && Math.hypot(place.x - x, place.y - y) < within;
  assert.equal(around.where!("offers", 24, 24, 1, ""), undefined);
  const [left, right] = [rabbits.crowdIn(...at(-0.7)), rabbits.crowdIn(...at(0.65))];
  // Facing her, its head is nearer to her than its middle.
  rabbits.heading[left] = Math.atan2(RIGHT[1], RIGHT[0]);
  assert.ok(near(around.where!("offers", 24, 24, -1, ""), at(-0.42)), "the head of the one to her left");
  assert.ok(near(around.where!("offers", 24, 24, 1, ""), at(0.65), 0.3) && rabbits.x[right] !== undefined, "or of the one to her right");
  const flower = meadow.crowdIn(...at(0.6), FLOWER);
  meadow.flowerGrowth[flower] = 1;
  const bloom = around.where!("smells", 24, 24, 1, "")!;
  assert.ok(near(bloom, [meadow.flowerX[flower]!, meadow.flowerY[flower]!]) && bloom.high > meadow.heightAt(bloom.x, bloom.y) + 0.3);
  const [wx, wy] = at(-0.45);
  const cell = Math.floor(wy) * meadow.size + Math.floor(wx);
  meadow.open[cell] = 1;
  meadow.depth[cell] = 0.2;
  const water = around.where!("trails", 24, 24, -1, "")!;
  assert.ok(near(water, at(-0.45)) && Math.abs(water.high - meadow.heightAt(wx, wy) - 0.2) < 1e-6);
  bees.crowdIn(...at(3));
  const bee = around.where!("watches", 24, 24, 1, `bee ${bees.id[0]}`);
  assert.ok(near(bee, [bees.x[0]!, bees.y[0]!]) && bee!.high > meadow.heightAt(...at(3)) + 0.9);
  assert.equal(around.where!("plays", 24, 24, 1, ""), undefined);
});

test("5.1 a frog on its way out to her, or beside her, is company she does not stroll off from (ADR-0052 D5)", () => {
  const her = { x: 24, y: 24 };
  const own = createForest(7, { size: MEADOW_SIZE, foxes: false, landWater: false, her: () => her });
  const around = surroundHer(own);
  own.frogs.crowdIn(...at(3));
  assert.equal(around.company(), false);
  own.frogs.growFond(FROG_FOND_STEPS.at(-1)!.from);
  for (let tick = 0; tick < 100 && own.frogs.frogs[0]!.state !== BESIDE; tick += 1) own.frogs.tick();
  assert.equal(own.frogs.frogs[0]!.state, BESIDE);
  assert.equal(around.company(), true);
});
