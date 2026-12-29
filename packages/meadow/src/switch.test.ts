import { test } from "node:test";
import assert from "node:assert/strict";

import { TICK_HZ } from "./clock.ts";
import { createMeadow, DRY_AFTER, DRY_HOLDS, MEADOW_SIZE, type Meadow } from "./meadow.ts";

// Natural whole-map weather, and one switch that can hold rain or sun until let go (ADR-0051 D9), with slow effects
// (ADR-0043 D4; Mick, voice.note_0832dc6e17eb: "you have to not rain for a good minute or so before you notice a drying effect").

const MINUTE = 60;

function run(meadow: Meadow, seconds: number): void {
  for (let t = 0; t < seconds * TICK_HZ; t += 1) meadow.tick();
}
const share = (meadow: Meadow, holds: (cell: number) => boolean): number => {
  const { minX, minY, maxX, maxY } = meadow.live;
  let n = 0;
  for (let y = minY; y < maxY; y += 1) for (let x = minX; x < maxX; x += 1) if (holds(y * meadow.size + x)) n += 1;
  return n / ((maxX - minX) * (maxY - minY));
};
const mean = (meadow: Meadow, column: ArrayLike<number>, x: number, y: number, reach: number): number => {
  let [sum, n] = [0, 0];
  for (let j = y - reach; j < y + reach; j += 1) for (let i = x - reach; i < x + reach; i += 1) [sum, n] = [sum + column[j * meadow.size + i]!, n + 1];
  return sum / n;
};
test("3.1 a forest starts sunny; switched to rain it rains until she switches it to sun, and wets the whole map, slowly", () => {
  const meadow = createMeadow({ seed: 7 });
  assert.equal(meadow.weather, "clear");
  assert.equal(meadow.weatherHeld, false, "but its weather has a life of its own");
  run(meadow, 5);
  const before = meadow.water.slice();
  meadow.switchTo("rain");
  assert.equal(meadow.weather, "rain", "at once");
  assert.equal(meadow.weatherHeld, true);
  run(meadow, 5);
  assert.ok(meadow.water.every((water, cell) => meadow.open[cell] === 1 || water - before[cell]! < 0.05), "the ground answers slowly");
  run(meadow, 5 * MINUTE);
  assert.equal(meadow.weather, "rain", "minutes on it still rains");
  assert.ok(share(meadow, (cell) => meadow.water[cell]! > 0.6) === 1, "and every cell of the land is wet");
  meadow.switchTo("clear");
  assert.equal(meadow.weather, "clear");
  run(meadow, 5 * MINUTE);
  assert.equal(meadow.weather, "clear", "and sunny it stays");
  meadow.switchTo("rain");
  meadow.reset(2);
  assert.equal(meadow.weather, "clear", "a forest started over is sunny");
  assert.equal(meadow.weatherHeld, false, "with natural weather again");
});

test("ADR-0051 D9 the meadow lets a held weather go back to its own rain and dry spells", () => {
  const meadow = createMeadow({ seed: 7, size: 16, growing: false, flowering: false, landWater: false });
  meadow.switchTo("rain");
  run(meadow, 11 * MINUTE);
  assert.equal(meadow.weather, "rain", "held rain does not stop by itself");
  meadow.releaseWeather();
  assert.equal(meadow.weatherHeld, false);
  run(meadow, 2 * MINUTE);
  assert.equal(meadow.weather, "clear", "let go, the rain has stopped by itself");
  meadow.switchTo("clear");
  run(meadow, 11 * MINUTE);
  assert.equal(meadow.weather, "clear", "held sun does not rain by itself");
  meadow.releaseWeather();
  let rained = false;
  for (let tick = 0; tick < 11 * MINUTE * TICK_HZ; tick += 1) {
    meadow.tick();
    rained ||= meadow.weather === "rain";
  }
  assert.equal(rained, true, "let go again, rain comes and goes by itself");
});

test("3.5 after the rain stops nothing visibly dries for a minute; by about two some has, and it goes on gradually", () => {
  for (const seed of [1, 7]) {
    for (const rained of [30, 3 * MINUTE]) {
      const meadow = createMeadow({ seed, growing: false, flowering: false });
      // Land already dry enough to have paled, or not dry at all.
      run(meadow, rained === 30 ? 4 * MINUTE : 10);
      meadow.switchTo("rain");
      run(meadow, rained);
      meadow.switchTo("clear");
      // The rain's last water runs down into the hollows.
      run(meadow, 20);
      const [dry, water] = [meadow.dry.slice(), mean(meadow, meadow.depth, 24, 24, 24)];
      const ground = meadow.ground.slice();
      run(meadow, DRY_HOLDS - 21);
      const said = `seed ${seed}, rained ${rained} s`;
      assert.ok(meadow.dry.every((now, cell) => now <= dry[cell]! + 1e-6), `${said}: for a minute no land dries`);
      assert.ok(meadow.ground.every((now, cell) => meadow.open[cell] === 1 || now >= ground[cell]! - 0.01), `${said}: nor browns, but under the water`);
      assert.ok(mean(meadow, meadow.depth, 24, 24, 24) >= water * 0.999, `${said}: and no water draws back`);
      const start = mean(meadow, meadow.dry, 24, 24, 24);
      run(meadow, 2 * MINUTE + 10 - DRY_HOLDS);
      const two = mean(meadow, meadow.dry, 24, 24, 24);
      assert.ok(two > start + 0.08 && two < start + 0.4, `${said}: by about two minutes some of it shows (${start.toFixed(2)} then ${two.toFixed(2)})`);
      run(meadow, MINUTE);
      const three = mean(meadow, meadow.dry, 24, 24, 24);
      assert.ok(three > two + 0.05, `${said}: more by three (${three.toFixed(2)})`);
      assert.ok(mean(meadow, meadow.depth, 24, 24, 24) < water, `${said}: the water drawing back too`);
    }
  }
});

test("3.5 a new forest with its switch held in the sun shows no drying for its first minute either", () => {
  const meadow = createMeadow({ seed: 7 });
  meadow.switchTo("clear");
  run(meadow, MINUTE);
  assert.ok(meadow.dry.every((dry) => dry === 0));
  run(meadow, 1.5 * MINUTE);
  assert.ok(mean(meadow, meadow.dry, 24, 24, 24) > 0.1, "and some after two");
});

test("3.5 what she does keeps only the land she greens; the rest of her sight dries till it rains", () => {
  const meadow = createMeadow({ seed: 7, growing: false, flowering: false });
  for (let k = 0; k < 8; k += 1) {
    meadow.green(24.5, 24.5);
    run(meadow, MINUTE / 2);
  }
  const at = (x: number, y: number): number => meadow.dry[y * MEADOW_SIZE + x]!;
  assert.equal(at(24, 24), 0, "where she greens is watered");
  assert.ok(at(24, 32) > 0.3, `eight cells off, in her sight, it has dried (${at(24, 32).toFixed(2)})`);
  assert.ok(DRY_AFTER > DRY_HOLDS);
  meadow.switchTo("rain");
  run(meadow, 2 * MINUTE);
  assert.ok(meadow.dry.every((dry) => dry === 0), "and a couple of minutes' rain brings all of it back");
});
