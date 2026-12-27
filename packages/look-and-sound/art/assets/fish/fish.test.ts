// She looks down on a fish through the water, so its tail must read from above: it lies out to both sides, broader than it is
// tall, with a notch between its two lobes (increment_57501cd71d2c, ADR-0040 D7).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { TOOLS } from "../../check/checks.ts";
import { parseGlb, stateMeshes } from "../../check/glb.ts";

for (const tool of TOOLS) {
  test(`the fish's ${tool} version has a broad forked tail, seen from above`, () => {
    const meshes = stateMeshes(parseGlb(readFileSync(new URL(`fish-${tool}.glb`, import.meta.url))));
    const points = (name: string) =>
      meshes.find((mesh) => mesh.name === name)!.positions.flatMap((at) => Array.from({ length: at!.count }, (_, i) => [0, 1, 2].map((c) => at!.get(i, c))));
    const span = (at: number[][], c: number) => Math.max(...at.map((p) => p[c]!)) - Math.min(...at.map((p) => p[c]!));
    const back = (at: number[][]) => Math.min(...at.map((p) => p[0]!));
    const tail = points("default-tail");
    const [wide, tall] = [span(tail, 2), span(tail, 1)];
    assert.ok(wide > tall * 2, `it lies flat: ${wide} wide, ${tall} tall`);
    assert.ok(wide > span(points("default"), 2) * 0.6, `it is broad beside the body: ${wide}`);
    const middle = tail.filter((p) => Math.abs(p[2]!) < wide * 0.1);
    for (const side of [1, -1]) {
      const lobe = tail.filter((p) => p[2]! * side > wide * 0.25);
      assert.ok(back(middle) - back(lobe) > 0.05, `the lobe on side ${side} reaches back past the notch: ${back(lobe)}, ${back(middle)}`);
    }
  });
}
