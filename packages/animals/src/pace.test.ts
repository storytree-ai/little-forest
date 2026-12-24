import { test } from "node:test";
import assert from "node:assert/strict";

import { TICK_HZ } from "@little-forest/meadow/clock";
import { BLOOM, createMeadow, FLOWER } from "@little-forest/meadow/meadow";

import { createRabbits } from "./rabbits.ts";

// An ordinary game, on the game's own forest: she greens every 20 seconds, three times off to one side and then about the
// glade, lowers the land once and lets it rain a while now and then. Before ADR-0040 D4 its first flower opened at 46 s and
// bloomed at 71 s, and its second rabbit came at 210 s.
test("ADR-0040 D4 an ordinary game reaches its first flowers and its second rabbit clearly sooner, and no horde", () => {
  for (const seed of [1, 7]) {
    const meadow = createMeadow({ seed });
    const rabbits = createRabbits(meadow, { seed });
    const { min } = meadow.glade;
    const aside = [[19.5, 24.5], [19.5, 28.5], [20.5, 26.5]] as const;
    const came = new Map<number, number>();
    let [opened, bloomed, greenings] = [Infinity, Infinity, 0];
    for (let tick = 0; tick < 240 * TICK_HZ; tick += 1) {
      const seconds = tick / TICK_HZ;
      if (seconds >= 10 + greenings * 20) {
        const [x, y] = aside[greenings] ?? [min + 1.2 + ((greenings * 3.7) % 7.5), min + 1.2 + ((greenings * 2.3) % 7.5)];
        meadow.green(x, y);
        greenings += 1;
      }
      if (seconds === 45) meadow.lower(25.5, 22.5);
      if (seconds === 50 || seconds === 180) meadow.switchTo("rain");
      if (seconds === 90 || seconds === 220) meadow.switchTo("clear");
      meadow.tick();
      rabbits.tick();
      for (let rabbit = 0; rabbit < rabbits.count; rabbit += 1) if (!came.has(rabbits.id[rabbit]!) && rabbits.grown[rabbit] === 1) came.set(rabbits.id[rabbit]!, seconds);
      for (let plant = 0; plant < meadow.flowerCount && bloomed === Infinity; plant += 1) {
        if (meadow.flowerKind[plant] !== FLOWER) continue;
        opened = Math.min(opened, seconds);
        if (meadow.stage(plant) === BLOOM) bloomed = seconds;
      }
    }
    const second = [...came.values()][1] ?? Infinity;
    assert.ok(opened <= 30, `seed ${seed}: the first flower opens within half a minute (${opened} s)`);
    assert.ok(bloomed <= 45, `seed ${seed}: and blooms soon after (${bloomed} s)`);
    assert.ok(second <= 170, `seed ${seed}: the second rabbit comes clearly sooner (${second} s)`);
    assert.ok(second >= 120, `seed ${seed}: but is still earned (${second} s)`);
    assert.equal(came.size, 2, `seed ${seed}: and no third walks in in four minutes`);
  }
});
