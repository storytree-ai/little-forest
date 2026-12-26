// Long grass's look (ADR-0045 D1): the scenery's quiet greens, never neon, and ripe straw plumes on a full grown clump alone.
// Full grown it is cover: low down, where a rabbit sits, its leaves close round on every side, as wide as a rabbit is long.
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
  short: ["leaf", "leaf-deep"],
  tall: ["leaf", "leaf-deep", "spirit-leaf"],
  long: ["leaf", "leaf-deep", "spirit-leaf", "ground-baked"],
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
  test(`long grass's ${tool} version wears quiet greens, and straw plumes only full grown`, () => {
    const meshes = coloursOf(`long-grass-${tool}.glb`);
    for (const [state, colours] of Object.entries(COLOURS)) assert.deepEqual([...(meshes.get(state) ?? [])].sort(), [...colours].sort(), `${state}'s colours`);
  });

  test(`long grass's ${tool} version, full grown, hides a rabbit: leaves on every side, as wide as a rabbit is long`, () => {
    const long = stateMeshes(parseGlb(readFileSync(path.join(here, `long-grass-${tool}.glb`)))).find((mesh) => mesh.name === "long")!;
    // Which twelfths of the way round have a leaf reaching out half a rabbit's length, at a rabbit's height or below.
    const { cells } = factory.style.sizes.rabbit!;
    const round = new Set<number>();
    for (const position of long.positions) {
      for (let i = 0; i < position!.count; i += 1) {
        const [x, y, z] = [position!.get(i, 0), position!.get(i, 1), position!.get(i, 2)];
        if (y < 0.7 * cells && Math.hypot(x, z) >= cells / 2) round.add(Math.floor(((Math.atan2(z, x) + Math.PI) / (2 * Math.PI)) * 12) % 12);
      }
    }
    assert.ok(round.size >= 10, `leaves reach out all round (${round.size} of 12)`);
  });
}
