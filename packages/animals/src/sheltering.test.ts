import { test } from "node:test";
import assert from "node:assert/strict";

import { TICK_HZ, TICK_SECONDS } from "@little-forest/meadow/clock";
import { DAY_SECONDS, DUSK_SECONDS } from "@little-forest/meadow/day";
import { createMeadow, FOREST_SIZE, type Footprint, GRASS_FLOOR, type Meadow } from "@little-forest/meadow/meadow";

import {
  BOLT_SPEED,
  createRabbits,
  DIG_SECONDS,
  DIGGING,
  DIGS_IN_AFTER,
  FLEEING,
  GRAZING,
  HOP_SPEED,
  HUNGRY,
  LEAVING,
  OUT_AFTER,
  OUT_SPREAD,
  type Rabbits,
  SHELTERING,
  SIT_APART,
  SLEEPING,
  THIRSTY,
} from "./rabbits.ts";

// Rabbits out of the rain (contract 3.5; ADR-0044 D1, D5; Mick, voice.note_04ab4b60f93e: "creatures with their own habits").

const SECOND = TICK_HZ;
const MINUTE = 60 * SECOND;
// Long enough for every rabbit to be out after the rain.
const ALL_OUT = (OUT_AFTER + OUT_SPREAD + 2) * SECOND;

// A lush glade with a burrow in it, no water of the land's own, and these things standing in it.
function gladeOf(still: Footprint[] = []): { meadow: Meadow; rabbits: Rabbits; min: number } {
  const meadow = createMeadow({ seed: 7, growing: false, flowering: false, landWater: false });
  meadow.ground.fill(1);
  for (let cell = 0; cell < meadow.grass.length; cell += 1) meadow.grass[cell] = meadow.capacity(cell);
  const { min } = meadow.glade;
  assert.ok(meadow.dig(min + 6.5, min + 6.5), "a burrow");
  meadow.standStill(still);
  return { meadow, rabbits: createRabbits(meadow, { seed: 3 }), min };
}

function run(meadow: Meadow, rabbits: Rabbits, ticks: number, watch: (tick: number) => void = () => {}): void {
  for (let tick = 0; tick < ticks; tick += 1) {
    meadow.tick();
    rabbits.tick();
    watch(tick);
  }
}

const all = (rabbits: Rabbits): number[] => Array.from({ length: rabbits.count }, (_, rabbit) => rabbit);
const moved = (rabbits: Rabbits, k: number): number => Math.hypot(rabbits.x[k]! - rabbits.lastX[k]!, rabbits.y[k]! - rabbits.lastY[k]!);

test("ADR-0051 D3 an ordinary hop is slower, but a frightened bolt is just as quick", () => {
  assert.equal(HOP_SPEED, 1.2, "was 1.5 cells a second");
  assert.equal(BOLT_SPEED, 3, "a bolt stays 3 cells a second");
  assert.ok(BOLT_SPEED >= 2.5 * HOP_SPEED);
});

test("3.5 the moment rain starts every rabbit bolts for its burrow, faster than it grazes, and goes down it; in the sun they come out, not all at once", () => {
  const { meadow, rabbits, min } = gladeOf();
  for (const [x, y] of [[2, 2], [4, 7], [8, 3]] as const) rabbits.home[rabbits.crowdIn(min + x, min + y)] = 0;
  run(meadow, rabbits, 5 * SECOND);
  meadow.switchTo("rain");
  run(meadow, rabbits, 1);
  for (const k of all(rabbits)) {
    assert.equal(rabbits.state[k], SHELTERING, "at once");
    assert.equal(rabbits.munching[k], 0);
    assert.ok(moved(rabbits, k) > 1.5 * HOP_SPEED * TICK_SECONDS, `it bolts (${moved(rabbits, k)} cells in a tick)`);
  }
  run(meadow, rabbits, Math.ceil((9 / BOLT_SPEED + 1) * SECOND));
  for (const k of all(rabbits)) assert.equal(rabbits.under[k], 1, "down in its burrow, out of sight");
  run(meadow, rabbits, MINUTE, () => all(rabbits).forEach((k) => assert.equal(rabbits.under[k], 1, "and stays there while it rains")));
  meadow.switchTo("clear");
  const out = new Map<number, number>();
  run(meadow, rabbits, ALL_OUT, (tick) => all(rabbits).forEach((k) => rabbits.under[k] === 0 && !out.has(k) && out.set(k, tick)));
  assert.equal(out.size, 3, "all come out");
  assert.equal(new Set(out.values()).size, 3, `not all on the same instant (${[...out.values()]})`);
  for (const k of all(rabbits)) assert.notEqual(rabbits.state[k], SHELTERING);
});

