// The heron spears what is in the water before its feet by swinging its whole neck down at the chest (the game's herons.ts), so in
// both tools' versions the bill must reach the ground within that swing, clear of its feet, and its bill must do it, not its
// head. Its wings beat about 40 degrees either way, so each must run into the body where it turns
// (increment_57501cd71d2c, ADR-0040 D7).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { TOOLS, type AssetRecord } from "../../check/checks.ts";
import { parseGlb, stateMeshes } from "../../check/glb.ts";

const here = fileURLToPath(new URL(".", import.meta.url));
const record = JSON.parse(readFileSync(path.join(here, "asset.json"), "utf8")) as AssetRecord;

for (const tool of TOOLS) {
  const meshes = stateMeshes(parseGlb(readFileSync(path.join(here, record.versions[tool].glb.file))));
  const corners = (name: string): number[][] =>
    meshes.find((mesh) => mesh.name === name)!.positions.flatMap((at) => Array.from({ length: at.count }, (_, i) => [0, 1, 2].map((c) => at.get(i, c))));

  test(`the ${tool} heron's bill reaches the ground before its feet as its neck swings down`, () => {
    const [x, y] = record.joints!["stand-neck"]!.at as [number, number];
    const neck = corners("stand-neck");
    const tip = neck.reduce((far, at) => (at[0]! > far[0]! ? at : far));
    const swung = (at: number[], degrees: number) => {
      const turn = (degrees * Math.PI) / 180;
      return [x + (at[0]! - x) * Math.cos(turn) + (at[1]! - y) * Math.sin(turn), y - (at[0]! - x) * Math.sin(turn) + (at[1]! - y) * Math.cos(turn)];
    };
    let angle = 0;
    while (angle <= 100 && swung(tip, angle)[1]! > 0) angle += 1;
    assert.ok(angle <= 100, `the bill's tip is still ${swung(tip, 100)[1]!.toFixed(3)} cells up at 100 degrees`);
    const toes = Math.max(...["stand-legl", "stand-legr"].flatMap((leg) => corners(leg).map((at) => at[0]!)));
    assert.ok(swung(tip, angle)[0]! > toes + 0.2, "it reaches the ground too near its feet");
    const lowest = neck.reduce((low, at) => (swung(at, angle)[1]! < swung(low, angle)[1]! ? at : low));
    assert.ok(Math.hypot(lowest[0]! - tip[0]!, lowest[1]! - tip[1]!) < 0.08, "something other than the bill's tip reaches the ground first");
  });

  test(`the ${tool} heron's wings run into its body at their shoulders`, () => {
    const side = Math.max(...corners("fly").map((at) => at[2]!));
    for (const wing of ["fly-wingl", "fly-wingr"]) assert.ok(Math.min(...corners(wing).map((at) => Math.abs(at[2]!))) < side - 0.05, wing);
  });
}
