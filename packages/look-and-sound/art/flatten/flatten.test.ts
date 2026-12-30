// The kit-flattening step (ADR-0031): its committed pictures and proxy shapes match its record, its camera is the
// game's, and no bought kit's file is ever in the repository. All of it runs in plain Node, without Blender or the kit.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { AZIMUTH_DEGREES, ELEVATION_DEGREES } from "../../src/meadow-stage.ts";
import { checkFlattened, loadFlatten, type Flattened } from "./checks.ts";
import { openChrome } from "../render/chrome.ts";
import { kitFiles } from "./kit-guard.ts";

const art = fileURLToPath(new URL("..", import.meta.url));

test("the kit guard names a bought kit's raw files and passes the factory's own", () => {
  const kit = [
    "Pine_Forest_Kit.blend",
    "packages/x/Pine_Forest_Trees.fbx",
    "a/b/model.blend1",
    "Textures_Pine_Forest_Kit.zip",
    "art/Pine_Rocks_01_BaseColor.tga",
    "art/Pine_Branches_Normal.png",
    "assets/pine-01.glb",
    "spike/dressing-kit.glb",
    "Rock_01.gltf",
    "kit/Rock_04.obj",
  ];
  const ours = [
    "packages/look-and-sound/art/assets/pine/pine-sculta.glb",
    "packages/look-and-sound/art/assets/bee/bee-blender.glb",
    "docs/art-factory/head-to-head/blender/rabbit.glb",
    "packages/look-and-sound/art/flattened/proxies.glb",
    "packages/look-and-sound/art/flattened/pine-01-colour.webp",
    "packages/look-and-sound/art/flatten/flatten.py",
    "README.md",
  ];
  assert.deepEqual(kitFiles([...kit, ...ours]), kit);
});

test("no bought kit's file is tracked or staged in the repository", () => {
  const root = spawnSync("git", ["rev-parse", "--show-toplevel"], { cwd: art, encoding: "utf8" }).stdout.trim();
  const git = (args: string[]): string[] => {
    const run = spawnSync("git", args, { cwd: root, encoding: "utf8" });
    assert.equal(run.status, 0, run.stderr);
    return run.stdout.split("\n").filter((line) => line !== "");
  };
  const found = kitFiles([...new Set([...git(["ls-files"]), ...git(["diff", "--cached", "--name-only"])])]);
  assert.deepEqual(found, [], `kit files in the repository: ${found.join(", ")}`);
});

test("the flattening camera is the game's camera", () => {
  const { config } = loadFlatten(art);
  assert.deepEqual(config.camera, { elevation: ELEVATION_DEGREES, azimuth: AZIMUTH_DEGREES });
});

test("it flattens every piece the meadow uses", () => {
  const { config } = loadFlatten(art);
  const objects = config.pieces.flatMap((piece) => piece.objects).sort();
  const wanted = [
    ...[1, 2, 3, 4].flatMap((n) => [n === 2 ? "Pine-Leaves_02" : `Pine_Leaves_0${n}`, `Pine_Trunk_0${n}`]),
    ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `Rock_0${n}`),
    "Log_01",
    "Log_02",
    ...[1, 2, 3].map((n) => `Fern_0${n}`),
    ...[1, 2, 3].map((n) => `Leafy_Bush_0${n}`),
  ].sort();
  assert.deepEqual(objects, wanted);
});

test("the flattened pictures, proxy shapes and contact sheet match their record", () => {
  assert.deepEqual(checkFlattened(art), []);
});

test("a colour picture's partly covered edge is no brighter than the piece within it: its colour is written once divided by cover", async () => {
  const { folder, record } = loadFlatten(art);
  const flat = JSON.parse(readFileSync(record, "utf8")) as Flattened;
  const browser = await openChrome("/usr/bin/google-chrome");
  try {
    const page = await browser.newPage();
    const washed: string[] = [];
    for (const piece of flat.pieces) {
      // Read in the browser, as the game does: straight alpha. Only what the game draws counts, half covered or more: a
      // canvas holds the colour of an almost clear pixel too roughly to judge.
      const { edge, brightest } = await page.evaluate(async (picture) => {
        const blob = await (await fetch(`data:image/webp;base64,${picture}`)).blob();
        const bitmap = await createImageBitmap(blob, { premultiplyAlpha: "none", colorSpaceConversion: "none" });
        const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d")!;
        context.drawImage(bitmap, 0, 0);
        const rgba = context.getImageData(0, 0, bitmap.width, bitmap.height).data;
        const inside: number[] = [];
        const edges: number[] = [];
        for (let k = 0; k < rgba.length; k += 4) {
          if (rgba[k + 3]! < 128) continue;
          (rgba[k + 3] === 255 ? inside : edges).push((rgba[k]! + rgba[k + 1]! + rgba[k + 2]!) / 3);
        }
        inside.sort((a, b) => a - b);
        return { edge: edges.reduce((sum, value) => sum + value, 0) / edges.length, brightest: inside[Math.floor(inside.length * 0.99)]! };
      }, readFileSync(path.join(folder, piece.files.colour.file)).toString("base64"));
      if (!(edge <= brightest)) washed.push(`${piece.id}: its edge averages ${edge.toFixed(0)}, its piece's brightest is ${brightest.toFixed(0)}`);
    }
    assert.deepEqual(washed, []);
  } finally {
    await browser.close();
  }
});
