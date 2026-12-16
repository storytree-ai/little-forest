// The Blender library's facet budget: its arithmetic (lf_facets.py) in plain Python, which CI has, and the library
// itself on a tree-sized shape where Blender is on the machine (CI has none; the asset sessions' machine does).
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { loadFactory, triangleCounts } from "../check/checks.ts";

const blenderDir = fileURLToPath(new URL(".", import.meta.url));
const factory = loadFactory(fileURLToPath(new URL("..", import.meta.url)));
const blender = process.env.BLENDER ?? "blender";
const hasBlender = spawnSync(blender, ["--version"]).status === 0;

function python(expression: string): unknown {
  const run = spawnSync("python3", ["-c", `import json, lf_facets; print(json.dumps(${expression}))`], { cwd: blenderDir, encoding: "utf8" });
  assert.equal(run.status, 0, run.stderr);
  return JSON.parse(run.stdout);
}

test("a skin aims at one face per facet area while that fits under its ceiling, leaving room for details", () => {
  const { facetArea, ceilings } = factory.style;
  // The rabbit's skin: about 1.06 square cells wants about 1,060 faces, well under the animal ceiling less room.
  assert.equal(Math.round(python(`lf_facets.skin_faces(1.06, ${facetArea}, ${ceilings.animal})`) as number), 1060);
  assert.equal(python(`lf_facets.decimate_ratio(1.06, 10600, ${facetArea}, ${ceilings.animal})`), 0.1);
  assert.equal(python(`lf_facets.decimate_ratio(0.1, 50, ${facetArea}, ${ceilings.animal})`), 1, "never more faces than it has");
});

test("where the facet size and the ceiling disagree, the ceiling wins, less the room kept for details", () => {
  const { facetArea, ceilings } = factory.style;
  // A tree 2.5 cells tall: about 12 square cells would want 12,000 faces at the rabbit's facet size.
  const faces = python(`lf_facets.skin_faces(12.0, ${facetArea}, ${ceilings.tree})`) as number;
  const room = python("lf_facets.DETAIL_ROOM") as number;
  assert.equal(faces, ceilings.tree - room);
  assert.equal(python(`lf_facets.skin_faces(12.0, ${facetArea}, ${ceilings.tree}, room=30)`), ceilings.tree - 30);
  const refused = spawnSync("python3", ["-c", `import lf_facets; lf_facets.skin_faces(1, 0.001, 400, room=400)`], { cwd: blenderDir, encoding: "utf8" });
  assert.notEqual(refused.status, 0);
  assert.match(refused.stderr, /leaves nothing of the ceiling/);
});

test("a Model's category defaults to the asset.json beside the make.py Blender runs, so no make.py names it", () => {
  const assets = fileURLToPath(new URL("../assets", import.meta.url));
  const category = (argv: string[]) => python(`lf_facets.script_category(${JSON.stringify(argv)})`);
  for (const [id, expected] of [["round-tree", "tree"], ["forest-edge-gap", "scenery"], ["bee", "animal"]] as const) {
    assert.equal(category(["blender", "-b", "--python", path.join(assets, id, "make.py"), "--", "out.glb"]), expected);
  }
  assert.equal(category(["blender", "-b"]), null, "no script: no category");
  assert.equal(category(["blender", "--python", path.join(tmpdir(), "make.py")]), null, "a script outside assets/: none");
});

test("Blender: a tree-sized shape decimates under the tree ceiling, details and all", { skip: !hasBlender && "no Blender on this machine" }, () => {
  const dir = mkdtempSync(path.join(tmpdir(), "lf-art-"));
  const script = path.join(dir, "make.py");
  const glb = path.join(dir, "tree.glb");
  writeFileSync(
    script,
    [
      "import sys",
      `sys.path.insert(0, ${JSON.stringify(blenderDir)})`,
      "import lf_art as lf",
      'tree = lf.Model("tree", category="tree", **lf.STYLE["sizes"]["tree"])',
      'tree.part("trunk", (0, 0, 0.5), (0.12, 0.12, 0.5), "fawn")',
      'tree.part("crown", (0, 0, 1.4), (0.6, 0.6, 0.6), "fawn")',
      "tree.fuse()",
      "tree.decimate()",
      "for side in (1, -1):",
      '    tree.detail("eye", (0.6, 0.1 * side, 1.4), (0.03, 0.04, 0.05), "eye-dark")',
      '    tree.detail("shine", (0.62, 0.1 * side, 1.42), (0.01, 0.01, 0.01), "shine", subdivisions=1)',
      "tree.paint()",
      'lf.export(lf.out_path("tree.glb"), {"default": tree.finish()})',
    ].join("\n"),
  );
  const run = spawnSync(blender, ["-b", "--factory-startup", "--python", script, "--", glb], { encoding: "utf8" });
  assert.equal(run.status, 0, `${run.stdout}${run.stderr}`);
  const triangles = triangleCounts(new Uint8Array(readFileSync(glb))).default!;
  assert.ok(triangles <= factory.style.ceilings.tree, `${triangles} triangles, over the tree ceiling of ${factory.style.ceilings.tree}`);
  assert.ok(triangles > factory.style.ceilings.tree / 2, `${triangles} triangles: the ceiling is a budget to use, not to undershoot`);
});
