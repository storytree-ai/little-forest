import { test } from "node:test";
import assert from "node:assert/strict";

import { createClock, TICK_HZ } from "@little-forest/meadow/clock";

import { DAY_SECONDS } from "@little-forest/meadow/day";
import { createMeadow } from "@little-forest/meadow/meadow";

import { startGameLoop, type FramePage } from "./game-loop.ts";

// A page whose animation frames the test runs by hand, and whose visibility it flips.
interface FakePage extends FramePage {
  visibilityState: DocumentVisibilityState;
  now: number;
  hide(): void;
  show(): void;
  runFrames(seconds: number, fps?: number): void;
}

function fakePage(): FakePage {
  const events = new EventTarget();
  const pending = new Map<number, (time: number) => void>();
  let next = 1;
  const page = {
    now: 0,
    visibilityState: "visible" as DocumentVisibilityState,
    addEventListener: events.addEventListener.bind(events),
    requestAnimationFrame(callback: (time: number) => void): number {
      pending.set(next, callback);
      return next++;
    },
    cancelAnimationFrame(handle: number): void {
      pending.delete(handle);
    },
    hide(): void {
      page.visibilityState = "hidden";
      events.dispatchEvent(new Event("visibilitychange"));
    },
    show(): void {
      page.visibilityState = "visible";
      events.dispatchEvent(new Event("visibilitychange"));
    },
    // Time passes; each frame runs whatever the page has asked to run (a hidden page asks for nothing).
    runFrames(seconds: number, fps = 60): void {
      for (let frame = 0; frame < Math.round(seconds * fps); frame += 1) {
        page.now += 1000 / fps;
        const due = [...pending.values()];
        pending.clear();
        for (const callback of due) callback(page.now);
      }
    },
  };
  return page;
}

test("the loop ticks the meadow at its fixed rate and draws every frame", () => {
  const page = fakePage();
  let ticks = 0;
  let draws = 0;
  startGameLoop(page, createClock(() => (ticks += 1)), () => (draws += 1));
  page.runFrames(2);
  assert.ok(Math.abs(ticks - 2 * TICK_HZ) <= 1, `2 s gave ${ticks} ticks`);
  assert.equal(draws, 120);
});

test("2.1 a hidden page stops ticking, and on return resumes without catching up", () => {
  const page = fakePage();
  let ticks = 0;
  let draws = 0;
  startGameLoop(page, createClock(() => (ticks += 1)), () => (draws += 1));
  page.runFrames(1);
  const before = ticks;

  page.hide();
  page.runFrames(600);
  assert.equal(ticks, before, "no tick runs while the page is hidden");

  const drawsBefore = draws;
  page.show();
  page.runFrames(1 / 60);
  assert.equal(ticks, before, "the first frame back makes nothing up and does not jump");
  assert.equal(draws, drawsBefore + 1, "but it does draw");
  page.runFrames(1);
  assert.ok(Math.abs(ticks - before - TICK_HZ) <= 1, `a second back gives a second of ticks (${ticks - before})`);
});

test("2.1 the time of day stops while the page is hidden, and goes on from there", () => {
  const page = fakePage();
  const meadow = createMeadow({ seed: 1, size: 16 });
  startGameLoop(page, createClock(() => meadow.tick()), () => {});
  page.runFrames(2);
  const before = meadow.time;
  assert.ok(before.seconds > 1.5);

  page.hide();
  page.runFrames(DAY_SECONDS + 60, 10);
  page.show();
  page.runFrames(1 / 60);
  assert.deepEqual(meadow.time, before, "hidden past the whole day, it is still the same moment of the morning");
  page.runFrames(1);
  assert.ok(Math.abs(meadow.time.seconds - before.seconds - 1) <= 0.11);
});

test("a page that starts hidden waits to be shown, and hiding twice is harmless", () => {
  const page = fakePage();
  page.visibilityState = "hidden";
  let ticks = 0;
  startGameLoop(page, createClock(() => (ticks += 1)), () => {});
  page.runFrames(5);
  assert.equal(ticks, 0);
  page.hide();
  page.show();
  page.show();
  page.runFrames(1);
  assert.ok(Math.abs(ticks - TICK_HZ) <= 1, `one loop runs, not two (${ticks} ticks in a second)`);
});

test("2.2 the sound is suspended with the simulation while the page is hidden, and resumes on return", () => {
  const page = fakePage();
  const told: boolean[] = [];
  startGameLoop(page, createClock(() => {}), () => {}, (hidden) => told.push(hidden));
  page.hide();
  assert.deepEqual(told, [true]);
  page.show();
  assert.deepEqual(told, [true, false]);
});

test("2.2 a page that starts hidden tells the sound so at once", () => {
  const page = fakePage();
  page.visibilityState = "hidden";
  const told: boolean[] = [];
  startGameLoop(page, createClock(() => {}), () => {}, (hidden) => told.push(hidden));
  assert.deepEqual(told, [true]);
});

test("4.2 a frame cap draws at most that often, and the meadow still ticks at its own rate", () => {
  for (const screen of [60, 90, 120]) {
    const page = fakePage();
    let ticks = 0;
    let draws = 0;
    startGameLoop(page, createClock(() => (ticks += 1)), () => (draws += 1), () => {}, { fps: 30 });
    page.runFrames(4, screen);
    assert.ok(Math.abs(draws - 4 * 30) <= 2, `${screen} Hz capped at 30 drew ${draws} frames in 4 s`);
    assert.ok(Math.abs(ticks - 4 * TICK_HZ) <= 1, `${screen} Hz capped at 30 gave ${ticks} ticks in 4 s`);
  }
});

test("4.2 the tick rate is independent of the frame rate", () => {
  for (const fps of [15, 24, 30, 60, 144]) {
    const page = fakePage();
    let ticks = 0;
    startGameLoop(page, createClock(() => (ticks += 1)), () => {});
    page.runFrames(10, fps);
    assert.ok(Math.abs(ticks - 10 * TICK_HZ) <= 1, `${fps} fps gave ${ticks} ticks in 10 s`);
  }
});

test("4.1 each frame is drawn with its own timestamp, for the ?perf reading", () => {
  const page = fakePage();
  const times: number[] = [];
  startGameLoop(page, createClock(() => {}), (_alpha, time) => times.push(time), () => {}, { fps: 30 });
  page.runFrames(0.2, 60);
  const intervals = times.slice(1).map((time, k) => time - times[k]!);
  for (const interval of intervals) assert.ok(Math.abs(interval - 1000 / 30) < 1e-6, `a capped frame comes ${interval} ms after the last`);
});
