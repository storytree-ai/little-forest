// The shrub's colours (ADR-0045 D1): the scenery's quiet greens, never the old neon, and its blossom telling the stage it is
// at: none on a sprout, pink buds on a young one, and open pink blossoms with golden middles on a full grown one alone,
// which is how it is told from the painted bushes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { TOOLS, loadFactory } from "../../check/checks.ts";
import { parseGlb, stateMeshes } from "../../check/glb.ts";

const here = fileURLToPath(new URL(".", import.meta.url));
const factory = loadFactory(path.join(here, "..", ".."));
const COLOURS: Record<string, string[]> = {
  sprout: ["leaf-deep", "spirit-leaf"],
  young: ["kit-pine-light", "leaf-deep", "leaf", "petal-pink"],
  grown: ["kit-pine-light", "leaf-deep", "leaf", "petal-pink", "bloom-centre"],
};

const srgb = (value: number): number => (value <= 0.0031308 ? value * 12.92 : 1.055 * Math.pow(value, 1 / 2.4) - 0.055);

// Each state's palette names, as its GLB's corner colours use them.
function coloursOf(file: string): Map<string, Set<string>> {
  const named = Object.entries(factory.palette.colours).map(([name, hex]) => ({ name, rgb: [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) }));
  const states = new Map<string, Set<string>>();
  for (const mesh of stateMeshes(parseGlb(readFileSync(path.join(here, file))))) {
    const used = states.get(mesh.name) ?? new Set<string>();
    for (const colour of mesh.colours) {
      for (let i = 0; i < colour!.count; i += 1) {
        const rgb = [0, 1, 2].map((c) => Math.round(srgb(colour!.get(i, c)) * 255));
        used.add(named.find((entry) => entry.rgb.every((value, c) => Math.abs(value - rgb[c]!) <= 1))?.name ?? `#${rgb.join(",")}`);
      }
    }
    states.set(mesh.name, used);
  }
  return states;
}

for (const tool of TOOLS) {
  test(`the shrub's ${tool} version wears quiet greens, buds when young, and open blossoms only full grown`, () => {
    const meshes = coloursOf(`shrub-${tool}.glb`);
    for (const [state, colours] of Object.entries(COLOURS)) assert.deepEqual([...(meshes.get(state) ?? [])].sort(), [...colours].sort(), `${state}'s colours`);
  });
}
