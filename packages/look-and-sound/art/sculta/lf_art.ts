// The little forest's shared Sculta library, beside blender/lf_art.py: an asset's make.sculta gets the same named
// parts, palette-only colours, facet size and one fixed GLB export as its make.py, so both pass the same checks and
// reach the game through the same seam.
//   pnpm art make <id> sculta     (SCULTA=<command> to run another Sculta than npx's pinned one)
//
// A make.sculta is Sculta-Pipe (Sculta 0.4.7, used as an outside tool: it is GPL-3.0 and nothing of it ships) after
// the prelude lf_art.sculta, with three words of the library's own:
//   paint("fawn")   a palette colour by name: becomes vcolor(...) of its sRGB. A name not in palette.json is an error.
//   facets()        decimates its part to the style sheet's facet size (facetArea), measured on a first run; where the
//                   state's faces would pass its category's ceiling, every facets() part gives way alike.
//   #| sway <part>[,<part>...] <axis> <from> <to>
//                   a line giving those parts' corners a _SWAY weight rising 0 to 1 from <from> to <to> along <axis>
//                   (x, y or z, in the script's own units and axes): what bends, as make.py's sway(...).
// Each named part (a name = ... not starting with _) is one part. A part with no group(...) is in state "default";
// group("bloom") puts it in state bloom. The finish then joins each state's parts into one mesh, fits the size state
// to its cells (scaling every state alike), stands each state on y = 0 with its origin under its middle, gives every
// face its own flat normal (or, if asset.json names the smooth surface, rounds each part's faces into one another), and writes one material and nothing else. A part asset.json names in "parts" (a bee's
// wings) stays its own mesh, "<state>-<part>", moved with its state's body but never grounded or centred on its own.
// Sculta gives no two things one name, so a moving part in more than one state is named after its state in the script,
// "<state>_<part>" with the state's hyphens as underscores: bloom_pink_neck in group("bloom-pink") is that state's neck.
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { partMesh, type AssetRecord, type Factory } from "../check/checks.ts";
import { accessor, parseGlb, writeGlb, type Glb, type Gltf } from "../check/glb.ts";

export const SCULTA_VERSION = "0.4.7";
const PRELUDE = fileURLToPath(new URL("lf_art.sculta", import.meta.url));

/** The make.sculta after the prelude, palette names turned to colours, and each part's facets() to a decimate. */
export function prepare(script: string, factory: Factory, faces?: Record<string, number>): string {
  const painted = script.replace(/paint\(\s*"([^"]*)"\s*\)/g, (_, name: string) => {
    const hex = factory.palette.colours[name];
    if (hex === undefined) throw new Error(`paint("${name}"): not in palette.json; use one of: ${Object.keys(factory.palette.colours).sort().join(", ")}`);
    const rgb = [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(6));
    return `vcolor(color=(${rgb.join(", ")}))`;
  });
  const statements = painted.split(/\n(?=[A-Za-z_]\w*\s*=)/);
  const faceted = statements.map((statement) => {
    if (!statement.includes("facets()")) return statement;
    const name = /^([A-Za-z_]\w*)\s*=/.exec(statement)?.[1];
    if (name === undefined || name.startsWith("_")) throw new Error(`facets() is for a named part: ${statement.split("\n")[0]}`);
    // On the measuring run a part keeps all its faces; flat() leaves it as it is.
    return statement.replaceAll("facets()", faces === undefined ? "flat()" : `decimate(faces=${faces[name]})`);
  });
  return `${readFileSync(PRELUDE, "utf8")}\n${faceted.join("\n")}`;
}

/** Each named part that says facets(), from the script. */
export function facetedParts(script: string): string[] {
  return script
    .split(/\n(?=[A-Za-z_]\w*\s*=)/)
    .filter((statement) => statement.includes("facets()"))
    .map((statement) => /^([A-Za-z_]\w*)\s*=/.exec(statement)![1]!);
}

export interface Sway {
  parts: string[];
  axis: "x" | "y" | "z";
  from: number;
  to: number;
}

