import { test } from "node:test";
import assert from "node:assert/strict";

import { sceneryRound } from "@little-forest/look-and-sound/scenery";
import { FOREST_SIZE } from "@little-forest/meadow/meadow";

import { createForest } from "./forest.ts";
import { checkJudgement, firstSection, judgeBrief, LOOK_WITHIN, pickPlaces, planPlays, playerBrief, QUESTIONS, readTurn, sayHeard } from "./forest-play.ts";

test("the number of forests is a choice, and the first is mostly watched", () => {
  const three = planPlays(3);
  assert.deepEqual(three.map(({ way }) => way), ["watcher", "player", "wanderer"]);
  assert.equal(new Set(three.map(({ seed }) => seed)).size, 3, "each its own forest");
  assert.deepEqual(new Set(three.map(({ size }) => size)), new Set(["desktop", "tablet"]), "at both sizes");
  assert.deepEqual(planPlays(1).map(({ way }) => way), ["watcher"]);
  assert.equal(new Set(planPlays(5).map(({ name }) => name)).size, 5);
  assert.throws(() => planPlays(0));
});

test("one forest can be played at both sizes", () => {
  const both = planPlays(1, true);
  assert.deepEqual(both.map(({ size }) => size), ["desktop", "tablet"]);
  assert.equal(both[0]!.seed, both[1]!.seed);
  assert.notEqual(both[0]!.name, both[1]!.name);
});

test("a turn is to watch, tap or use the switch, for a while, and says what was seen", () => {
  assert.deepEqual(readTurn(["watch", "90", "the", "grass is thin"]), { does: "watch", seconds: 90, why: "the grass is thin" });
  assert.deepEqual(readTurn(["tap", "640", "300", "20", "a pond"]), { does: "tap", x: 640, y: 300, seconds: 20, why: "a pond" });
  assert.deepEqual(readTurn(["switch", "30", "it is dry"]), { does: "switch", seconds: 30, why: "it is dry" });
});

test("a turn the game could not take is refused, saying why", () => {
  for (const [wrong, said] of [
    [["dig", "20", "x"], /watch, tap or switch/],
    [["watch", "20"], /what you see/],
    [["watch", "0", "x"], /seconds/],
    [["watch", "900", "x"], /seconds/],
    [["tap", "1300", "20", "20", "x"], /1280/],
    [["tap", "20", "801", "20", "x"], /800/],
    [["tap", "20", "here"], /number/],
  ] as const) assert.throws(() => readTurn(wrong), said, wrong.join(" "));
});

test("the places pictured are by water, under trees and in the open, near where she starts", () => {
  for (const seed of [1, 2, 3, 7, 14]) {
    const { meadow } = createForest(seed, { size: FOREST_SIZE, desert: true });
    const middle = meadow.size / 2;
    const pines = sceneryRound(meadow.size, seed, meadow.river)({ minX: middle - 30, minY: middle - 30, maxX: middle + 30, maxY: middle + 30 }).filter(({ kind }) => kind === "pine");
    const places = pickPlaces(seed);
    assert.deepEqual(places.map(({ called }) => called), ["water", "trees", "open"]);
    const near = (x: number, y: number, within: number): number => pines.filter((pine) => Math.hypot(pine.x - x, pine.y - y) < within).length;
    const [water, trees, open] = places as [typeof places[0], typeof places[0], typeof places[0]];
    assert.ok(!meadow.river!.within(water.x, water.y) && meadow.river!.within(water.x, water.y, 2), `${seed}: on the river's bank`);
    assert.ok(near(trees.x, trees.y, 2.5) >= 3, `${seed}: among pines`);
    assert.equal(near(open.x, open.y, 3), 0, `${seed}: clear of them`);
    for (const { x, y, look } of places) {
      assert.ok(Math.max(Math.abs(look.x - middle), Math.abs(look.y - middle)) <= LOOK_WITHIN, `${seed}: the camera stays by her start`);
      // Across the screen and down it, which lies along the map's diagonals: half of it is 11 cells across.
      const [across, down] = [(x - look.x - (y - look.y)) * Math.SQRT1_2, (x - look.x + (y - look.y)) * Math.SQRT1_2];
      assert.ok(Math.abs(across) <= 9 && Math.abs(down) <= 9, `${seed}: and each is well in its picture`);
    }
  }
});

