import { test } from "node:test";
import assert from "node:assert/strict";

import { BEATS, createSpirit, DANCE_SECONDS, RAIN_DANCE_SECONDS } from "./spirit.ts";

function fly(spirit: ReturnType<typeof createSpirit>, seconds: number, fps = 60): void {
  for (let frame = 0; frame < Math.round(seconds * fps); frame += 1) spirit.step(1 / fps);
}

test("2.1 the spirit runs along the ground, easing in and out, to the tap and acts there once, on arrival", () => {
  const spirit = createSpirit(10, 10);
  let acted = 0;
  spirit.goTo(16, 13, () => (acted += 1));
  assert.ok(spirit.travelling);
  spirit.step(1 / 60);
  const first = Math.hypot(spirit.x - 10, spirit.y - 10);
  assert.ok(first > 0 && first < 0.05, `it eases out of rest (${first.toFixed(3)} cells in the first frame)`);
  assert.equal(acted, 0, "it does not act before it gets there");
  assert.equal("lift" in spirit, false, "a running shadow-girl, not a floating ghost: it has no height over the ground");
  fly(spirit, 3);
  assert.equal(spirit.travelling, false);
  assert.ok(Math.abs(spirit.x - 16) < 1e-9 && Math.abs(spirit.y - 13) < 1e-9, "it reaches the tap point");
  assert.equal(acted, 1, "and acts there once");
  fly(spirit, 1);
  assert.equal(acted, 1);
});

test("2.2 a tap while the spirit travels retargets it from where it is, rather than queuing", () => {
  const spirit = createSpirit(10, 10);
  const acts: string[] = [];
  spirit.goTo(20, 10, () => acts.push("first"));
  fly(spirit, 0.3);
  const midway = { x: spirit.x, y: spirit.y };
  assert.ok(midway.x > 10 && midway.x < 20);
  spirit.goTo(10, 18, () => acts.push("second"));
  spirit.step(1 / 60);
  assert.ok(Math.hypot(spirit.x - midway.x, spirit.y - midway.y) < 0.1, "it turns from where it is, without a jump");
  fly(spirit, 4);
  assert.deepEqual(acts, ["second"], "only the latest tap acts; the one it was heading to is dropped");
  assert.ok(Math.abs(spirit.x - 10) < 1e-9 && Math.abs(spirit.y - 18) < 1e-9);
});

// Every power is a dance (ADR-0040 D2; Mick, voice.note_8e55628e823e: "we'll make everything like a dance").
test("ADR-0040 D2 sent to use a power, the spirit dances its dance where it lands, a beat at a time, then has done", () => {
  assert.equal(DANCE_SECONDS, 4.8, "the growing dance was 2 s: slow enough to watch each skipping step");
  const spirit = createSpirit(10, 10);
  const beats: number[] = [];
  let done = 0;
  spirit.goTo(13, 12, () => (done += 1), { dance: "green", beat: (k) => beats.push(k) });
  assert.equal(spirit.dance, undefined, "it runs there first");
  assert.equal(spirit.dancing, -1);
  while (spirit.travelling) spirit.step(1 / 60);
  assert.ok(Math.abs(spirit.x - 13) < 1e-9 && Math.abs(spirit.y - 12) < 1e-9);
  assert.equal(spirit.dance, "green");
  assert.deepEqual(beats, [], "no beat before it has begun to dance");
  const progress: number[] = [];
  while (spirit.dancing >= 0) {
    assert.equal(done, 0);
    progress.push(spirit.dancing);
    spirit.step(1 / 60);
    if (beats.length === 2) assert.ok(spirit.dancing >= 1.5 / BEATS - 1e-9 && spirit.dancing <= 2.6 / BEATS, "each beat on its time");
  }
  assert.ok(progress.every((p, k) => p >= 0 && p <= 1 && (k === 0 || p > progress[k - 1]!)), "its dance plays through, start to end");
  assert.deepEqual(beats, Array.from({ length: BEATS }, (_, k) => k), "every beat once, in turn");
  assert.equal(done, 1, "and then it has done, once");
  assert.equal(spirit.dance, undefined);

  spirit.goTo(15, 12, () => (done += 1));
  fly(spirit, 1.5);
  assert.equal(spirit.dancing, -1, "sent with no dance, it only runs there");
  assert.equal(done, 2);
});

test("ADR-0051 D3 the rain dance is slower too, and each dance keeps its own length", () => {
  assert.equal(RAIN_DANCE_SECONDS, 3.2, "was 2 s");
  const spirit = createSpirit(10, 10);
  spirit.goTo(10, 10, () => {}, { dance: "rain" });
  fly(spirit, RAIN_DANCE_SECONDS - 0.1);
  assert.equal(spirit.dance, "rain");
  fly(spirit, 0.2);
  assert.equal(spirit.dance, undefined);
});

test("ADR-0040 D2 a long frame skips no beat of the dance", () => {
  const spirit = createSpirit(10, 10);
  const beats: number[] = [];
  spirit.goTo(10, 10, () => beats.push(-1), { dance: "rain", beat: (k) => beats.push(k) });
  spirit.step(5);
  spirit.step(5);
  assert.deepEqual(beats, [...Array.from({ length: BEATS }, (_, k) => k), -1]);
});

test("2.2 a tap during a dance drops the rest of it: the spirit runs to the new spot, and only that tap acts from then on", () => {
  const spirit = createSpirit(10, 10);
  const acts: string[] = [];
  spirit.goTo(11, 10, () => acts.push("first"), { dance: "green", beat: (k) => acts.push(`first ${k}`) });
  while (spirit.dancing < 0.2) spirit.step(1 / 60);
  assert.deepEqual(acts, ["first 0"]);
  spirit.goTo(14, 10, () => acts.push("second"), { dance: "green" });
  assert.equal(spirit.dancing, -1, "it leaves off dancing");
  assert.ok(spirit.travelling);
  fly(spirit, 7);
  assert.deepEqual(acts, ["first 0", "second"]);
});

test("ADR-0040 D5 the longest walk she can tap is no dash: its pace stays near its average, for the land that goes by", () => {
  const spirit = createSpirit(10, 10);
  spirit.goTo(26, 10, () => {});
  let [last, fastest, frames] = [spirit.x, 0, 0];
  while (spirit.travelling) {
    spirit.step(1 / 60);
    fastest = Math.max(fastest, (spirit.x - last) * 60);
    last = spirit.x;
    frames += 1;
  }
  const average = 16 / (frames / 60);
  assert.ok(fastest < 1.6 * average && fastest < 11, `${fastest.toFixed(1)} cells a second at most, ${average.toFixed(1)} on average`);
  assert.ok(frames / 60 > 3 && frames / 60 < 3.5, `slower than the old 2.6 s, but not a long wait (${(frames / 60).toFixed(2)} s)`);
});

test("ADR-0040 D5 a forest started over has the spirit back where she starts, with nothing left to do", () => {
  const spirit = createSpirit(10, 10);
  let acted = 0;
  spirit.goTo(20, 10, () => (acted += 1), { dance: "green" });
  fly(spirit, 0.5);
  spirit.stand(10, 10);
  assert.deepEqual([spirit.x, spirit.y, spirit.travelling, spirit.dancing], [10, 10, false, -1]);
  fly(spirit, 5);
  assert.equal(acted, 0);
});