export function swayLines(script: string): Sway[] {
  return [...script.matchAll(/^#\|\s*sway\s+(\S+)\s+([xyz])\s+(\S+)\s+(\S+)\s*$/gm)].map((match) => ({
    parts: match[1]!.split(","),
    axis: match[2] as Sway["axis"],
    from: Number(match[3]),
    to: Number(match[4]),
  }));
}

/** A state's parts as Sculta wrote them, in the script's own units, its axes turned Y-up by Sculta's export. */
interface RawPart {
  name: string;
  state: string;
  positions: number[];
  colours: number[];
}

/** Whether a part is its state's moving part of this name: named so, or after its state ("hungry_forel" in hungry). */
function isMoving(part: RawPart, name: string): boolean {
  return part.name === name || part.name === `${part.state.replaceAll("-", "_")}_${name}`;
}

/** Every named part in a GLB Sculta wrote, its node transforms applied, by state (its top-level group). */
export function rawParts(glb: Glb): RawPart[] {
  const { json } = glb;
  const nodes = json.nodes ?? [];
  const parts: RawPart[] = [];
  const visit = (index: number, parent: number[], state: string) => {
    const node = nodes[index]!;
    const world = multiply(parent, local(node));
    if (node.mesh !== undefined) {
      const positions: number[] = [];
      const colours: number[] = [];
      for (const primitive of json.meshes![node.mesh]!.primitives) {
        const position = accessor(glb, primitive.attributes.POSITION!);
        if (primitive.attributes.COLOR_0 === undefined) throw new Error(`part ${node.name} has no colour: end it with paint(...)`);
        const colour = accessor(glb, primitive.attributes.COLOR_0);
        const order = primitive.indices === undefined ? Array.from({ length: position.count }, (_, i) => i) : Array.from(accessor(glb, primitive.indices).raw);
        for (const i of order) {
          const p = [0, 1, 2].map((c) => position.get(i, c));
          for (let r = 0; r < 3; r += 1) positions.push(world[r]! * p[0]! + world[4 + r]! * p[1]! + world[8 + r]! * p[2]! + world[12 + r]!);
          colours.push(colour.get(i, 0), colour.get(i, 1), colour.get(i, 2));
        }
      }
      parts.push({ name: node.name ?? "", state, positions, colours });
    }
    for (const child of node.children ?? []) visit(child, world, state);
  };
  const scene = json.scenes?.[json.scene ?? 0];
  for (const index of scene?.nodes ?? []) {
    const node = nodes[index]!;
    visit(index, IDENTITY, node.mesh === undefined ? node.name ?? "default" : "default");
  }
  return parts;
}

/** How many faces each facets() part gets, per state, from its area on the measuring run. */
export function planFacets(parts: RawPart[], faceted: string[], record: AssetRecord, factory: Factory): Record<string, number> {
  const scale = fitScale(parts, record);
  const ceiling = factory.style.ceilings[record.category];
  const faces: Record<string, number> = {};
  for (const state of new Set(parts.map((part) => part.state))) {
    const inState = parts.filter((part) => part.state === state);
    const wanted = new Map<string, number>();
    let fixed = 0;
    for (const part of inState) {
      if (faceted.includes(part.name)) wanted.set(part.name, Math.max(8, Math.round((area(part.positions) * scale * scale) / factory.style.facetArea)));
      else fixed += part.positions.length / 9;
    }
    const total = [...wanted.values()].reduce((sum, count) => sum + count, 0);
    const give = total + fixed > ceiling ? (ceiling - fixed) / total : 1;
    for (const [name, count] of wanted) faces[name] = Math.floor(count * give);
  }
  return faces;
}

