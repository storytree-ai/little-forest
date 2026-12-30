// `pnpm art flatten [<piece id> ...]`: flattens the bought pine kit's pieces at the game's camera, makes the ground,
// and draws the contact sheet and scene, into art/flattened/ with its record flattened.json (ADR-0031). It needs
// Blender and the kit, so it runs on the Mint box; the checks on what it wrote run anywhere. Naming pieces remakes only
// those (the ground, the proxy shapes and the sheets are always remade).
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import path from "node:path";

import { sha256 } from "../check/checks.ts";
import { loadFlatten, type FlatPiece, type Flattened, type Picture } from "./checks.ts";

type Rendered = Omit<FlatPiece, "files">;

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

export function flatten(art: string, only: string[]): void {
  const { config, folder, record } = loadFlatten(art);
  const unknown = only.filter((id) => !config.pieces.some((piece) => piece.id === id));
  if (unknown.length > 0) fail(`flatten.json has no ${unknown.join(", ")}`);
  const kit = process.env.LF_KIT ?? config.kit.box.replace(/^~/, homedir());
  const blend = path.join(kit, config.kit.blend);
  if (!existsSync(blend)) {
    fail(`no ${blend}. Fetch the kit from the private bucket (never into this repository):\n  gcloud storage cp -r "${config.kit.bucket}" ${path.dirname(kit)}/\nor name its folder with LF_KIT=<folder>`);
  }
  const blender = process.env.BLENDER ?? "blender";
  const here = path.join(art, "flatten");
  const configPath = path.join(here, "flatten.json");
  // The scratch folder holds the renders' raw layers; it is outside the repository and removed after.
  const scratch = mkdtempSync(path.join(tmpdir(), "lf-flatten-"));
  mkdirSync(folder, { recursive: true });
  const run = (args: string[]) => {
    const done = spawnSync(blender, ["-b", ...args], { encoding: "utf8", maxBuffer: 1 << 28 });
    const said = `${done.stdout ?? ""}${done.stderr ?? ""}`;
    if (done.status !== 0 || done.error) fail(`blender failed:\n${done.error?.message ?? ""}${said}`);
    for (const line of said.split("\n")) if (/^(flattened|wrote|made|render device)/.test(line)) console.log(line);
  };
  try {
    run([blend, "--python-exit-code", "1", "--python", path.join(here, "flatten.py"), "--", configPath, folder, scratch, ...only]);
    const previous: Flattened | undefined = existsSync(record) ? (JSON.parse(readFileSync(record, "utf8")) as Flattened) : undefined;
    const rendered = JSON.parse(readFileSync(path.join(scratch, "pieces.json"), "utf8")) as Rendered[];
    const pieces = config.pieces.flatMap((want) => {
      const piece = rendered.find((r) => r.id === want.id) ?? previous?.pieces.find((p) => p.id === want.id);
      if (piece === undefined) fail(`${want.id} has never been flattened: run pnpm art flatten with no ids`);
      const { files: _, ...rest } = piece as FlatPiece;
      return [rest];
    });
    writeFileSync(path.join(scratch, "pieces.json"), JSON.stringify(pieces));
    run(["--factory-startup", "--python-exit-code", "1", "--python", path.join(here, "ground.py"), "--", configPath, folder]);
    run(["--factory-startup", "--python-exit-code", "1", "--python", path.join(here, "sheet.py"), "--", configPath, folder, scratch]);

    const picture = (file: string): Picture => ({ file, sha256: sha256(new Uint8Array(readFileSync(path.join(folder, file)))) });
    const side = config.ground.cells * config.ground.pixelsPerCell;
    const flat: Flattened = {
      about: `The bought ${config.kit.name}'s pieces flattened at the game's camera by pnpm art flatten (ADR-0031): pictures and the factory's own proxy shapes only, never a kit file. Made by flatten/; do not edit by hand.`,
      camera: config.camera,
      pixelsPerCell: config.pixelsPerCell,
      pieces: pieces.map((piece) => ({
        ...piece,
        files: { colour: picture(`${piece.id}-colour.webp`), normal: picture(`${piece.id}-normal.webp`), depth: picture(`${piece.id}-depth.webp`) },
      })),
      proxies: { ...picture("proxies.glb"), meshes: config.pieces.map((piece) => piece.id) },
      ground: { cells: config.ground.cells, pixelsPerCell: config.ground.pixelsPerCell, pixels: [side, side], files: { colour: picture("ground-colour.webp"), normal: picture("ground-normal.webp") } },
      sheets: { contact: picture("contact-sheet.png"), scene: picture("scene.webp") },
    };
    writeFileSync(record, `${JSON.stringify(flat, null, 2)}\n`);
    console.log(`wrote ${path.relative(process.cwd(), record)}: ${flat.pieces.length} pieces, the ground, the proxy shapes and the sheets`);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}
