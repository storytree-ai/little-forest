// The butterfly's soft blue tells it from the bee's yellow, the flowers and the dirt at twenty pixels across; its wings
// must show it on both faces, for they fold up over its back (increment_98f734e0b138, ADR-0045).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { TOOLS } from "../../check/checks.ts";
import { parseGlb, stateMeshes } from "../../check/glb.ts";

for (const tool of TOOLS) {
  test(`each wing of the butterfly's ${tool} version is blue within its pale edge, above and below`, () => {
    const wings = stateMeshes(parseGlb(readFileSync(new URL(`butterfly-${tool}.glb`, import.meta.url)))).filter((mesh) => /-(fore|hind)[lr]$/.test(mesh.name));
    assert.equal(wings.length, 4);
    for (const wing of wings) {
      // How much of the ground each colour covers, by its faces turned up and those turned down.
      const reach = { up: { blue: 0, pale: 0 }, down: { blue: 0, pale: 0 } };
      wing.positions.forEach((at, k) => {
        const corners = wing.triangles[k]!;
        for (let i = 0; i < corners.length; i += 3) {
          const [a, b, c] = [corners[i]!, corners[i + 1]!, corners[i + 2]!];
          const area = ((at.get(b, 2) - at.get(a, 2)) * (at.get(c, 0) - at.get(a, 0)) - (at.get(b, 0) - at.get(a, 0)) * (at.get(c, 2) - at.get(a, 2))) / 2;
          reach[area > 0 ? "up" : "down"][wing.colours[k]!.get(a, 0) < 0.5 ? "blue" : "pale"] += Math.abs(area);
        }
      });
      for (const [side, { blue, pale }] of Object.entries(reach)) assert.ok(blue > pale * 0.5, `${wing.name} ${side}: blue ${blue.toFixed(4)}, pale ${pale.toFixed(4)} square cells`);
    }
  });
}
