import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { guardPage } from "./toddler-page.ts";

const page = readFileSync(new URL("../index.html", import.meta.url), "utf8");

test("1.1 the page sets touch-action none, user-select none, no scrollbars and a viewport that is not user-scalable", () => {
  const viewport = /<meta\s+name="viewport"\s+content="([^"]+)"/.exec(page)?.[1] ?? "";
  assert.match(viewport, /user-scalable=no/);
  assert.match(viewport, /maximum-scale=1\b/);
  const style = /<style>([\s\S]*?)<\/style>/.exec(page)?.[1] ?? "";
  assert.match(style, /touch-action:\s*none/);
  assert.match(style, /(?<!-)user-select:\s*none/);
  assert.match(style, /-webkit-user-select:\s*none/);
  assert.match(style, /overflow:\s*hidden/);
  assert.match(style, /overscroll-behavior:\s*none/);
});

test("1.2 the page holds no text and suppresses the context menu", () => {
  const body = /<body[^>]*>([\s\S]*?)<\/body>/.exec(page)?.[1];
  assert.ok(body !== undefined, "the page has a body");
  const text = body.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, "").trim();
  assert.equal(text, "", "nothing in the body is text");

  const target = new EventTarget();
  guardPage(target);
  for (const type of ["contextmenu", "selectstart", "dragstart", "gesturestart"]) {
    const event = new Event(type, { cancelable: true });
    target.dispatchEvent(event);
    assert.ok(event.defaultPrevented, `${type} is suppressed`);
  }
});
