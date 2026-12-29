import { test } from "node:test";
import assert from "node:assert/strict";

import { TICK_HZ } from "./clock.ts";
import { createForestHealth } from "./health.ts";
import { createMeadow, DESERT_SECONDS, FOREST_SIZE } from "./meadow.ts";
import { channel, forest, living, MINUTE, riverOpen, run, unbroken } from "./river-walks.ts";

// The river and the weather (ADR-0046 D1): her rain gathers in it and the sun lets it fall back, till a long drought leaves it
// nearly dry.

test("ADR-0046 D1 her rain raises the river and the sun lets it fall back; a long drought leaves it nearly dry, but never broken", () => {
  for (const seed of [1, 5]) {
    const meadow = forest(seed);
    const deepest = (): number => Math.max(...channel(meadow).map((cell) => meadow.depth[cell]!));
    const [opened, wide] = [deepest(), riverOpen(meadow)];
    meadow.switchTo("rain");
    run(meadow, 10);
    assert.ok(deepest() < opened + 0.05, `seed ${seed}: slowly`);
    run(meadow, 3 * MINUTE);
    const full = deepest();
    assert.ok(full > opened + 0.15, `seed ${seed}: it rises (${opened.toFixed(2)} then ${full.toFixed(2)})`);
    assert.ok(riverOpen(meadow) > wide, `seed ${seed}: and widens (${wide} then ${riverOpen(meadow)} cells)`);
    meadow.switchTo("clear");
    run(meadow, 50);
    assert.ok(deepest() > full - 0.01, `seed ${seed}: nothing falls in the first minute of sun`);
    run(meadow, 5 * MINUTE);
    const back = deepest();
    assert.ok(back < full - 0.1, `seed ${seed}: then it falls back (${back.toFixed(2)})`);
    run(meadow, DESERT_SECONDS);
    assert.ok(deepest() < 0.12 && deepest() > 0, `seed ${seed}: nearly dry at last (${deepest().toFixed(2)})`);
    assert.ok(riverOpen(meadow) < 0.7 * wide, `seed ${seed}: a thread of it (${riverOpen(meadow)} of ${wide} cells)`);
    assert.ok(unbroken(meadow), `seed ${seed}: still running`);
    meadow.switchTo("rain");
    run(meadow, 3 * MINUTE);
    assert.ok(deepest() > opened, `seed ${seed}: and her rain fills it again`);
    meadow.reset(seed + 1);
    assert.ok(Math.abs(deepest() - opened) < 0.05, "a forest started over has its own, as full as any opens");
  }
});

test("ADR-0046 D1, D6 beside the nearly dry river a long drought still makes desert: a trickle feeds nothing", () => {
  const meadow = forest(7);
  meadow.switchTo("clear");
  run(meadow, 2 * DESERT_SECONDS);
  const { river, size } = meadow;
  const banks = living(meadow).filter((cell) => {
    const { away, half } = river!.near((cell % size) + 0.5, Math.floor(cell / size) + 0.5);
    return away > half && away < half + 3;
  });
  assert.ok(banks.reduce((sum, cell) => sum + meadow.desert[cell]!, 0) / banks.length > 0.9);
});

test("4.2 a forest by the river, left for good without rain, still ends: its nearly dry river keeps nothing green for ever", () => {
  const meadow = createMeadow({ seed: 7, size: FOREST_SIZE });
  meadow.switchTo("clear");
  const health = createForestHealth();
  const none = { count: 0, hungry: 0 };
  let ended = -1;
  for (let tick = 0; tick < 40 * MINUTE * TICK_HZ && ended < 0; tick += 1) {
    meadow.tick();
    health.read(meadow, none, none);
    if (health.collapsed) ended = tick / TICK_HZ;
  }
  assert.ok(ended > 15 * MINUTE, `after ${(ended / MINUTE).toFixed(0)} minutes`);
});
