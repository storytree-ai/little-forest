// The rain cloud is one broad front, square to the forest's fixed camera, white over a shaded belly (increment_5019b9fd9bb1,
// ADR-0045; src/weather.ts draws it).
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

for (const tool of TOOLS) {
  test(`the ${tool} cloud lies square to her view, broader than it is tall, its belly shaded`, () => {
    const mesh = stateMeshes(parseGlb(readFileSync(path.join(here, `rain-cloud-${tool}.glb`)))).find(({ name }) => name === "default")!;
    const corners = mesh.positions.flatMap((at, part) =>
      Array.from({ length: at.count }, (_, k) => {
        const [x, y, z] = [at.get(k, 0), at.get(k, 1), at.get(k, 2)];
        return { across: x, up: y * Math.cos(lean) - z * Math.sin(lean), near: z * Math.cos(lean) + y * Math.sin(lean), white: mesh.colours[part]!.get(k, 0) > 0.9 };
      }),
    );
    const [wide, tall, deep] = [reach(corners.map(({ across }) => across)), reach(corners.map(({ up }) => up)), reach(corners.map(({ near }) => near))];
    assert.ok(deep < 0.5 * tall && tall < 0.65 * wide, `${wide.toFixed(2)} wide, ${tall.toFixed(2)} tall, ${deep.toFixed(2)} deep`);
    const lowest = (white: boolean): number => Math.min(...corners.filter((corner) => corner.white === white).map(({ up }) => up));
    assert.ok(lowest(false) < lowest(true) - 0.04, "the shade shows under the white");
  });
}
