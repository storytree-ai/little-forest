import { test } from "node:test";
import assert from "node:assert/strict";

import { TICK_HZ } from "@little-forest/meadow/clock";

import { AWAY, KEEPS } from "./herons.ts";
import { pondLife } from "./pond-life.ts";

// Herons and the pond they hunt in, over a long time (ADR-0040 D7): they never empty it.

const MINUTE = 60;

test("ADR-0040 D7 in a long run neither the frogs nor the fish are ever wiped out by herons, which hunt only now and then", () => {
  const { frogs, fish, herons, run } = pondLife({ old: true });
  const [had, swam] = [frogs.frogs.length, fish.fish.length];
  assert.ok(had > KEEPS && swam > KEEPS, `${had} frogs, ${swam} fish`);
  const caught = { frog: 0, fish: 0 };
  let [second, last, holding] = [0, -Infinity, false];
  let [fewestFrogs, fewestFish] = [had, swam];
  run(60 * MINUTE, () => {
    second += 1 / TICK_HZ;
    fewestFrogs = Math.min(fewestFrogs, frogs.frogs.length);
    fewestFish = Math.min(fewestFish, fish.fish.length);
    const prey = herons.heron?.prey;
    if (prey !== undefined && !holding) {
      assert.ok(second - last > AWAY, "now and then");
      last = second;
      caught[prey] += 1;
    }
    holding = prey !== undefined;
  });
  assert.ok(fewestFrogs >= KEEPS && fewestFish >= KEEPS, `never fewer than ${fewestFrogs} frogs and ${fewestFish} fish`);
  assert.ok(caught.frog > 0 && caught.fish > 0 && caught.frog + caught.fish >= 5, `${caught.frog} frogs and ${caught.fish} fish caught in an hour`);
});
