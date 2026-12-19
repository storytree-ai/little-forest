import { test } from "node:test";
import assert from "node:assert/strict";

import { trayPicture } from "./tray-pictures.ts";
import { CONTROLS } from "./tray.ts";

test("each control, the weather and her actions, is a picture, never words", () => {
  const pictures = CONTROLS.map(trayPicture);
  for (const picture of pictures) {
    assert.match(picture, /^<svg [^>]*viewBox="0 0 100 100"/);
    assert.doesNotMatch(picture, /<text|<title|aria-label/, "nothing to read");
    assert.ok(picture.length > 100);
  }
  assert.equal(new Set(pictures).size, CONTROLS.length, "each its own picture");
});