test("3.5 a rabbit with no burrow runs to the nearest bush or tree, not a rock, and sits tight there, none on top of another", () => {
  const { min } = createMeadow({ seed: 7 }).glade;
  const bush = { x: min + 2, y: min + 5, radius: 0.5, shelter: true };
  const { meadow, rabbits } = gladeOf([bush, { x: min + 4, y: min + 2.8, radius: 0.5 }, { x: min + 8.5, y: min + 8.5, radius: 0.5, shelter: true }]);
  for (let k = 0; k < 3; k += 1) rabbits.crowdIn(min + 4 + k * 0.3, min + 4);
  meadow.switchTo("rain");
  run(meadow, rabbits, 4 * SECOND);
  for (const k of all(rabbits)) {
    assert.equal(rabbits.state[k], SHELTERING);
    assert.equal(rabbits.tucked[k], 1, "sat tight");
    assert.ok(Math.hypot(rabbits.x[k]! - bush.x, rabbits.y[k]! - bush.y) < bush.radius + 0.8, "by the bush");
    for (const other of all(rabbits)) if (other !== k) assert.ok(Math.hypot(rabbits.x[k]! - rabbits.x[other]!, rabbits.y[k]! - rabbits.y[other]!) >= SIT_APART - 0.01, "beside each other");
  }
  run(meadow, rabbits, MINUTE, () => all(rabbits).forEach((k) => assert.equal(moved(rabbits, k), 0, "not stirring")));
  meadow.switchTo("clear");
  run(meadow, rabbits, ALL_OUT);
  for (const k of all(rabbits)) assert.deepEqual([rabbits.state[k], rabbits.tucked[k]], [GRAZING, 0], "and back to its grass");
});

test("3.5 with no shelter anywhere, a rabbit sits tight where it is", () => {
  const { meadow, rabbits, min } = gladeOf();
  rabbits.crowdIn(min + 4, min + 4);
  meadow.switchTo("rain");
  run(meadow, rabbits, 10 * SECOND);
  assert.deepEqual([rabbits.state[0], rabbits.tucked[0], rabbits.x[0], rabbits.y[0]], [SHELTERING, 1, min + 4, min + 4]);
});

test("3.5 rain left on: past a passing shower, rabbits with no burrow dig one between them and go down it till the sun is out", () => {
  const { meadow, rabbits, min } = gladeOf();
  for (let k = 0; k < 3; k += 1) rabbits.home[rabbits.crowdIn(min + 6, min + 5 + k)] = 0;
  for (const [x, y] of [[2, 2], [2, 6], [5, 2]] as const) rabbits.crowdIn(min + x, min + y);
  meadow.switchTo("rain");
  run(meadow, rabbits, (DIGS_IN_AFTER - 1) * SECOND, () => all(rabbits).forEach((k) => assert.equal(rabbits.state[k], SHELTERING, "a shower they sit out")));
  assert.equal(meadow.burrows.length, 1);
  let digging = 0;
  run(meadow, rabbits, (1 + 20 + DIG_SECONDS) * SECOND, () => (digging = Math.max(digging, all(rabbits).filter((k) => rabbits.state[k] === DIGGING).length)));
  assert.equal(digging, 1, "one digs for them all");
  assert.equal(meadow.burrows.length, 2, "the first burrow is full, so one more");
  run(meadow, rabbits, 5 * MINUTE, () => all(rabbits).forEach((k) => assert.deepEqual([rabbits.state[k], rabbits.under[k]], [SHELTERING, 1], "down out of the rain")));
  meadow.switchTo("clear");
  run(meadow, rabbits, ALL_OUT);
  for (const k of all(rabbits)) assert.equal(rabbits.under[k], 0, "out again in the sun");
});

