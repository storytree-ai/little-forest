import { test } from "node:test";
import assert from "node:assert/strict";

import { trayPicture } from "./tray-pictures.ts";

test("each control, the weather and water, is a picture, never words", () => {
  const pictures = (["rain", "sun", "water"] as const).map(trayPicture);
  for (const picture of pictures) {
    assert.match(picture, /^<svg [^>]*viewBox="0 0 100 100"/);
    assert.doesNotMatch(picture, /<text|<title|aria-label/, "nothing to read");
    assert.ok(picture.length > 100);
  }
  assert.equal(new Set(pictures).size, 3, "three different pictures");
});
