import { test } from "node:test";
import assert from "node:assert/strict";

import { createMeadow, GREEN_GROUND } from "@little-forest/meadow/meadow";

import { type Around, createIdles, type Idle, IDLE_AFTER, REST_AFTER, type Watched } from "./idles.ts";
import { createPlay, NOTICES } from "./play.ts";
import { createSpirit } from "./spirit.ts";

const FRAME = 1 / 30;
const NOTHING: Around = { rabbit: () => undefined, flower: () => undefined, water: () => undefined, butterfly: () => undefined, animal: () => undefined };

// What she does, in turn, standing for this long with this round her; and when each began, in seconds.
function does(around: Partial<Around>, seconds: number): { doing: Idle; at: number }[] {
  const idles = createIdles({ ...NOTHING, ...around });
  const seen: { doing: Idle; at: number }[] = [];
  for (let k = 1; k * FRAME <= seconds; k += 1) {
    idles.step(FRAME, true, 10, 10);
    const doing = idles.now?.doing;
    if (doing !== undefined && doing !== seen.at(-1)?.doing) seen.push({ doing, at: k * FRAME });
  }
  return seen;
}

test("ADR-0047 D2 her idles build the longer she stays: looking about, then what is near, then sitting, then lying down", () => {
  const seen = does({ flower: () => 1 }, REST_AFTER + 60);
  assert.deepEqual(seen.slice(0, 4).map(({ doing }) => doing), ["about", "smells", "sits", "lies"]);
  assert.ok(seen[0]!.at >= IDLE_AFTER && seen[0]!.at < 5, `soon (${seen[0]!.at.toFixed(1)} s)`);
  assert.ok(seen[2]!.at >= 15 && seen[2]!.at <= 40, `she sits once she has stayed a good while (${seen[2]!.at.toFixed(1)} s)`);
  assert.equal(seen[4]!.doing, "sits", "and sits up again, so there is always something to watch");
});

test("ADR-0047 D2 what is near decides what she does: a rabbit, a flower, water, or nothing", () => {
  const second = (around: Partial<Around>): Idle => does(around, REST_AFTER)[1]!.doing;
  assert.equal(second({ rabbit: () => 1 }), "offers");
  assert.equal(second({ flower: () => 1 }), "smells");
  assert.equal(second({ water: () => -1 }), "trails");
  assert.equal(second({}), "plays");
  const all = does({ rabbit: () => 1, flower: () => -1, water: () => 1 }, REST_AFTER + 1).map(({ doing }) => doing);
  assert.ok(all.includes("offers") && all.includes("smells"), `with more than one near she turns from one to another (${all})`);
});

test("ADR-0047 D2 she turns to the side the thing is on, and leaves off when a rabbit goes", () => {
  let there = true;
  const idles = createIdles({ ...NOTHING, rabbit: (_x, _y, side) => (there && side !== 1 ? -1 : undefined) });
  while (idles.now?.doing !== "offers") idles.step(FRAME, true, 10, 10);
  assert.equal(idles.now.side, -1);
  for (let k = 0; k < 60; k += 1) idles.step(FRAME, true, 10, 10);
  there = false;
  let waited = 0;
  for (; idles.now?.doing === "offers"; waited += FRAME) idles.step(FRAME, true, 10, 10);
  assert.ok(waited < 1.2, `her hand comes down (${waited.toFixed(1)} s)`);
});

test("ADR-0052 D4 an animal near is the first thing she turns to: she follows it as it goes by, turning as it passes her, and leaves off once it is gone", () => {
  let at: Watched | undefined = { id: "frog 3", across: -3, high: 0 };
  const idles = createIdles({ ...NOTHING, animal: (_x, _y, id) => (id === undefined || id === at?.id ? at : undefined) });
  const wait = (seconds: number): void => {
    for (let k = 0; k * FRAME < seconds; k += 1) idles.step(FRAME, true, 10, 10);
  };
  while (idles.now === undefined) wait(FRAME);
  assert.deepEqual([idles.now.doing, idles.now.side], ["watches", -1]);
  at = { ...at, across: 0.1 };
  wait(0.2);
  assert.equal(idles.now.side, -1, "just before her, she does not flit from side to side");
  at = { ...at, across: 2, high: 1 };
  wait(0.1);
  assert.equal(idles.now.side, 1, "past her, she turns to it");
  assert.ok(idles.now.high! > 0 && idles.now.high! < 0.9, "her head coming up to it");
  wait(1.5);
  assert.ok(idles.now.high! > 0.9);
  at = undefined;
  wait(1);
  assert.notEqual(idles.now.doing, "watches");
});

test("ADR-0052 D4 with a rabbit, an animal, a flower and water near she turns to each", () => {
  const all = does({ rabbit: () => 1, animal: () => ({ id: "heron", across: 2, high: 0 }), flower: () => -1 }, REST_AFTER + 1).map(({ doing }) => doing);
  for (const doing of ["watches", "offers", "smells"] as const) assert.ok(all.includes(doing), `${doing} (${all})`);
});

