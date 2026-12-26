// The thought bubble is one soft cloud in every state, square to the forest's fixed camera, told apart by the picture in it
// (increment_52b30a0321b6, ADR-0045; src/thoughts.ts draws it).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { ELEVATION_DEGREES } from "../../../src/meadow-stage.ts";
import { loadFactory, TOOLS } from "../../check/checks.ts";
import { parseGlb, stateMeshes } from "../../check/glb.ts";

const here = fileURLToPath(new URL(".", import.meta.url));
const { palette } = loadFactory(path.join(here, "..", ".."));
const PICTURES = { grass: ["leaf", "leaf-deep"], water: ["ground-water"], bowl: ["bark", "bark-dark", "cut-wood"] } as const;

const lean = (ELEVATION_DEGREES * Math.PI) / 180;
const linear = (hex: string, i: number): number => {
  const value = parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16) / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
};

// A state's corners by colour, as the camera sees them: across the screen, up it, and nearer.
function seen(file: string, state: string): Map<string, { across: number; up: number; near: number }[]> {
  const byName = new Map<string, { across: number; up: number; near: number }[]>();
  const mesh = stateMeshes(parseGlb(readFileSync(path.join(here, file)))).find(({ name }) => name === state)!;
  mesh.colours.forEach((colour, part) => {
    const at = mesh.positions[part]!;
    for (let k = 0; k < colour!.count; k += 1) {
      const name = Object.entries(palette.colours).find(([, hex]) => [0, 1, 2].every((i) => Math.abs(linear(hex, i) - colour!.get(k, i)) < 0.004))?.[0] ?? "none";
      const [x, y, z] = [at.get(k, 0), at.get(k, 1), at.get(k, 2)];
      byName.set(name, [...(byName.get(name) ?? []), { across: -z, up: y * Math.cos(lean) - x * Math.sin(lean), near: x * Math.cos(lean) + y * Math.sin(lean) }]);
    }
  });
  return byName;
}
const reach = (values: number[]): number => Math.max(...values) - Math.min(...values);

for (const tool of TOOLS) {
  for (const [state, colours] of Object.entries(PICTURES)) {
    test(`the ${tool} bubble faces the camera, and its ${state} fills it`, () => {
      const corners = seen(`thought-${tool}.glb`, state);
      assert.deepEqual([...corners.keys()].sort(), ["cloud-shade", "shine", ...colours].sort());
      const all = [...corners.values()].flat();
      assert.ok(reach(all.map(({ near }) => near)) < 0.3 * reach(all.map(({ up }) => up)), "it lies in one plane, square to her view");
      const cloud = corners.get("cloud-shade")!;
      const picture = colours.flatMap((colour) => corners.get(colour)!);
      assert.ok(Math.max(reach(picture.map(({ up }) => up)), reach(picture.map(({ across }) => across))) > 0.5 * reach(cloud.map(({ across }) => across)), "the picture is big, to be read at game size");
      assert.ok(Math.min(...picture.map(({ near }) => near)) > Math.min(...cloud.map(({ near }) => near)), "and before the cloud");
    });
  }
}
