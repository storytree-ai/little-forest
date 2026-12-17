// The flower wears the family of Mick's pictures of storytree 0.2's pine-kit forest (ADR-0030 D1): its stems and
// leaves, its seedling and bud, and its wilt take the palette's kit colours, softer and less saturated than its
// earlier bright greens and straw, so it grows among the flattened kit pieces rather than in front of them. Only its
// bloom keeps colours of its own: the white, pink and violet petals she picks between and their golden centre, which
// are what make it read as a flower at a glance.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { TOOLS, loadFactory } from "../../check/checks.ts";
import { parseGlb, stateMeshes } from "../../check/glb.ts";

const here = fileURLToPath(new URL(".", import.meta.url));
const factory = loadFactory(path.join(here, "..", ".."));
const BLOOM = ["petal-white", "petal-pink", "petal-violet", "bloom-centre"];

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

function srgb(value: number): number {
  return value <= 0.0031308 ? value * 12.92 : 1.055 * Math.pow(value, 1 / 2.4) - 0.055;
}

for (const tool of TOOLS) {
  test(`the flower's ${tool} version is coloured from the kit's family, save its bloom's petals and centre`, () => {
    const kit = factory.palette.kit ?? [];
    for (const [state, used] of coloursOf(`flower-${tool}.glb`)) {
      const own = state.startsWith("bloom") ? BLOOM : [];
      const strangers = [...used].filter((name) => !kit.includes(name) && !own.includes(name));
      assert.deepEqual(strangers, [], `${state}: colours outside the kit family${own.length ? " and the bloom's own" : ""}: ${strangers.join(", ")}`);
      if (state.startsWith("bloom")) assert.ok([...used].some((name) => kit.includes(name)), `${state}: its stem and leaves in kit greens`);
    }
  });
}
