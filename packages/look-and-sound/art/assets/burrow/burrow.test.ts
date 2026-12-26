// The burrow is a hole in the earth of this forest, wide enough for a rabbit, its dark where a rabbit going in is hidden
// (increment_32dbeaaeebd1, ADR-0045; src/burrow-trip.ts holds the mouth).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { BANK_REACH, BURROW_SUNK, MOUTH_DOWN, MOUTH_LEAN, MOUTH_LONG, MOUTH_X } from "../../../src/burrow-trip.ts";
import { TOOLS, loadFactory } from "../../check/checks.ts";
import { parseGlb, stateMeshes } from "../../check/glb.ts";

const here = fileURLToPath(new URL(".", import.meta.url));
const { palette } = loadFactory(path.join(here, "..", ".."));

type Corner = { x: number; y: number; z: number };

// The corners of each palette colour the GLB uses, y from the ground as the game sinks it.
function cornersByColour(file: string): Map<string, Corner[]> {
  const byName = new Map<string, Corner[]>();
  const channel = (hex: string, i: number): number => {
    const value = parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  for (const mesh of stateMeshes(parseGlb(readFileSync(path.join(here, file))))) {
    mesh.colours.forEach((colour, part) => {
      const at = mesh.positions[part]!;
      for (let k = 0; k < colour!.count; k += 1) {
        const name = Object.entries(palette.colours).find(([, hex]) => [0, 1, 2].every((i) => Math.abs(channel(hex, i) - colour!.get(k, i)) < 0.004))?.[0] ?? "none";
        byName.set(name, [...(byName.get(name) ?? []), { x: at.get(k, 0), y: at.get(k, 1) - BURROW_SUNK, z: at.get(k, 2) }]);
      }
    });
  }
  return byName;
}

const reach = (corners: Corner[], axis: keyof Corner): [number, number] => [Math.min(...corners.map((at) => at[axis])), Math.max(...corners.map((at) => at[axis]))];

for (const tool of TOOLS) {
  const corners = cornersByColour(`burrow-${tool}.glb`);
  const hole = corners.get("eye-dark") ?? [];

  test(`the burrow's ${tool} version is the forest's own dirt round a dark hole`, () => {
    assert.deepEqual([...corners.keys()].sort(), ["bark-dark", "eye-dark", "ground-dirt"]);
  });

  test(`the ${tool} hole's dark lies in the mouth a rabbit is hidden behind`, () => {
    for (const { x, y } of hole) {
      const off = (x - MOUTH_X) * Math.cos(MOUTH_LEAN) + (y + MOUTH_DOWN) * Math.sin(MOUTH_LEAN);
      assert.ok(Math.abs(off) < 0.02, `(${x.toFixed(3)}, ${y.toFixed(3)}) is ${off.toFixed(3)} off the mouth`);
    }
    const top = reach(hole, "y")[1];
    assert.ok(Math.abs(top - (MOUTH_LONG * Math.cos(MOUTH_LEAN) - MOUTH_DOWN)) < 0.02, `its top at ${top.toFixed(3)}`);
  });

  test(`a rabbit clearly fits the ${tool} hole, and the bank keeps within its reach`, () => {
    const [left, right] = reach(hole, "z");
    const rabbit = 0.4; // Its haunches are a little under this, at their widest.
    assert.ok(right - left >= rabbit * 1.1, `${(right - left).toFixed(3)} wide`);
    const bank = corners.get("ground-dirt")!.filter(({ y }) => y > 0.05);
    const furthest = Math.max(...bank.map(({ x, z }) => (x < 0 ? Math.hypot(x, z) : Math.abs(z))));
    assert.ok(furthest <= BANK_REACH + 0.01, `reaches ${furthest.toFixed(3)}`);
  });
}
