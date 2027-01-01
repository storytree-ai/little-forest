// The checks over the girl Mick locked (ADR-0061): her files are the locked ones, byte for byte; every movement of hers
// says where it came from, and is credited if it came from a recording; and no other model has a skeleton.
// Run by `pnpm test` and `pnpm art check`.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { sha256 } from "./checks.ts";
import { parseGlb, type Gltf } from "./glb.ts";

/** The locked list itself, as it was when Mick locked her. A change to her is a new version, which he locks. */
const LOCKED_LIST = "e3fd5c7d04ecf538bff986af2e070dd76bcfd7ad3d77f76c96582c7d23260140";

/** The locked files kept in the repository. The list names more: girl/README.md says which were left out, and why. */
const KEPT = [
  "girl.vrm",
  "girl.json",
  "movements/stand.json",
  "movements/skip.json",
  "movements/happy.json",
  "movements/jump.json",
  "movements/sit.json",
  "make/make_girl.py",
  "make/export_vrm.py",
  "make/look.py",
  "make/sheet.py",
  "make/girl.sh",
  "make/vrm.sh",
];

/**
 * What has changed since in the files she was locked with, each on Mick's word, with its checksum. On 1 January 2027, asked about the
 * mended run, the walk with her head up and the calmer wind on her dress, he said "Use all three". The run and walk of the locked
 * list stay out.
 */
const CHANGED: Readonly<Record<string, string>> = {
  "movements/run.json": "a102a6aa8f7d3b029f263244e957e230cbd1d7ce822c9b90ca69850319fdfa7c",
  "movements/walk.json": "974a073787b3b779dd7b2f3cd402fcfe95536f4d7bfc93d510299ceb6206a9a5",
  "look/wind.js": "3b5da3a7ec522116a078c584bf62d7a7ccc5a6c85104fc28756f550eca2ec545",
};

/** The one model allowed a skeleton, from the repository's root. */
const HER_MODEL = "packages/look-and-sound/art/girl/girl.vrm";

/** The licences a public repository may hold, as for the sounds: free to share, or free to share with a credit. */
const LICENCES = ["CC0-1.0", "CC-BY-4.0", "CC-BY-3.0"];

/** Where a movement came from: a recording of a work in the credits file, or posed on her skeleton for the game. */
type Movement = { from: string; recording: string } | { posed: string };

interface Work {
  licence?: string;
  credit?: string;
}

const said = (value: unknown): value is string => typeof value === "string" && value.trim() !== "";

/** Every problem with her files, in the folder `girl`, and her movements' credits, in the file `credits`. */
export function checkGirl(girl: string, credits: string): string[] {
  return [...checkLocked(girl), ...checkMovements(girl, credits)];
}

function checkLocked(girl: string): string[] {
  const list = readFileSync(path.join(girl, "SHA256SUMS"));
  if (sha256(list) !== LOCKED_LIST) return ["locked: SHA256SUMS: it is not the list Mick's locked girl came with"];
  const sums = new Map(list.toString().trim().split("\n").map((line) => {
    const [sum, file] = line.split(" *./") as [string, string];
    return [file, sum];
  }));
  return [...KEPT, ...Object.keys(CHANGED)].flatMap((file) => {
    if (!existsSync(path.join(girl, file))) return [`locked: ${file}: it is missing`];
    return sha256(readFileSync(path.join(girl, file))) === (CHANGED[file] ?? sums.get(file)) ? [] : [`locked: ${file}: it is not the file Mick locked; a change to her is a new version, which he locks (ADR-0061)`];
  });
}

function checkMovements(girl: string, credits: string): string[] {
  const movements = JSON.parse(readFileSync(path.join(girl, "movements.json"), "utf8")) as Record<string, Partial<Movement>>;
  const { works } = JSON.parse(readFileSync(credits, "utf8")) as { works: Record<string, Work> };
  const files = readdirSync(path.join(girl, "movements")).sort();
  const problems = Object.keys(movements).filter((file) => !files.includes(file) && ![...KEPT, ...Object.keys(CHANGED)].includes(`movements/${file}`)).map((file) => `movement: ${file}: movements.json names it, but there is no such file`);
  for (const file of files) {
    const movement = movements[file] ?? {};
    if ("posed" in movement && said(movement.posed)) continue;
    if (!("from" in movement) || !said(movement.from) || !said(movement.recording)) {
      problems.push(`movement: ${file}: movements.json does not name the recording it came from, or say it was posed for the game`);
      continue;
    }
    const work = works[movement.from];
    if (work === undefined || !said(work.credit)) problems.push(`credit: ${file}: credits.json has no credit for "${movement.from}"`);
    else if (!LICENCES.includes(work.licence ?? "")) problems.push(`credit: ${file}: "${movement.from}" is under ${work.licence}, not one of ${LICENCES.join(", ")}`);
  }
  return problems;
}

/** Every model file under the repository's `root` with a skeleton that is not hers. */
export function checkSkeletons(root: string): string[] {
  return modelsIn(root)
    .filter((file) => file !== HER_MODEL && (readModel(path.join(root, file)).skins?.length ?? 0) > 0)
    .map((file) => `skeleton: ${file}: only the girl may have one (ADR-0061); everything else moves by its named parts`);
}

function modelsIn(root: string, folder = ""): string[] {
  return readdirSync(path.join(root, folder), { withFileTypes: true })
    .filter((entry) => !entry.name.startsWith(".") && entry.name !== "node_modules" && entry.name !== "dist")
    .flatMap((entry) => {
      const file = path.posix.join(folder, entry.name);
      if (entry.isDirectory()) return modelsIn(root, file);
      return /\.(glb|gltf|vrm)$/i.test(entry.name) ? [file] : [];
    })
    .sort();
}

function readModel(file: string): Gltf {
  const bytes = readFileSync(file);
  return /\.gltf$/i.test(file) ? (JSON.parse(bytes.toString()) as Gltf) : parseGlb(new Uint8Array(bytes)).json;
}
