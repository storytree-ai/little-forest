// A lily is a leaf she can tell from the water and a flower she can tell from the leaf, and its flower is a part of its own, for
// most lilies have none (increment_1bee12497a5d, ADR-0040 D7, ADR-0045).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { TOOLS } from "../../check/checks.ts";
import { parseGlb, stateMeshes } from "../../check/glb.ts";

for (const tool of TOOLS) {
  test(`the lily's ${tool} version is a flat green leaf with every pink and pale corner in its flower`, () => {
    const meshes = stateMeshes(parseGlb(readFileSync(new URL(`lily-${tool}.glb`, import.meta.url))));
    assert.equal(meshes.length, 2);
    for (const mesh of meshes) {
      const flower = /flower/.test(mesh.name);
      let [green, other, high] = [0, 0, 0];
      mesh.colours.forEach((colour, k) => {
        for (let i = 0; i < colour!.count; i += 1) {
          if (colour!.get(i, 1) > colour!.get(i, 0) * 1.5) green += 1;
          else other += 1;
          high = Math.max(high, mesh.positions[k]!.get(i, 1));
        }
      });
      assert.ok(flower ? other > 0 && green === 0 : green > 0 && other === 0, `${mesh.name}: ${green} green, ${other} not`);
      if (!flower) assert.ok(high < 0.05, `the leaf lies flat: ${high}`);
    }
  });
}