test("the judge gets what a real forest does, and none of what is already thought wrong with the game", () => {
  const findings = "What this is.\n\n## What a real forest does\n\n1. **Flowers** grow in clumps.\n\n## The gaps, worst first\n\n1. Every flower is a lone stem.";
  const list = firstSection(findings);
  assert.match(list, /grow in clumps/);
  assert.doesNotMatch(list, /lone stem|What this is/);
  assert.throws(() => firstSection("nothing here"));
  const brief = judgeBrief(list, planPlays(3), 33, false);
  assert.ok(brief.includes(list));
  for (const { key } of QUESTIONS) assert.ok(brief.includes(key), key);
  assert.match(brief, /stylised/);
  assert.match(brief, /pace/);
  assert.match(brief, /animals.*NOT BUILT YET/);
  assert.doesNotMatch(judgeBrief(list, planPlays(1), 33, true), /NOT BUILT YET/);
});

test("a player is told how to play and never what the judge is asked", () => {
  const brief = playerBrief(planPlays(1)[0]!, "/a/player", 33);
  assert.match(brief, /mostly watch/i);
  assert.match(brief, /play-turn\.ts \/a\/player/);
  assert.doesNotMatch(brief, /clump|real forest/);
});

const row = (key: string, verdict: string, pictures: string): string => `| ${key} | ${verdict} | so it is | ${pictures} |`;
const whole = (change: Record<string, string> = {}): string => QUESTIONS.map(({ key }) => change[key] ?? row(key, key === "animals" ? "NOT BUILT YET" : "MEETS", "a.jpg")).join("\n");

test("a judgement answers every question, and each answer names a picture that is there", () => {
  const there = new Set(["a.jpg", "b.webm"]);
  assert.deepEqual(checkJudgement(whole(), there, false), []);
  assert.deepEqual(checkJudgement(whole({ sound: row("sound", "**FALLS SHORT**", "[b](b.webm), `a.jpg`") }), there, false), []);
  assert.match(checkJudgement(whole({ grass: "" }), there, false).join(), /grass.*no answer/);
  assert.match(checkJudgement(whole({ grass: row("grass", "MEETS", "") }), there, false).join(), /grass.*names no picture/);
  assert.match(checkJudgement(whole({ grass: row("grass", "MEETS", "c.jpg") }), there, false).join(), /c\.jpg/);
  assert.match(checkJudgement(whole({ grass: row("grass", "FINE", "a.jpg") }), there, false).join(), /grass.*verdict/);
  assert.match(checkJudgement(whole({ grass: row("grass", "NOT BUILT YET", "a.jpg") }), there, false).join(), /grass.*verdict/);
  assert.deepEqual(checkJudgement(whole({ flood: row("flood", "NOT SEEN", "") }), there, false), [], "what no picture shows names none");
});

test("animals' gradual steps are judged only once they are built", () => {
  const there = new Set(["a.jpg"]);
  assert.match(checkJudgement(whole({ animals: row("animals", "FALLS SHORT", "a.jpg") }), there, false).join(), /animals.*NOT BUILT YET/);
  assert.match(checkJudgement(whole(), there, true).join(), /animals.*verdict/);
  assert.deepEqual(checkJudgement(whole({ animals: row("animals", "MEETS", "a.jpg") }), there, true), []);
});

test("what is heard is told as stretches of sound and quiet", () => {
  const second = (mix: number, bees = 0): Record<string, number>[] => Array.from({ length: 10 }, () => ({ mix, bees, rain: 0 }));
  const said = sayHeard([...second(0), ...second(0), ...second(0.003, 0.003), ...second(0)], { rustle: 1, croak: 0 });
  assert.match(said, /silent for 75% of 4 seconds/);
  assert.match(said, /longest quiet 2 seconds/);
  assert.match(said, /0:02 to 0:03 +bees +-50 dB/);
  assert.match(said, /rustle 1/);
});
