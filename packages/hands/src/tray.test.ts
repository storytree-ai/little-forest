import { test } from "node:test";
import assert from "node:assert/strict";

import { BOTTOM_STRIP, TAP_SLOP_PX } from "./taps.ts";
import { ACTIONS, BUTTON_PX, CONTROLS, createTray, isAction, trayFirst, type Control } from "./tray.ts";

const SCREENS: ReadonlyArray<readonly [number, number]> = [
  [1280, 800],
  [1920, 1200],
  [1024, 768],
  [800, 1280],
  [768, 1024],
];
// TAP_SLOP_PX is about 10 mm on her tablet.
const MM = TAP_SLOP_PX / 10;

test("ADR-0043 D3 the weather is one switch, at least 2 cm, flush into the top-left corner", () => {
  assert.deepEqual(CONTROLS, ["weather", ...ACTIONS]);
  for (const [width, height] of SCREENS) {
    const tray = createTray();
    const [weather, ...rest] = tray.layout(width, height).filter((b) => !isAction(b.control));
    assert.equal(rest.length, 0, "one, and no other");
    assert.equal(weather!.control, "weather");
    assert.ok(weather!.width >= 20 * MM && weather!.height >= 20 * MM, `at least 2 cm (${weather!.width} x ${weather!.height} px)`);
    assert.deepEqual([weather!.x, weather!.y], [0, 0], `flush into the corner of ${width}x${height}`);
  }
});

test("ADR-0038 D2, ADR-0043 D1 her actions are a column of picture buttons, walk and green (no dig, raise or flowers), at least 2 cm, flush against the right-hand edge, clear of the bottom", () => {
  assert.deepEqual(ACTIONS, ["walk", "green"]);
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
  const [walk, green] = tray.layout(1280, 800).filter((b) => isAction(b.control));
  const middle = (b: typeof walk) => ({ x: b!.x + b!.width / 2, y: b!.y + b!.height / 2 });
  assert.equal(tray.hit(middle(walk).x, middle(walk).y), "walk");
  assert.equal(tray.hit(middle(green).x, middle(green).y), "green");
  assert.equal(tray.hit(1279, middle(green).y), "green", "the gutter at the right edge");
  assert.equal(tray.hit(green!.x - 3 * MM, middle(green).y), "green", "a few millimetres left of it");
  assert.equal(tray.hit(middle(walk).x, walk!.y - 3 * MM), "walk", "a few millimetres above the column");
  assert.equal(tray.hit(middle(green).x, green!.y + green!.height + 3 * MM), "green", "a few millimetres below it");
  assert.equal(tray.hit(green!.x - 20 * MM, middle(green).y), undefined, "well off the column is the forest");
  assert.equal(tray.hit(middle(green).x, green!.y + green!.height + 20 * MM), undefined, "where dig and raise were is the forest");
});

test("a tap on the weather's switch is the switch's; a near miss into the corner's gutters or just beside it still hits", () => {
  const tray = createTray();
  const weather = tray.layout(1280, 800)[0]!;
  const middle = { x: weather.x + weather.width / 2, y: weather.y + weather.height / 2 };
  assert.equal(tray.hit(middle.x, middle.y), "weather");
  assert.equal(tray.hit(0, 0), "weather", "the very corner");
  assert.equal(tray.hit(middle.x, 0), "weather", "the gutter at the top edge");
  assert.equal(tray.hit(weather.x + weather.width + 3 * MM, middle.y), "weather", "a few millimetres beside it");
  assert.equal(tray.hit(middle.x, weather.height + 3 * MM), "weather", "a few millimetres below it");
  assert.equal(tray.hit(weather.x + weather.width * 1.5, middle.y), undefined, "where the sun's button was is the forest");
  assert.equal(tray.hit(middle.x, weather.height + 20 * MM), undefined, "well off the control is the forest");
  assert.equal(tray.hit(640, 400), undefined);
});

test("a tap on a control is the control's and does nothing else; a tap anywhere else is the forest's", () => {
  const tray = createTray();
  const weather = tray.layout(1280, 800)[0]!;
  const chosen: [Control, number][] = [];
  const planted: [number, number][] = [];
  const tap = trayFirst(
    tray,
    (control, time) => chosen.push([control, time]),
    (x, y) => planted.push([x, y]),
  );
  tap(400, 300, 0);
  tap(weather.x + 40, weather.y + 40, 1000);
  assert.deepEqual(planted, [[400, 300]], "the control tap planted nothing");
  assert.deepEqual(chosen, [["weather", 1000]]);
  tap(500, 300, 2000);
  tap(600, 300, 60_000);
  assert.deepEqual(planted, [[400, 300], [500, 300], [600, 300]], "after the switch, or long after, a tap is still the forest's");
});
