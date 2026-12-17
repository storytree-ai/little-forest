// The rabbit wears the family of Mick's pictures of storytree 0.2's pine-kit forest (ADR-0030 D1): its coat, belly,
// feet and tail take the palette's kit colours, softer and less saturated than its earlier fawn and cream, so it sits
// among the flattened kit pieces rather than in front of them. Only its face keeps colours of its own: the dark eyes
// and their shines every animal has, and the small pinks of its ears and nose that read as a rabbit's.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { TOOLS, loadFactory } from "../../check/checks.ts";
import { parseGlb, stateMeshes } from "../../check/glb.ts";

const here = fileURLToPath(new URL(".", import.meta.url));
const factory = loadFactory(path.join(here, "..", ".."));
const FACE = ["eye-dark", "shine", "ear-pink", "nose-pink"];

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
  test(`the rabbit's ${tool} version is coloured from the kit's family, save its face`, () => {
    const used = coloursOf(`rabbit-${tool}.glb`);
    const kit = factory.palette.kit ?? [];
    const strangers = [...used.keys()].filter((name) => !kit.includes(name) && !FACE.includes(name));
    assert.deepEqual(strangers, [], `colours outside the kit family and the face: ${strangers.join(", ")}`);
    const coat = [...used].filter(([name]) => kit.includes(name)).reduce((sum, [, corners]) => sum + corners, 0);
    const total = [...used.values()].reduce((sum, corners) => sum + corners, 0);
    assert.ok(coat / total > 0.6, `most of the rabbit is in kit colours (${coat} of ${total} corners)`);
  });
}
