import { test } from "node:test";
import assert from "node:assert/strict";

import { TICK_HZ, TICK_SECONDS } from "@little-forest/meadow/clock";
import { createMeadow } from "@little-forest/meadow/meadow";

import { COMING, createRabbits, CURLS, SNIFFS, STARTLED, TRUST_STEPS, WATCHFUL, WATCHING } from "./rabbits.ts";

// How long the rabbits take to grow fond of her, played through (contract 3.10; ADR-0052 D3).

const SECOND = TICK_HZ;
const MINUTE = 60 * SECOND;

test("3.10 left to idle among them, each step is seen in its order, slowly, and the last within one long sitting", () => {
  const meadow = createMeadow({ seed: 7, growing: false, flowering: false, landWater: false });
  meadow.ground.fill(1);
  meadow.grass.fill(0.9);
  const middle = meadow.size / 2;
  const her: { x: number; y: number; works?: boolean } = { x: middle, y: middle };
  const rabbits = createRabbits(meadow, { seed: 3, her: () => her });
  for (const [x, y] of [[5, 0], [-5, 1], [1, 5]] as const) rabbits.crowdIn(middle + x, middle + y);
  const off = (k: number): number => Math.hypot(rabbits.x[k]! - her.x, rabbits.y[k]! - her.y);
  // When each was first seen, in minutes.
  const seen = { bolts: -1, watches: -1, grazesByHer: -1, comes: -1, sniffs: -1, curls: -1 };
  let tick = 0;
  let last = 0;
  const saw = (what: keyof typeof seen, now: boolean): void => {
    if (now && seen[what] < 0) seen[what] = tick / MINUTE;
  };
  // Half a minute in one place, and a slow stroll of her own to another.
  for (let stroll = 0; seen.curls < 0 && tick < 60 * MINUTE; stroll += 1) {
    const [toX, toY] = [middle + (stroll % 2 === 0 ? 2.5 : -2.5), middle];
    for (let k = 0; k < 34 * SECOND; k += 1) {
      const away = Math.hypot(toX - her.x, toY - her.y);
      const share = away === 0 ? 0 : Math.min(1, (1.3 * TICK_SECONDS) / away);
      her.works = share > 0;
      [her.x, her.y] = [her.x + (toX - her.x) * share, her.y + (toY - her.y) * share];
      meadow.grass.fill(0.9);
      meadow.tick();
      rabbits.thirst.fill(0);
      rabbits.tick();
      tick += 1;
      assert.ok(rabbits.trust >= last, "it never falls");
      last = rabbits.trust;
      const is = [...rabbits.state.slice(0, rabbits.count)];
      saw("bolts", is.includes(STARTLED));
      saw("watches", is.includes(WATCHING) && rabbits.trust > TRUST_STEPS[WATCHFUL]!.from - 1);
      saw("grazesByHer", [...rabbits.id.slice(0, rabbits.count).keys()].filter((j) => rabbits.munching[j] === 1 && off(j) < 3.6).length >= 2);
      saw("comes", is.includes(COMING));
      saw("sniffs", rabbits.showing.includes(SNIFFS));
      saw("curls", rabbits.showing.includes(CURLS));
    }
  }
  const minutes = Object.values(seen);
  const said = JSON.stringify(seen);
  assert.ok(minutes.every((at, k) => at >= 0 && (k === 0 || at > minutes[k - 1]! + 1)), `in order, more than a minute apart: ${said}`);
  assert.ok(seen.comes > 8, `none comes early: ${said}`);
  assert.ok(seen.curls > 20 && seen.curls < 45, said);
});
