import { test } from "node:test";
import assert from "node:assert/strict";

import { createEvents } from "@little-forest/hands/events";
import { createPlay, SETTLE_SECONDS } from "@little-forest/hands/play";
import { createSpirit, type Spirit } from "@little-forest/hands/spirit";
import { AZIMUTH_DEGREES } from "@little-forest/look-and-sound/meadow-stage";
import { TICK_SECONDS } from "@little-forest/meadow/clock";
import { BLOOM, FLOWER, GREEN_GROUND, RIVER_WOKEN, WOKEN_RADIUS } from "@little-forest/meadow/meadow";

import { createForest, type Forest } from "./forest.ts";
import { createOpening } from "./opening.ts";

interface Moment {
  readonly at: number;
  // How far she is from the middle of the map, and how far across the screen from where the camera rests.
  readonly x: number;
  readonly across: number;
  readonly travelling: boolean;
  // How far up or down the screen from where the camera looks, in cells along the ground.
  readonly along: number;
  readonly near: number;
  readonly doing: string | undefined;
  readonly weather: string;
  readonly river: number;
  readonly green: number;
}

// The land round where she dances, green, and how much of the desert further off is left.
function woken({ meadow }: Forest): { green: number; sand: number } {
  const { minX, minY, maxX, maxY } = meadow.live;
  let [green, sand, far] = [0, 0, 0];
  for (let y = minY; y < maxY; y += 1) {
    for (let x = minX; x < maxX; x += 1) {
      const cell = y * meadow.size + x;
      const away = Math.hypot(x + 0.5 - meadow.size / 2, y + 0.5 - meadow.size / 2);
      if (away < WOKEN_RADIUS) green += meadow.ground[cell]! >= GREEN_GROUND ? 1 : 0;
      else if (away > WOKEN_RADIUS + 1 && !meadow.river!.within(x + 0.5, y + 0.5, 6)) [sand, far] = [sand + meadow.desert[cell]!, far + 1];
    }
  }
  return { green, sand: sand / far };
}

// The opening played through at this many frames a second, tapped all the while; what was seen of it, frame by frame.
function opened(seed: number, fps = 30): { forest: Forest; spirit: Spirit; moments: Moment[]; play: ReturnType<typeof createPlay> } {
  const forest = createForest(seed, { desert: true });
  const { meadow } = forest;
  const spirit = createSpirit(meadow.size / 2, meadow.size / 2);
  const play = createPlay(meadow, spirit, () => {});
  const events = createEvents();
  const opening = createOpening(meadow, spirit);
  events.begin(opening);
  const turn = (AZIMUTH_DEGREES * Math.PI) / 180;
  const near = (): number => meadow.ground[Math.floor(spirit.y) * meadow.size + Math.floor(spirit.x)]!;
  const across = (): number => (spirit.x - opening.look().x) * Math.cos(turn) - (spirit.y - opening.look().y) * Math.sin(turn);
  const along = (): number => (spirit.x - opening.look().x) * Math.sin(turn) + (spirit.y - opening.look().y) * Math.cos(turn);
  const moments: Moment[] = [];
  let owed = 0;
  for (let frame = 0; events.locked; frame += 1) {
    assert.ok(frame < 40 * fps, "it always ends");
    assert.equal(events.tap({ x: meadow.size / 2 + 3, y: meadow.size / 2 }), true, "her taps do nothing in it");
    events.step(1 / fps);
    spirit.step(1 / fps);
    for (owed += 1 / fps; owed >= TICK_SECONDS; owed -= TICK_SECONDS) forest.tick();
    moments.push({ at: (frame + 1) / fps, x: Math.hypot(spirit.x - meadow.size / 2, spirit.y - meadow.size / 2), across: across(), along: along(), travelling: spirit.travelling, near: near(), doing: opening.moment, weather: meadow.weather, river: meadow.riverLevel, green: woken(forest).green });
  }
  return { forest, spirit, moments, play };
}

