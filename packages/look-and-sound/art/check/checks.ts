// The art factory's gate: deterministic checks over each committed GLB and its asset.json, run by `pnpm test` with no
// Blender (CI has none). Eyes advise; these decide. Each problem starts with its check's name.
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import type { Faces, Layout } from "../render/shots.ts";
import { parseGlb, stateMeshes, type Gltf, type StateMesh } from "./glb.ts";

export type Category = "animal" | "plant" | "tree" | "scenery";
export type Along = "length" | "width" | "height";
export const LIGHTS = ["toon", "smooth"] as const;
export type Light = (typeof LIGHTS)[number];
export const SURFACES = ["faceted", "smooth"] as const;
export type Surface = (typeof SURFACES)[number];

/** Every asset is made in both tools for now (ADR-0026), so their strengths show asset by asset. */
export const TOOLS = ["blender", "sculta"] as const;
export type Tool = (typeof TOOLS)[number];

/** One tool's version of an asset: its make script, its GLB, and the asset session's note on how the tool did. */
export interface Version {
  make: string;
  glb: { file: string; sha256: string };
  triangles: Record<string, number>;
  note: { well: string; badly: string; animates: string };
}

export interface AssetRecord {
  id: string;
  kind: string;
  category: Category;
  states: string[];
  size: { cells: number; along: Along; state?: string };
  /** The version the game draws, the asset session's call by the style sheet until the consistency pass. */
  drawn: Tool;
  versions: Record<Tool, Version>;
  licence: string;
  maker: string;
  status: "draft" | "accepted";
  /** Named moving parts (a bee's "wingl"): each its own mesh, "<state>-<part>", in each state it belongs to, placed
   * in the body's frame (fitted, grounded and centred with its state, never on its own), so the game can move it by
   * transform. A state is held together with its parts: one ceiling, one size, one ground. */
  parts?: string[];
  /** Where a moving part turns, by its mesh's name ("default-head"): a point in cells in the finished body's frame, and
   * the part it hangs on if not the body (ears on a head). One joint serves both tools' versions. */
  joints?: Record<string, { at: number[]; on?: string }>;
  /** The light the game draws it in: the game's banded toon ramp (the default), or the smooth Lambert light the ground
   * and the flattened kit pieces take. Either way its sway is kept. */
  light?: Light;
  /** How its faces are shaded: each flat (the default, the low-poly look the first assets were made in), or smooth, one
   * facing shared at each corner, so its shape reads as one clear round form (the style sheet's look, ADR-0045 D1). Both
   * tools' libraries read it here. A smooth asset takes the smooth light. */
  surface?: Surface;
  /** How modular scenery tiles (render/shots.ts), so the renderer can frame a meadow with it. */
  layout?: Layout;
  /** Which way each flat state faces (render/shots.ts), so the renderer shows it face on. */
  faces?: Faces;
}

export interface Palette {
  /** The meadow stage's own ground colours. */
  meadow: string[];
  /** The colours of Mick's two pictures of 0.2's pine-kit forest, the family assets are retuned toward. */
  kit?: string[];
  colours: Record<string, string>;
}

export interface Style {
  facetArea: number;
  /** Degrees: on a smooth asset, two faces that meet more sharply than this keep the edge between them. */
  crease: number;
  ceilings: Record<Category, number>;
  sizes: Record<string, { cells: number; along: Along }>;
  /** Each kind's category, so its ceiling is set before anyone models it. */
  categories: Record<string, Category>;
  tolerance: { size: number; ground: number; middle: number };
}

export interface Factory {
  palette: Palette;
  style: Style;
}

export function loadFactory(art: string): Factory {
  return {
    palette: JSON.parse(readFileSync(path.join(art, "palette.json"), "utf8")) as Palette,
    style: JSON.parse(readFileSync(path.join(art, "style.json"), "utf8")) as Style,
  };
}

/** Every asset, found by its folder alone (assets/<id>/asset.json), so a new asset edits no shared file. */
export function findAssets(art: string): { id: string; dir: string }[] {
  const assets = path.join(art, "assets");
  if (!existsSync(assets)) return [];
  return readdirSync(assets, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(path.join(assets, entry.name, "asset.json")))
    .map((entry) => ({ id: entry.name, dir: path.join(assets, entry.name) }))
    .sort((a, b) => a.id.localeCompare(b.id));
}

