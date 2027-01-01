// The art factory's command line (guide.md says when to use each):
//   pnpm art make <id> [blender|sculta]
//                           make both versions (or one): assets/<id>/make.py in headless Blender and
//                           assets/<id>/make.sculta in Sculta, write each version's GLB, and record its hash and
//                           triangle counts in asset.json
//   pnpm art check [<id>]   the deterministic checks `pnpm test` runs, on both versions, for one asset or all
//                           (all: the painted scenery and the locked girl's files too)
//   pnpm art render <id>    its renders: each version close-up, at game scale, as a silhouette and in a herd in the
//                           game (a plant at meadow density); both side by side, close up and at game scale; with
//                           growth states, every state of both in rows, close up and at game scale, and every state
//                           of each in a row beside the rabbit; for modular scenery with a layout, each version
//                           framing a meadow and in a straight run; its drawn version beside the line-up
//   pnpm art flatten [<piece> ...]
//                           on the Mint box (Blender and the bought pine kit): flattens the kit's pieces at the game's
//                           camera to colour, normal and depth pictures, builds each its own proxy shape, makes the
//                           ground, and draws a contact sheet and a scene, into flattened/ (flatten/flatten.json says
//                           which pieces; ADR-0031)
//   pnpm art lineup         the line-up of accepted assets in every state, each its drawn version, the small ones
//                           closer, and an in-game scene mixing them, into reference/
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { checkAsset, findAssets, loadFactory, sha256, TOOLS, triangleCounts, type AssetRecord, type Tool } from "./check/checks.ts";
import { checkGirl, checkSkeletons } from "./check/girl.ts";
import { checkFlattened } from "./flatten/checks.ts";
import { flatten } from "./flatten/flatten.ts";
import { makeSculta } from "./sculta/lf_art.ts";

const art = path.dirname(fileURLToPath(import.meta.url));
const [command, id, only, ...rest] = process.argv.slice(2);

function folderOf(id: string | undefined): string {
  if (id === undefined || !/^[a-z0-9-]+$/.test(id)) fail(`name an asset id (lowercase, dashes): pnpm art ${command} <id>`);
  const folder = path.join(art, "assets", id);
  if (!existsSync(path.join(folder, "asset.json"))) fail(`no assets/${id}/asset.json`);
  return folder;
}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

function readRecord(folder: string): AssetRecord {
  return JSON.parse(readFileSync(path.join(folder, "asset.json"), "utf8")) as AssetRecord;
}

function make(id: string | undefined, only: string | undefined): void {
  const folder = folderOf(id);
  if (only !== undefined && !(TOOLS as readonly string[]).includes(only)) fail(`make one of ${TOOLS.join(", ")}, or both by naming neither`);
  const record = readRecord(folder);
  for (const tool of TOOLS.filter((tool) => only === undefined || tool === only)) {
    const version = record.versions[tool];
    const glb = path.join(folder, version.glb.file);
    const bytes = MAKERS[tool](path.join(folder, version.make), glb, record);
    version.glb.sha256 = sha256(bytes);
    version.triangles = triangleCounts(bytes);
    console.log(`made ${path.relative(process.cwd(), glb)}: ${bytes.byteLength} bytes, triangles ${JSON.stringify(version.triangles)}`);
  }
  writeFileSync(path.join(folder, "asset.json"), `${JSON.stringify(record, null, 2)}\n`);
}

const MAKERS: Record<Tool, (script: string, glb: string, record: AssetRecord) => Uint8Array> = {
  blender(script, glb) {
    const blender = process.env.BLENDER ?? "blender";
    // Blender exits 0 when the script raises unless told otherwise, and the GLB an earlier make left would then pass
    // for a new one: so ask for a failing exit, and clear the old GLB first.
    rmSync(glb, { force: true });
    const run = spawnSync(blender, ["-b", "--factory-startup", "--python-exit-code", "1", "--python", script, "--", glb], { encoding: "utf8" });
    if (run.status !== 0 || run.error) fail(`blender failed:\n${run.error?.message ?? ""}${run.stdout}${run.stderr}`);
    if (!existsSync(glb)) fail(`blender wrote no ${path.basename(glb)}:\n${run.stdout}${run.stderr}`);
    return new Uint8Array(readFileSync(glb));
  },
  sculta(script, glb, record) {
    const bytes = makeSculta(readFileSync(script, "utf8"), record, loadFactory(art));
    writeFileSync(glb, bytes);
    return bytes;
  },
};

function check(id: string | undefined): void {
  const factory = loadFactory(art);
  const assets = id === undefined ? findAssets(art) : [{ id, dir: folderOf(id) }];
  let failed = false;
  for (const asset of assets) {
    const record = readRecord(asset.dir);
    const glbs = Object.fromEntries(
      TOOLS.flatMap((tool) => {
        const file = record.versions?.[tool]?.glb.file;
        return file !== undefined && existsSync(path.join(asset.dir, file)) ? [[tool, new Uint8Array(readFileSync(path.join(asset.dir, file)))]] : [];
      }),
    );
    const problems = checkAsset({ id: asset.id, record, glbs }, factory);
    failed ||= problems.length > 0;
    console.log(problems.length === 0 ? `${asset.id}: every check passes` : problems.join("\n"));
  }
  if (id === undefined) {
    const girl = [...checkGirl(path.join(art, "girl"), path.join(art, "..", "credits.json")), ...checkSkeletons(path.join(art, "../../.."))];
    for (const [name, problems] of Object.entries({ flattened: checkFlattened(art), girl })) {
      failed ||= problems.length > 0;
      console.log(problems.length === 0 ? `${name}: every check passes` : problems.join("\n"));
    }
  }
  if (failed) process.exit(1);
}

async function render(views: { id?: string; lineup: boolean }): Promise<void> {
  const { shoot } = await import("./render/shoot.ts");
  await shoot(art, views);
}

switch (command) {
  case "make":
    make(id, only);
    break;
  case "check":
    check(id);
    break;
  case "render":
    folderOf(id);
    await render({ id, lineup: false });
    break;
  case "flatten":
    flatten(art, [id, only, ...rest].filter((piece) => piece !== undefined));
    break;
  case "lineup":
    await render({ lineup: true });
    break;
  default:
    fail("pnpm art make <id> [blender|sculta], pnpm art check|render <id>, pnpm art flatten [<piece> ...], or pnpm art lineup");
}
