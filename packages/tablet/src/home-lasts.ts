import assert from "node:assert/strict";

import { createSpirit } from "@little-forest/hands/spirit";
import { footprint, sceneryRound } from "@little-forest/look-and-sound/scenery";
import { TICK_HZ } from "@little-forest/meadow/clock";
import { createMeadow, FOREST_SIZE, type Weather } from "@little-forest/meadow/meadow";

import { createHome, type HomeEvent, ROOF } from "./home-event.ts";

// For its tests (home-lasts-*.test.ts, one a weather, side by side): a forest on the game's own map left in one weather for longer than it
// takes to flood or turn to desert, she growing her home in it. It stands where it stood, dry, and nothing comes up in it or before it.
const MINUTES = 14;
export function lasts(seed: number, weather: Weather): void {
  const meadow = createMeadow({ seed, size: FOREST_SIZE, desert: true });
  const middle = meadow.size / 2;
  const pieces = sceneryRound(FOREST_SIZE, seed, meadow.river)({ minX: middle - 24, minY: middle - 24, maxX: middle + 24, maxY: middle + 24 }).map(footprint);
  meadow.standStill(pieces);
  const spirit = createSpirit(middle, middle);
  const home = createHome(meadow, spirit, () => false);
  home.settle();
  const at = home.at!;
  assert.ok(Math.hypot(at.x - middle, at.y - middle) < 7 && meadow.fits(at.x, at.y, 1.1), "clear of all that stands");
  meadow.switchTo(weather);
  let event: HomeEvent | undefined;
  let told = home.clear;
  meadow.standStill([...pieces, ...told]);
  for (let ticks = 0; ticks < MINUTES * 60 * TICK_HZ; ticks += 1) {
    meadow.tick();
    event ??= home.due();
    if (event?.step(1 / TICK_HZ) === false) event = undefined;
    spirit.step(1 / TICK_HZ);
    if (told !== home.clear) meadow.standStill([...pieces, ...(told = home.clear)]);
  }
  assert.deepEqual([home.at, home.grown], [at, ROOF], "it stands where it stood, and grew on");
  assert.equal(meadow.open[Math.floor(at.y) * meadow.size + Math.floor(at.x)], 0, "no water stands in it");
  for (let plant = 0; plant < meadow.flowerCount; plant += 1) {
    for (const { x, y, radius } of home.clear) assert.ok(Math.hypot(meadow.flowerX[plant]! - x, meadow.flowerY[plant]! - y) > radius, "nothing comes up in it or before it");
  }
}
