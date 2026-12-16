import { test } from "node:test";
import assert from "node:assert/strict";

import { BOTTOM_STRIP, TAP_SLOP_PX } from "./taps.ts";
import { createTray, TOOL_IDLE_MS, TOOLS, trayFirst, type Tool } from "./tray.ts";

const SCREENS: ReadonlyArray<readonly [number, number]> = [
  [1280, 800],
  [1920, 1200],
  [1024, 768],
  [800, 1280],
  [768, 1024],
];
// TAP_SLOP_PX is about 10 mm on her tablet.
const MM = TAP_SLOP_PX / 10;

test("3.2 the tray is three picture buttons, seed, rain and sun, at least 2 cm, flush against a side edge and clear of the bottom", () => {
  assert.deepEqual(TOOLS, ["seed", "rain", "sun"]);
  for (const [width, height] of SCREENS) {
    const tray = createTray();
    const buttons = tray.layout(width, height);
    assert.deepEqual(buttons.map((b) => b.tool), TOOLS);
    for (const button of buttons) {
      assert.ok(button.width >= 20 * MM && button.height >= 20 * MM, `${button.tool} is at least 2 cm (${button.width} x ${button.height} px)`);
      assert.equal(button.x + button.width, width, `${button.tool} runs flush to the right edge of ${width}x${height}`);
      assert.ok(button.y + button.height <= height * (1 - BOTTOM_STRIP), "clear of the strip where her wrists rest");
      assert.ok(button.y >= 0);
    }
    for (let k = 1; k < buttons.length; k += 1) assert.equal(buttons[k]!.y, buttons[k - 1]!.y + buttons[k - 1]!.height, "no gaps between buttons");
  }
});

test("3.2 a tap on a button chooses its tool, a near miss into the gutter or just beside it still hits", () => {
  const tray = createTray();
  const [seed, rain, sun] = tray.layout(1280, 800);
  const middle = (b: typeof rain) => ({ x: b!.x + b!.width / 2, y: b!.y + b!.height / 2 });
  assert.equal(tray.hit(middle(rain).x, middle(rain).y), "rain");
  assert.equal(tray.hit(1279, middle(sun).y), "sun", "the gutter at the very edge");
  assert.equal(tray.hit(seed!.x - 3 * MM, middle(seed).y), "seed", "a few millimetres inside the tray's edge");
  assert.equal(tray.hit(seed!.x - 20 * MM, middle(seed).y), undefined, "well off the tray is the meadow");
  assert.equal(tray.hit(100, 400), undefined);
});

test("3.2 seed is the default, a chosen tool stays while she uses it, and goes back to seed after about 10 s idle", () => {
  assert.ok(TOOL_IDLE_MS >= 8000 && TOOL_IDLE_MS <= 12000);
  const tray = createTray();
  assert.equal(tray.tool(0), "seed");
  tray.choose("rain", 1000);
  assert.equal(tray.tool(1000), "rain");
  assert.equal(tray.tool(1000 + TOOL_IDLE_MS - 1), "rain");
  tray.used(1000 + TOOL_IDLE_MS - 1);
  assert.equal(tray.tool(1000 + TOOL_IDLE_MS + 5000), "rain", "using it keeps it chosen");
  assert.equal(tray.tool(1000 + 2 * TOOL_IDLE_MS), "seed", "left idle, it is seed again");
  tray.choose("sun", 50_000);
  tray.choose("seed", 51_000);
  assert.equal(tray.tool(51_000), "seed");
});

test("3.2 a tap on the tray chooses and never acts on the meadow; elsewhere the chosen tool acts where she tapped", () => {
  const tray = createTray();
  const [, rain] = tray.layout(1280, 800);
  const acted: [number, number, Tool][] = [];
  const tap = trayFirst(tray, (x, y, tool) => acted.push([x, y, tool]));
  tap(400, 300, 0);
  tap(rain!.x + 40, rain!.y + 40, 1000);
  assert.equal(acted.length, 1, "the tray tap did nothing on the meadow");
  tap(500, 300, 2000);
  tap(600, 300, 2000 + TOOL_IDLE_MS - 10);
  tap(700, 300, 2000 + 3 * TOOL_IDLE_MS);
  assert.deepEqual(acted.map(([, , tool]) => tool), ["seed", "rain", "rain", "seed"]);
  assert.deepEqual(acted[1]!.slice(0, 2), [500, 300]);
});
