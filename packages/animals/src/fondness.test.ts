import { test } from "node:test";
import assert from "node:assert/strict";

import { TICK_HZ, TICK_SECONDS } from "@little-forest/meadow/clock";

import { createFondness, type Her, IDLES_AFTER } from "./fondness.ts";

// How a kind of animal grows fond of her (ADR-0052 D1, D2; contract 3.9), whatever the kind.

const near = (): boolean => true;

test("3.9 fondness rises second for second while she idles with one near, not with none near, and no further than its most", () => {
  const fondness = createFondness(60);
  const her = { x: 5, y: 5 };
  for (let tick = 0; tick < 30 * TICK_HZ; tick += 1) fondness.tick(her, near);
  assert.ok(Math.abs(fondness.seconds - (30 - IDLES_AFTER)) < 0.3, `${fondness.seconds}`);
  const was = fondness.seconds;
  for (let tick = 0; tick < 30 * TICK_HZ; tick += 1) fondness.tick(her, () => false);
  assert.equal(fondness.seconds, was);
  for (let tick = 0; tick < 90 * TICK_HZ; tick += 1) fondness.tick(her, near);
  assert.equal(fondness.seconds, 60);
  fondness.startOver();
  assert.equal(fondness.seconds, 0);
});

test("3.9 it does not rise while a tap has her walking, nor in the short stops between taps, nor while she is away in an event, and never falls", () => {
  const fondness = createFondness(1000, 100);
  let x = 5;
  // A tap every few seconds: she walks two seconds and stands for a little less than idling takes.
  for (let tap = 0; tap < 20; tap += 1) {
    for (let tick = 0; tick < (2 + IDLES_AFTER - 0.5) * TICK_HZ; tick += 1) {
      if (tick < 2 * TICK_HZ) x += 3 * TICK_SECONDS;
      fondness.tick({ x, y: 5 }, near);
    }
  }
  assert.equal(fondness.seconds, 100);
  for (let tick = 0; tick < 30 * TICK_HZ; tick += 1) fondness.tick(undefined, near);
  assert.equal(fondness.seconds, 100);
});

test("3.9 her own strolls and chases are idling, and so is her standing as one ends; a tap in the middle of one is not", () => {
  const fondness = createFondness(1000);
  const her: { x: number; y: number; works: boolean } = { x: 5, y: 5, works: false };
  const go = (seconds: number, speed: number, works: boolean): void => {
    for (let tick = 0; tick < seconds * TICK_HZ; tick += 1) {
      her.x += speed * TICK_SECONDS;
      her.works = works;
      fondness.tick({ ...her } satisfies Her, near);
    }
  };
  go(IDLES_AFTER + 1, 0, false);
  const was = fondness.seconds;
  go(5, 1.3, true);
  // It ends within a tick: she has moved, and is about her work no more.
  go(TICK_SECONDS, 1.3, false);
  go(5, 0, false);
  assert.ok(fondness.seconds > was + 9.9, `${fondness.seconds - was}`);
  go(3, 1.3, true);
  const tapped = fondness.seconds;
  go(4, 3, false);
  assert.ok(fondness.seconds <= tapped + 2 * TICK_SECONDS, "walking to the tap");
});
