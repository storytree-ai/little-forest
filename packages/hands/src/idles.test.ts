import { test } from "node:test";
import assert from "node:assert/strict";

import { createMeadow, GREEN_GROUND } from "@little-forest/meadow/meadow";

import { type Around, createIdles, type Idle, REST_AFTER, REWARD_AFTER, REWARD_FOR, type Watched } from "./idles.ts";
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

// Her play, her walking and her idles, wired as the game's frame has them, with this round her.
function left(around: Partial<Around>) {
  const meadow = createMeadow({ seed: 3 });
  const spirit = createSpirit(20, 20);
  const play = createPlay(meadow, spirit);
  const idles = createIdles({ ...NOTHING, ...around });
  const frame = (): void => {
    spirit.step(FRAME);
    play.step(FRAME);
    idles.step(FRAME, !spirit.travelling && spirit.dance === undefined && !play.called, spirit.x, spirit.y, spirit.dance !== undefined && !play.called);
  };
  return {
    meadow,
    spirit,
    play,
    idles,
    frame,
    // A tap, and on till she has come to it.
    tap(x: number, y: number): void {
      play.tap({ x, y });
      do frame();
      while (spirit.travelling || play.called);
    },
  };
}
const SPOTS: readonly [string, Partial<Around>, Idle][] = [
  ["at a flower", { flower: () => 1 }, "smells"],
  ["at water", { water: () => -1 }, "trails"],
  ["by a rabbit", { rabbit: () => 1 }, "offers"],
  ["on open ground", {}, "plays"],
];
const FROG: Partial<Around> = { animal: () => ({ id: "frog 3", across: 3, high: 0 }) };

for (const [where, around, wanted] of SPOTS) {
  test(`2.10 ADR-0057 D5 ${where} her first reward comes soon after the last tap, belongs there, and is seen whole before she dances`, () => {
    const h = left(around);
    for (const [x, y] of [[22, 22], [21, 23], [21, 23]] as const) h.tap(x, y);
    let waited = 0;
    for (; h.idles.now === undefined && waited < 20; waited += FRAME) h.frame();
    assert.equal(h.idles.now?.doing, wanted);
    assert.ok(REWARD_AFTER <= 3 && waited <= REWARD_AFTER + 2 * FRAME, `a few seconds (${waited.toFixed(2)})`);
    assert.equal(h.spirit.dance, undefined, "never her greening dance");
    let lasted = 0;
    for (; h.spirit.dance === undefined && lasted < 20; lasted += FRAME) {
      assert.equal(h.idles.now?.doing, wanted);
      h.frame();
    }
    assert.ok(lasted > REWARD_FOR - 0.1, `seen whole (${lasted.toFixed(2)} s)`);
    assert.equal(h.spirit.dance, "green", "and then her greening dance, as ever");
  });
}

test("2.10 ADR-0057 D5 a run of taps never brings a reward, whatever is there", () => {
  for (const [where, around] of SPOTS) {
    const h = left(around);
    for (const gap of [0, 0.4, 1, REWARD_AFTER - 0.1]) {
      // About her, and on the very spot she stands.
      for (const [x, y] of [[23, 22], [20, 24], [20, 24], [22, 21]] as const) {
        h.play.tap({ x, y });
        for (let stood = 0; stood < gap || h.spirit.travelling || h.play.called; ) {
          h.frame();
          assert.equal(h.idles.now, undefined, `${where}, ${gap} s between`);
          if (!h.spirit.travelling && !h.play.called) stood += FRAME;
        }
      }
    }
  }
});

test("2.10 what is right by her comes before an animal further off, which comes before her own play", () => {
  for (const [where, around, wanted] of SPOTS.slice(0, 3)) assert.equal(does({ ...around, ...FROG }, REST_AFTER)[0]!.doing, wanted, where);
  assert.equal(does(FROG, REST_AFTER)[0]!.doing, "watches");
});

test("2.10 after her greening dance she goes on to the rest, with no second reward there; a tap, and there is another", () => {
  const h = left({ flower: () => 1 });
  h.tap(22, 22);
  while (h.spirit.dance === undefined) h.frame();
  while (h.idles.now === undefined) h.frame();
  assert.equal(h.idles.now.doing, "about");
  h.tap(23, 22);
  while (h.idles.now === undefined) h.frame();
  assert.equal(h.idles.now.doing, "smells");
});

test("2.10 a reward cut short by her dance for the rain comes again after it", () => {
  const h = left({ flower: () => 1 });
  h.tap(22, 22);
  while ((h.idles.now?.seconds ?? 0) < 1) h.frame();
  h.play.switchWeather();
  h.frame();
  assert.deepEqual([h.spirit.dance, h.idles.now], ["rain", undefined]);
  while (h.idles.now === undefined) h.frame();
  assert.equal(h.idles.now.doing, "smells");
});

test("ADR-0047 D2 her idles build the longer she stays: her reward, looking about, then what is near, then sitting, then lying down", () => {
  const seen = does({ flower: () => 1 }, REST_AFTER + 60);
  assert.deepEqual(seen.slice(0, 5).map(({ doing }) => doing), ["smells", "about", "smells", "sits", "lies"]);
  assert.ok(seen[3]!.at >= 15 && seen[3]!.at <= 40, `she sits once she has stayed a good while (${seen[3]!.at.toFixed(1)} s)`);
  assert.equal(seen[5]!.doing, "sits", "and sits up again, so there is always something to watch");
});

test("ADR-0047 D2 with more than one thing near she turns from one to another", () => {
  const all = does({ rabbit: () => 1, flower: () => -1, water: () => 1 }, REST_AFTER + 1).map(({ doing }) => doing);
  for (const doing of ["offers", "smells", "trails"] as const) assert.ok(all.includes(doing), `${doing} (${all})`);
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
    const { spirit, play, idles, frame, tap } = left(around);
    tap(22, 22);
    const stood = { x: spirit.x, y: spirit.y };
    for (let k = 0; k < 90 / FRAME && idles.now?.doing !== wanted; k += 1) {
      frame();
      if (spirit.dance !== undefined) assert.equal(idles.now, undefined, "never as she dances");
      assert.deepEqual({ x: spirit.x, y: spirit.y }, stood);
    }
    assert.equal(idles.now?.doing, wanted);
    play.tap({ x: 26, y: 22 });
    frame();
    assert.equal(idles.now, undefined, `${wanted}: over at once`);
    assert.ok(play.noticed !== undefined, `${wanted}: she has noticed`);
    for (let k = 0; k < NOTICES / FRAME + 2; k += 1) frame();
    assert.ok(spirit.travelling && spirit.x > stood.x, `${wanted}: she walks`);
  }
});

test("ADR-0047 D2 the ground goes on greening while she idles", () => {
  const { meadow, play, idles, frame } = left({});
  play.tap({ x: 22, y: 22 });
  const green = (): number => meadow.ground.filter((ground) => ground >= GREEN_GROUND).length;
  let [began, at] = [-1, -1];
  for (let k = 0; k < 60 / FRAME && idles.now?.doing !== "sits"; k += 1) {
    frame();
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
