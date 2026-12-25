// The rabbit is pale with warm brown ears and back, so it stands out from the grass and from the dirt, which its old
// brown coat sank into (increment_8d7bf2a35748, ADR-0045). A few quiet colours: those two, and a face's own (the dark eyes
// and their shines every animal has, and the small pinks of its ears and nose).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { TOOLS, loadFactory } from "../../check/checks.ts";
import { parseGlb, stateMeshes } from "../../check/glb.ts";

const here = fileURLToPath(new URL(".", import.meta.url));
const factory = loadFactory(path.join(here, "..", ".."));
const COAT = ["cream", "fawn"];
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

function light(name: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const value = parseInt(factory.palette.colours[name]!.slice(i, i + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

for (const tool of TOOLS) {
  test(`the rabbit's ${tool} version wears its pale and brown coat, and a simple face`, () => {
    const used = coloursOf(`rabbit-${tool}.glb`);
    assert.deepEqual([...used.keys()].sort(), [...COAT, ...FACE].sort());
    const total = [...used.values()].reduce((sum, corners) => sum + corners, 0);
    assert.ok(used.get("cream")! / total > 0.35, `much of it is pale (${used.get("cream")} of ${total} corners)`);
  });
}

test("its pale coat stands out from the grass and the dirt", () => {
  for (const ground of ["ground-dirt", "kit-grass"]) assert.ok((light("cream") + 0.05) / (light(ground) + 0.05) > 2, ground);
});
