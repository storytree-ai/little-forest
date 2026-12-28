// The Sculta library's own work, without Sculta (CI has none): what it does to a make.sculta before Sculta runs it,
// and how it finishes the GLB Sculta writes. The committed GLBs themselves are held by check/checks.test.ts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

import { checkAsset, loadFactory, sha256, triangleCounts, type AssetRecord } from "../check/checks.ts";
import { accessor, parseGlb, stateMeshes, writeGlb, type Gltf } from "../check/glb.ts";
import { facetedParts, finish, planFacets, prepare, rawParts } from "./lf_art.ts";

const art = fileURLToPath(new URL("..", import.meta.url));
const factory = loadFactory(art);

test("paint names a palette colour, and a name not in the palette is refused", () => {
  const prepared = prepare('coat = blob(1, 1, 1, 0, 0, 0) | paint("fawn")', factory);
  assert.match(prepared, /def blob\(/, "the prelude comes first");
  assert.match(prepared, /coat = blob\(1, 1, 1, 0, 0, 0\) \| vcolor\(color=\(0\.784314, 0\.635294, 0\.486275\)\)/);
  assert.throws(() => prepare('coat = blob(1, 1, 1, 0, 0, 0) | paint("teal")', factory), /not in palette\.json/);
});

test("facets() decimates each named part to its planned faces, and is only for named parts", () => {
  const script = 'coat = blob(1, 1, 1, 0, 0, 0)\n  | facets()\n  | paint("fawn")\nnose = blob(0.1, 0.1, 0.1, 1, 0, 0) | decimate(faces=30) | paint("nose-pink")\n';
  assert.deepEqual(facetedParts(script), ["coat"]);
  assert.match(prepare(script, factory), /\| flat\(\)\n {2}\| vcolor/, "the measuring run keeps every face");
  assert.match(prepare(script, factory, { coat: 640 }), /\| decimate\(faces=640\)\n {2}\| vcolor/);
  assert.throws(() => prepare('_coat = blob(1, 1, 1, 0, 0, 0) | facets()', factory), /named part/);
});

// A palette colour as Sculta stores it: linear.
const linear = (name: string) =>
  [1, 3, 5].map((i) => parseInt(factory.palette.colours[name]!.slice(i, i + 2), 16) / 255).map((value) => (value <= 0.04045 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4)));
const FAWN = linear("fawn");
const CREAM = linear("cream");
const EYE = linear("eye-dark");
const SHINE = linear("shine");

// A GLB as Sculta writes one: Y-up, in the script's units (here twice the rabbit's size and off to one side), one
// node per named part with a u16 colour, parts sharing a mesh by a node translation, all in state "default".
function sculptedRabbit(colour = FAWN, ears = false): ReturnType<typeof parseGlb> {
  const parts: { name: string; at: number[]; radius: number[]; colour: number[] }[] = [
    { name: "fur", at: [0.3, 0.6, -0.1], radius: [0.8, 0.5, 0.4], colour },
    { name: "cream", at: [0.5, 0.3, -0.1], radius: [0.4, 0.3, 0.3], colour: CREAM },
    { name: "eye_l", at: [1.0, 0.8, -0.25], radius: [0.06, 0.06, 0.06], colour: EYE },
    { name: "eye_r", at: [1.0, 0.8, 0.05], radius: [0.06, 0.06, 0.06], colour: EYE },
    { name: "shines", at: [1.06, 0.84, -0.1], radius: [0.02, 0.02, 0.02], colour: SHINE },
    ...(ears ? [{ name: "ears", at: [0.7, 1.3, -0.1], radius: [0.1, 0.3, 0.15], colour }] : []),
  ];
  const json: Gltf = { asset: { version: "2.0" }, scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], accessors: [], bufferViews: [], buffers: [{ byteLength: 0 }] };
  const chunks: Uint8Array[] = [];
  let length = 0;
  const add = (data: Float32Array | Uint16Array, componentType: number, type: string, count: number, normalized?: boolean) => {
    json.bufferViews!.push({ buffer: 0, byteOffset: length, byteLength: data.byteLength });
    json.accessors!.push({ bufferView: json.bufferViews!.length - 1, componentType, count, type, ...(normalized ? { normalized } : {}) });
    chunks.push(new Uint8Array(data.buffer));
    length += data.byteLength;
    return json.accessors!.length - 1;
  };
  for (const part of parts) {
    // An octahedron, centred on the origin, moved into place by its node (as Sculta does for shared meshes).
    const corners = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [-1, 0, 0], [0, -1, 0], [0, 0, -1]].map((corner) => corner.map((value, c) => value * part.radius[c]!));
    const faces = [[0, 1, 2], [1, 3, 2], [3, 4, 2], [4, 0, 2], [1, 0, 5], [3, 1, 5], [4, 3, 5], [0, 4, 5]];
    const positions = new Float32Array(faces.flat().flatMap((corner) => corners[corner]!));
    const colours = new Uint16Array(faces.flat().flatMap(() => [...part.colour.map((value) => Math.round(value * 65535)), 65535]));
    const mesh = json.meshes!.push({ name: part.name, primitives: [{ attributes: { POSITION: add(positions, 5126, "VEC3", 24), COLOR_0: add(colours, 5123, "VEC4", 24, true) }, mode: 4 }] }) - 1;
    json.nodes!.push({ name: part.name, mesh, translation: part.at });
    json.scenes![0]!.nodes.push(json.nodes!.length - 1);
  }
  const bin = new Uint8Array(length);
  let at = 0;
  for (const chunk of chunks) {
    bin.set(chunk, at);
    at += chunk.byteLength;
  }
  json.buffers![0]!.byteLength = length;
  return parseGlb(writeGlb(json, bin));
}

