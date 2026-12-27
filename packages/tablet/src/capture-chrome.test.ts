import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const tablet = fileURLToPath(new URL("..", import.meta.url));

// Chrome launched with flags of a script's own draws in software, or through OpenGL, which leaves things out.
test("every capture script opens Chrome through the one launcher that draws on the graphics card", () => {
  const scripts = readdirSync(tablet).filter((name) => /^(seen-|capture).*\.ts$/.test(name));
  assert.ok(scripts.length > 50, "the capture scripts are found");
  const said = (name: string) => readFileSync(new URL(name, `file://${tablet}`), "utf8");
  assert.deepEqual(scripts.filter((name) => said(name).includes("chromium")), [], "none launches Chrome itself");
  assert.deepEqual(scripts.filter((name) => !/\bopenChrome\(chrome\b/.test(said(name))), [], "each opens it with openChrome");
});
