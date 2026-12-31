import { test } from "node:test";
import assert from "node:assert/strict";

import { TICK_HZ } from "./clock.ts";
import { createMeadow, DESERT_SECONDS, DRY_AFTER, FADE_SECONDS, FIRST_GREEN, FLOWER, GRASS_FLOOR, GREEN_GROUND, GREENING_CELLS, LUSH_GROUND, PATCH_MOST, PATCH_SECONDS, patchRadius, type Meadow } from "./meadow.ts";

// Where she stands still the ground greens (ADR-0046 D4; Mick, voice.note_38122e9c096f): to a first stage, wider the longer
// she stays. On desert it fades once she leaves, unless it was rained on; anywhere else it lasts.

function run(meadow: Meadow, seconds: number): void {
  for (let t = 0; t < seconds * TICK_HZ; t += 1) meadow.tick();
}

// Bare earth, its every cell resting at this water in good sun, with no water of its own.
function earth(water = 0.6, size = 24): Meadow {
  const meadow = createMeadow({ seed: 1, size, landWater: false });
  meadow.switchTo("clear");
  meadow.water.fill(water);
  meadow.restWater.fill(water);
  meadow.sun.fill(0.6);
  meadow.ground.fill(0);
  meadow.grass.fill(GRASS_FLOOR);
  return meadow;
}

function desert(water?: number): Meadow {
  const meadow = earth(water);
  run(meadow, 1.5 * DESERT_SECONDS);
  assert.ok(meadow.desert.every((d) => d === 1), "all desert");
  return meadow;
}

// She stands at the middle this long, the meadow living on meanwhile.
function stand(meadow: Meadow, seconds: number): void {
  for (let t = 0; t < seconds * TICK_HZ; t += 1) {
    meadow.stay(12.5, 12.5, t / TICK_HZ);
    meadow.tick();
  }
}

const middle = 12 * 24 + 12;
const green = (meadow: Meadow): number => meadow.ground.filter((ground) => ground >= GREEN_GROUND).length;

test("3.5 ADR-0046 D4 where she stands the ground greens to a first stage, grass and no plant, spreading outward from her", () => {
  const meadow = earth();
  meadow.stay(12.5, 12.5, 0);
  assert.ok(meadow.ground[middle]! >= GREEN_GROUND && meadow.grass[middle]! > GRASS_FLOOR, "green at her feet");
  assert.equal(meadow.ground[middle + 3], 0, "and not yet three cells off");
  stand(meadow, PATCH_SECONDS);
  assert.ok(meadow.ground[middle + 3]! >= GREEN_GROUND, "later there too");
  run(meadow, 120);
  assert.ok(FIRST_GREEN < LUSH_GROUND && meadow.ground.every((ground) => ground < LUSH_GROUND), "a first stage, short of lush");
  assert.equal(meadow.flowerCount, 0, "so without rain nothing more grows");
});

test("3.5 ADR-0046 D4 a longer stay makes a wider patch, up to its limit", () => {
  const stays = [1, 5, 10, PATCH_SECONDS].map((seconds) => {
    const meadow = earth();
    stand(meadow, seconds);
    return green(meadow);
  });
  for (let k = 1; k < stays.length; k += 1) assert.ok(stays[k]! > stays[k - 1]!, `wider with the stay (${stays.join(", ")} cells)`);
  assert.equal(patchRadius(PATCH_SECONDS), PATCH_MOST);
  assert.equal(patchRadius(100 * PATCH_SECONDS), PATCH_MOST);
  const meadow = earth();
  stand(meadow, 4 * PATCH_SECONDS);
  assert.ok(green(meadow) <= stays.at(-1)! + 4, `then no wider (${green(meadow)} against ${stays.at(-1)})`);
  for (let cell = 0; cell < meadow.ground.length; cell += 1) {
    if (Math.hypot((cell % 24) - 12, Math.floor(cell / 24) - 12) > PATCH_MOST) assert.equal(meadow.ground[cell], 0);
  }
});

