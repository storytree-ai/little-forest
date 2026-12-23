import { test } from "node:test";
import assert from "node:assert/strict";

import { BOTTOM_STRIP, HOLDOVER_MS, REPEAT_MS, TAP_HOLD_MS, TAP_SLOP_PX, createTapReader, type Contact } from "./taps.ts";

const HEIGHT = 800;

// A reader on a 1280x800 screen that records the taps it fires.
function reader() {
  const taps: { x: number; y: number }[] = [];
  const read = createTapReader((x, y) => taps.push({ x, y }), HEIGHT);
  return { read, taps };
}

const at = (id: number, x: number, y: number, time: number, size?: number): Contact => ({ id, x, y, time, ...(size === undefined ? {} : { width: size, height: size }) });

test("1.1 a press and release that moves under about 10 mm fires one tap, on release, where it was pressed", () => {
  const { read, taps } = reader();
  read.down(at(1, 400, 300, 0));
  read.move(at(1, 400 + TAP_SLOP_PX * 0.6, 300 + 4, 80));
  assert.equal(taps.length, 0, "nothing fires on the press");
  read.up(at(1, 400 + TAP_SLOP_PX * 0.6, 300 + 4, 160));
  assert.deepEqual(taps, [{ x: 400, y: 300 }]);
});

test("1.1 a tap held up to 5 s still fires, on release, never while held", () => {
  const { read, taps } = reader();
  read.down(at(1, 500, 400, 1000));
  read.move(at(1, 502, 401, 1000 + TAP_HOLD_MS - 10));
  assert.equal(taps.length, 0, "no hidden long-press fires while she holds");
  read.up(at(1, 502, 401, 1000 + TAP_HOLD_MS));
  assert.equal(taps.length, 1, "a 5 s hold is still a tap");

  read.down(at(2, 200, 200, 20_000));
  read.up(at(2, 200, 200, 20_000 + TAP_HOLD_MS * 3));
  assert.equal(taps.length, 1, "a press resting far longer is not a tap");
});

test("1.1 a drag, a cancelled touch and a non-primary mouse button fire nothing", () => {
  const { read, taps } = reader();
  read.down(at(1, 400, 300, 0));
  read.move(at(1, 400 + TAP_SLOP_PX + 5, 300, 100));
  read.move(at(1, 402, 300, 200));
  read.up(at(1, 402, 300, 300));
  assert.equal(taps.length, 0, "once it has moved further than a tap, it is a drag, even if it comes back");

  read.down(at(2, 600, 300, 1000));
  read.cancel(2);
  read.up(at(2, 600, 300, 1100));
  assert.equal(taps.length, 0, "pointercancel is a cancelled tap");

  read.down({ ...at(3, 600, 300, 2000), button: 2 });
  read.up({ ...at(3, 600, 300, 2100), button: 2 });
  assert.equal(taps.length, 0);
});

test("1.2 only the first pointer acts: extra contacts while it is down, and palm-sized ones, are ignored", () => {
  const { read, taps } = reader();
  read.down(at(1, 400, 300, 0));
  read.down(at(2, 900, 500, 50));
  read.up(at(2, 900, 500, 120));
  assert.equal(taps.length, 0, "a second pointer while one is down does nothing");
  read.up(at(1, 400, 300, 200));
  assert.deepEqual(taps, [{ x: 400, y: 300 }], "the first still taps");

  read.down(at(3, 700, 300, 5000, 140));
  read.down(at(4, 300, 300, 5050, 30));
  read.up(at(4, 300, 300, 5100, 30));
  read.up(at(3, 700, 300, 5200, 140));
  assert.deepEqual(taps.at(-1), { x: 300, y: 300 }, "a resting palm neither taps nor blocks her finger");
  assert.equal(taps.length, 2);
});

test("1.3 a double tap or mashing on one spot counts once; another spot is a new tap", () => {
  const { read, taps } = reader();
  let time = 0;
  for (let k = 0; k < 6; k += 1) {
    read.down(at(k, 500 + (k % 2) * 6, 300, time));
    read.up(at(k, 500 + (k % 2) * 6, 300, time + 60));
    time += REPEAT_MS * 0.6;
  }
  assert.equal(taps.length, 1, "six quick taps on one spot count once");

  read.down(at(10, 900, 300, time));
  read.up(at(10, 900, 300, time + 60));
  assert.equal(taps.length, 2, "a quick tap somewhere else counts");

  time += REPEAT_MS * 3;
  read.down(at(11, 900, 300, time));
  read.up(at(11, 900, 300, time + 60));
  assert.equal(taps.length, 3, "the same spot again after a pause counts");
});

test("1.4 touches in the bottom strip do nothing, and do not block her finger", () => {
  const { read, taps } = reader();
  const strip = HEIGHT * (1 - BOTTOM_STRIP / 2);
  read.down(at(1, 640, strip, 0));
  read.up(at(1, 640, strip, 100));
  assert.equal(taps.length, 0, "a tap in the bottom strip is inert");

  read.down(at(2, 640, strip, 1000, 60));
  read.down(at(3, 640, 300, 1100));
  read.up(at(3, 640, 300, 1200));
  assert.equal(taps.length, 1, "a wrist resting on the strip does not stop a tap above it");
});

test("1.4 a touch that lands just after the scene changed under her finger is a holdover and does nothing", () => {
  const { read, taps } = reader();
  read.sceneChanged(1000);
  read.down(at(1, 640, 300, 1000 + HOLDOVER_MS * 0.5));
  read.up(at(1, 640, 300, 1000 + HOLDOVER_MS * 0.5 + 80));
  assert.equal(taps.length, 0);
  read.down(at(2, 300, 300, 1000 + HOLDOVER_MS + 50));
  read.up(at(2, 300, 300, 1000 + HOLDOVER_MS + 120));
  assert.equal(taps.length, 1, "after the holdover, taps count again");
});

test("ADR-0040 D5 a press she means is told as it lands, and one that can never be a tap is not", () => {
  const pressed: number[] = [];
  const read = createTapReader(() => {}, HEIGHT, () => pressed.push(pressed.length));
  read.down(at(1, 400, 300, 0));
  assert.equal(pressed.length, 1, "on the press, not the release");
  read.down(at(2, 500, 300, 20));
  read.up(at(1, 400, 300, 100));
  read.down(at(3, 400, HEIGHT - 5, 2000));
  assert.equal(pressed.length, 1, "neither a second finger nor her wrist");
});
