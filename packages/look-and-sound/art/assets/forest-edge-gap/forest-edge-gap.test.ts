// The forest edge's gap wears the family of Mick's pictures of storytree 0.2's pine-kit forest (ADR-0030 D1): its two
// round bushes, its arch and the little path under it take the palette's kit colours, softer and less saturated than
// their earlier greens and orange earth, so the gap sits in the forest of flattened kit pieces rather than apart from
// it; the edge and corner pieces take them too. Only the arch's pink blossoms keep their own colour: the one bright
// mark that draws her eye to where the animals come and go.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { TOOLS, loadFactory } from "../../check/checks.ts";
import { parseGlb, stateMeshes } from "../../check/glb.ts";

const here = fileURLToPath(new URL(".", import.meta.url));
const factory = loadFactory(path.join(here, "..", ".."));
const BLOSSOM = ["petal-pink"];

// Each palette name the GLB's corner colours use, with how many corners take it.
function coloursOf(file: string): Map<string, number> {
  const named = Object.entries(factory.palette.colours).map(([name, hex]) => ({ name, rgb: [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) }));
  const used = new Map<string, number>();
  for (const mesh of stateMeshes(parseGlb(readFileSync(path.join(here, file))))) {
    for (const colour of mesh.colours) {
      for (let i = 0; i < colour!.count; i += 1) {
        const rgb = [0, 1, 2].map((c) => Math.round(srgb(colour!.get(i, c)) * 255));
        const name = named.find((entry) => entry.rgb.every((value, c) => Math.abs(value - rgb[c]!) <= 1))?.name ?? `#${rgb.join(",")}`;
        used.set(name, (used.get(name) ?? 0) + 1);
      }
    }
  }
  return used;
}

function srgb(value: number): number {
  return value <= 0.0031308 ? value * 12.92 : 1.055 * Math.pow(value, 1 / 2.4) - 0.055;
}

for (const tool of TOOLS) {
  test(`the forest edge's ${tool} version is coloured from the kit's family, save the gap's blossoms`, () => {
    const used = coloursOf(`forest-edge-gap-${tool}.glb`);
    const kit = factory.palette.kit ?? [];
    const strangers = [...used.keys()].filter((name) => !kit.includes(name) && !BLOSSOM.includes(name));
    assert.deepEqual(strangers, [], `colours outside the kit family and the blossoms: ${strangers.join(", ")}`);
    const leafy = [...used].filter(([name]) => kit.includes(name)).reduce((sum, [, corners]) => sum + corners, 0);
    const total = [...used.values()].reduce((sum, corners) => sum + corners, 0);
    assert.ok(leafy / total > 0.8, `nearly all of the edge is in kit colours (${leafy} of ${total} corners)`);
  });
}