test("3.5 ADR-0046 D4 on dry desert it stays while she does, and yellows and thins over 20 to 30 seconds once she leaves, never at once", () => {
  assert.ok(FADE_SECONDS >= 20 && FADE_SECONDS <= 30);
  // However wet the land would rest, it is desert.
  for (const water of [0.3, 0.6, 0.75]) {
    const meadow = desert(water);
    stand(meadow, 90);
    assert.ok(meadow.ground[middle]! >= GREEN_GROUND && meadow.desert[middle] === 0, "green as long as she stands there");
    assert.equal(meadow.flowerCount, 0, "and no more than its first stage");
    const [ground, grass] = [meadow.ground[middle]!, meadow.grass[middle]!];
    meadow.leave();
    run(meadow, 3);
    assert.ok(meadow.ground[middle]! > 0.98 * ground && meadow.desert[middle] === 0 && meadow.dry[middle]! > 0, "not at once: first it only yellows");
    run(meadow, 9);
    assert.ok(meadow.dry[middle]! > 0.8, `half way it has yellowed (${meadow.dry[middle]!.toFixed(2)})`);
    assert.ok(meadow.ground[middle]! < 0.75 * ground && meadow.ground[middle]! > 0.2 && meadow.grass[middle]! < 0.9 * grass, "and thinned, but is there yet");
    run(meadow, 7);
    assert.ok(meadow.ground[middle]! > 0, "at 19 s a little is left");
    run(meadow, 11);
    assert.deepEqual([meadow.ground[middle], meadow.desert[middle]], [0, 1], "by 30 s it is desert again");
    run(meadow, 120);
    assert.equal(green(meadow), 0, "and stays so");
  }
});

test("3.5 ADR-0046 D4 come back before it has gone, she greens it again, and it fades again when she goes", () => {
  const meadow = desert();
  stand(meadow, 10);
  meadow.leave();
  run(meadow, 12);
  stand(meadow, 5);
  assert.ok(meadow.ground[middle]! >= GREEN_GROUND && meadow.dry[middle]! < 0.05);
  meadow.leave();
  run(meadow, 30);
  assert.equal(meadow.ground[middle], 0);
  assert.equal(meadow.desert[middle], 1);
});

test("3.5 ADR-0046 D4 rained on, her green on desert lasts, and the rain takes it on to flowers; a long drought still turns it to desert", () => {
  const meadow = desert();
  stand(meadow, 15);
  meadow.leave();
  run(meadow, 4);
  const faded = meadow.ground[middle]!;
  meadow.switchTo("rain");
  run(meadow, 20);
  assert.ok(meadow.ground[middle]! >= faded, "the rain stops it fading");
  meadow.switchTo("clear");
  run(meadow, 90);
  assert.ok(meadow.ground[middle]! >= 0.75 && meadow.desert[middle] === 0, "and it lasts, though the sun is back");

  meadow.switchTo("rain");
  run(meadow, 180);
  meadow.switchTo("clear");
  assert.ok(meadow.ground[middle]! >= LUSH_GROUND, "rain takes it on to lush");
  let flowers = 0;
  for (let plant = 0; plant < meadow.flowerCount; plant += 1) flowers += meadow.flowerKind[plant] === FLOWER ? 1 : 0;
  assert.ok(flowers > 0, `and it flowers (${flowers})`);
  run(meadow, 1.6 * DESERT_SECONDS);
  assert.equal(meadow.desert[middle], 1, "left long without water it is desert again");
});

test("3.5 ADR-0046 D4 on ground that is not desert her green lasts with no rain, however dry its corner, until a long drought", () => {
  for (const water of [0.25, 0.45, 0.6]) {
    const meadow = earth(water);
    stand(meadow, 10);
    meadow.leave();
    const before = green(meadow);
    run(meadow, 120);
    assert.equal(green(meadow), before, `water ${water}: as green two minutes on`);
    run(meadow, 2 * DRY_AFTER + DESERT_SECONDS);
    assert.equal(meadow.desert[middle], 1, "a long drought still takes it");
  }
});

