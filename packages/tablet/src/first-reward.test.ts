import { test } from "node:test";
import assert from "node:assert/strict";

import { GRAZING } from "@little-forest/animals/rabbits";
import { createIdles, type Idle, REWARD_AFTER } from "@little-forest/hands/idles";
import { createPlay } from "@little-forest/hands/play";
import { createSpirit } from "@little-forest/hands/spirit";
import { FLOWER } from "@little-forest/meadow/meadow";

import { aroundHer } from "./around-her.ts";
import { createForest, type Forest } from "./forest.ts";

// The first reward for leaving her be (ADR-0057 D4, D5), in the forest itself, wired as main.ts wires it.

const FRAME = 1 / 30;

// Tapped to (x, y) from `from` and left there: what she first does, how long after she stopped, and where she stands.
function tapped(forest: Forest, from: { x: number; y: number }, x: number, y: number): { doing: Idle | undefined; waited: number; x: number; y: number } {
  const { meadow } = forest;
  const around = aroundHer(forest);
  const spirit = createSpirit(from.x, from.y);
  const play = createPlay(meadow, spirit, undefined, (bx, by) => around.water(bx, by) !== undefined);
  const idles = createIdles(around);
  play.tap({ x, y });
  let waited = 0;
  for (let k = 0; k < 20 / FRAME && idles.now === undefined; k += 1) {
    spirit.step(FRAME);
    play.step(FRAME);
    const standing = !spirit.travelling && !play.called;
    idles.step(FRAME, standing && spirit.dance === undefined, spirit.x, spirit.y, standing && spirit.dance !== undefined);
    waited = standing ? waited + FRAME : 0;
  }
  return { doing: idles.now?.doing, waited, x: spirit.x, y: spirit.y };
}

test("2.10 ADR-0057 D5 tapped to a flower she smells it, by a rabbit she holds out a hand, on open ground she plays, each a few seconds after she stops", () => {
  const forest = createForest(7, { foxes: false });
  const { meadow, rabbits } = forest;
  const mid = meadow.size / 2;
  const from = { x: mid - 3, y: mid + 3 };
  const soon = ({ waited }: { waited: number }): boolean => waited <= REWARD_AFTER + 2 * FRAME;
  const open = tapped(forest, from, mid, mid);
  assert.ok(open.doing === "plays" && soon(open), JSON.stringify(open));
  const flower = meadow.crowdIn(mid, mid, FLOWER);
  meadow.flowerGrowth[flower] = 1;
  // On its bloom a finger is over the ground a little behind it.
  const [fx, fy] = [meadow.flowerX[flower]!, meadow.flowerY[flower]!];
  for (const [dx, dy] of [[0, 0], [-0.3, -0.3], [-0.55, -0.55], [0.3, -0.3]] as const) {
    const smells = tapped(forest, from, fx + dx, fy + dy);
    assert.ok(smells.doing === "smells" && soon(smells), JSON.stringify(smells));
  }
  const rabbit = rabbits.crowdIn(mid + 6, mid + 1);
  rabbits.state[rabbit] = GRAZING;
  const offers = tapped(forest, from, rabbits.x[rabbit]! - 0.8, rabbits.y[rabbit]! + 0.8);
  assert.ok(offers.doing === "offers" && soon(offers), JSON.stringify(offers));
});

test("2.10 ADR-0057 D5 tapped to the river she stands dry on the bank, nearly always where she can trail her fingers in it, and does", () => {
  const [all, trails] = [3, 7, 11].reduce(([all, trails], seed) => {
    const forest = createForest(seed, { foxes: false });
    const { meadow } = forest;
    const mid = meadow.size / 2;
    for (let tick = 0; tick < 100; tick += 1) forest.tick();
    let [n, good] = [0, 0];
    for (let y = mid - 20; y <= mid + 20; y += 4) {
      for (const over of [-0.5, 0.5]) {
        const x = meadow.river!.courseAt(y) + over;
        if (meadow.open[Math.floor(y) * meadow.size + Math.floor(x)] !== 1) continue;
        const she = tapped(forest, { x: x + 3, y }, x, y);
        assert.equal(meadow.open[Math.floor(she.y) * meadow.size + Math.floor(she.x)], 0, "out of the water");
        n += 1;
        // A rabbit or a flower there comes before the water.
        if (she.doing === "trails" || she.doing === "offers" || she.doing === "smells") good += 1;
      }
    }
    return [all + n, trails + good];
  }, [0, 0]) as [number, number];
  assert.ok(all > 30 && trails >= 0.85 * all, `${trails} of ${all}`);
});