export function sha256(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

export function triangleCounts(glb: Uint8Array): Record<string, number> {
  return Object.fromEntries(stateMeshes(parseGlb(glb)).map((state) => [state.name, trianglesOf(state)]));
}

/** How far outside its part's box a joint may be, as a share of the asset's size. */
const JOINT_REACH = 0.1;

const AXIS: Record<Along, number> = { length: 0, height: 1, width: 2 };

/** Every check over an asset's record and each tool's GLB (glbs by tool; a missing one is a problem). */
export function checkAsset(asset: { id: string; record: AssetRecord; glbs: Partial<Record<Tool, Uint8Array>> }, factory: Factory): string[] {
  const { id, record, glbs } = asset;
  const { style } = factory;
  const problems: string[] = [];
  const problem = (check: string, message: string) => problems.push(`${check}: ${id}: ${message}`);

  // The record.
  if (record.id !== id) problem("record", `asset.json's id is "${record.id}", not its folder's name`);
  if (!(record.category in style.ceilings)) problem("record", `category "${record.category}" is not one of ${Object.keys(style.ceilings).join(", ")}`);
  if (record.status !== "draft" && record.status !== "accepted") problem("record", `status "${record.status}" is neither draft nor accepted`);
  if (!Array.isArray(record.states) || record.states.length === 0) problem("record", "it names no states");
  if (record.light !== undefined && !(LIGHTS as readonly string[]).includes(record.light)) problem("record", `light is "${record.light}", not one of ${LIGHTS.join(", ")}`);
  if (record.surface !== undefined && !(SURFACES as readonly string[]).includes(record.surface)) problem("record", `surface is "${record.surface}", not one of ${SURFACES.join(", ")}`);
  if (record.surface === "smooth" && record.light !== "smooth") problem("record", 'a smooth surface takes the scenery\'s soft light: name "light": "smooth" too');
  if (record.parts !== undefined) {
    if (!Array.isArray(record.parts)) problem("record", "parts is not a list of names");
    else for (const part of record.parts) {
      if (typeof part !== "string" || !/^[a-z]+$/.test(part)) problem("record", `part "${part}" is not a lowercase name`);
      else if (record.states?.some((state) => record.states.includes(partMesh(state, part)))) problem("record", `part "${part}" makes a mesh name that is also a state`);
    }
  }
  if (record.joints !== undefined) problems.push(...checkJoints(record).map((message) => `record: ${id}: ${message}`));
  if (record.faces !== undefined) {
    if (typeof record.faces !== "object" || record.faces === null || Array.isArray(record.faces)) problem("record", "faces is not a way to face for each flat state");
    else for (const [state, way] of Object.entries(record.faces)) {
      if (!record.states?.includes(state)) problem("record", `faces names "${state}", which is not one of its states`);
      if (way !== "+X" && way !== "+Z") problem("record", `state "${state}" faces "${way}", neither +X nor +Z`);
    }
  }
  const table = style.sizes[record.kind];
  if (table !== undefined && (table.cells !== record.size?.cells || table.along !== record.size?.along)) {
    problem("record", `the style sheet sizes a ${record.kind} at ${table.cells} cells along its ${table.along}, not ${record.size?.cells} along its ${record.size?.along}`);
  }
  const category = style.categories[record.kind];
  if (category !== undefined && category !== record.category) problem("record", `the style sheet makes a ${record.kind} ${category}, not ${record.category}`);
  const versions = record.versions ?? ({} as Partial<AssetRecord["versions"]>);
  for (const tool of TOOLS) if (versions[tool] === undefined) problem("record", `it has no ${tool} version; every asset is made in both tools`);
  if (!(TOOLS as readonly string[]).includes(record.drawn)) problem("record", `drawn is "${record.drawn}", not one of ${TOOLS.join(", ")}`);
  if (record.layout !== undefined) {
    for (const role of ["run", "corner", "opening"] as const) {
      const state = record.layout[role];
      if (!record.states?.includes(state)) problem("layout", `its ${role} "${state}" is not one of its states`);
      else if (!(record.layout.pitch?.[state]! > 0)) problem("layout", `its ${role} "${state}" has no pitch in cells`);
    }
  }
  if (problems.length > 0) return problems;

  for (const tool of TOOLS) problems.push(...checkVersion(`${id} (${tool})`, record, record.versions[tool], glbs[tool], factory));
  return problems;
}

function checkJoints(record: AssetRecord): string[] {
  const { joints } = record;
  if (typeof joints !== "object" || joints === null || Array.isArray(joints)) return ["joints is not a joint for each part's mesh"];
  const problems: string[] = [];
  for (const [name, joint] of Object.entries(joints)) {
    const state = record.states?.find((state) => record.parts?.some((part) => name === partMesh(state, part)));
    if (state === undefined) {
      problems.push(`joints names "${name}", which is no part's mesh ("<state>-<part>")`);
      continue;
    }
    if (!Array.isArray(joint?.at) || joint.at.length !== 3 || !joint.at.every(Number.isFinite)) problems.push(`joint "${name}" is not at three numbers, in cells`);
    // What it hangs on, link by link, ends at the body.
    const passed = new Set([name]);
    for (let on = joint?.on; on !== undefined; on = joints[partMesh(state, on)]?.on) {
      const mesh = partMesh(state, on);
      if (!record.parts!.includes(on)) problems.push(`joint "${name}" hangs on "${on}", which is not one of its parts`);
      else if (passed.has(mesh)) problems.push(`joint "${name}" hangs on "${on}", and so comes round to itself`);
      else {
        passed.add(mesh);
        continue;
      }
      break;
    }
  }
  return problems;
}

function checkVersion(label: string, record: AssetRecord, version: Version, glb: Uint8Array | undefined, factory: Factory): string[] {
  const { palette, style } = factory;
  const problems: string[] = [];
  const problem = (check: string, message: string) => problems.push(`${check}: ${label}: ${message}`);

  for (const part of ["well", "badly", "animates"] as const) {
    if (typeof version.note?.[part] !== "string" || version.note[part].trim() === "") problem("note", `its note says nothing on ${part === "animates" ? "how it animates" : `what it did ${part}`}`);
  }
  if (glb === undefined) {
    problem("glb", `${version.glb.file} is missing`);
    return problems;
  }
  if (sha256(glb) !== version.glb.sha256) problem("hash", `${version.glb.file}'s sha256 is ${sha256(glb)}, asset.json says ${version.glb.sha256}`);

  let gltf: Gltf;
  let states: StateMesh[];
  try {
    const parsed = parseGlb(glb);
    gltf = parsed.json;
    states = stateMeshes(parsed);
  } catch (error) {
    problem("glb", `cannot be read: ${(error as Error).message}`);
    return problems;
  }

  // What the GLB holds: named states and their named parts, one material, corner colours, nothing else.
  const meshes = states;
  const parts = record.parts ?? [];
  const names = meshes.map((mesh) => mesh.name).sort();
  const bodies = names.filter((name) => record.states.includes(name));
  if (bodies.join() !== [...record.states].sort().join()) problem("states", `the GLB's states are [${bodies.join(", ")}], asset.json says [${record.states.join(", ")}]`);
  const strays = names.filter((name) => !record.states.includes(name) && !record.states.some((state) => parts.some((part) => name === partMesh(state, part))));
  if (strays.length > 0) problem("states", `the GLB's meshes [${strays.join(", ")}] are neither states nor named parts of one (asset.json's parts: [${parts.join(", ")}])`);
  for (const part of parts) {
    if (!record.states.some((state) => names.includes(partMesh(state, part)))) problem("states", `part "${part}" is in no state's meshes ("<state>-${part}")`);
  }
  // A joint sits in its part or just by it, so a part never swings about a point far off.
  for (const [name, { at, on }] of Object.entries(record.joints ?? {})) {
    const mesh = meshes.find((mesh) => mesh.name === name);
    const state = record.states.find((state) => parts.some((part) => name === partMesh(state, part)))!;
    if (mesh === undefined) problem("joints", `the GLB has no mesh ${name} for its joint`);
    else {
      const { min, max } = bounds(mesh);
      const by = record.size.cells * JOINT_REACH;
      const said = (corner: number[]) => corner.map((value) => value.toFixed(3)).join(", ");
      if (at.some((value, c) => value < min[c]! - by || value > max[c]! + by)) problem("joints", `the joint of ${name} is at (${said(at)}), away from the part, which fills (${said(min)}) to (${said(max)})`);
    }
    if (on !== undefined && !names.includes(partMesh(state, on))) problem("joints", `${name} hangs on ${partMesh(state, on)}, which the GLB has not got`);
  }
  if ((gltf.images?.length ?? 0) + (gltf.textures?.length ?? 0) + (gltf.samplers?.length ?? 0) > 0) problem("textures", "it carries textures or images; colour comes from the corners only");
  const primitives = (gltf.meshes ?? []).flatMap((mesh) => mesh.primitives);
  if (primitives.some((primitive) => Object.keys(primitive.attributes).some((name) => name.startsWith("TEXCOORD")))) problem("textures", "it carries UVs; colour comes from the corners only");
  if ((gltf.materials?.length ?? 0) !== 1 || primitives.some((primitive) => primitive.material !== 0)) problem("material", `it has ${gltf.materials?.length ?? 0} materials; one, used by every mesh, is the rule`);
  if ((gltf.animations?.length ?? 0) + (gltf.skins?.length ?? 0) > 0) problem("motion", "it carries animations or skins; motion is by instance transforms and _SWAY");
  for (const node of gltf.nodes ?? []) {
    if (node.translation || node.rotation || node.scale || node.matrix || node.children) problem("states", `node "${node.name}" has a transform or children; the library applies them`);
  }
  if (primitives.some((primitive) => primitive.mode !== undefined && primitive.mode !== 4)) problem("states", "a mesh is not drawn as triangles");

  const allowed = Object.entries(palette.colours).map(([name, hex]) => ({ name, rgb: hexToBytes(hex) }));
  const ceiling = style.ceilings[record.category];
  for (const mesh of meshes) {
    if (version.triangles?.[mesh.name] !== trianglesOf(mesh)) problem("triangles", `mesh ${mesh.name} has ${trianglesOf(mesh)} triangles, asset.json says ${version.triangles?.[mesh.name]}`);
  }
  // Each state together with its parts, as the game draws it.
  for (const body of meshes.filter((mesh) => record.states.includes(mesh.name))) {
    const withParts = meshes.filter((mesh) => mesh === body || parts.some((part) => mesh.name === partMesh(body.name, part)));
    const state: StateMesh = {
      name: body.name,
      positions: withParts.flatMap((mesh) => mesh.positions),
      colours: withParts.flatMap((mesh) => mesh.colours),
      normals: withParts.flatMap((mesh) => mesh.normals),
      triangles: withParts.flatMap((mesh) => mesh.triangles),
    };
    const triangles = trianglesOf(state);
    if (triangles > ceiling) problem("budget", `state ${state.name}${withParts.length > 1 ? " with its parts" : ""} has ${triangles} triangles, over the ${record.category} ceiling of ${ceiling}`);

    const rounded = roundedFaces(state);
    if (record.surface === "smooth" && rounded === 0) problem("surface", `state ${state.name}'s faces are all flat, though asset.json says it is smooth: make it again`);
    if (record.surface !== "smooth" && rounded > 0) problem("surface", `${rounded} of state ${state.name}'s faces are rounded, though asset.json does not name "surface": "smooth"`);

    if (state.colours.some((colour) => colour === undefined)) {
      problem("colours", `state ${state.name} has a mesh with no corner colours`);
      continue;
    }
    const strangers = new Set<string>();
    const used = new Map<string, number[]>();
    state.colours.forEach((colour, p) => {
      for (let i = 0; i < colour!.count; i += 1) {
        const rgb = [0, 1, 2].map((c) => Math.round(linearToSrgb(colour!.get(i, c)) * 255));
        const match = allowed.find((entry) => entry.rgb.every((value, c) => Math.abs(value - rgb[c]!) <= 1));
        if (match === undefined) strangers.add(`#${rgb.map((value) => value.toString(16).padStart(2, "0")).join("")}`);
        else {
          if (!used.has(match.name)) used.set(match.name, []);
          used.get(match.name)!.push(p, i);
        }
      }
    });
    if (strangers.size > 0) problem("palette", `state ${state.name} uses colours not in palette.json: ${[...strangers].slice(0, 5).join(", ")}`);

    const box = bounds(state);
    if (Math.abs(box.min[1]!) > style.tolerance.ground) problem("grounded", `state ${state.name}'s lowest point is at y = ${box.min[1]!.toFixed(3)}, not on the ground at 0`);
    for (const c of [0, 2]) {
      const middle = (box.min[c]! + box.max[c]!) / 2;
      if (Math.abs(middle) > style.tolerance.middle) problem("middle", `state ${state.name}'s origin is ${middle.toFixed(3)} from its middle along ${c === 0 ? "x" : "z"}`);
    }
    if (state.name === (record.size.state ?? record.states[0])) {
      const measured = box.max[AXIS[record.size.along]]! - box.min[AXIS[record.size.along]]!;
      if (Math.abs(measured - record.size.cells) > record.size.cells * style.tolerance.size) problem("size", `state ${state.name} is ${measured.toFixed(3)} cells along its ${record.size.along}, not ${record.size.cells}`);
    }

    // Facing +X: an animal's eyes (each with its shine) sit at its front, either side of its middle. The spirit alone
    // has no eyes, lights or mouth: her whole body's movement expresses her, never a facial feature (ADR-0054 D2-D3).
    const eyes = used.get("eye-dark");
    if (record.category === "animal" && record.kind !== "spirit" && (eyes === undefined || !used.has("shine"))) problem("friendly", `state ${state.name} has no eyes with a shine (eye-dark and shine)`);
    if (eyes !== undefined) {
      let x = 0;
      let z = 0;
      for (let k = 0; k < eyes.length; k += 2) {
        const position = state.positions[eyes[k]!]!;
        x += position.get(eyes[k + 1]!, 0);
        z += position.get(eyes[k + 1]!, 2);
      }
      x /= eyes.length / 2;
      z /= eyes.length / 2;
      const halfLength = (box.max[0]! - box.min[0]!) / 2;
      const halfWidth = (box.max[2]! - box.min[2]!) / 2;
      if (x < halfLength * 0.25 || Math.abs(z) > halfWidth * 0.1) problem("facing", `state ${state.name}'s eyes sit at x ${x.toFixed(3)}, z ${z.toFixed(3)}: it does not face +X`);
    }
  }
  return problems;
}

/** A named part's mesh in a state: "default-wings". */
export function partMesh(state: string, part: string): string {
  return `${state}-${part}`;
}

function trianglesOf(state: StateMesh): number {
  return state.triangles.reduce((sum, indices) => sum + indices.length / 3, 0);
}

/** How many of a state's faces are shaded round: their corners face different ways (with no normals, all are flat). */
export function roundedFaces(state: StateMesh): number {
  let rounded = 0;
  state.triangles.forEach((indices, p) => {
    const normal = state.normals[p];
    if (normal === undefined) return;
    for (let t = 0; t < indices.length; t += 3) {
      const turned = (corner: number) => [0, 1, 2].some((c) => Math.abs(normal.get(indices[t + corner]!, c) - normal.get(indices[t]!, c)) > 0.01);
      if (turned(1) || turned(2)) rounded += 1;
    }
  });
  return rounded;
}

function bounds(state: StateMesh): { min: number[]; max: number[] } {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const position of state.positions) {
    for (let i = 0; i < position.count; i += 1) {
      for (let c = 0; c < 3; c += 1) {
        const value = position.get(i, c);
        min[c] = Math.min(min[c]!, value);
        max[c] = Math.max(max[c]!, value);
      }
    }
  }
  return { min, max };
}

function hexToBytes(hex: string): number[] {
  const value = hex.replace("#", "");
  return [0, 2, 4].map((i) => parseInt(value.slice(i, i + 2), 16));
}

// glTF stores corner colours linear; the palette is sRGB.
function linearToSrgb(value: number): number {
  return value <= 0.0031308 ? value * 12.92 : 1.055 * Math.pow(value, 1 / 2.4) - 0.055;
}