test("3.5 rain left on, with a burrow that has room, those with none go down it and dig no other; with nowhere to dig they sit tight", () => {
  const { meadow, rabbits, min } = gladeOf();
  for (let k = 0; k < 3; k += 1) rabbits.crowdIn(min + 2 + k, min + 3);
  meadow.switchTo("rain");
  run(meadow, rabbits, (DIGS_IN_AFTER + 10) * SECOND);
  assert.equal(meadow.burrows.length, 1);
  for (const k of all(rabbits)) assert.deepEqual([rabbits.home[k], rabbits.under[k]], [0, 1]);
  const full = gladeOf();
  full.meadow.higherGround = () => undefined;
  for (let k = 0; k < 4; k += 1) full.rabbits.home[full.rabbits.crowdIn(full.min + 2 + k, full.min + 3)] = k === 3 ? -1 : 0;
  full.meadow.switchTo("rain");
  run(full.meadow, full.rabbits, 3 * MINUTE);
  assert.deepEqual([full.rabbits.state[3], full.rabbits.tucked[3]], [SHELTERING, 1]);
});

test("3.5 ADR-0044 D5 hunger and thirst hold while it shelters, and one already wanting bolts too and is not lost", () => {
  const { meadow, rabbits, min } = gladeOf();
  meadow.grass.fill(GRASS_FLOOR);
  for (const state of [GRAZING, HUNGRY, THIRSTY, LEAVING, DIGGING]) {
    const k = rabbits.crowdIn(min + 3 + rabbits.count * 0.5, min + 3);
    [rabbits.home[k], rabbits.state[k], rabbits.thirst[k]] = [0, state, 50];
  }
  meadow.switchTo("rain");
  run(meadow, rabbits, 10 * MINUTE, () => meadow.grass.fill(GRASS_FLOOR));
  assert.equal(rabbits.count, 5, "none lost");
  assert.equal(rabbits.hungry, 0);
  for (const k of all(rabbits)) assert.deepEqual([rabbits.under[k], rabbits.thirst[k]], [1, 50]);
});

test("3.5 the switch mashed: a rabbit goes all the way into its burrow and all the way out, never turning about in its mouth, and none is stuck", () => {
  for (const every of [1, 3, 7, 11, 16, 25, 40]) {
    const { meadow, rabbits, min } = gladeOf([{ x: min0() + 2, y: min0() + 5, radius: 0.5, shelter: true }]);
    for (let k = 0; k < 4; k += 1) rabbits.home[rabbits.crowdIn(min + 2 + 1.5 * k, min + 3)] = k === 3 ? -1 : 0;
    const going = new Map<number, number>();
    const watch = (): void =>
      all(rabbits).forEach((k) => {
        const [was, now] = [rabbits.lastUnder[k]!, rabbits.under[k]!];
        if (now === was) return;
        if (was > 0 && was < 1) assert.equal(Math.sign(now - was), going.get(k), `every ${every} ticks: it turned about half way in`);
        going.set(k, Math.sign(now - was));
      });
    for (let tap = 0; tap * every < 40 * SECOND; tap += 1) {
      meadow.switchTo(meadow.weather === "rain" ? "clear" : "rain");
      run(meadow, rabbits, every, watch);
    }
    meadow.switchTo("rain");
    run(meadow, rabbits, 26 * SECOND, watch);
    for (const k of all(rabbits)) assert.ok(rabbits.state[k] === SHELTERING && rabbits.under[k]! + rabbits.tucked[k]! === 1, `every ${every}: left raining, sheltered`);
    meadow.switchTo("clear");
    run(meadow, rabbits, ALL_OUT, watch);
    assert.equal(rabbits.count, 4);
    for (const k of all(rabbits)) assert.ok(rabbits.state[k] !== SHELTERING && rabbits.under[k] === 0, `every ${every}: left sunny, out again`);
  }
});

function min0(): number {
  return createMeadow({ seed: 7 }).glade.min;
}

test("3.5 a rabbit asleep in its burrow as rain starts sleeps on, and stays down when it wakes till the sun is out", () => {
  const { meadow, rabbits, min } = gladeOf();
  while (meadow.ticks < (DAY_SECONDS + DUSK_SECONDS) * SECOND) meadow.tick();
  rabbits.home[rabbits.crowdIn(min + 6, min + 6)] = 0;
  run(meadow, rabbits, 5 * SECOND);
  assert.deepEqual([rabbits.state[0], rabbits.under[0]], [SLEEPING, 1]);
  meadow.switchTo("rain");
  run(meadow, rabbits, MINUTE, () => assert.equal(rabbits.under[0], 1));
  assert.equal(rabbits.state[0], SHELTERING);
  meadow.switchTo("clear");
  run(meadow, rabbits, ALL_OUT);
  assert.equal(rabbits.under[0], 0);
});