test("ADR-0046 D6 a forest opens as desert, and is not read as ended or in trouble", () => {
  for (const seed of [1, 2, 7]) {
    const forest = createForest(seed, { desert: true });
    for (let tick = 0; tick < 200; tick += 1) forest.tick();
    assert.equal(woken(forest).green, 0);
    assert.equal(forest.health.wobbling, false);
    assert.equal(forest.health.collapsed, false);
  }
});

test("ADR-0051 D6 the opening: she walks on, dances, and the green comes; the river fills without rain, and it is hers", () => {
  for (const [seed, fps] of [[1, 30], [2, 12], [7, 60]] as const) {
    const { forest, spirit, moments } = opened(seed, fps);
    const said = `seed ${seed}`;
    const first = (when: (moment: Moment) => boolean): number => moments.find(when)?.at ?? Infinity;
    const [dances, greens, fills] = [first(({ doing }) => doing === "wakes"), first(({ green }) => green > 10), first(({ river }) => river > 0.5)];
    const over = moments.at(-1)!.at;
    assert.ok(moments[0]!.x > 6, `${said}: she comes from off to the side`);
    assert.ok(dances < greens && greens < fills && fills < over, `${said}: in turn (${[dances, greens, fills, over].map((at) => at.toFixed(1))})`);
    assert.ok(over < 25, `${said}: short (${over.toFixed(1)} s)`);
    assert.ok(moments.every(({ weather }) => weather === "clear"), `${said}: no rain in the opening`);
    assert.equal(forest.meadow.weather, "clear", `${said}: the sun is out, and the switch is hers`);
    assert.deepEqual([spirit.x, spirit.y], [forest.meadow.size / 2, forest.meadow.size / 2]);
    assert.ok(forest.meadow.riverLevel >= RIVER_WOKEN, `${said}: the river stands high`);
    const { green, sand } = woken(forest);
    assert.ok(green >= 30, `${said}: a patch of green (${green} cells)`);
    assert.ok(sand > 0.6, `${said}: and desert still beyond it (${sand.toFixed(2)})`);
  }
});

// Half the screen across, in cells, as wide as it is shown at 1280x800.
const SCREEN = 10.5;

test("ADR-0051 D6 she walks in over the screen's edge, slows to a stop, plants her feet, and then skips along with the green round her", () => {
  for (const [seed, fps] of [[1, 30], [2, 12], [3, 30], [7, 60]] as const) {
    const { moments } = opened(seed, fps);
    const said = `seed ${seed}`;
    const dances = moments.findIndex(({ doing }) => doing === "wakes");
    const enters = moments.findIndex(({ across }) => Math.abs(across) < SCREEN);
    assert.ok(enters > 0 && moments[enters]!.at > 2, `${said}: off the screen till the camera has come down the river (${moments[enters]!.at.toFixed(1)} s)`);
    assert.ok(Math.abs(moments[enters]!.across) > SCREEN - 0.5, `${said}: and over its edge, never put down inside it`);
    const speeds = moments.slice(enters + 1, dances).map((now, k) => Math.abs(now.x - moments[enters + k]!.x) * fps);
    assert.ok(Math.max(...speeds) < 2.2, `${said}: at an easy walk (${Math.max(...speeds).toFixed(2)} cells a second)`);
    const stops = moments.findIndex(({ travelling }, k) => k > enters && !travelling);
    assert.ok(speeds[stops - enters - 3]! < 0.9, `${said}: slowing as she comes to a stop`);
    assert.ok(moments[dances]!.at - moments[stops]!.at > 0.6, `${said}: she stands before she dances`);
    const danced = moments.filter(({ doing }) => doing === "wakes");
    assert.ok(danced.at(-1)!.at - danced[0]!.at > 7, `${said}: a slow dance`);
    assert.ok(Math.max(...danced.map(({ x }) => x)) > 1.2 && danced[0]!.x < 0.1 && danced.at(-1)!.x < 0.1, `${said}: that goes about, from where she stopped and back`);
    assert.ok(danced.every((now) => Math.abs(now.along) < 3.4), `${said}: well inside the bars, wherever the river lies (${Math.max(...danced.map((now) => Math.abs(now.along))).toFixed(1)})`);
    danced.forEach((now, k) => assert.ok(k === 0 || (now.x - danced[k - 1]!.x) * fps < 2.6, `${said}: without a jump`));
    assert.ok(danced.filter(({ x }) => x > 0.6).every(({ near }) => near > 0.3), `${said}: green under her feet wherever she skips`);
    const [third, whole] = [danced[Math.floor(danced.length * 0.4)]!.green, danced.at(-1)!.green];
    assert.ok(third > 0 && third < whole * 0.7, `${said}: spreading as she goes (${third}, then ${whole} cells)`);
    assert.equal(moments.at(-1)!.green, whole, `${said}: and all of it up by the end of her dance`);
  }
});

