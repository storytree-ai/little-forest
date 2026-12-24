import { test } from "node:test";
import assert from "node:assert/strict";

import { trayPicture } from "./tray-pictures.ts";
import { ACTIONS } from "./tray.ts";

test("each of her actions, and the weather's switch each way it can be, is its own picture, never words", () => {
  const pictures = [trayPicture("clear"), trayPicture("rain"), ...ACTIONS.map(trayPicture)];
  for (const picture of pictures) {
    assert.match(picture, /^<svg [^>]*viewBox="0 0 100 100"/);
    assert.doesNotMatch(picture, /<text|<title|aria-label/, "nothing to read");
    assert.ok(picture.length > 100);
  }
  assert.equal(new Set(pictures).size, pictures.length, "sun and rain told apart, and each action");
});
