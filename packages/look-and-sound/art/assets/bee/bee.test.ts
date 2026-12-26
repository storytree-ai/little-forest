// The bee keeps the colours Mick's pine-kit pictures gave it where they are dark (its bands and feelers are the kit's
// darkest shade, ADR-0030 D1), and is bright and pale everywhere else, so that a thing eleven pixels long still reads as a
// bee and not as a dark dot (increment_ff9bf1591f5a, ADR-0045).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { TOOLS, loadFactory } from "../../check/checks.ts";
import { parseGlb, stateMeshes } from "../../check/glb.ts";

const here = fileURLToPath(new URL(".", import.meta.url));
const factory = loadFactory(path.join(here, "..", ".."));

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
  test(`the bee's ${tool} version is yellow and pale, with bands in the kit's darkest shade and a simple face`, () => {
    const used = coloursOf(`bee-${tool}.glb`);
    assert.deepEqual([...used.keys()].sort(), ["cream", "eye-dark", "kit-shadow", "petal-yellow", "shine", "wing"]);
  });

  test(`the bee's ${tool} version shows far more bright than dark from above`, () => {
    // How much of the ground each colour covers, seen from straight above, over every face turned up.
    let [bright, dark] = [0, 0];
    for (const mesh of stateMeshes(parseGlb(readFileSync(path.join(here, `bee-${tool}.glb`))))) {
      mesh.positions.forEach((at, k) => {
        const corners = mesh.triangles[k]!;
        for (let i = 0; i < corners.length; i += 3) {
          const [a, b, c] = [corners[i]!, corners[i + 1]!, corners[i + 2]!];
          const up = ((at.get(b, 2) - at.get(a, 2)) * (at.get(c, 0) - at.get(a, 0)) - (at.get(b, 0) - at.get(a, 0)) * (at.get(c, 2) - at.get(a, 2))) / 2;
          if (up <= 0) continue;
          if (srgb(mesh.colours[k]!.get(a, 0)) > 0.5) bright += up;
          else dark += up;
        }
      });
    }
    assert.ok(bright > dark * 4, `bright ${bright.toFixed(4)}, dark ${dark.toFixed(4)} square cells`);
  });
}
