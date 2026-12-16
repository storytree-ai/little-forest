// The Blender library's own work, in headless Blender where the machine has it (CI has none, and skips these): what
// lf_art.py makes of a model, counted. The committed GLBs themselves are held by check/checks.test.ts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { loadFactory } from "../check/checks.ts";

const art = fileURLToPath(new URL("..", import.meta.url));
const factory = loadFactory(art);
const blender = process.env.BLENDER ?? "blender";
const skip = spawnSync(blender, ["--version"]).status === 0 ? false : "no Blender on this machine";

/** Run a script on lf_art in headless Blender, and the faces of each model it finishes. */
function faces(body: string): Record<string, number> {
  const folder = mkdtempSync(path.join(tmpdir(), "lf-art-"));
  try {
    const script = path.join(folder, "make.py");
    const prelude = `import sys\nsys.path.insert(0, ${JSON.stringify(path.join(art, "blender"))})\nimport lf_art as lf\n`;
    const report = `\ndef faces(model):\n    print("LF_TEST_FACES", model.name, len(model.finish().data.polygons))\n`;
    writeFileSync(script, prelude + report + body);
    const run = spawnSync(blender, ["-b", "--factory-startup", "--python-exit-code", "1", "--python", script], { encoding: "utf8" });
    assert.equal(run.status, 0, `${run.stdout}${run.stderr}`);
    return Object.fromEntries([...run.stdout.matchAll(/^LF_TEST_FACES (\S+) (\d+)$/gm)].map((m) => [m[1]!, Number(m[2])]));
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

// A low wall of soft bushes four cells long: far more surface than the scenery ceiling's faces at the facet size.
const bushes = (name: string) => `
${name} = lf.Model("${name}", 4.0, "width", category="scenery", resolution=0.035)
for i in range(6):
    ${name}.part(f"bush_{i}", (0, i * 0.7, 0.35), (0.45, 0.45, 0.4), "leaf")
${name}.fuse()
`;

test("decimate() gives way to the category's ceiling, as Sculta's facets() does", { skip }, () => {
  const ceiling = factory.style.ceilings.scenery;
  const counted = faces(`${bushes("wall")}wall.decimate()\nfaces(wall)\n`);
  assert.ok(counted.wall! <= ceiling, `${counted.wall} faces, over the scenery ceiling of ${ceiling}`);
  assert.ok(counted.wall! > ceiling * 0.9, `${counted.wall} faces, well short of what the ceiling allows`);
});

test("decimate() leaves room under the ceiling for the details, joined on before it or still to come", { skip }, () => {
  const ceiling = factory.style.ceilings.scenery;
  const counted = faces(`${bushes("before")}
for i in range(4):
    before.detail(f"berry_{i}", (0.4, i * 0.7, 0.5), (0.05, 0.05, 0.05), "petal-pink")
before.decimate()
faces(before)
${bushes("after")}after.decimate(details=4 * 80)
for i in range(4):
    after.detail(f"berry_{i}", (0.4, i * 0.7, 0.5), (0.05, 0.05, 0.05), "petal-pink")
faces(after)
`);
  for (const name of ["before", "after"]) {
    assert.ok(counted[name]! <= ceiling, `${name}: ${counted[name]} faces, over the scenery ceiling of ${ceiling}`);
    assert.ok(counted[name]! > ceiling * 0.9, `${name}: ${counted[name]} faces, well short of what the ceiling allows`);
  }
});