test("ADR-0051 D10 sun left on turns the land to desert though she comes back to dance on it: past the warning only water starts its time again", () => {
  const meadow = earth();
  // She dances there half a minute in every three, as she does left alone.
  let desertAt: number | undefined;
  for (let minute = 0; minute < 24 && desertAt === undefined; minute += 3) {
    stand(meadow, 30);
    assert.ok(meadow.ground[middle]! >= GREEN_GROUND && meadow.dry[middle]! < 0.2, `minute ${minute}: green under her as she dances`);
    meadow.leave();
    run(meadow, 150);
    if (meadow.desert[middle] === 1) desertAt = minute + 3;
  }
  assert.ok(desertAt !== undefined && desertAt >= 12 && desertAt <= 21, `desert at ${desertAt} minutes`);
});

test("ADR-0051 D10 her dance never hastens the drought: ground she danced on late in it stays green after, and dries in its own time", () => {
  const [danced, not] = [earth(), earth()];
  for (const meadow of [danced, not]) {
    stand(meadow, 10);
    meadow.leave();
    run(meadow, 360);
  }
  stand(danced, 20);
  danced.leave();
  run(not, 20);
  for (let second = 0; second < 200; second += 5) {
    run(danced, 5);
    run(not, 5);
    assert.ok(danced.ground[middle]! >= not.ground[middle]! - 0.01, `${second} s on, no browner for her dance`);
    assert.ok(danced.desert[middle]! <= not.desert[middle]! + 0.01);
  }
});

test("ADR-0046 D4 ADR-0051 D7 what is grazed where she stands is not greened over and over: it stays short, its ground green, and only her work mends it, slowly", () => {
  const meadow = earth();
  stand(meadow, 5);
  const ground = meadow.ground[middle]!;
  const grown = meadow.grass[middle]!;
  meadow.graze(12.5, 12.5, 1);
  assert.equal(meadow.ground[middle], ground, "eaten down, it leaves no dirt");
  for (let t = 50; t < 200; t += 1) {
    meadow.stay(12.5, 12.5, t / TICK_HZ);
    meadow.tick();
  }
  assert.ok(meadow.grass[middle]! < 0.5 * grown, `a quarter of a minute on it is still short (${meadow.grass[middle]!.toFixed(2)})`);
  for (let t = 200; t < 1800; t += 1) {
    meadow.stay(12.5, 12.5, t / TICK_HZ);
    meadow.tick();
  }
  assert.ok(meadow.grass[middle]! > 0.8 * grown, `after some minutes of her it has grown back (${meadow.grass[middle]!.toFixed(2)})`);
});

test("ADR-0046 D4 her greening counts by the new ground she has stood over, not by her stops", () => {
  const meadow = earth();
  for (let stop = 0; stop < 10; stop += 1) {
    meadow.stay(12.5, 12.5, 2);
    meadow.leave();
  }
  const once = meadow.greened;
  meadow.reset(1);
  assert.equal(meadow.greened, 0, "a start-over starts the count again");
  meadow.stay(12.5, 12.5, 2);
  assert.equal(meadow.greened, once, "ten stops on one spot are as one");
  meadow.stay(12.5, 12.5, PATCH_SECONDS);
  const wide = meadow.greened;
  assert.ok(wide > once, "a longer stay is worth more");
  meadow.stay(4.5, 4.5, PATCH_SECONDS);
  assert.ok(meadow.greened > wide, "and so is new ground");
  assert.ok(GREENING_CELLS > 0 && meadow.greenedNear(20) === meadow.greened);
});

test("ADR-0046 D4 a start-over forgets where she stood", () => {
  const meadow = earth();
  meadow.stay(4.5, 4.5, 5);
  meadow.reset(2);
  const fresh = createMeadow({ seed: 2, size: 24, landWater: false });
  run(meadow, 2);
  run(fresh, 2);
  assert.deepEqual(meadow.ground, fresh.ground);
});
