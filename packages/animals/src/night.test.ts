import { test } from "node:test";
import assert from "node:assert/strict";

import { TICK_HZ, TICK_SECONDS } from "@little-forest/meadow/clock";
import { CYCLE_SECONDS, DAWN_SECONDS, DAY_SECONDS, DUSK_SECONDS } from "@little-forest/meadow/day";
import { createMeadow, FOREST_SIZE, GRASS_FLOOR, type Meadow } from "@little-forest/meadow/meadow";

import { createRabbits, GRAZING, HOP_SPEED, HUNGRY, LEAVING, type Rabbits, SHELTERING, SLEEPING, THIRSTY } from "./rabbits.ts";

// Rabbits out by day and home by night (contract 3.6; ADR-0044 D1, D5; ADR-0048 D1; Mick, voice.note_04ab4b60f93e:
// "creatures with their own habits and a day and night cycle").

const SECOND = TICK_HZ;
const MINUTE = 60 * SECOND;
const DUSK = DAY_SECONDS * SECOND;
const NIGHT = (DAY_SECONDS + DUSK_SECONDS) * SECOND;
const DAWN = (CYCLE_SECONDS - DAWN_SECONDS) * SECOND;
const CYCLE = CYCLE_SECONDS * SECOND;

// A lush glade with a burrow in it and no water, as this many ticks after its forest opened.
function gladeAt(ticks: number): { meadow: Meadow; rabbits: Rabbits; min: number } {
  const meadow = createMeadow({ seed: 7, growing: false, flowering: false, landWater: false });
  meadow.ground.fill(1);
  const { min } = meadow.glade;
  assert.ok(meadow.dig(min + 6.5, min + 6.5), "a burrow");
  while (meadow.ticks < ticks) meadow.tick();
  lush(meadow);
  return { meadow, rabbits: createRabbits(meadow, { seed: 3 }), min };
}

// Three with the burrow for their home, at the glade's far sides.
function threeHoused(rabbits: Rabbits, min: number): void {
  for (const [x, y] of [[1, 1], [2, 7.5], [7.5, 2]] as const) rabbits.home[rabbits.crowdIn(min + x, min + y)] = 0;
}

function run(meadow: Meadow, rabbits: Rabbits, until: number, watch: () => void = () => {}): void {
  while (meadow.ticks < until) {
    meadow.tick();
    rabbits.tick();
    watch();
  }
}

function lush(meadow: Meadow): void {
  meadow.ground.fill(1);
  meadow.water.fill(0.55);
  meadow.grassHealth.fill(1);
  for (let cell = 0; cell < meadow.grass.length; cell += 1) meadow.grass[cell] = meadow.capacity(cell);
}

const all = (rabbits: Rabbits): number[] => Array.from({ length: rabbits.count }, (_, rabbit) => rabbit);

test("3.6 no rabbit sleeps by day; through the dusk each goes home unhurried, not all at once, and is down its burrow by dark", () => {
  const { meadow, rabbits, min } = gladeAt(DUSK - 3 * MINUTE);
  threeHoused(rabbits, min);
  const fed = (): void => (lush(meadow), void rabbits.thirst.fill(0));
  run(meadow, rabbits, DUSK, () => {
    fed();
    for (const k of all(rabbits)) assert.notEqual(rabbits.state[k], SLEEPING, "out by day");
  });
  const setOff = new Map<number, number>();
  run(meadow, rabbits, NIGHT, () => {
    fed();
    for (const k of all(rabbits)) {
      if (rabbits.state[k] !== SLEEPING) continue;
      if (!setOff.has(k)) setOff.set(k, meadow.ticks);
      const step = Math.hypot(rabbits.x[k]! - rabbits.lastX[k]!, rabbits.y[k]! - rabbits.lastY[k]!);
      assert.ok(step < HOP_SPEED * TICK_SECONDS * 0.9, "slower than it hops about its grass");
    }
  });
  assert.equal(new Set(setOff.values()).size, 3, `each in its own time (${[...setOff.values()]})`);
  const down = (): void => all(rabbits).forEach((k) => assert.deepEqual([rabbits.state[k], rabbits.under[k]], [SLEEPING, 1], "home, out of sight"));
  down();
  run(meadow, rabbits, DAWN, down);
});

test("3.6 at dawn they come up out of the burrow not all at once, some after it is light, and every one is out soon after", () => {
  const { meadow, rabbits, min } = gladeAt(NIGHT - MINUTE);
  threeHoused(rabbits, min);
  for (let k = 0; k < 5; k += 1) rabbits.home[rabbits.crowdIn(min + 3 + k, min + 5)] = 0;
  const up = new Map<number, number>();
  run(meadow, rabbits, DAWN, () => (lush(meadow), rabbits.thirst.fill(0)));
  run(meadow, rabbits, CYCLE + MINUTE, () => {
    lush(meadow);
    for (const k of all(rabbits)) if (rabbits.under[k] === 0 && !up.has(k)) up.set(k, meadow.ticks);
  });
  const times = [...up.values()];
  assert.equal(times.length, 8, "all came up");
  assert.ok(new Set(times).size >= 7, `not all at once (${times})`);
  assert.ok(times.some((at) => at < CYCLE) && times.some((at) => at > CYCLE), "some at dawn, some once it is light");
  for (const k of all(rabbits)) assert.notEqual(rabbits.state[k], SLEEPING);
});