test("ADR-0047 D2 a butterfly comes to her hand as she sits, the same one all the while, and goes when she lies down or it is gone", () => {
  let id: number | undefined = 7;
  const idles = createIdles({ ...NOTHING, butterfly: (_x, _y, wanted) => (wanted === undefined || wanted === id ? id : undefined) });
  const doing = (): Idle | undefined => idles.now?.doing;
  while (doing() !== "sits") {
    idles.step(FRAME, true, 10, 10);
    assert.equal(idles.guest, undefined);
  }
  while (idles.guest === undefined) idles.step(FRAME, true, 10, 10);
  assert.equal(doing(), "sits");
  for (let k = 0; k < 60; k += 1) idles.step(FRAME, true, 10, 10);
  assert.equal(idles.guest, 7);
  assert.ok(idles.now!.held > 0.9, "her hand held out for it");
  id = undefined;
  idles.step(FRAME, true, 10, 10);
  assert.equal(idles.guest, undefined);
  id = 9;
  while (doing() !== "lies") idles.step(FRAME, true, 10, 10);
  assert.equal(idles.guest, undefined);
});

test("ADR-0047 D2 any tap ends each idle at once and she walks; idling she never moves, so no rabbit is startled", () => {
  const kinds: [Partial<Around>, Idle][] = [[{}, "about"], [{ rabbit: () => 1 }, "offers"], [{ flower: () => 1 }, "smells"], [{ water: () => 1 }, "trails"], [{}, "plays"], [{}, "sits"], [{}, "lies"]];
  for (const [around, wanted] of kinds) {
    const meadow = createMeadow({ seed: 3 });
    const spirit = createSpirit(20, 20);
    const play = createPlay(meadow, spirit, () => {});
    const idles = createIdles({ ...NOTHING, ...around });
    // As the game's frame does it.
    const frame = (): void => {
      spirit.step(FRAME);
      play.step(FRAME);
      idles.step(FRAME, !spirit.travelling && spirit.dance === undefined && !play.called, spirit.x, spirit.y);
    };
    play.tap({ x: 22, y: 22, flower: -1 });
    while (spirit.travelling || play.called) frame();
    const stood = { x: spirit.x, y: spirit.y };
    for (let k = 0; k < 90 / FRAME && idles.now?.doing !== wanted; k += 1) {
      frame();
      if (spirit.dance !== undefined) assert.equal(idles.now, undefined, "never as she dances");
      assert.deepEqual({ x: spirit.x, y: spirit.y }, stood);
    }
    assert.equal(idles.now?.doing, wanted);
    play.tap({ x: 26, y: 22, flower: -1 });
    frame();
    assert.equal(idles.now, undefined, `${wanted}: over at once`);
    assert.ok(play.noticed !== undefined, `${wanted}: she has noticed`);
    for (let k = 0; k < NOTICES / FRAME + 2; k += 1) frame();
    assert.ok(spirit.travelling && spirit.x > stood.x, `${wanted}: she walks`);
  }
});

test("ADR-0047 D2 the ground goes on greening while she idles", () => {
  const meadow = createMeadow({ seed: 3 });
  const spirit = createSpirit(20, 20);
  const play = createPlay(meadow, spirit, () => {});
  const idles = createIdles(NOTHING);
  play.tap({ x: 22, y: 22, flower: -1 });
  const green = (): number => meadow.ground.filter((ground) => ground >= GREEN_GROUND).length;
  let [began, at] = [-1, -1];
  for (let k = 0; k < 60 / FRAME && idles.now?.doing !== "sits"; k += 1) {
    spirit.step(FRAME);
    play.step(FRAME);
    idles.step(FRAME, !spirit.travelling && spirit.dance === undefined && !play.called, spirit.x, spirit.y);
    if (began < 0 && idles.now !== undefined && play.greening !== undefined) [began, at] = [play.greening, green()];
  }
  assert.ok(play.greening! > began + 10, "she is greening still");
  assert.ok(green() >= at && at > 0);
});

test("2.31 she knows where the thing is as it moves, and where it last was once it goes", () => {
  let at: { x: number; y: number; high: number } | undefined = { x: 10.5, y: 10, high: 0.3 };
  const idles = createIdles({ ...NOTHING, rabbit: () => (at === undefined ? undefined : 1), where: (doing) => (doing === "offers" ? at : undefined) });
  while (idles.now?.doing !== "offers") idles.step(FRAME, true, 10, 10);
  assert.deepEqual(idles.now.at, at);
  at = { x: 10.6, y: 10.1, high: 0.3 };
  idles.step(FRAME, true, 10, 10);
  assert.deepEqual(idles.now.at, at);
  at = undefined;
  idles.step(FRAME, true, 10, 10);
  assert.deepEqual(idles.now?.at, { x: 10.6, y: 10.1, high: 0.3 }, "her hand does not jump as it goes");
});