test("3.5 sheltering is no rest: rain brings no babies, and rabbits kept from their rest but for the rain have none", () => {
  const { meadow, rabbits, min } = gladeOf();
  meadow.lower(min + 2, min + 2);
  meadow.lower(min + 2, min + 2);
  meadow.rain(min + 2, min + 2);
  for (let k = 0; k < 2; k += 1) rabbits.home[rabbits.crowdIn(min + 5 + k, min + 5)] = 0;
  const lush = (): void => {
    for (let y = min; y < min + 9; y += 1) for (let x = min; x < min + 9; x += 1) meadow.grass[y * meadow.size + x] = 0.9;
  };
  // Not grown till both have drunk and rested at home; then ready, but kept from another rest.
  run(meadow, rabbits, 100 * SECOND, () => (lush(), rabbits.grown.fill(0.99)));
  assert.ok(rabbits.thirst[0]! < 60 && rabbits.thirst[1]! < 60, "both drank");
  for (let round = 0; round < 3; round += 1) {
    meadow.switchTo("rain");
    run(meadow, rabbits, MINUTE, lush);
    meadow.switchTo("clear");
    run(meadow, rabbits, 20 * SECOND, () => (lush(), rabbits.thirst.fill(0)));
  }
  assert.equal(rabbits.count, 2);
  run(meadow, rabbits, 90 * SECOND, lush);
  assert.ok(rabbits.count > 2, "a rest brings them");
});

test("3.5 ADR-0039 a flood moves a sheltering rabbit first, and it sits tight on the dry ground it ran to", () => {
  const { meadow, rabbits, min } = gladeOf();
  rabbits.home[rabbits.crowdIn(min + 6, min + 6)] = 0;
  meadow.switchTo("rain");
  run(meadow, rabbits, 3 * SECOND);
  assert.equal(rabbits.under[0], 1);
  const burrow = meadow.burrows[0]!;
  let fled = false;
  run(meadow, rabbits, 20 * SECOND, (tick) => {
    if (tick < 5 * SECOND && tick % 3 === 0) meadow.rain(burrow.x - 1, burrow.y);
    if (rabbits.state[0] === FLEEING) fled = true;
  });
  assert.ok(fled, "it ran from the water");
  assert.deepEqual([rabbits.count, rabbits.state[0], rabbits.tucked[0], rabbits.under[0]], [1, SHELTERING, 1, 0], "and sits out the rain there");
  assert.ok(Math.hypot(rabbits.x[0]! - burrow.x, rabbits.y[0]! - burrow.y) > 2, "away from it");
});

test("3.5 ten minutes of rain on her own forest costs her no rabbit, and all are out after it", () => {
  for (const seed of [7, 8]) {
    const meadow = createMeadow({ seed, size: FOREST_SIZE });
    const rabbits = createRabbits(meadow, { seed });
    const { min } = meadow.glade;
    meadow.standStill([{ x: min - 1, y: min + 3, radius: 0.4, shelter: true }, { x: min + 3, y: min - 1, radius: 0.5, shelter: true }]);
    for (let y = 0; y < 9; y += 1.5) for (let x = 0; x < 9; x += 1.5) meadow.green(min + x, min + y);
    const burrow = meadow.higherGround(min + 4, min + 4, 0.6, 5, () => true)!;
    assert.ok(meadow.dig(burrow.x, burrow.y));
    for (let k = 0; k < 6; k += 1) rabbits.home[rabbits.crowdIn(min + 1 + k * 1.2, min + 2 + k)] = k < 3 ? 0 : -1;
    meadow.switchTo("rain");
    const ids = new Set(rabbits.id.subarray(0, 6));
    run(meadow, rabbits, 10 * MINUTE);
    const lost = [...ids].filter((id) => !rabbits.id.subarray(0, rabbits.count).includes(id));
    assert.deepEqual(lost, [], `seed ${seed}: none lost`);
    meadow.switchTo("clear");
    run(meadow, rabbits, ALL_OUT);
    for (const k of all(rabbits)) assert.ok(rabbits.state[k] !== SHELTERING && rabbits.under[k] === 0, `seed ${seed}: rabbit ${rabbits.id[k]} is out (${rabbits.state[k]})`);
  }
});