/** The factory's one GLB from Sculta's: a mesh per state, fitted, grounded, centred, flat, palette-exact. */
export function finish(raw: Glb, script: string, record: AssetRecord, factory: Factory): Uint8Array {
  const parts = rawParts(raw);
  const states = [...new Set(parts.map((part) => part.state))];
  const scale = fitScale(parts, record);
  const sways = swayLines(script);
  for (const sway of sways) {
    for (const name of sway.parts) if (!parts.some((part) => part.name === name)) throw new Error(`#| sway names no part "${name}"`);
  }
  const moving = record.parts ?? [];
  for (const name of moving) if (!parts.some((part) => isMoving(part, name))) throw new Error(`asset.json names a part "${name}" the script does not make`);
  const palette = Object.values(factory.palette.colours).map((hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)));

  const json: Gltf & Required<Pick<Gltf, "scenes" | "buffers">> = {
    asset: { generator: `little-forest art/sculta/lf_art.ts on Sculta ${SCULTA_VERSION}`, version: "2.0" },
    scene: 0,
    scenes: [{ nodes: [] }],
    nodes: [],
    meshes: [],
    materials: [{ name: "little-forest", pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1], metallicFactor: 0, roughnessFactor: 0.5 } }],
    accessors: [],
    bufferViews: [],
    buffers: [{ byteLength: 0 }],
  };
  const chunks: Uint8Array[] = [];
  let length = 0;
  const add = (data: Float32Array | Uint16Array, componentType: number, type: string, count: number, extra: object = {}) => {
    const bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    json.bufferViews!.push({ buffer: 0, byteOffset: length, byteLength: bytes.byteLength });
    json.accessors!.push({ bufferView: json.bufferViews!.length - 1, componentType, count, type, ...extra });
    chunks.push(bytes);
    length += Math.ceil(bytes.byteLength / 4) * 4;
    if (bytes.byteLength % 4 !== 0) chunks.push(new Uint8Array(Math.ceil(bytes.byteLength / 4) * 4 - bytes.byteLength));
    return json.accessors!.length - 1;
  };

  const crease = record.surface === "smooth" ? factory.style.crease : undefined;
  for (const state of states) {
    const inState = parts.filter((part) => part.state === state);
    // The body is every part not named as moving; each moving part is its own mesh, in the body's frame.
    const meshes = [
      { name: state, parts: inState.filter((part) => !moving.some((name) => isMoving(part, name))) },
      ...moving.map((name) => ({ name: partMesh(state, name), parts: inState.filter((part) => isMoving(part, name)) })).filter((mesh) => mesh.parts.length > 0),
    ];
    const positions = new Float32Array(inState.reduce((sum, part) => sum + part.positions.length, 0));
    const colours = new Uint16Array((positions.length / 3) * 4);
    const sway = new Float32Array(positions.length / 3);
    let corner = 0;
    for (const part of meshes.flatMap((mesh) => mesh.parts)) {
      const weighting = sways.filter((entry) => entry.parts.includes(part.name));
      for (let i = 0; i < part.positions.length / 3; i += 1, corner += 1) {
        const p = part.positions.slice(i * 3, i * 3 + 3);
        // Sculta's export turned its Z-up into glTF's Y-up: its x is x, its y is -z, its z is y.
        const along = { x: p[0]!, y: -p[2]!, z: p[1]! };
        sway[corner] = Math.max(0, ...weighting.map((entry) => Math.min(1, Math.max(0, (along[entry.axis] - entry.from) / (entry.to - entry.from)))));
        for (let c = 0; c < 3; c += 1) positions[corner * 3 + c] = p[c]! * scale;
        const srgb = [0, 1, 2].map((c) => Math.round(linearToSrgb(part.colours[i * 3 + c]!) * 255));
        const match = palette.find((rgb) => rgb.every((value, c) => Math.abs(value - srgb[c]!) <= 1));
        if (match === undefined) throw new Error(`part ${part.name} has a colour not in palette.json: rgb(${srgb.join(", ")}); colour it with paint(...)`);
        for (let c = 0; c < 3; c += 1) colours[corner * 4 + c] = Math.round(srgbToLinear(match[c]! / 255) * 65535);
        colours[corner * 4 + 3] = 65535;
      }
    }
    // Stand it, with its moving parts, on the ground with its origin under its middle.
    const low = [Infinity, Infinity, Infinity];
    const high = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < positions.length; i += 1) {
      low[i % 3] = Math.min(low[i % 3]!, positions[i]!);
      high[i % 3] = Math.max(high[i % 3]!, positions[i]!);
    }
    const shift = [-(low[0]! + high[0]!) / 2, -low[1]!, -(low[2]! + high[2]!) / 2];
    for (let i = 0; i < positions.length; i += 1) positions[i] = positions[i]! + shift[i % 3]!;

    let from = 0;
    for (const mesh of meshes) {
      const corners = mesh.parts.reduce((sum, part) => sum + part.positions.length / 3, 0);
      const own = positions.slice(from * 3, (from + corners) * 3);
      const min = [0, 1, 2].map((c) => Math.min(...own.filter((_, i) => i % 3 === c)));
      const max = [0, 1, 2].map((c) => Math.max(...own.filter((_, i) => i % 3 === c)));
      const attributes = {
        POSITION: add(own, 5126, "VEC3", corners, { min, max }),
        NORMAL: add(normalsOf(own, mesh.parts, crease), 5126, "VEC3", corners),
        COLOR_0: add(colours.slice(from * 4, (from + corners) * 4), 5123, "VEC4", corners, { normalized: true }),
        _SWAY: add(sway.slice(from, from + corners), 5126, "SCALAR", corners),
      };
      json.meshes!.push({ name: mesh.name, primitives: [{ attributes, material: 0, mode: 4 }] });
      json.nodes!.push({ name: mesh.name, mesh: json.meshes!.length - 1 });
      json.scenes[0]!.nodes.push(json.nodes!.length - 1);
      from += corners;
    }
  }

  const bin = new Uint8Array(chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0));
  let at = 0;
  for (const chunk of chunks) {
    bin.set(chunk, at);
    at += chunk.byteLength;
  }
  json.buffers[0]!.byteLength = bin.byteLength;
  return writeGlb(json, bin);
}

