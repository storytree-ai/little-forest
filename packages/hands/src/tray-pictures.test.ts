import { test } from "node:test";
import assert from "node:assert/strict";

import { trayPicture } from "./tray-pictures.ts";

test("the weather's switch, each way it can be, is its own picture, never words", () => {
  const pictures = [trayPicture("clear"), trayPicture("rain"), trayPicture("auto")];
  for (const picture of pictures) {
    assert.match(picture, /^<svg [^>]*viewBox="0 0 100 100"/);
    assert.doesNotMatch(picture, /<text|<title|aria-label/, "nothing to read");
    assert.ok(picture.length > 100);
  }
  assert.equal(new Set(pictures).size, pictures.length, "held sun, held rain and natural weather told apart");
});