// The rabbit's record, its versions' hash and triangles those of glb when given.
function record(glb?: Uint8Array, parts?: string[]): AssetRecord {
  const version = {
    make: "make.sculta",
    glb: { file: "rabbit-sculta.glb", sha256: glb ? sha256(glb) : "" },
    triangles: glb ? triangleCounts(glb) : {},
    note: { well: "-", badly: "-", animates: "-" },
  };
  return {
    id: "rabbit",
    kind: "rabbit",
    category: "animal",
    states: ["default"],
    size: { cells: 0.75, along: "length" },
    drawn: "sculta",
    versions: { sculta: version, blender: version },
    licence: "test",
    maker: "test",
    status: "draft",
    ...(parts ? { parts } : {}),
  };
}

const SCRIPT = "# the fur's top sways\n#| sway fur z 0.6 1.1\n";

test("the finish joins the parts into one state, fits, grounds and centres it, and it passes the checks", () => {
  const rabbit = record();
  const glb = finish(sculptedRabbit(), SCRIPT, rabbit, factory);
  const parsed = parseGlb(glb);
  assert.deepEqual(stateMeshes(parsed).map((state) => state.name), ["default"]);
  assert.equal(parsed.json.materials?.length, 1);
  assert.deepEqual(checkAsset({ id: "rabbit", record: record(glb), glbs: { sculta: glb, blender: glb } }, factory), []);

  const primitive = parsed.json.meshes![0]!.primitives[0]!;
  const sway = accessor(parsed, primitive.attributes._SWAY!);
  const position = accessor(parsed, primitive.attributes.POSITION!);
  let top = -Infinity;
  for (let i = 0; i < position.count; i += 1) if (sway.get(i, 0) > 0.99) top = Math.max(top, position.get(i, 1));
  assert.ok(top > 0.2, "the fur's top corner sways fully");
  assert.ok(Array.from({ length: sway.count }, (_, i) => sway.get(i, 0)).some((weight) => weight === 0), "and the rest is still");

  const normal = accessor(parsed, primitive.attributes.NORMAL!);
  for (let t = 0; t < normal.count; t += 3) {
    for (let c = 0; c < 3; c += 1) assert.equal(normal.get(t, c), normal.get(t + 2, c), "each face has one flat normal");
  }
});

// Each corner of a finished GLB's first mesh: where it is, and which way it faces.
function corners(glb: Uint8Array): { at: string; faces: number[] }[] {
  const parsed = parseGlb(glb);
  const { attributes } = parsed.json.meshes![0]!.primitives[0]!;
  const [position, normal] = [accessor(parsed, attributes.POSITION!), accessor(parsed, attributes.NORMAL!)];
  const three = [0, 1, 2];
  return Array.from({ length: position.count }, (_, i) => ({ at: three.map((c) => position.get(i, c).toFixed(5)).join(), faces: three.map((c) => normal.get(i, c)) }));
}

test("a smooth asset's faces share one facing at each corner, but for an edge sharper than the style sheet's crease", () => {
  const smooth = { surface: "smooth", light: "smooth" } as const;
  // Every edge of the test's octahedra is sharper than the crease the soft shapes are smoothed by.
  const round = { ...factory, style: { ...factory.style, crease: 180 } };
  const glb = finish(sculptedRabbit(), SCRIPT, { ...record(), ...smooth }, round);
  assert.deepEqual(checkAsset({ id: "rabbit", record: { ...record(glb), ...smooth }, glbs: { sculta: glb, blender: glb } }, factory), []);
  const facing = new Map<string, number[]>();
  for (const { at, faces } of corners(glb)) {
    assert.ok(Math.abs(Math.hypot(...faces) - 1) < 1e-5, "a facing one long");
    const first = facing.get(at) ?? faces;
    facing.set(at, first);
    assert.ok(faces.every((value, c) => Math.abs(value - first[c]!) < 1e-5), `one facing at ${at}`);
  }
  assert.ok(facing.size > 6);

  const creased = finish(sculptedRabbit(), SCRIPT, { ...record(), ...smooth }, { ...factory, style: { ...factory.style, crease: 10 } });
  const flat = finish(sculptedRabbit(), SCRIPT, record(), factory);
  assert.deepEqual(corners(creased), corners(flat), "every edge over the crease stays an edge");
});