test("3.6 one with no burrow, and none with room, sleeps in the open where it is, still till morning", () => {
  const { meadow, rabbits, min } = gladeAt(NIGHT - MINUTE);
  for (let k = 0; k < 4; k += 1) rabbits.home[rabbits.crowdIn(min + 2 + k, min + 3)] = k < 3 ? 0 : -1;
  run(meadow, rabbits, NIGHT, () => rabbits.thirst.fill(0));
  const [x, y] = [rabbits.x[3], rabbits.y[3]];
  run(meadow, rabbits, DAWN, () => assert.deepEqual([rabbits.state[3], rabbits.under[3], rabbits.x[3], rabbits.y[3]], [SLEEPING, 0, x, y]));
  run(meadow, rabbits, CYCLE + MINUTE);
  assert.notEqual(rabbits.state[3], SLEEPING);
});

test("3.6 ADR-0044 D5 hunger and thirst hold while one sleeps, and one already wanting goes home too and is not lost", () => {
  const { meadow, rabbits, min } = gladeAt(NIGHT - 30 * SECOND);
  for (const state of [GRAZING, HUNGRY, THIRSTY]) {
    const k = rabbits.crowdIn(min + 4 + rabbits.count, min + 4);
    [rabbits.home[k], rabbits.state[k], rabbits.thirst[k]] = [0, state, state === THIRSTY ? 70 : 50];
  }
  const bare = (): void => void meadow.grass.fill(GRASS_FLOOR);
  bare();
  run(meadow, rabbits, NIGHT, bare);
  const thirst = [...rabbits.thirst.subarray(0, 3)];
  run(meadow, rabbits, DAWN, () => {
    bare();
    assert.equal(rabbits.count, 3);
    assert.equal(rabbits.hungry, 0);
    for (const k of all(rabbits)) assert.deepEqual([rabbits.under[k], rabbits.thirst[k]], [1, thirst[k]]);
  });
});

test("3.6 rain through dusk and night: sheltered rabbits stay down when the sun comes by night, and come out in the morning", () => {
  const { meadow, rabbits, min } = gladeAt(NIGHT - MINUTE);
  threeHoused(rabbits, min);
  meadow.switchTo("rain");
  run(meadow, rabbits, NIGHT - 20 * SECOND);
  for (const k of all(rabbits)) assert.equal(rabbits.state[k], SHELTERING);
  meadow.switchTo("clear");
  run(meadow, rabbits, DAWN, () => all(rabbits).forEach((k) => assert.equal(rabbits.under[k], 1, "down all night")));
  run(meadow, rabbits, CYCLE + MINUTE);
  for (const k of all(rabbits)) assert.equal(rabbits.under[k], 0);
});

// An ordinary game on her own forest for three nights.
for (const seed of [7, 8]) {
  test(`3.6 three nights on her own forest: every rabbit home or asleep by night and out by day, none lost, and babies each cycle the land has room (seed ${seed})`, () => {
    const meadow = createMeadow({ seed, size: FOREST_SIZE });
    const rabbits = createRabbits(meadow, { seed });
    const { min } = meadow.glade;
    const born = [0, 0, 0];
    const seen = new Set<number>();
    run(meadow, rabbits, 3 * CYCLE + MINUTE, () => {
      const tick = meadow.ticks;
      if (tick % (10 * SECOND) === 0) {
        const k = tick / (10 * SECOND);
        if (k % 18 === 8) meadow.switchTo("rain");
        else if (k % 18 === 12) meadow.switchTo("clear");
        else meadow.green(min + 1.2 + ((k * 3.7) % 7.5), min + 1.2 + ((k * 2.3) % 7.5));
      }
      const { phase, seconds } = meadow.time;
      for (const k of all(rabbits)) {
        const [id, state] = [rabbits.id[k]!, rabbits.state[k]!];
        if (!seen.has(id) && rabbits.grown[k]! < 1) born[Math.floor(tick / CYCLE)]! += 1;
        seen.add(id);
        assert.notEqual(state, LEAVING, `rabbit ${id} never leaves (${tick / SECOND} s)`);
        if (phase === "night") assert.ok((state === SLEEPING || state === SHELTERING) && (rabbits.under[k] === 1 || rabbits.home[k]! < 0 || rabbits.tucked[k] === 1), `rabbit ${id} is in by night (state ${state})`);
        if (phase === "day" && seconds > MINUTE / SECOND) assert.notEqual(state, SLEEPING, `rabbit ${id} is up by day`);
      }
    });
    assert.equal(rabbits.count, seen.size, "none lost");
    assert.ok(born[0]! >= 4 && born[0]! + born[1]! >= 7, `babies keep coming (${born})`);
  });
}
