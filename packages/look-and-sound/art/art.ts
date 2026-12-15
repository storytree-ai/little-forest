// The art factory's command line (guide.md says when to use each):
//   pnpm art make <id>      run assets/<id>/make.py in headless Blender, write <id>.glb, and record its hash and
//                           triangle counts in asset.json
//   pnpm art check [<id>]   the deterministic checks `pnpm test` runs, for one asset or all
//   pnpm art render <id>    its renders: close-up, game scale, silhouette, beside the line-up, and a herd in the game
//   pnpm art lineup         the line-up of accepted assets, into reference/
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { checkAsset, findAssets, loadFactory, sha256, triangleCounts, type AssetRecord } from "./check/checks.ts";

const art = path.dirname(fileURLToPath(import.meta.url));
const [command, id] = process.argv.slice(2);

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

function make(id: string | undefined): void {
  const folder = folderOf(id);
  const record = readRecord(folder);
  const glb = path.join(folder, record.glb.file);
  const blender = process.env.BLENDER ?? "blender";
  const run = spawnSync(blender, ["-b", "--factory-startup", "--python", path.join(folder, "make.py"), "--", glb], { encoding: "utf8" });
  if (run.status !== 0 || run.error) fail(`blender failed:\n${run.error?.message ?? ""}${run.stdout}${run.stderr}`);
  const bytes = new Uint8Array(readFileSync(glb));
  record.glb.sha256 = sha256(bytes);
  record.triangles = triangleCounts(bytes);
  writeFileSync(path.join(folder, "asset.json"), `${JSON.stringify(record, null, 2)}\n`);
  console.log(`made ${path.relative(process.cwd(), glb)}: ${bytes.byteLength} bytes, triangles ${JSON.stringify(record.triangles)}`);
}

function check(id: string | undefined): void {
  const factory = loadFactory(art);
  const assets = id === undefined ? findAssets(art) : [{ id, dir: folderOf(id) }];
  let failed = false;
  for (const asset of assets) {
    const record = readRecord(asset.dir);
    const problems = checkAsset({ id: asset.id, record, glb: new Uint8Array(readFileSync(path.join(asset.dir, record.glb.file))) }, factory);
    failed ||= problems.length > 0;
    console.log(problems.length === 0 ? `${asset.id}: every check passes` : problems.join("\n"));
  }
  if (failed) process.exit(1);
}

async function render(views: { id?: string; lineup: boolean }): Promise<void> {
  const { shoot } = await import("./render/shoot.ts");
  await shoot(art, views);
}

switch (command) {
  case "make":
    make(id);
    break;
  case "check":
    check(id);
    break;
  case "render":
    folderOf(id);
    await render({ id, lineup: false });
    break;
  case "lineup":
    await render({ lineup: true });
    break;
  default:
    fail("pnpm art make|check|render <id>, or pnpm art lineup");
}
