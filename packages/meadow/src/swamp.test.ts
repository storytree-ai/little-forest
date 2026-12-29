import { test } from "node:test";
import assert from "node:assert/strict";

import { TICK_HZ } from "./clock.ts";
import { LILY_FROM } from "./lilies.ts";
import { createMeadow, FOREST_SIZE, type Meadow, SWAMP_AFTER, SWAMP_SECONDS } from "./meadow.ts";
import { living, MIDDLE, MINUTE, run, walk } from "./river-walks.ts";

// Ground long under water turns slowly to swamp (ADR-0040 D7; Mick, voice.note_499e6a718ea6: "you just need to make it really
// gradual ... have a decent duration of time before it starts turning into a water biome"): the desert's mirror. Lilies come up on
// the water, and go, drooping first, when it dries (ADR-0046 D5; voice.note_8ec018ebb2a5: "drying clears water plants").

const [px, py] = [30.5, 18.5];
// A meadow of one screen with one hollow in it, filled deep enough to stand for the whole of a test, or left to the rain.
function hollow(filled: boolean): Meadow {
  const meadow = createMeadow({ seed: 7, landWater: false, growing: false, flowering: false });
  meadow.switchTo("clear");
  for (let tap = 0; tap < 4; tap += 1) assert.ok(meadow.lower(px, py));
  if (filled) fill(meadow);
  return meadow;
}
function fill(meadow: Meadow): void {
  for (let shower = 0; shower < 3; shower += 1) meadow.rain(px, py);
}
const at = (meadow: Meadow, x: number, y: number): number => Math.floor(y) * meadow.size + Math.floor(x);
const drain = (meadow: Meadow): void => void meadow.depth.fill(0);
// Runs on, keeping the hollow full.
function standFor(meadow: Meadow, seconds: number): void {
  for (let gone = 0; gone < seconds; gone += MINUTE) {
    if (meadow.depth[at(meadow, px, py)]! < 0.15) fill(meadow);
    run(meadow, Math.min(MINUTE, seconds - gone));
  }
}

test("ADR-0040 D7 a flood that comes and goes changes nothing: no swamp, no lilies, while it stands or after", () => {
  const meadow = createMeadow({ seed: 7, size: FOREST_SIZE, growing: false, flowering: false });
  meadow.switchTo("rain");
  run(meadow, 5 * MINUTE);
  const flooded = [...meadow.open.keys()].filter((cell) => meadow.open[cell] === 1);
  assert.ok(flooded.length > 200, `${flooded.length} cells flooded`);
  assert.ok(meadow.swamp.every((swamp) => swamp === 0));
  meadow.switchTo("clear");
  run(meadow, 3 * MINUTE - 5);
  // All that has drained by then, with none standing beside it: the edge of a pool that stands on is the pool's.
  const beside = [-1, 0, 1].flatMap((j) => [-1, 0, 1].map((i) => j * meadow.size + i));
  const drained = flooded.filter((cell) => beside.every((by) => meadow.open[cell + by] === 0));
  assert.ok(drained.length > 20, `${drained.length} drained`);
  run(meadow, 6 * MINUTE);
  for (const cell of drained) assert.equal(meadow.swamp[cell], 0);
  assert.ok(meadow.lilies.every(({ x, y }) => !drained.includes(at(meadow, x, y))));
});

test("ADR-0040 D7 water that stands a long time makes a swamp, very gradually, and in stages: swampy ground and edges, then lilies, then their flowers", () => {
  const meadow = hollow(true);
  const middle = at(meadow, px, py);
  standFor(meadow, SWAMP_AFTER - 10);
  assert.ok(SWAMP_AFTER >= 7 * MINUTE, "a decent length of time");
  assert.equal(meadow.swamp[middle], 0, "for minutes nothing shows");
  let [lilied, flowered, whole, last] = [0, 0, 0, 0];
  for (let second = SWAMP_AFTER - 10; second < SWAMP_SECONDS + 5 * MINUTE; second += 10) {
    standFor(meadow, 10);
    assert.ok(meadow.swamp[middle]! - last < 0.03 && meadow.swamp[middle]! >= last, "little by little");
    last = meadow.swamp[middle]!;
    if (lilied === 0 && meadow.lilies.length > 0) lilied = second;
    if (flowered === 0 && meadow.lilies.some(({ flower }) => flower > 0)) flowered = second;
    if (whole === 0 && last === 1) whole = second;
  }
  const said = `lilies ${lilied}, flowers ${flowered}, swamp ${whole} s`;
  assert.ok(lilied > SWAMP_AFTER + MINUTE && flowered > lilied + MINUTE && whole > lilied + 3 * MINUTE, said);
  for (const { x, y, health } of meadow.lilies) assert.ok(meadow.open[at(meadow, x, y)] === 1 || health < 1, "on the water, or drooping where it has drawn back");
  const edges = [...meadow.swamp.keys()].filter((cell) => meadow.swamp[cell]! > 0 && meadow.open[cell] === 0);
  assert.ok(edges.length > 4, "and its edges are swampy");
  for (const cell of edges) assert.ok(Math.hypot((cell % meadow.size) + 0.5 - px, Math.floor(cell / meadow.size) + 0.5 - py) < 6, "only by the water");
});