test("the finish refuses a colour not in the palette, and a sway naming no part", () => {
  assert.throws(() => finish(sculptedRabbit([0, 0, 1]), SCRIPT, record(), factory), /not in palette\.json/);
  assert.throws(() => finish(sculptedRabbit(), "#| sway ears z 0 1\n", record(), factory), /names no part "ears"/);
});

test("facets() parts are sized by the facet area, and give way alike at the category's ceiling", () => {
  const parts = rawParts(sculptedRabbit());
  const rabbit = record();
  const roomy = planFacets(parts, ["fur", "cream"], rabbit, { ...factory, style: { ...factory.style, facetArea: 0.01 } });
  assert.ok(roomy.fur! > roomy.cream!, "the bigger part gets more faces");
  const fine = { ...factory, style: { ...factory.style, facetArea: 0.0001 } };
  const capped = planFacets(parts, ["fur", "cream"], rabbit, fine);
  const fixed = 3 * 8;
  assert.ok(capped.fur! + capped.cream! + fixed <= factory.style.ceilings.animal, "under the animal ceiling");
  assert.ok(capped.fur! + capped.cream! + fixed > factory.style.ceilings.animal - 3, "using what the ceiling allows");
});

test("a named moving part is its own mesh in the body's frame, not grounded or centred on its own, and passes the checks", () => {
  const whole = parseGlb(finish(sculptedRabbit(FAWN, true), SCRIPT, record(), factory));
  const glb = finish(sculptedRabbit(FAWN, true), SCRIPT, record(undefined, ["ears"]), factory);
  const parsed = parseGlb(glb);
  assert.deepEqual(stateMeshes(parsed).map((mesh) => mesh.name), ["default", "default-ears"]);
  assert.deepEqual(checkAsset({ id: "rabbit", record: record(glb, ["ears"]), glbs: { sculta: glb, blender: glb } }, factory), []);

  // The body and its ears together are where the whole rabbit, made without parts, is: the same fit, the same shift.
  const points = (meshes: ReturnType<typeof stateMeshes>) =>
    meshes.flatMap((mesh) => mesh.positions.flatMap((position) => Array.from({ length: position.count }, (_, i) => [0, 1, 2].map((c) => position.get(i, c).toFixed(5)).join(",")))).sort();
  assert.deepEqual(points(stateMeshes(parsed)), points(stateMeshes(whole)));
  const ears = stateMeshes(parsed)[1]!.positions[0]!;
  const low = Math.min(...Array.from({ length: ears.count }, (_, i) => ears.get(i, 1)));
  assert.ok(low > 0.1, `the ears sit up on the head (lowest at ${low.toFixed(3)}), not stood on the ground`);
});

test("a part named in asset.json that the script does not make is refused", () => {
  assert.throws(() => finish(sculptedRabbit(), SCRIPT, record(undefined, ["ears"]), factory), /part "ears"/);
});

// The rabbit with ears twice over: as it is, and a second state's, its parts named after the state ("very_hungry_ears").
function twoStates(): ReturnType<typeof parseGlb> {
  const glb = sculptedRabbit(FAWN, true);
  const { nodes, scenes } = glb.json;
  const children = nodes!.map((node) => nodes!.push({ ...node, name: `very_hungry_${node.name}` }) - 1);
  scenes![0]!.nodes.push(nodes!.push({ name: "very-hungry", children }) - 1);
  return glb;
}

test("a moving part can be in two states, its name in the second after its state's, and each is its own mesh there", () => {
  const states = ["default", "very-hungry"];
  const script = "#| sway very_hungry_ears y 0 0.1\n";
  const glb = finish(twoStates(), script, { ...record(undefined, ["ears"]), states }, factory);
  const parsed = parseGlb(glb);
  assert.deepEqual(stateMeshes(parsed).map((mesh) => mesh.name), ["default", "default-ears", "very-hungry", "very-hungry-ears"]);
  assert.deepEqual(checkAsset({ id: "rabbit", record: { ...record(glb, ["ears"]), states }, glbs: { sculta: glb, blender: glb } }, factory), []);
  const swaying = (mesh: number) => {
    const sway = accessor(parsed, parsed.json.meshes![mesh]!.primitives[0]!.attributes._SWAY!);
    return Array.from({ length: sway.count }, (_, i) => sway.get(i, 0)).some((weight) => weight > 0);
  };
  assert.deepEqual([1, 3].map(swaying), [false, true], "a sway line still names one state's part by its whole name");
});

test("only a moving part's own state is taken off its name", () => {
  const stray = twoStates();
  for (const node of stray.json.nodes!) if (node.name === "very_hungry_ears") node.name = "default_ears";
  const names = stateMeshes(parseGlb(finish(stray, "", { ...record(undefined, ["ears"]), states: ["default", "very-hungry"] }, factory))).map((mesh) => mesh.name);
  assert.deepEqual(names, ["default", "default-ears", "very-hungry"], "another state's name leaves it in the body");
});
