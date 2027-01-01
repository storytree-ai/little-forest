// The locked girl's files (ADR-0061): none can change by accident, every movement says where it came from, and no other
// model gets a skeleton because she has one.
import { test } from "node:test";
import assert from "node:assert/strict";
import { appendFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { checkAsset, loadFactory, sha256, TOOLS, type AssetRecord } from "./checks.ts";
import { checkGirl, checkSkeletons } from "./girl.ts";
import { parseGlb, writeGlb } from "./glb.ts";

const art = fileURLToPath(new URL("..", import.meta.url));
const root = fileURLToPath(new URL("../../../../", import.meta.url));
const girl = path.join(art, "girl");
const credits = path.join(art, "..", "credits.json");
const MOVEMENTS = ["happy", "jump", "run", "sit", "skip", "stand", "walk"];

type Json = Record<string, any>;

// The problems of a copy of her folder and the credits, after `change`.
function problemsAfter(change: (copy: { girl: string; credits: string }) => void): string[] {
  const folder = mkdtempSync(path.join(tmpdir(), "little-forest-girl-"));
  try {
    const copy = { girl: path.join(folder, "girl"), credits: path.join(folder, "credits.json") };
    cpSync(girl, copy.girl, { recursive: true });
    cpSync(credits, copy.credits);
    change(copy);
    return checkGirl(copy.girl, copy.credits);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

function edit(file: string, change: (json: Json) => void): void {
  const json = JSON.parse(readFileSync(file, "utf8")) as Json;
  change(json);
  writeFileSync(file, JSON.stringify(json));
}

function only(problems: string[], start: string): void {
  assert.equal(problems.length, 1, `one problem, got: ${problems.join(" | ")}`);
  assert.ok(problems[0]!.startsWith(start), `"${problems[0]}" starts "${start}"`);
}

test("5.1 the girl in the repository is the locked one, and a changed byte in any locked file fails, naming it", () => {
  assert.deepEqual(checkGirl(girl, credits), []);
  const locked = ["girl.vrm", "girl.json", ...MOVEMENTS.map((name) => `movements/${name}.json`), "look/wind.js", "make/make_girl.py", "make/export_vrm.py"];
  for (const file of locked) {
    only(problemsAfter((copy) => {
      const bytes = readFileSync(path.join(copy.girl, file));
      bytes[bytes.length - 2]! ^= 1;
      writeFileSync(path.join(copy.girl, file), bytes);
    }), `locked: ${file}:`);
    only(problemsAfter((copy) => rmSync(path.join(copy.girl, file))), `locked: ${file}:`);
  }
});

test("5.1 the locked list cannot be rewritten to suit a changed girl", () => {
  const problems = problemsAfter((copy) => {
    const [model, list] = ["girl.vrm", "SHA256SUMS"].map((file) => path.join(copy.girl, file)) as [string, string];
    const was = sha256(readFileSync(model));
    appendFileSync(model, "x");
    writeFileSync(list, readFileSync(list, "utf8").replace(was, sha256(readFileSync(model))));
  });
  assert.ok(problems.some((problem) => problem.startsWith("locked: SHA256SUMS:")), problems.join(" | "));
});

test("5.2 a movement that does not say where it came from fails, naming it", () => {
  only(problemsAfter((copy) => writeFileSync(path.join(copy.girl, "movements/wave.json"), "{}")), "movement: wave.json:");
  only(problemsAfter((copy) => edit(path.join(copy.girl, "movements.json"), (json) => delete json["skip.json"])), "movement: skip.json:");
  only(problemsAfter((copy) => edit(path.join(copy.girl, "movements.json"), (json) => (json["skip.json"] = {}))), "movement: skip.json:");
  only(problemsAfter((copy) => edit(path.join(copy.girl, "movements.json"), (json) => (json["gone.json"] = { posed: "for the game" }))), "movement: gone.json:");
});

test("5.2 a movement posed for the game needs no credit; one from a recording does", () => {
  const wave = (from: Json) => problemsAfter((copy) => {
    writeFileSync(path.join(copy.girl, "movements/wave.json"), "{}");
    edit(path.join(copy.girl, "movements.json"), (json) => (json["wave.json"] = from));
  });
  assert.deepEqual(wave({ posed: "on her skeleton, for the game" }), []);
  only(wave({ from: "somebody's recordings", recording: "wave-001" }), "credit: wave.json:");
  only(wave({ from: "kinder-gator" }), "movement: wave.json:");
  // With the children's recordings uncredited, each movement cut from them is named.
  for (const lose of [(json: Json) => delete json.works["kinder-gator"], (json: Json) => (json.works["kinder-gator"].credit = ""), (json: Json) => (json.works["kinder-gator"].licence = "CC-BY-NC-4.0")]) {
    const problems = problemsAfter((copy) => edit(copy.credits, lose));
    assert.deepEqual(problems.map((problem) => problem.split(":").slice(0, 2).join(":")), ["happy", "jump", "run", "skip", "stand", "walk"].map((name) => `credit: ${name}.json`));
  }
});

test("5.3 she has a skeleton, and is the only model in the repository that has", () => {
  assert.equal(parseGlb(new Uint8Array(readFileSync(path.join(girl, "girl.vrm")))).json.skins?.length, 1);
  assert.deepEqual(checkSkeletons(root), []);
});

test("5.3 a skeleton in any other model fails, a copy of her included, and so does one in an asset", () => {
  const folder = mkdtempSync(path.join(tmpdir(), "little-forest-skeletons-"));
  const rabbit = path.join(art, "assets", "rabbit");
  const record = JSON.parse(readFileSync(path.join(rabbit, "asset.json"), "utf8")) as AssetRecord;
  const glbs = Object.fromEntries(TOOLS.map((tool) => [tool, new Uint8Array(readFileSync(path.join(rabbit, record.versions[tool].glb.file)))]));
  const { json, bin } = parseGlb(glbs.blender!);
  const skinned = writeGlb({ ...json, skins: [{ joints: [0] }] }, bin);
  try {
    const put = (file: string, bytes: Uint8Array | string) => {
      mkdirSync(path.dirname(path.join(folder, file)), { recursive: true });
      writeFileSync(path.join(folder, file), bytes);
    };
    const her = readFileSync(path.join(girl, "girl.vrm"));
    put("packages/look-and-sound/art/girl/girl.vrm", her);
    put("packages/look-and-sound/art/assets/rabbit/rabbit.glb", glbs.blender!);
    assert.deepEqual(checkSkeletons(folder), []);
    put("packages/look-and-sound/art/assets/girl/girl.vrm", her);
    put("packages/look-and-sound/art/girl/other.glb", skinned);
    put("packages/tablet/fox.gltf", JSON.stringify({ skins: [{ joints: [0] }] }));
    const problems = checkSkeletons(folder);
    assert.deepEqual(problems.map((problem) => problem.split(": ")[1]), ["packages/look-and-sound/art/assets/girl/girl.vrm", "packages/look-and-sound/art/girl/other.glb", "packages/tablet/fox.gltf"]);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
  const version = { ...record.versions.blender, glb: { ...record.versions.blender.glb, sha256: sha256(skinned) } };
  const problems = checkAsset({ id: "rabbit", record: { ...record, versions: { ...record.versions, blender: version } }, glbs: { ...glbs, blender: skinned } }, loadFactory(art));
  assert.ok(problems.some((problem) => problem.startsWith("motion: rabbit (blender):")), problems.join(" | "));
});