test("ADR-0040 D7 water that keeps coming back makes a swamp too, only later", () => {
  const meadow = hollow(false);
  for (let round = 0; round < 7; round += 1) {
    standFor(meadow, 4 * MINUTE);
    drain(meadow);
    run(meadow, MINUTE);
  }
  const swamp = meadow.swamp[at(meadow, px, py)]!;
  assert.ok(swamp > 0.5 && swamp <= 1, `${swamp}`);
});

test("ADR-0046 D5 when the water goes its lilies droop first, then go; and the swamp fades as slowly as it came", () => {
  const meadow = hollow(true);
  standFor(meadow, SWAMP_SECONDS + MINUTE);
  fill(meadow);
  run(meadow, MINUTE / 2);
  const many = meadow.lilies.length;
  assert.ok(many > 2, `${many} lilies`);
  drain(meadow);
  run(meadow, 20);
  assert.equal(meadow.lilies.length, many, "none goes at once");
  assert.ok(meadow.lilies.every(({ health }) => health < 1 && health > 0.4), `they droop: ${meadow.lilies.map(({ health }) => health.toFixed(2)).join(" ")}`);
  fill(meadow);
  run(meadow, 40);
  assert.ok(meadow.lilies.length === many && meadow.lilies.every(({ health }) => health === 1), "and water in time saves them");
  drain(meadow);
  run(meadow, 3 * MINUTE);
  assert.equal(meadow.lilies.length, 0, "left dry they are gone");
  const middle = at(meadow, px, py);
  assert.ok(meadow.swamp[middle]! > 0.4, `the ground is swampy still (${meadow.swamp[middle]})`);
  run(meadow, SWAMP_SECONDS - SWAMP_AFTER);
  assert.equal(meadow.swamp[middle], 0, "and then is as it was");
});

test("ADR-0046 D5 a flood does not clear the lilies", () => {
  const meadow = hollow(true);
  standFor(meadow, SWAMP_SECONDS);
  const ids = meadow.lilies.map(({ id }) => id);
  for (let shower = 0; shower < 30; shower += 1) meadow.rain(px, py);
  run(meadow, MINUTE);
  for (const id of ids) assert.ok(meadow.lilies.some((lily) => lily.id === id && lily.health === 1));
});

test("ADR-0046 D3 the river grows it only in its slow bends, clear of its stones, while her rain keeps it up; a drought takes it", () => {
  const meadow = createMeadow({ seed: 7, size: FOREST_SIZE, growing: false, flowering: false });
  const river = meadow.river!;
  walk(meadow, river.courseAt(MIDDLE), MIDDLE);
  for (let round = 0; round < 4; round += 1) {
    meadow.switchTo("rain");
    run(meadow, 1.5 * MINUTE);
    meadow.switchTo("clear");
    run(meadow, 3 * MINUTE);
  }
  const [bends, rest] = [[] as number[], [] as number[]];
  for (const cell of living(meadow)) {
    const [x, y] = [(cell % meadow.size) + 0.5, Math.floor(cell / meadow.size) + 0.5];
    if (river.within(x, y)) (river.slow(x, y) ? bends : rest).push(cell);
  }
  assert.ok(bends.length > 15 && bends.length < rest.length, `${bends.length} cells of slow bends, ${rest.length} that run`);
  assert.ok(bends.filter((cell) => meadow.swamp[cell]! > LILY_FROM).length > 10, "swamp in the bends");
  const onRiver = meadow.lilies.filter(({ x, y }) => river.within(x, y));
  assert.ok(onRiver.length > 3, `${onRiver.length} lilies on the river`);
  for (const { x, y } of onRiver) assert.ok(river.slow(Math.floor(x) + 0.5, Math.floor(y) + 0.5));
  // Far off, nothing moves; and she comes back to it as the weather since has left it.
  walk(meadow, MIDDLE, MIDDLE + 80);
  run(meadow, 12 * MINUTE);
  walk(meadow, river.courseAt(MIDDLE), MIDDLE);
  run(meadow, 2);
  assert.equal(meadow.lilies.filter(({ x, y }) => river.within(x, y) && Math.abs(y - MIDDLE) < 20).length, 0);
});

test("ADR-0040 D7 a start-over opens with no swamp and no lilies", () => {
  const meadow = hollow(true);
  standFor(meadow, SWAMP_SECONDS);
  meadow.reset(2);
  assert.ok(meadow.swamp.every((swamp) => swamp === 0));
  assert.equal(meadow.lilies.length, 0);
  run(meadow, 5 / TICK_HZ);
  assert.ok(meadow.swamp.every((swamp) => swamp === 0));
});
