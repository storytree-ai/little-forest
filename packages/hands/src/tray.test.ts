import { test } from "node:test";
import assert from "node:assert/strict";

import { BOTTOM_STRIP, TAP_SLOP_PX } from "./taps.ts";
import { ACTIONS, BUTTON_PX, CONTROLS, createTray, isAction, trayFirst, WEATHERS, type Control } from "./tray.ts";

const SCREENS: ReadonlyArray<readonly [number, number]> = [
  [1280, 800],
  [1920, 1200],
  [1024, 768],
  [800, 1280],
  [768, 1024],
];
// TAP_SLOP_PX is about 10 mm on her tablet.
const MM = TAP_SLOP_PX / 10;

test("the weather is two picture buttons, rain and sun, at least 2 cm, flush into the top-left corner", () => {
  assert.deepEqual(WEATHERS, ["rain", "sun"]);
  assert.deepEqual(CONTROLS, [...WEATHERS, ...ACTIONS]);
  for (const [width, height] of SCREENS) {
    const tray = createTray();
    const buttons = tray.layout(width, height).filter((b) => !isAction(b.control));
    assert.deepEqual(buttons.map((b) => b.control), WEATHERS);
    for (const button of buttons) {
      assert.ok(button.width >= 20 * MM && button.height >= 20 * MM, `${button.control} is at least 2 cm (${button.width} x ${button.height} px)`);
      assert.equal(button.y, 0, `${button.control} runs flush to the top edge of ${width}x${height}`);
      assert.ok(button.x + button.width < width / 2, "in the left half");
    }
    assert.equal(buttons[0]!.x, 0, "the first runs flush into the corner");
    for (let k = 1; k < buttons.length; k += 1) assert.equal(buttons[k]!.x, buttons[k - 1]!.x + buttons[k - 1]!.width, "no gaps between buttons");
  }
});

test("ADR-0038 D2, ADR-0039 her actions are a column of picture buttons, walk, green, dig, raise and flowers, at least 2 cm, flush against the right-hand edge, clear of the bottom", () => {
  assert.deepEqual(ACTIONS, ["walk", "green", "dig", "raise", "flowers"]);
  for (const [width, height] of SCREENS) {
    const tray = createTray();
    const buttons = tray.layout(width, height).filter((b) => isAction(b.control));
    assert.deepEqual(buttons.map((b) => b.control), ACTIONS);
    for (const button of buttons) {
      assert.ok(button.width >= 20 * MM && button.height >= 20 * MM, `${button.control} is at least 2 cm (${button.width} x ${button.height} px)`);
      assert.equal(button.x + button.width, width, `${button.control} runs flush to the right edge of ${width}x${height}`);
      assert.ok(button.y >= BUTTON_PX, "below the weather's row, never in the top corner");
      assert.ok(button.y + button.height <= height * (1 - BOTTOM_STRIP), "clear of the strip where her wrists rest");
    }
    for (let k = 1; k < buttons.length; k += 1) assert.equal(buttons[k]!.y, buttons[k - 1]!.y + buttons[k - 1]!.height, "one above the next, no gaps");
    const middle = (buttons[0]!.y + buttons.at(-1)!.y + buttons.at(-1)!.height) / 2;
    assert.ok(Math.abs(middle - height / 2) < BUTTON_PX, "about halfway down the edge, where her hand reaches");
  }
});

test("a tap on an action's button chooses it; a near miss into the right-hand gutter or just beside the column still hits", () => {
  const tray = createTray();
  const [walk, plant, dig, raise, flowers] = tray.layout(1280, 800).filter((b) => isAction(b.control));
  const middle = (b: typeof walk) => ({ x: b!.x + b!.width / 2, y: b!.y + b!.height / 2 });
  assert.equal(tray.hit(middle(walk).x, middle(walk).y), "walk");
  assert.equal(tray.hit(middle(plant).x, middle(plant).y), "green");
  assert.equal(tray.hit(middle(dig).x, middle(dig).y), "dig");
  assert.equal(tray.hit(middle(raise).x, middle(raise).y), "raise");
  assert.equal(tray.hit(middle(flowers).x, middle(flowers).y), "flowers");
  assert.equal(tray.hit(1279, middle(plant).y), "green", "the gutter at the right edge");
  assert.equal(tray.hit(plant!.x - 3 * MM, middle(plant).y), "green", "a few millimetres left of it");
  assert.equal(tray.hit(middle(walk).x, walk!.y - 3 * MM), "walk", "a few millimetres above the column");
  assert.equal(tray.hit(middle(flowers).x, flowers!.y + flowers!.height + 3 * MM), "flowers", "a few millimetres below it");
  assert.equal(tray.hit(plant!.x - 20 * MM, middle(plant).y), undefined, "well off the column is the forest");
  assert.equal(tray.hit(middle(flowers).x, flowers!.y + flowers!.height + 20 * MM), undefined);
});

test("a tap on a control chooses its weather; a near miss into the corner's gutters or just beside it still hits", () => {
  const tray = createTray();
  const [rain, sun] = tray.layout(1280, 800);
  const middle = (b: typeof rain) => ({ x: b!.x + b!.width / 2, y: b!.y + b!.height / 2 });
  assert.equal(tray.hit(middle(rain).x, middle(rain).y), "rain");
  assert.equal(tray.hit(middle(sun).x, middle(sun).y), "sun");
  assert.equal(tray.hit(0, 0), "rain", "the very corner");
  assert.equal(tray.hit(middle(sun).x, 0), "sun", "the gutter at the top edge");
  assert.equal(tray.hit(sun!.x + sun!.width + 3 * MM, middle(sun).y), "sun", "a few millimetres beside it");
  assert.equal(tray.hit(middle(rain).x, rain!.height + 3 * MM), "rain", "a few millimetres below it");
  assert.equal(tray.hit(middle(rain).x, rain!.height + 20 * MM), undefined, "well off the controls is the forest");
  assert.equal(tray.hit(640, 400), undefined);
});

test("a tap on a control is the control's and does nothing else; a tap anywhere else is the forest's", () => {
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
  assert.deepEqual(planted, [[400, 300], [500, 300], [600, 300]], "with rain or sun chosen, or long after, a tap is still the forest's");
  assert.deepEqual(chosen.map(([weather]) => weather), ["rain", "sun"]);
});
