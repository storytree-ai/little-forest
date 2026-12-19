import { test } from "node:test";
import assert from "node:assert/strict";

import { BOTTOM_STRIP, TAP_SLOP_PX } from "./taps.ts";
import { CONTROLS, createTray, trayFirst, WEATHERS, type Control } from "./tray.ts";

const SCREENS: ReadonlyArray<readonly [number, number]> = [
  [1280, 800],
  [1920, 1200],
  [1024, 768],
  [800, 1280],
  [768, 1024],
];
// TAP_SLOP_PX is about 10 mm on her tablet.
const MM = TAP_SLOP_PX / 10;

test("the controls are three picture buttons, rain, sun and water beside them, at least 2 cm, flush into the top-left corner", () => {
  assert.deepEqual(WEATHERS, ["rain", "sun"]);
  assert.deepEqual(CONTROLS, ["rain", "sun", "water"]);
  for (const [width, height] of SCREENS) {
    const tray = createTray();
    const buttons = tray.layout(width, height);
    assert.deepEqual(buttons.map((b) => b.control), CONTROLS);
    for (const button of buttons) {
      assert.ok(button.width >= 20 * MM && button.height >= 20 * MM, `${button.control} is at least 2 cm (${button.width} x ${button.height} px)`);
      assert.equal(button.y, 0, `${button.control} runs flush to the top edge of ${width}x${height}`);
      assert.ok(button.x + button.width < width / 2, "in the left half");
      assert.ok(button.y + button.height <= height * (1 - BOTTOM_STRIP), "clear of the strip where her wrists rest");
    }
    assert.equal(buttons[0]!.x, 0, "the first runs flush into the corner");
    for (let k = 1; k < buttons.length; k += 1) assert.equal(buttons[k]!.x, buttons[k - 1]!.x + buttons[k - 1]!.width, "no gaps between buttons");
  }
});

test("a tap on a control chooses its weather; a near miss into the corner's gutters or just beside it still hits", () => {
  const tray = createTray();
  const [rain, sun] = tray.layout(1280, 800);
  const middle = (b: typeof rain) => ({ x: b!.x + b!.width / 2, y: b!.y + b!.height / 2 });
  assert.equal(tray.hit(middle(rain).x, middle(rain).y), "rain");
  assert.equal(tray.hit(middle(sun).x, middle(sun).y), "sun");
  assert.equal(tray.hit(0, 0), "rain", "the very corner");
  assert.equal(tray.hit(middle(sun).x, 0), "sun", "the gutter at the top edge");
  assert.equal(tray.hit(sun!.x + sun!.width + 3 * MM, middle(sun).y), "water", "a few millimetres beside it is the water control beside it");
  assert.equal(tray.hit(middle(rain).x, rain!.height + 3 * MM), "rain", "a few millimetres below it");
  assert.equal(tray.hit(middle(rain).x, rain!.height + 20 * MM), undefined, "well off the controls is the forest");
  assert.equal(tray.hit(640, 400), undefined);
});

test("a tap on a control brings that weather and plants nothing; a tap anywhere else always plants there", () => {
  const tray = createTray();
  const [rain, sun] = tray.layout(1280, 800);
  const chosen: [Control, number][] = [];
  const planted: [number, number][] = [];
  const tap = trayFirst(
    tray,
    (weather, time) => chosen.push([weather, time]),
    (x, y) => planted.push([x, y]),
  );
  tap(400, 300, 0);
  tap(rain!.x + 40, rain!.y + 40, 1000);
  assert.deepEqual(planted, [[400, 300]], "the control tap planted nothing");
  assert.deepEqual(chosen, [["rain", 1000]]);
  tap(500, 300, 2000);
  tap(sun!.x + 40, sun!.y + 40, 3000);
  tap(600, 300, 60_000);
  assert.deepEqual(planted, [[400, 300], [500, 300], [600, 300]], "with rain or sun chosen, or long after, a tap still plants");
  assert.deepEqual(chosen.map(([weather]) => weather), ["rain", "sun"]);
});

test("a tap on the water control is the control's, never the forest's; a near miss beside it still hits", () => {
  const tray = createTray();
  const [, , water] = tray.layout(1280, 800);
  assert.equal(tray.hit(water!.x + water!.width / 2, water!.y + water!.height / 2), "water");
  assert.equal(tray.hit(water!.x + water!.width + 3 * MM, 10), "water", "a few millimetres beside it");
  assert.equal(tray.hit(water!.x + water!.width + 20 * MM, 10), undefined, "well off it is the forest");
});
