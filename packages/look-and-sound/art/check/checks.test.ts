import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { Color } from "three";

import { buildMeadowStage } from "../../src/meadow-stage.ts";
import { checkAsset, findAssets, loadFactory, sha256, type AssetRecord } from "./checks.ts";
import { accessor, parseGlb, writeGlb } from "./glb.ts";

const art = fileURLToPath(new URL("..", import.meta.url));
const factory = loadFactory(art);

function rabbit(): { record: AssetRecord; glb: Uint8Array } {
  const folder = path.join(art, "assets", "rabbit");
  return {
    record: JSON.parse(readFileSync(path.join(folder, "asset.json"), "utf8")) as AssetRecord,
    glb: new Uint8Array(readFileSync(path.join(folder, "rabbit.glb"))),
  };
}

// The rabbit with its GLB changed by change (which writes into the GLB's accessors), its record's hash kept honest so
// only the change is under test.
function changed(change: (glb: ReturnType<typeof parseGlb>) => void): { record: AssetRecord; glb: Uint8Array } {
  const { record, glb } = rabbit();
  const parsed = parseGlb(glb);
  change(parsed);
  const bytes = writeGlb(parsed.json, parsed.bin);
  return { record: { ...record, glb: { ...record.glb, sha256: sha256(bytes) } }, glb: bytes };
}

function positions(glb: ReturnType<typeof parseGlb>) {
  return accessor(glb, glb.json.meshes![0]!.primitives[0]!.attributes.POSITION!);
}

function problemsOf(asset: { record: AssetRecord; glb: Uint8Array }, id = "rabbit"): string[] {
  return checkAsset({ id, ...asset }, factory);
}

function failsWith(asset: { record: AssetRecord; glb: Uint8Array }, check: string): void {
  const problems = problemsOf(asset);
  assert.ok(problems.length > 0, `expected the ${check} check to fail`);
  assert.ok(problems.some((problem) => problem.startsWith(`${check}:`)), `expected a ${check} problem, got: ${problems.join(" | ")}`);
}

test("every committed asset passes every check", () => {
  const assets = findAssets(art);
  assert.ok(assets.some((asset) => asset.id === "rabbit"), "the rabbit is the first asset");
  for (const asset of assets) {
    const record = JSON.parse(readFileSync(path.join(asset.dir, "asset.json"), "utf8")) as AssetRecord;
    const glb = new Uint8Array(readFileSync(path.join(asset.dir, record.glb.file)));
    assert.deepEqual(checkAsset({ id: asset.id, record, glb }, factory), [], `${asset.id} passes`);
  }
});

test("a colour not in the palette fails", () => {
  failsWith(
    changed((glb) => {
      const colour = accessor(glb, glb.json.meshes![0]!.primitives[0]!.attributes.COLOR_0!);
      // Turn the first triangle's corners blue.
      for (let i = 0; i < 3; i += 1) {
        colour.raw[i * colour.itemSize] = 0;
        colour.raw[i * colour.itemSize + 1] = 0;
      }
    }),
    "palette",
  );
});

test("an asset over its category's triangle ceiling fails", () => {
  const { record, glb } = rabbit();
  failsWith({ record: { ...record, category: "plant" }, glb }, "budget");
});

test("a floating asset fails", () => {
  failsWith(
    changed((glb) => {
      const position = positions(glb);
      for (let i = 0; i < position.count; i += 1) position.raw[i * 3 + 1] = position.raw[i * 3 + 1]! + 0.1;
    }),
    "grounded",
  );
});

test("an animal facing the wrong way fails", () => {
  for (const [name, turn] of [
    ["backwards", (x: number, z: number) => [-x, -z]],
    ["sideways", (x: number, z: number) => [z, -x]],
  ] as const) {
    const asset = changed((glb) => {
      const position = positions(glb);
      for (let i = 0; i < position.count; i += 1) {
        const [x, z] = turn(position.raw[i * 3]!, position.raw[i * 3 + 2]!);
        position.raw[i * 3] = x!;
        position.raw[i * 3 + 2] = z!;
      }
    });
    const problems = problemsOf(asset);
    assert.ok(problems.some((problem) => problem.startsWith("facing:")), `${name}: expected a facing problem, got: ${problems.join(" | ")}`);
  }
});

test("an asset the wrong size in cells fails", () => {
  failsWith(
    changed((glb) => {
      const position = positions(glb);
      for (let i = 0; i < position.raw.length; i += 1) position.raw[i] = position.raw[i]! * 1.3;
    }),
    "size",
  );
});

test("an asset.json whose hash disagrees with its GLB fails", () => {
  const { record, glb } = rabbit();
  failsWith({ record: { ...record, glb: { ...record.glb, sha256: "0".repeat(64) } }, glb }, "hash");
});

test("an asset.json whose triangle count disagrees with its GLB fails", () => {
  const { record, glb } = rabbit();
  failsWith({ record: { ...record, triangles: { default: (record.triangles.default ?? 0) + 1 } }, glb }, "triangles");
});

test("a GLB with a texture, a second material or no corner colours fails", () => {
  failsWith(
    changed((glb) => {
      glb.json.images = [{ uri: "fur.png" }];
      glb.json.textures = [{ source: 0 }];
    }),
    "textures",
  );
  failsWith(
    changed((glb) => {
      glb.json.materials!.push({ name: "another" });
    }),
    "material",
  );
  failsWith(
    changed((glb) => {
      delete glb.json.meshes![0]!.primitives[0]!.attributes.COLOR_0;
    }),
    "colours",
  );
});

test("a GLB whose states disagree with its asset.json fails", () => {
  const { record, glb } = rabbit();
  failsWith({ record: { ...record, states: ["default", "asleep"] }, glb }, "states");
});

test("assets are found by their folders alone, so adding one touches only its own folder", () => {
  const copy = mkdtempSync(path.join(tmpdir(), "little-forest-art-"));
  try {
    for (const shared of ["palette.json", "style.json"]) cpSync(path.join(art, shared), path.join(copy, shared));
    cpSync(path.join(art, "assets", "rabbit"), path.join(copy, "assets", "rabbit"), { recursive: true });
    assert.deepEqual(findAssets(copy).map((asset) => asset.id), ["rabbit"]);
    cpSync(path.join(art, "assets", "rabbit"), path.join(copy, "assets", "hare"), { recursive: true });
    assert.deepEqual(findAssets(copy).map((asset) => asset.id), ["hare", "rabbit"], "a new folder is a new asset");
    const { record, glb } = rabbit();
    assert.ok(checkAsset({ id: "hare", record, glb }, loadFactory(copy)).some((problem) => problem.startsWith("record:")), "its asset.json must name its own folder");
  } finally {
    rmSync(copy, { recursive: true, force: true });
  }
});

test("the palette's meadow greens are the meadow stage's own", () => {
  const stage = buildMeadowStage();
  const colour = stage.ground.geometry.getAttribute("color");
  const key = (r: number, g: number, b: number) => [r, g, b].map((value) => value.toFixed(4)).join(",");
  const ground = new Set<string>();
  for (let i = 0; i < colour.count; i += 1) ground.add(key(colour.getX(i), colour.getY(i), colour.getZ(i)));
  const palette = new Set(factory.palette.meadow.map((name) => {
    const green = new Color(factory.palette.colours[name]!);
    return key(green.r, green.g, green.b);
  }));
  assert.deepEqual(palette, ground);
});
