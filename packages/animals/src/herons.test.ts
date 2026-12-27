import { test } from "node:test";
import assert from "node:assert/strict";

import { TICK_HZ } from "@little-forest/meadow/clock";

import { forestEdge } from "./edges.ts";
import { COMING, GOING, HERON_COMES, STANDING, STRIKING, SWALLOWING, WADES } from "./herons.ts";
import { type PondLife, pondLife } from "./pond-life.ts";

// Herons (ADR-0040 D7): the frogs' and fishes' predator. One flies in when there is enough to eat, stands still in the shallows,
// spears one, swallows it and flies off; it goes when food runs short, and never empties a pond.

const MINUTE = 60;
const food = ({ frogs, fish }: PondLife): number => frogs.frogs.length + fish.fish.length;

test("ADR-0040 D7 a heron comes only once there is enough to eat: it flies in, lands in shallow water, stands still, spears one, swallows it and flies off", () => {
  const life = pondLife({ old: true });
  const { meadow, frogs, fish, herons, run } = life;
  const edge = forestEdge(meadow.size);
  const order: number[] = [];
  let [stoodStill, had] = [0, 0];
  let ate: string | undefined;
  let faced = false;
  for (let second = 0; second < 6 * MINUTE && order.at(-1) !== GOING; second += 1) {
    run(1, () => {
      const heron = herons.heron;
      if (heron === undefined) return;
      if (order.length === 0) {
        assert.ok(food(life) >= HERON_COMES, `${food(life)} to eat`);
        assert.ok(edge.beyond(heron.x, heron.y, 1) && heron.high > 1, "in from out of sight, on the wing");
      }
      if (order.at(-1) !== heron.state) order.push(heron.state);
      if (heron.state === STANDING) {
        assert.equal(heron.high, 0);
        const cell = Math.floor(heron.y) * meadow.size + Math.floor(heron.x);
        assert.ok(meadow.open[cell] === 1 && meadow.depth[cell]! < WADES + 0.1, "in the shallows");
        const prey = [...frogs.frogs, ...fish.fish];
        if (!faced && ate === undefined) faced = prey.some(({ x, y }) => Math.cos(Math.atan2(y - heron.y, x - heron.x) - heron.heading) > 0.95);
        if (heron.x === heron.lastX && heron.y === heron.lastY) stoodStill += 1;
      }
      const all = heron.state === STRIKING || heron.state === SWALLOWING ? (heron.prey === "frog" ? frogs.frogs : fish.fish).length : 0;
      if (heron.state === STRIKING && heron.prey === undefined) had = food(life);
      if (heron.prey !== undefined && ate === undefined) {
        ate = heron.prey;
        assert.ok(all >= 2 && food(life) === had - 1, "one gone from the pond, into its bill");
      }
      assert.ok(Math.hypot(heron.x - heron.lastX, heron.y - heron.lastY) < 0.5, "no jump");
    });
  }
  assert.ok(ate !== undefined, "it caught something");
  assert.equal(order[0], COMING);
  assert.ok(order.includes(STANDING) && order.includes(SWALLOWING) && order.at(-1) === GOING, order.join(" "));
  assert.ok(stoodStill > 5 * TICK_HZ, "still for a good while");
  assert.ok(faced, "looking to what it is after");
  run(20);
  assert.equal(herons.heron, undefined, "and is gone");
});

test("ADR-0040 D7 no heron comes to a pond with little in it, and one that is here flies off when food runs short", () => {
  const poor = pondLife({ old: true });
  let came = false;
  const few = (): void => {
    while (food(poor) >= HERON_COMES) (poor.fish.fish.length > 0 ? poor.fish.take(poor.fish.fish[0]!.id) : poor.frogs.take(poor.frogs.frogs[0]!.id));
    came ||= poor.herons.heron !== undefined;
  };
  few();
  poor.run(4 * MINUTE, few);
  assert.equal(came, false);

  const { herons, frogs, fish, run } = pondLife({ old: true });
  for (let k = 0; k < MINUTE && herons.heron?.state !== STANDING; k += 1) run(1);
  assert.equal(herons.heron?.state, STANDING);
  for (const { id } of [...frogs.frogs]) frogs.take(id);
  for (const { id } of [...fish.fish].slice(1)) fish.take(id);
  run(4);
  assert.equal(herons.heron?.state, GOING);
  assert.equal(herons.heron?.prey, undefined, "it took none of the few");
  run(20);
  assert.equal(herons.heron, undefined);
});

test("a start-over has no heron", () => {
  const { herons, run } = pondLife({ old: true });
  run(25);
  assert.ok(herons.heron !== undefined);
  herons.reset(2);
  assert.equal(herons.heron, undefined);
});
