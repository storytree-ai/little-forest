import assert from "node:assert/strict";

import { DROWNING, FLOWER, GREEN_GROUND, LONG_GRASS, type Meadow, type PlantKind, SHRUB, TREE } from "./meadow.ts";
import { forest, living, MINUTE, run } from "./river-walks.ts";

// What a long rain's tests hold of one forest (long-rain.test.ts, long-rain-forest-2.test.ts, apart so that they run side by side).
//
// Rain left on does damage she can see coming and undo (ADR-0051 D10, ADR-0046 D5; Mick, voice.note_1bbda09b7d57: "if you do
// leave the forest raining the whole time, you know we want flooding"), and ordinary rain that comes and goes does not (D9).

const LONG = 20;
const KINDS: PlantKind[] = [FLOWER, LONG_GRASS, SHRUB, TREE];

// A green forest with a plant of one kind or another every third cell of its land each way.
function planted(seed: number): Meadow {
  const meadow = forest(seed);
  for (const cell of land(meadow)) {
    const [x, y] = [cell % meadow.size, Math.floor(cell / meadow.size)];
    meadow.ground[cell] = 1;
    if (x % 3 !== 0 || y % 3 !== 0) continue;
    meadow.flowerGrowth[meadow.crowdIn(x + 0.5, y + 0.5, KINDS[(x / 3 + y / 3) % KINDS.length]!)] = 1;
  }
  return meadow;
}
const land = (meadow: Meadow): number[] => living(meadow).filter((cell) => !meadow.river!.within((cell % meadow.size) + 0.5, Math.floor(cell / meadow.size) + 0.5));
const share = (meadow: Meadow, holds: (cell: number) => boolean): number => {
  const cells = land(meadow);
  return cells.filter(holds).length / cells.length;
};
const under = (meadow: Meadow): number => share(meadow, (cell) => meadow.open[cell] === 1);
const green = (meadow: Meadow): number => share(meadow, (cell) => meadow.ground[cell]! >= GREEN_GROUND);
// Where its trees stand, or its other plants.
const standing = (meadow: Meadow, tree: boolean): Set<string> =>
  new Set(Array.from({ length: meadow.flowerCount }, (_, plant) => plant).filter((plant) => (meadow.flowerKind[plant] === TREE) === tree).map((plant) => `${meadow.flowerX[plant]} ${meadow.flowerY[plant]}`));

const missing = (set: Set<string>, left: Set<string>): number => [...set].filter((at) => !left.has(at)).length;
const shower = (meadow: Meadow, minute: number): void => {
  meadow.switchTo(minute % 6 < 2 ? "rain" : "clear");
  run(meadow, MINUTE);
};

// Showers, two minutes of rain in every six: how many of the plants set out it clears, and the most land it floods.
export function showers(seed: number): { cleared: number; most: number } {
  const meadow = planted(seed);
  const set = standing(meadow, false);
  let [first, most] = [0, 0];
  for (let minute = 0; minute < LONG; minute += 1) {
    shower(meadow, minute);
    if (minute < 6) first = Math.max(first, under(meadow));
    most = Math.max(most, under(meadow));
  }
  assert.ok(most < first + 0.03, `forest ${seed}: spell on spell never adds up (${(first * 100).toFixed(0)}% under water by the first, ${(most * 100).toFixed(0)}% by any)`);
  return { cleared: missing(set, standing(meadow, false)), most };
}

export function longRain(seed: number, by: { cleared: number; most: number }): void {
  const meadow = planted(seed);
  const [set, trees, greens] = [standing(meadow, false), standing(meadow, true), green(meadow)];
  meadow.switchTo("rain");
  // How many of them are gone after each four minutes, and for how long each plant that goes had drooped.
  const gone: number[] = [];
  let drooping = new Map<string, number>();
  for (let second = 1; second <= LONG * MINUTE; second += 1) {
    run(meadow, 1);
    const now = new Map<string, number>();
    const left = new Set<string>();
    for (let plant = 0; plant < meadow.flowerCount; plant += 1) {
      const at = `${meadow.flowerX[plant]} ${meadow.flowerY[plant]}`;
      left.add(at);
      if (meadow.harm(plant) === DROWNING) now.set(at, (drooping.get(at) ?? 0) + 1);
    }
    for (const [at, seconds] of drooping) if (!left.has(at)) assert.ok(seconds >= 20, `the plant at ${at} drooped ${seconds} s before it went`);
    drooping = now;
    if (second % (4 * MINUTE) === 0) gone.push(missing(set, standing(meadow, false)));
  }
  const said = `forest ${seed}: ${gone.join(", ")} of ${set.size} gone after each four minutes, ${by.cleared} by showers`;
  assert.ok(gone.at(-1)! > 1.5 * by.cleared, `plainly more than showers clear (${said})`);
  assert.ok(gone.at(-1)! > 1.5 * gone[0]!, `not all in its first minutes (${said})`);
  for (let k = 1; k < gone.length; k += 1) assert.ok(gone[k]! > gone[k - 1]!, `more each four minutes (${said})`);
  assert.equal(missing(trees, standing(meadow, true)), 0, "every tree stands");
  const [flooded, bare] = [under(meadow), green(meadow)];
  assert.ok(flooded > 1.3 * by.most && flooded < 0.42, `a wide patch, and most of the land stays land (${(flooded * 100).toFixed(0)}% under water, ${(by.most * 100).toFixed(0)}% by showers)`);
  // Sun and showers again, the sun first.
  for (let minute = 2; minute < 14; minute += 1) shower(meadow, minute);
  const [back, again] = [under(meadow), green(meadow)];
  assert.ok(back < 0.6 * flooded, `the sun draws it back (${(flooded * 100).toFixed(0)}%, then ${(back * 100).toFixed(0)}%)`);
  assert.ok(again > bare + 0.5 * (greens - bare), `and the land greens again (${(greens * 100).toFixed(0)}%, ${(bare * 100).toFixed(0)}%, then ${(again * 100).toFixed(0)}%)`);
}
