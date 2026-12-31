import { test } from "node:test";
import assert from "node:assert/strict";

import { TICK_HZ, TICK_SECONDS } from "@little-forest/meadow/clock";

import { FISH_FOND_STEPS } from "./fish.ts";
import { IDLES_AFTER } from "./fondness.ts";
import { FROG_FOND_STEPS } from "./frogs.ts";
import { HERON_FOND_STEPS } from "./herons.ts";
import { BANK, byThePond } from "./pond-life.ts";

// How long the frogs, the fish and the herons take to grow fond of her (contract 5.1; ADR-0052 D2, D3).

const MINUTE = 60;
const KINDS = [["frogs", FROG_FOND_STEPS], ["fish", FISH_FOND_STEPS], ["herons", HERON_FOND_STEPS]] as const;

test("5.1 frogs, fish and herons each go through every step in its order, slowly, as she idles by their water, and never fall back", () => {
  const life = byThePond({ herons: true, at: BANK });
  // The minute each step began, by kind.
  const reached: number[][] = KINDS.map(() => [0]);
  const was = [0, 0, 0];
  let second = 0;
  for (let minute = 0; minute < 60 && reached.some((steps) => steps.length < 3); minute += 1) {
    life.run(MINUTE, () => {
      second += TICK_SECONDS;
      KINDS.forEach(([kind, steps], k) => {
        const now = life[kind].fondness;
        assert.ok(now >= was[k]!, "it never falls");
        const [before, at] = [was[k]!, now].map((fond) => steps.findLastIndex(({ from }) => fond >= from)) as [number, number];
        assert.ok(at - before <= 1);
        if (at !== before) reached[k]!.push(second / MINUTE);
        was[k] = now;
      });
    });
  }
  KINDS.forEach(([kind], k) => {
    const [, easy, fond] = reached[k]!;
    assert.ok(easy !== undefined && fond !== undefined && easy > 3 && fond > easy + 3, `${kind}, minutes: ${reached[k]}`);
  });
  for (const [kind] of KINDS) {
    life[kind].reset(4);
    assert.equal(life[kind].fondness, 0, "a forest started over begins again");
  }
});

test("5.1 none of them grows fonder of her while taps keep her walking to and fro by their water", () => {
  const { her, run, frogs, fish, herons } = byThePond({ herons: true, at: BANK });
  const every = (IDLES_AFTER - 2) * TICK_HZ;
  let [ticks, came] = [0, false];
  run(10 * MINUTE, () => {
    if (ticks % every < 2 * TICK_HZ) her.y += (Math.floor(ticks / every) % 2 === 0 ? 1 : -1) * TICK_SECONDS;
    ticks += 1;
    came ||= herons.heron !== undefined;
  });
  assert.ok(came);
  assert.deepEqual([frogs.fondness, fish.fondness, herons.fondness], [0, 0, 0]);
});
