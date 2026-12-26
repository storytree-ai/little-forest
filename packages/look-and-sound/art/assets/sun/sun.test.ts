// The sun is a round, soft face square to the forest's fixed camera, with a ring of blunt rays standing clear all round it, a
// part of their own so they can turn (increment_ea80e9b2aa23, ADR-0045; src/weather.ts draws it).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { ELEVATION_DEGREES } from "../../../src/meadow-stage.ts";
import { TOOLS } from "../../check/checks.ts";
import { parseGlb, stateMeshes } from "../../check/glb.ts";

const here = fileURLToPath(new URL(".", import.meta.url));
const lean = (ELEVATION_DEGREES * Math.PI) / 180;
const reach = (values: number[]): number => Math.max(...values) - Math.min(...values);
const middle = (values: number[]): number => (Math.max(...values) + Math.min(...values)) / 2;

for (const tool of TOOLS) {
  test(`the ${tool} sun lies square to her view, round, its rays clear of its face`, () => {
    const meshes = stateMeshes(parseGlb(readFileSync(path.join(here, `sun-${tool}.glb`))));
    const corners = (name: string) =>
      meshes.find((mesh) => mesh.name === name)!.positions.flatMap((at) =>
        Array.from({ length: at.count }, (_, k) => {
          const [x, y, z] = [at.get(k, 0), at.get(k, 1), at.get(k, 2)];
          return { across: x, up: y * Math.cos(lean) - z * Math.sin(lean), near: z * Math.cos(lean) + y * Math.sin(lean) };
        }),
      );
    const [face, rays] = [corners("default"), corners("default-rays")];
    const [wide, tall, deep] = [reach(face.map(({ across }) => across)), reach(face.map(({ up }) => up)), reach(face.map(({ near }) => near))];
    assert.ok(Math.abs(wide / tall - 1) < 0.04 && deep < 0.4 * wide, `${wide.toFixed(2)} wide, ${tall.toFixed(2)} tall, ${deep.toFixed(2)} deep`);
    const [x, y] = [middle(face.map(({ across }) => across)), middle(face.map(({ up }) => up))];
    const out = rays.map(({ across, up }) => Math.hypot(across - x, up - y) / (wide / 2));
    assert.ok(Math.min(...out) > 1.05, `a gap between face and rays (${Math.min(...out).toFixed(2)})`);
    assert.ok(Math.max(...out) < 2.2, `no long spikes (${Math.max(...out).toFixed(2)})`);
    // All round: some ray in every twelfth of the ring.
    assert.equal(new Set(rays.map(({ across, up }) => Math.round((Math.atan2(up - y, across - x) / (2 * Math.PI)) * 12 + 12) % 12)).size, 12);
  });
}
