// `pnpm art make` fails loudly when a make.py raises in Blender, rather than recording the GLB an earlier make left on
// disk. Blender exits 0 when its --python script raises unless told otherwise, so a stand-in Blender that behaves the
// same way covers this where Blender is not on the machine (CI), and the real one covers it where it is.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const art = fileURLToPath(new URL(".", import.meta.url));
const blender = process.env.BLENDER ?? "blender";
const hasBlender = spawnSync(blender, ["--version"]).status === 0;

// A copy of the factory whose only asset is one whose make.py raises, over the GLB an earlier make left behind.
function factoryWithRaisingAsset(): { dir: string; folder: string; record: string } {
  const dir = mkdtempSync(path.join(tmpdir(), "lf-art-make-"));
  copyFileSync(path.join(art, "art.ts"), path.join(dir, "art.ts"));
  for (const shared of ["check", "sculta", "blender", "flatten", "style.json", "palette.json"]) symlinkSync(path.join(art, shared), path.join(dir, shared));
  const folder = path.join(dir, "assets", "raises");
  mkdirSync(folder, { recursive: true });
  const record = JSON.stringify({ id: "raises", versions: { blender: { make: "make.py", glb: { file: "raises-blender.glb", sha256: "old" }, triangles: {} } } }, null, 2);
  writeFileSync(path.join(folder, "asset.json"), record);
  writeFileSync(path.join(folder, "make.py"), "raise KeyError('forest-spirit')\n");
  copyFileSync(path.join(art, "assets", "bee", "bee-blender.glb"), path.join(folder, "raises-blender.glb"));
  return { dir, folder, record };
}

function makeRaising(env: NodeJS.ProcessEnv): void {
  const { dir, folder, record } = factoryWithRaisingAsset();
  const run = spawnSync(process.execPath, [path.join(dir, "art.ts"), "make", "raises", "blender"], { encoding: "utf8", env: { ...process.env, ...env } });
  assert.notEqual(run.status, 0, `pnpm art make passed though make.py raised:\n${run.stdout}${run.stderr}`);
  assert.doesNotMatch(run.stdout, /^made /m);
  assert.match(run.stderr, /KeyError/, "the failure shows Blender's error");
  assert.equal(readFileSync(path.join(folder, "asset.json"), "utf8"), record, "asset.json keeps its old hash");
}

test("a make.py that raises fails pnpm art make, with Blender's own exit when a script raises", { skip: process.platform === "win32" }, () => {
  // Stands in for Blender: runs the script with Python, and like Blender exits 0 when it raises unless given
  // --python-exit-code.
  const fake = path.join(mkdtempSync(path.join(tmpdir(), "lf-fake-blender-")), "blender");
  writeFileSync(
    fake,
    `#!/bin/sh
code=0; script=
while [ $# -gt 0 ]; do
  case "$1" in
    --python-exit-code) code="$2"; shift ;;
    --python) script="$2"; shift ;;
    --) break ;;
  esac
  shift
done
python3 "$script" || exit "$code"
`,
  );
  chmodSync(fake, 0o755);
  makeRaising({ BLENDER: fake });
});

test("a make.py that raises in real Blender fails pnpm art make", { skip: !hasBlender && "Blender is not on this machine" }, () => {
  makeRaising({});
});
