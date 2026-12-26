import { test } from "node:test";
import assert from "node:assert/strict";

import { TAP_SLOP_PX } from "./taps.ts";
import { CONTROLS, createTray, trayFirst, type Control } from "./tray.ts";

const SCREENS: ReadonlyArray<readonly [number, number]> = [
  [1280, 800],
  [1920, 1200],
  [1024, 768],
  [800, 1280],
  [768, 1024],
];
// TAP_SLOP_PX is about 10 mm on her tablet.
const MM = TAP_SLOP_PX / 10;

test("3.2 ADR-0043 D3, ADR-0046 D4 her only control is the weather's one switch, at least 2 cm, flush into the top-left corner: no greening, no action panel", () => {
  assert.deepEqual(CONTROLS, ["weather"]);
  for (const [width, height] of SCREENS) {
    const tray = createTray();
    const [weather, ...rest] = tray.layout(width, height);
    assert.equal(rest.length, 0, "one, and no other");
    assert.equal(weather!.control, "weather");
    assert.ok(weather!.width >= 20 * MM && weather!.height >= 20 * MM, `at least 2 cm (${weather!.width} x ${weather!.height} px)`);
    assert.deepEqual([weather!.x, weather!.y], [0, 0], `flush into the corner of ${width}x${height}`);
  }
});

test("ADR-0046 D4 where the action panel was, down the right-hand edge, is the forest", () => {
  const tray = createTray();
  tray.layout(1280, 800);
  for (let y = 100; y < 800; y += 20) assert.equal(tray.hit(1279, y), undefined);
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