/** Runs make.sculta in Sculta twice (measure, then make) and returns the finished GLB. */
export function makeSculta(script: string, record: AssetRecord, factory: Factory): Uint8Array {
  const faceted = facetedParts(script);
  const measured = parseGlb(runSculta(prepare(script, factory)));
  const faces = planFacets(rawParts(measured), faceted, record, factory);
  return finish(parseGlb(runSculta(prepare(script, factory, faces))), script, record, factory);
}

function runSculta(code: string): Uint8Array {
  const folder = mkdtempSync(path.join(tmpdir(), "little-forest-sculta-"));
  try {
    const out = path.join(folder, "raw.glb");
    const [command, ...args] = (process.env.SCULTA ?? `npx -y sculta-3d@${SCULTA_VERSION}`).split(" ");
    const run = spawnSync(command!, [...args, "eval", "--strict", "--scene", "--out", out], { input: code, encoding: "utf8" });
    if (run.status !== 0 || run.error) throw new Error(`sculta failed:\n${run.error?.message ?? ""}${run.stdout}${run.stderr}`);
    return new Uint8Array(readFileSync(out));
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

const AXIS = { length: 0, height: 1, width: 2 } as const;

/** The one scale that makes the size state measure its cells along its axis (glTF's Y-up axes). */
function fitScale(parts: RawPart[], record: AssetRecord): number {
  const state = record.size.state ?? record.states[0]!;
  const axis = AXIS[record.size.along];
  const values = parts.filter((part) => part.state === state).flatMap((part) => part.positions.filter((_, i) => i % 3 === axis));
  if (values.length === 0) throw new Error(`no parts in the size state "${state}"`);
  return record.size.cells / (Math.max(...values) - Math.min(...values));
}

function area(positions: number[]): number {
  let sum = 0;
  for (let t = 0; t < positions.length; t += 9) sum += triangle(positions, t).length / 2;
  return sum;
}

function triangle(positions: ArrayLike<number>, t: number): { x: number; y: number; z: number; length: number } {
  const u = [0, 1, 2].map((c) => positions[t + 3 + c]! - positions[t + c]!);
  const v = [0, 1, 2].map((c) => positions[t + 6 + c]! - positions[t + c]!);
  const x = u[1]! * v[2]! - u[2]! * v[1]!;
  const y = u[2]! * v[0]! - u[0]! * v[2]!;
  const z = u[0]! * v[1]! - u[1]! * v[0]!;
  return { x, y, z, length: Math.hypot(x, y, z) };
}

function flatNormals(positions: Float32Array): Float32Array {
  const normals = new Float32Array(positions.length);
  for (let t = 0; t < positions.length; t += 9) {
    const { x, y, z, length } = triangle(positions, t);
    for (let k = 0; k < 3; k += 1) normals.set(length > 0 ? [x / length, y / length, z / length] : [0, 1, 0], t + k * 3);
  }
  return normals;
}

// Every corner's normal, a mesh's parts one after another: its face's own, or, given a crease (degrees), the mean of the
// faces meeting at that corner within the same part, the bigger ones counting for more, but for any that turn from its
// own face more sharply than the crease. Parts stay apart: each is its own shape, of its own colour.
function normalsOf(positions: Float32Array, parts: RawPart[], crease: number | undefined): Float32Array {
  const flat = flatNormals(positions);
  if (crease === undefined) return flat;
  const least = Math.cos((crease * Math.PI) / 180) - 1e-9;
  const smooth = new Float32Array(flat);
  let from = 0;
  for (const part of parts) {
    const to = from + part.positions.length / 3;
    const meeting = new Map<string, number[]>();
    const at = (i: number) => [0, 1, 2].map((c) => Math.round(positions[i * 3 + c]! * 1e5)).join();
    for (let i = from; i < to; i += 1) {
      const key = at(i);
      if (!meeting.has(key)) meeting.set(key, []);
      meeting.get(key)!.push(i);
    }
    for (let i = from; i < to; i += 1) {
      const sum = [0, 0, 0];
      for (const other of meeting.get(at(i))!) {
        const turn = [0, 1, 2].reduce((dot, c) => dot + flat[i * 3 + c]! * flat[other * 3 + c]!, 0);
        if (turn < least) continue;
        const weight = triangle(positions, Math.floor(other / 3) * 9).length;
        for (let c = 0; c < 3; c += 1) sum[c]! += flat[other * 3 + c]! * weight;
      }
      const length = Math.hypot(...sum);
      if (length > 0) for (let c = 0; c < 3; c += 1) smooth[i * 3 + c] = sum[c]! / length;
    }
    from = to;
  }
  return smooth;
}

const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

// A node's own transform as a column-major 4x4, as glTF gives it.
function local(node: NonNullable<Gltf["nodes"]>[number]): number[] {
  if (node.matrix) return node.matrix;
  const [x, y, z, w] = node.rotation ?? [0, 0, 0, 1];
  const [sx, sy, sz] = node.scale ?? [1, 1, 1];
  const [tx, ty, tz] = node.translation ?? [0, 0, 0];
  return [
    (1 - 2 * (y! * y! + z! * z!)) * sx!, 2 * (x! * y! + z! * w!) * sx!, 2 * (x! * z! - y! * w!) * sx!, 0,
    2 * (x! * y! - z! * w!) * sy!, (1 - 2 * (x! * x! + z! * z!)) * sy!, 2 * (y! * z! + x! * w!) * sy!, 0,
    2 * (x! * z! + y! * w!) * sz!, 2 * (y! * z! - x! * w!) * sz!, (1 - 2 * (x! * x! + y! * y!)) * sz!, 0,
    tx!, ty!, tz!, 1,
  ];
}

function multiply(a: number[], b: number[]): number[] {
  const out = new Array<number>(16).fill(0);
  for (let column = 0; column < 4; column += 1) {
    for (let row = 0; row < 4; row += 1) {
      for (let k = 0; k < 4; k += 1) out[column * 4 + row]! += a[k * 4 + row]! * b[column * 4 + k]!;
    }
  }
  return out;
}

function linearToSrgb(value: number): number {
  return value <= 0.0031308 ? value * 12.92 : 1.055 * Math.pow(value, 1 / 2.4) - 0.055;
}

function srgbToLinear(value: number): number {
  return value <= 0.04045 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4);
}
