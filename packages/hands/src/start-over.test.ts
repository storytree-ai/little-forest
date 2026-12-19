import { test } from "node:test";
import assert from "node:assert/strict";

import { BOTTOM_STRIP, TAP_SLOP_PX } from "./taps.ts";
import { BUTTON_PX, createTray } from "./tray.ts";
import { startOverButton, startOverFirst, startOverPicture } from "./start-over.ts";

test("4.2 starting over is a picture, a seed in a hand, never words", () => {
  const picture = startOverPicture();
  assert.match(picture, /^<svg [^>]*viewBox="0 0 100 100"/);
  assert.doesNotMatch(picture, /<text|<title|aria-label/, "nothing to read");
  assert.ok(picture.length > 200);
});

test("4.2 the picture sits big in the middle of the screen, clear of the controls and the strip her wrists rest on", () => {
  for (const [width, height] of [
    [1280, 800],
    [1340, 800],
    [800, 1280],
    [1024, 768],
  ] as const) {
    const button = startOverButton(width, height);
    assert.ok(button.size >= 2 * BUTTON_PX, `bigger than a tray button (${button.size})`);
    assert.ok(Math.abs(button.x + button.size / 2 - width / 2) < 1, "centred across");
    assert.ok(button.y + button.size <= height * (1 - BOTTOM_STRIP), "above the wrist strip");
    for (const control of createTray().layout(width, height)) {
      const apart = Math.max(button.x - (control.x + control.width), control.x - (button.x + button.size), button.y - (control.y + control.height), control.y - (button.y + button.size));
      assert.ok(apart > TAP_SLOP_PX, `clear of the ${control.control} control (${apart.toFixed(0)} px)`);
    }
  }
});

test("4.2 while the meadow rests, a tap on the picture starts over and any other tap does nothing; otherwise taps play as ever", () => {
  let resting = false;
  const starts: number[] = [];
  const played: [number, number][] = [];
  const tap = startOverFirst(
    () => resting,
    () => startOverButton(1280, 800),
    () => starts.push(1),
    (x, y) => played.push([x, y]),
  );
  const { x, y, size } = startOverButton(1280, 800);
  tap(x + size / 2, y + size / 2, 0);
  assert.deepEqual(played, [[x + size / 2, y + size / 2]], "an ordinary meadow plays");
  assert.equal(starts.length, 0);
  resting = true;
  tap(100, 100, 1);
  tap(1250, 400, 2);
  assert.equal(played.length, 1, "taps elsewhere do nothing while it rests");
  assert.equal(starts.length, 0);
  // A near miss, just off the picture's edge, still counts.
  tap(x + size + TAP_SLOP_PX / 3, y + size / 2, 3);
  assert.equal(starts.length, 1);
});
