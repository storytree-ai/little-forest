// The bee wears the family of Mick's pictures of storytree 0.2's pine-kit forest (ADR-0030 D1): its bands take the kit's
// darkest shade, and its gold, which the kit has none of, is its own softer and less saturated than its earlier bright
// gold, so it sits in the flattened kit pieces' light and still reads as a bee at a glance. Beside those, only its face
// (the dark eyes and their shines every animal has, its blush) and its pale wings keep colours of their own.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { Color, SRGBColorSpace } from "three";

import { TOOLS, loadFactory } from "../../check/checks.ts";
import { parseGlb, stateMeshes } from "../../check/glb.ts";

const here = fileURLToPath(new URL(".", import.meta.url));
const factory = loadFactory(path.join(here, "..", ".."));
const OWN = ["bee-gold", "wing", "eye-dark", "shine", "cheek-blush"];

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

test("the bee's gold is soft, a little less saturated, and still a gold", () => {
  const gold = { h: 0, s: 0, l: 0 };
  new Color(factory.palette.colours["bee-gold"]!).getHSL(gold, SRGBColorSpace);
  assert.ok(gold.s <= 0.65, `softer than the earlier bright gold (saturation ${gold.s.toFixed(2)})`);
  assert.ok(gold.h >= 35 / 360 && gold.h <= 50 / 360, `still a gold (hue ${(gold.h * 360).toFixed(0)})`);
  assert.ok(gold.l >= 0.5, `light enough for its dark bands to show (lightness ${gold.l.toFixed(2)})`);
});

for (const tool of TOOLS) {
  test(`the bee's ${tool} version is coloured from the kit's family, save its gold, wings and face`, () => {
    const used = coloursOf(`bee-${tool}.glb`);
    const kit = factory.palette.kit ?? [];
    const strangers = [...used.keys()].filter((name) => !kit.includes(name) && !OWN.includes(name));
    assert.deepEqual(strangers, [], `colours outside the kit family and the bee's own: ${strangers.join(", ")}`);
    assert.ok((used.get("kit-shadow") ?? 0) > 0, "its bands are the kit's darkest shade");
  });
}
