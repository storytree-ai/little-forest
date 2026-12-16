import { test } from "node:test";
import assert from "node:assert/strict";

import { createClock, TICK_HZ } from "@little-forest/meadow/clock";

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
