// The short grass's look (ADR-0045 D1): one stands in every green cell in sight, over two thousand at once, so each is very
// light; and its blades spread over most of its cell in the painted ground's quiet greens, so the green reads as soft grass
// and not as scattered spikes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { TOOLS, loadFactory } from "../../check/checks.ts";
import { parseGlb, stateMeshes } from "../../check/glb.ts";

const here = fileURLToPath(new URL(".", import.meta.url));
const factory = loadFactory(path.join(here, "..", ".."));
const record = JSON.parse(readFileSync(path.join(here, "asset.json"), "utf8")) as { drawn: string; versions: Record<string, { triangles: Record<string, number> }> };
// A quarter of a million triangles a frame at the very most, for the 48 by 48 cells that live round her.
const MOST = 108;

test("the tuft the game draws is light enough to stand in every cell", () => {
  for (const [state, triangles] of Object.entries(record.versions[record.drawn]!.triangles)) assert.ok(triangles <= MOST, `${state} is ${triangles} triangles, at most ${MOST}`);
});

for (const tool of TOOLS) {
  test(`the ${tool} tuft, lush, spreads its blades wide and low, and grazed it is cropped short`, () => {
    const meshes = stateMeshes(parseGlb(readFileSync(path.join(here, `grass-tuft-${tool}.glb`))));
    const size = (state: string): number[] => {
      const mesh = meshes.find((each) => each.name === state)!;
      return [0, 1, 2].map((axis) => {
        const along = mesh.positions.flatMap((position) => Array.from({ length: position!.count }, (_, i) => position!.get(i, axis)));
        return Math.max(...along) - Math.min(...along);
      });
    };
    const [wide, tall, deep] = size("lush") as [number, number, number];
    assert.ok(Math.min(wide, deep) >= 0.55 && Math.max(wide, deep) <= 1, `over most of its cell, not past it (${wide.toFixed(2)} by ${deep.toFixed(2)})`);
    assert.ok(Math.abs(tall - factory.style.sizes["grass-tuft"]!.cells) < 0.02);
    assert.ok(size("grazed")[1]! < tall / 2, "grazed, less than half as tall");
  });
}