test("ADR-0046 D6 the patch she woke outlasts the opening by minutes, untouched", () => {
  const { forest } = opened(7);
  const then = woken(forest).green;
  for (let tick = 0; tick < 1800; tick += 1) forest.tick();
  assert.ok(woken(forest).green >= then * 0.8, `${then} cells, then ${woken(forest).green}`);
  assert.equal(forest.health.wobbling, false);
});

test("ADR-0046 D6 the next forest opens as desert too", () => {
  const { forest } = opened(1);
  forest.restart();
  assert.equal(woken(forest).green, 0);
  assert.ok(woken(forest).sand === 1 && forest.meadow.riverLevel === 0);
});

// She walks about the glade, standing at each stop through the pause before she dances (ADR-0055) and a few seconds more, and lets it rain 40 seconds now and then: from a green start
// such a game had its first flower at about 15 s, its first bee within about a minute and a half, and its second rabbit at 81 s.
for (const seed of [1, 2, 5, 7]) {
  test(`ADR-0040 D4 from the desert, flowers, the first two rabbits and the bees still come in good time (seed ${seed})`, () => {
    const { forest, spirit, play } = opened(seed, 10);
    const { meadow, rabbits, bees } = forest;
    let [bloomed, bee, taps] = [Infinity, Infinity, 0];
    const came = new Map<number, number>();
    for (let tick = 0; tick < 2400; tick += 1) {
      const seconds = tick * TICK_SECONDS;
      if (seconds >= 3 + taps * (SETTLE_SECONDS + 8)) {
        const [turn, away] = [taps * 2.4, 4.3 * Math.sqrt(((taps % 9) + 0.5) / 9)];
        play.tap({ x: meadow.size / 2 + away * Math.cos(turn), y: meadow.size / 2 + away * Math.sin(turn), flower: -1 });
        taps += 1;
      }
      if (seconds % 150 === 50) meadow.switchTo("rain");
      if (seconds % 150 === 90) meadow.switchTo("clear");
      spirit.step(TICK_SECONDS);
      play.step(TICK_SECONDS);
      forest.tick();
      for (let plant = 0; plant < meadow.flowerCount; plant += 1) if (meadow.flowerKind[plant] === FLOWER && meadow.stage(plant) === BLOOM) bloomed = Math.min(bloomed, seconds);
      if (bees.count > 0) bee = Math.min(bee, seconds);
      for (let rabbit = 0; rabbit < rabbits.count; rabbit += 1) if (!came.has(rabbits.id[rabbit]!)) came.set(rabbits.id[rabbit]!, seconds);
    }
    const [one, two] = [...came.values()];
    assert.ok(bloomed <= 45, `a flower blooms soon (${bloomed} s)`);
    assert.ok(one! <= 30 && two! <= 120, `a rabbit comes, and the second (${one}, ${two} s)`);
    assert.ok(bee <= 230, `and bees (${bee} s)`);
    assert.equal(forest.health.collapsed, false);
  });
}
