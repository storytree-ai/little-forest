import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { readModel } from "./files.ts";

const glb = readFileSync(new URL("../art/flattened/proxies.glb", import.meta.url));

test("1.3 a model is read only whole: not cut short, nor something else in its place", () => {
  const bytes = (file: Buffer): ArrayBuffer => new Uint8Array(file).buffer;
  assert.equal(readModel(bytes(glb)).byteLength, glb.length);
  for (const wrong of [glb.subarray(0, glb.length >> 1), Buffer.alloc(0), Buffer.from("<!doctype html><p>Welcome to the hotspot")]) assert.throws(() => readModel(bytes(wrong)), /not a whole model/);
});
