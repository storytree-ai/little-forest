import { test } from "node:test";
import assert from "node:assert/strict";

import { weatherTurns } from "../weather-turns.ts";

// The middle of every chance, and its two ends.
const chances = [0, 0.5, 1].map((share) => (from: number, to: number) => from + share * (to - from));
const MINUTE = 60;

// What is kept on at this many seconds into the play.
const at = (turns: ReturnType<typeof weatherTurns>, seconds: number) => turns.findLast((turn) => turn.at <= seconds)?.keep;

test("the stander has sun for four minutes, one minute's rain, then sun", () => {
  for (const rand of chances) assert.deepEqual(weatherTurns("stander", 8, rand), [{ at: 0, keep: "clear" }, { at: 240, keep: "rain" }, { at: 300, keep: "clear" }]);
});

test("the soaker's rain begins at twenty seconds and never stops", () => {
  for (const rand of chances) assert.deepEqual(weatherTurns("soaker", 20, rand), [{ at: 0, keep: "clear" }, { at: 20, keep: "rain" }]);
});

test("the leaver's rain is on from minute 8 to minute 28 exactly, and showers fall either side of it", () => {
  for (const rand of chances) {
    const turns = weatherTurns("leaver", 38, rand);
    for (let s = 8 * MINUTE; s < 28 * MINUTE; s += 1) assert.equal(at(turns, s), "rain", `${s} s`);
    assert.equal(at(turns, 28 * MINUTE), "clear");
    assert.ok(turns.some((turn) => turn.keep === "rain" && turn.at < 7 * MINUTE), "a shower before");
    assert.ok(turns.some((turn) => turn.keep === "rain" && turn.at > 28 * MINUTE), "a shower after");
  }
});

test("the switcher has about a minute's rain in every four or five, to the end", () => {
  for (const rand of chances) {
    const turns = weatherTurns("switcher", 38, rand);
    const showers = turns.filter((turn) => turn.keep === "rain");
    assert.ok(showers.length >= 7, `${showers.length} showers`);
    for (const [k, turn] of turns.entries()) {
      const next = turns[k + 1];
      if (next === undefined) continue;
      assert.notEqual(next.keep, turn.keep, "each turn changes the weather");
      if (turn.keep === "rain") assert.ok(next.at - turn.at >= 50 && next.at - turn.at <= 75);
      else if (k > 0) assert.ok(next.at - turn.at >= 180 && next.at - turn.at <= 260);
    }
  }
});

test("the roamer's weather is its own: it taps the switch by chance", () => {
  assert.deepEqual(weatherTurns("roamer", 12, chances[1]!), []);
});
