// The flower's colours (ADR-0045 D1): a few quiet ones, each telling the stage it is at. Leaf greens for its stem and
// leaves, a fresh paler green for a seedling's two, a pale tip in a bud, and only its bloom in the white, pink or violet
// petals and golden middle that make it read as a flower at a glance. There is no wilted model: the flower that opened
// bends at its neck and head (src/meadow-plants.ts), so every state above a seedling has both.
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
  seedling: ["leaf-deep", "spirit-leaf"],
  bud: ["leaf-deep", "kit-grass", "petal-white"],
  bloom: ["leaf-deep", "petal-white", "bloom-centre"],
  "bloom-pink": ["leaf-deep", "petal-pink", "bloom-centre"],
  "bloom-violet": ["leaf-deep", "petal-violet", "bloom-centre"],
};

// Each mesh's palette names, as its GLB's corner colours use them.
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

function srgb(value: number): number {
  return value <= 0.0031308 ? value * 12.92 : 1.055 * Math.pow(value, 1 / 2.4) - 0.055;
}

for (const tool of TOOLS) {
  test(`the flower's ${tool} version wears a few quiet colours, its petals' and golden middle's only in bloom, and bends at its neck and head`, () => {
    const meshes = coloursOf(`flower-${tool}.glb`);
    for (const [state, colours] of Object.entries(COLOURS)) {
      const own = [...meshes].filter(([name]) => name === state || name.startsWith(`${state}-neck`) || name.startsWith(`${state}-head`));
      assert.equal(own.length, state === "seedling" ? 2 : 3, `${state}: its stem and what bends on it (${own.map(([name]) => name).join(", ")})`);
      assert.deepEqual([...new Set(own.flatMap(([, used]) => [...used]))].sort(), [...colours].sort(), `${state}'s colours`);
    }
  });
}
