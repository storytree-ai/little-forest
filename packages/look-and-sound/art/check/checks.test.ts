import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { LONG_GRASS } from "@little-forest/meadow/meadow";
import { Color, Vector3 } from "three";

import { BUTTERFLY_KIND, butterflyGeometry } from "../../src/bees.ts";
import { SPIRIT_KIND } from "../../src/forest-spirit.ts";
import { PLANT_ART } from "../../src/meadow-plants.ts";
import { GROUND_PALETTE } from "../../src/meadow-stage.ts";
import { BURROW_KIND, burrowGeometry } from "../../src/rabbits.ts";
import { THOUGHT_KIND, thoughtGeometry } from "../../src/thoughts.ts";
import { SCENERY_KINDS } from "../../src/scenery.ts";
import { checkAsset, findAssets, loadFactory, sha256, TOOLS, triangleCounts, type AssetRecord, type Tool } from "./checks.ts";
import { accessor, parseGlb, stateMeshes, writeGlb } from "./glb.ts";

const art = fileURLToPath(new URL("..", import.meta.url));
const factory = loadFactory(art);

type Asset = { record: AssetRecord; glbs: Partial<Record<Tool, Uint8Array>> };

function rabbit(): Asset {
  const folder = path.join(art, "assets", "rabbit");
  const record = JSON.parse(readFileSync(path.join(folder, "asset.json"), "utf8")) as AssetRecord;
  const glbs = Object.fromEntries(TOOLS.map((tool) => [tool, new Uint8Array(readFileSync(path.join(folder, record.versions[tool].glb.file)))]));
  return { record, glbs };
}

// The rabbit with one tool's GLB changed by change (which writes into the GLB's accessors), its record's hash kept
// honest so only the change is under test.
function changed(tool: Tool, change: (glb: ReturnType<typeof parseGlb>) => void, from = rabbit()): Asset {
  const { record, glbs } = from;
  const parsed = parseGlb(glbs[tool]!);
  change(parsed);
  const bytes = writeGlb(parsed.json, parsed.bin);
  return { record: withVersion(record, tool, { glb: { ...record.versions[tool].glb, sha256: sha256(bytes) } }), glbs: { ...glbs, [tool]: bytes } };
}

function withVersion(record: AssetRecord, tool: Tool, change: Partial<AssetRecord["versions"][Tool]>): AssetRecord {
  return { ...record, versions: { ...record.versions, [tool]: { ...record.versions[tool], ...change } } };
}

function positions(glb: ReturnType<typeof parseGlb>) {
  return accessor(glb, glb.json.meshes![0]!.primitives[0]!.attributes.POSITION!);
}

// Every mesh's own, the body's and its moving parts'.
function every(glb: ReturnType<typeof parseGlb>, attribute: "POSITION" | "NORMAL") {
  return glb.json.meshes!.flatMap((mesh) => mesh.primitives.map((primitive) => accessor(glb, primitive.attributes[attribute]!)));
}

// The rabbit with no face rounded in either tool's GLB, each corner facing one way: as a faceted asset's record has it.
function faceted(): Asset {
  const flat = TOOLS.reduce((asset, tool) => changed(tool, (glb) => {
    for (const normal of every(glb, "NORMAL")) for (let i = 0; i < normal.raw.length; i += 1) normal.raw[i] = i % 3 === 1 ? 1 : 0;
  }, asset), rabbit());
  return { ...flat, record: { ...flat.record, surface: undefined } };
}

function problemsOf(asset: Asset, id = "rabbit"): string[] {
  return checkAsset({ id, ...asset }, factory);
}

function failsWith(asset: Asset, check: string, tool?: Tool): void {
  const problems = problemsOf(asset);
  assert.ok(problems.length > 0, `expected the ${check} check to fail`);
  const label = tool === undefined ? "" : ` rabbit (${tool}):`;
  assert.ok(problems.some((problem) => problem.startsWith(`${check}:${label}`)), `expected a ${check} problem${tool ? ` on the ${tool} version` : ""}, got: ${problems.join(" | ")}`);
}

test("every committed asset passes every check, both tools' versions", () => {
  const assets = findAssets(art);
  assert.ok(assets.some((asset) => asset.id === "rabbit"), "the rabbit is the first asset");
  for (const asset of assets) {
    const record = JSON.parse(readFileSync(path.join(asset.dir, "asset.json"), "utf8")) as AssetRecord;
    const glbs = Object.fromEntries(TOOLS.map((tool) => [tool, new Uint8Array(readFileSync(path.join(asset.dir, record.versions[tool].glb.file)))]));
    assert.deepEqual(checkAsset({ id: asset.id, record, glbs }, factory), [], `${asset.id} passes`);
  }
});

test("the rabbit's drawn version, the line-up's reference, is Sculta's", () => {
  assert.equal(rabbit().record.drawn, "sculta");
});

test("an asset made in only one tool fails", () => {
  for (const tool of TOOLS) {
    const { record, glbs } = rabbit();
    const versions = { ...record.versions } as Partial<AssetRecord["versions"]>;
    delete versions[tool];
    failsWith({ record: { ...record, versions: versions as AssetRecord["versions"] }, glbs }, "record");
    failsWith({ record, glbs: { ...glbs, [tool]: undefined } }, "glb", tool);
  }
});

test("an asset whose drawn version is not one of its tools fails", () => {
  const { record, glbs } = rabbit();
  failsWith({ record: { ...record, drawn: "clay" as Tool }, glbs }, "record");
});

test("a version without its note (well, badly, how it animates) fails", () => {
  for (const tool of TOOLS) {
    for (const part of ["well", "badly", "animates"] as const) {
      const { record, glbs } = rabbit();
      failsWith({ record: withVersion(record, tool, { note: { ...record.versions[tool].note, [part]: " " } }), glbs }, "note", tool);
    }
  }
});

test("a colour not in the palette fails, in either tool's version", () => {
  for (const tool of TOOLS) failsWith(
    changed(tool, (glb) => {
      const colour = accessor(glb, glb.json.meshes![0]!.primitives[0]!.attributes.COLOR_0!);
      // Turn the first triangle's corners blue.
      for (let i = 0; i < 3; i += 1) {
        colour.raw[i * colour.itemSize] = 0;
        colour.raw[i * colour.itemSize + 1] = 0;
      }
    }),
    "palette",
    tool,
  );
});

test("an asset over its category's triangle ceiling fails", () => {
  // A kind the style sheet does not categorise, so the record check lets the plant ceiling through to the budget.
  const { record, glbs } = rabbit();
  for (const tool of TOOLS) failsWith({ record: { ...record, kind: "hare", category: "plant" }, glbs }, "budget", tool);
});

test("a floating asset fails", () => {
  for (const tool of TOOLS) failsWith(
    changed(tool, (glb) => {
      for (const position of every(glb, "POSITION")) for (let i = 0; i < position.count; i += 1) position.raw[i * 3 + 1] = position.raw[i * 3 + 1]! + 0.1;
    }),
    "grounded",
    tool,
  );
});

test("an animal facing the wrong way fails", () => {
  for (const [name, turn] of [
    ["backwards", (x: number, z: number) => [-x, -z]],
    ["sideways", (x: number, z: number) => [z, -x]],
  ] as const) for (const tool of TOOLS) {
    const asset = changed(tool, (glb) => {
      // Every mesh, so the whole asset turns.
      for (const mesh of glb.json.meshes!) for (const primitive of mesh.primitives) {
        const position = accessor(glb, primitive.attributes.POSITION!);
        for (let i = 0; i < position.count; i += 1) {
          const [x, z] = turn(position.raw[i * 3]!, position.raw[i * 3 + 2]!);
          position.raw[i * 3] = x!;
          position.raw[i * 3 + 2] = z!;
        }
      }
    });
    const problems = problemsOf(asset);
    assert.ok(problems.some((problem) => problem.startsWith(`facing: rabbit (${tool}):`)), `${name}, ${tool}: expected a facing problem, got: ${problems.join(" | ")}`);
  }
});

test("an asset the wrong size in cells fails", () => {
  for (const tool of TOOLS) failsWith(
    changed(tool, (glb) => {
      for (const position of every(glb, "POSITION")) for (let i = 0; i < position.raw.length; i += 1) position.raw[i] = position.raw[i]! * 1.3;
    }),
    "size",
    tool,
  );
});

test("an asset.json whose hash disagrees with its GLB fails", () => {
  const { record, glbs } = rabbit();
  for (const tool of TOOLS) failsWith({ record: withVersion(record, tool, { glb: { ...record.versions[tool].glb, sha256: "0".repeat(64) } }), glbs }, "hash", tool);
});

test("an asset.json whose triangle count disagrees with its GLB fails", () => {
  const { record, glbs } = rabbit();
  for (const tool of TOOLS) failsWith({ record: withVersion(record, tool, { triangles: { default: (record.versions[tool].triangles.default ?? 0) + 1 } }), glbs }, "triangles", tool);
});

test("a GLB with a texture, a second material or no corner colours fails", () => {
  for (const tool of TOOLS) {
    failsWith(
      changed(tool, (glb) => {
        glb.json.images = [{ uri: "fur.png" }];
        glb.json.textures = [{ source: 0 }];
      }),
      "textures",
      tool,
    );
    failsWith(
      changed(tool, (glb) => {
        glb.json.materials!.push({ name: "another" });
      }),
      "material",
      tool,
    );
    failsWith(
      changed(tool, (glb) => {
        delete glb.json.meshes![0]!.primitives[0]!.attributes.COLOR_0;
      }),
      "colours",
      tool,
    );
  }
});

test("a GLB whose states disagree with its asset.json fails", () => {
  const { record, glbs } = rabbit();
  for (const tool of TOOLS) failsWith({ record: { ...record, states: ["default", "asleep"] }, glbs }, "states", tool);
});

test("assets are found by their folders alone, so adding one touches only its own folder", () => {
  const copy = mkdtempSync(path.join(tmpdir(), "little-forest-art-"));
  try {
    for (const shared of ["palette.json", "style.json"]) cpSync(path.join(art, shared), path.join(copy, shared));
    cpSync(path.join(art, "assets", "rabbit"), path.join(copy, "assets", "rabbit"), { recursive: true });
    assert.deepEqual(findAssets(copy).map((asset) => asset.id), ["rabbit"]);
    cpSync(path.join(art, "assets", "rabbit"), path.join(copy, "assets", "hare"), { recursive: true });
    assert.deepEqual(findAssets(copy).map((asset) => asset.id), ["hare", "rabbit"], "a new folder is a new asset");
    const { record, glbs } = rabbit();
    assert.ok(checkAsset({ id: "hare", record, glbs }, loadFactory(copy)).some((problem) => problem.startsWith("record:")), "its asset.json must name its own folder");
  } finally {
    rmSync(copy, { recursive: true, force: true });
  }
});

test("the palette's meadow colours are the meadow stage's own ground colours", () => {
  const key = (c: Color) => c.getHexString();
  const ground = new Set(Object.values(GROUND_PALETTE).map(key));
  const palette = new Set(factory.palette.meadow.map((name) => key(new Color(factory.palette.colours[name]!))));
  assert.deepEqual(palette, ground);
  for (const name of factory.palette.kit ?? []) assert.ok(factory.palette.colours[name] !== undefined, `${name}, a colour of Mick's pictures, is in the palette`);
});

test("the style sheet sizes the forest spirit under the kind the game draws it by, so the record check binds it", () => {
  assert.deepEqual(factory.style.sizes[SPIRIT_KIND], { cells: 0.7, along: "height" });
});

// The kinds the game still draws in code, whose sizes and categories are set before any of them is made (ADR-0045 D2), so
// no asset session edits the shared files: each under the kind the game draws it by, so the record check binds it.
const DRAWN_IN_CODE = {
  [BUTTERFLY_KIND]: "animal",
  [PLANT_ART[LONG_GRASS]]: "plant",
  [BURROW_KIND]: "scenery",
  [THOUGHT_KIND]: "scenery",
  "emblem-tree": "tree",
  "rain-cloud": "scenery",
  sun: "scenery",
};

test("the style sheet sizes and categorises every kind still drawn in code, as big as the game draws it", () => {
  const { sizes, categories, tolerance } = factory.style;
  for (const [kind, category] of Object.entries(DRAWN_IN_CODE)) {
    assert.ok(sizes[kind] !== undefined, `${kind} has a size`);
    assert.equal(categories[kind], category, kind);
  }
  const axis = { length: "x", height: "y", width: "z" } as const;
  for (const [kind, drawn] of [[BUTTERFLY_KIND, butterflyGeometry()], [BURROW_KIND, burrowGeometry()], [THOUGHT_KIND, thoughtGeometry()]] as const) {
    drawn.computeBoundingBox();
    const { cells, along } = sizes[kind]!;
    const measured = drawn.boundingBox!.getSize(new Vector3())[axis[along]];
    assert.ok(Math.abs(measured - cells) <= cells * tolerance.size, `${kind} is drawn ${measured.toFixed(3)} cells along its ${along}, the sheet says ${cells}`);
  }
});

test("the style sheet sizes only what an asset is made of: no kind nothing uses", () => {
  const made = new Set(findAssets(art).map(({ dir }) => (JSON.parse(readFileSync(path.join(dir, "asset.json"), "utf8")) as AssetRecord).kind));
  for (const kind of [...Object.keys(factory.style.sizes), ...Object.keys(factory.style.categories)]) assert.ok(made.has(kind), `no asset is a ${kind}`);
  assert.ok(made.has("thought"), "the thought bubble is one kind, whatever is pictured in it");
});

test("the rebuilds the painted scenery replaced are gone, their sizes with them", () => {
  const ids = findAssets(art).map((asset) => asset.id);
  for (const kind of SCENERY_KINDS) {
    assert.ok(!ids.includes(kind), `no ${kind} asset: every player would download it and the game would never draw it`);
    assert.equal(factory.style.sizes[kind], undefined, kind);
    assert.equal(factory.style.categories[kind], undefined, kind);
  }
});

test("the style sheet's table says every size in style.json", () => {
  const sheet = readFileSync(path.join(art, "style-sheet.md"), "utf8");
  for (const [kind, { cells, along }] of Object.entries(factory.style.sizes)) {
    const row = sheet.split("\n").find((line) => line.startsWith(`| ${kind} `) || line.startsWith(`| ${kind.replace("-", " ")} `));
    assert.ok(row !== undefined, `the table has a row for ${kind}`);
    assert.match(row!, new RegExp(`\\| ${cells} \\| ${along} `), `${kind}: ${row}`);
    const category = factory.style.categories[kind];
    if (category !== undefined) assert.match(row!, new RegExp(`\\| \`${category}\` \\|`), `${kind}: ${row}`);
  }
});

test("an asset whose category is not its kind's in the style sheet fails", () => {
  const { record, glbs } = rabbit();
  const problems = checkAsset({ id: "rabbit", record: { ...record, category: "scenery" }, glbs }, factory);
  assert.ok(problems.some((problem) => problem.startsWith("record:") && problem.includes("animal")), problems.join(" | "));
});

const hsl = (hex: string) => {
  const colour = { h: 0, s: 0, l: 0 };
  new Color(hex).getHSL(colour);
  return colour;
};
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];

test("a rock has warm stones for its light and shadow, never a cool grey", () => {
  const { colours } = factory.palette;
  const stones = ["stone-light", "stone", "stone-dark"].map((name) => colours[name]!);
  for (const stone of stones) {
    const [r, g, b] = rgb(stone);
    assert.ok(r > g && g > b, `${stone} is warm: red over green over blue`);
  }
  const light = stones.map((stone) => hsl(stone).l);
  assert.ok(light[0]! > light[1]! && light[1]! > light[2]!, `light, stone and shadow in that order: ${light.join(", ")}`);
});

test("the pine's green is deeper and a little bluer than leaf-deep, still a green beside the meadow's", () => {
  const { colours } = factory.palette;
  const pine = hsl(colours.pine!);
  const deep = hsl(colours["leaf-deep"]!);
  assert.ok(pine.l < deep.l, "deeper");
  assert.ok(pine.h > deep.h, "bluer");
  assert.ok(pine.h < 140 / 360, "still a green, not a teal");
  assert.ok(colours["cut-wood"] !== undefined, "a log's cut end has its light wood");
});

// The palette colours a committed GLB wears, by name, read from its corners.
function worn(id: string, tool: Tool): string[] {
  const { palette } = factory;
  const folder = path.join(art, "assets", id);
  const record = JSON.parse(readFileSync(path.join(folder, "asset.json"), "utf8")) as AssetRecord;
  const names = new Set<string>();
  for (const { colours } of stateMeshes(parseGlb(new Uint8Array(readFileSync(path.join(folder, record.versions[tool].glb.file)))))) {
    for (const colour of colours) {
      for (let i = 0; i < colour!.count; i += 1) {
        const at = rgb(`#${new Color(colour!.get(i, 0), colour!.get(i, 1), colour!.get(i, 2)).getHexString()}`);
        const found = Object.entries(palette.colours).find(([, hex]) => rgb(hex).every((value, c) => Math.abs(value - at[c]!) <= 2));
        names.add(found?.[0] ?? `none (${at})`);
      }
    }
  }
  return [...names].sort();
}

test("ADR-0054 D2 only the spirit may be friendly without eyes: her face has no features at all", () => {
  for (const tool of TOOLS) assert.deepEqual(worn("forest-spirit", tool), ["spirit-shadow"], tool);
});

test("the bee wears petal-yellow, cream and kit-shadow, and no colour is kept in its name", () => {
  for (const tool of TOOLS) assert.deepEqual(worn("bee", tool), ["cream", "eye-dark", "kit-shadow", "petal-yellow", "shine", "wing"], tool);
  assert.deepEqual(Object.keys(factory.palette.colours).filter((name) => name.startsWith("bee-")), []);
});

test("the ground's earlier banded greens are gone, for no asset wears them", () => {
  assert.deepEqual(Object.keys(factory.palette.colours).filter((name) => name.startsWith("meadow-")), []);
});

test("the heron's bill has a soft gold of its own beside the kit family, which has none", () => {
  for (const tool of TOOLS) assert.ok(worn("heron", tool).includes("bill-gold"), tool);
  assert.ok(!(factory.palette.kit ?? []).includes("bill-gold"));
});

test("no two palette colours are close enough for the checks to mistake one for the other", () => {
  const entries = Object.entries(factory.palette.colours).map(([name, hex]) => [name, rgb(hex)] as const);
  for (const [i, [a, x]] of entries.entries()) {
    for (const [b, y] of entries.slice(i + 1)) assert.ok(x.some((value, c) => Math.abs(value - y[c]!) > 2), `${a} and ${b}`);
  }
});

test("a layout must name the asset's own states and give each a pitch", () => {
  // No accepted asset tiles any more (the forest edge's gap went, ADR-0036 D3), so the rabbit stands in for one.
  const { record, glbs } = rabbit();
  const state = record.states[0]!;
  const layout = { pitch: { [state]: 1 }, run: state, corner: state, opening: state };
  const problems = (layout: unknown) => checkAsset({ id: "rabbit", record: { ...record, layout } as AssetRecord, glbs }, factory).filter((problem) => problem.startsWith("layout:"));
  assert.deepEqual(problems(layout), [], "a layout over its own states passes");
  const fails = (layout: unknown) => assert.ok(problems(layout).length > 0, JSON.stringify(layout));
  fails({ ...layout, run: "hedge" });
  fails({ ...layout, pitch: { [state]: 0 } });
  const { corner: _, ...cornerless } = layout;
  fails(cornerless);
});

// The bee's wings and its tail end are named moving parts (asset.json's "parts"): each its own mesh, "<state>-<part>", in the body's
// frame, so the game can move them by transform.
function bee(): Asset {
  const folder = path.join(art, "assets", "bee");
  const record = JSON.parse(readFileSync(path.join(folder, "asset.json"), "utf8")) as AssetRecord;
  const glbs = Object.fromEntries(TOOLS.map((tool) => [tool, new Uint8Array(readFileSync(path.join(folder, record.versions[tool].glb.file)))]));
  return { record, glbs };
}

test("the bee carries each wing and its tail end as a named part, its own mesh in both tools' versions", () => {
  const { record, glbs } = bee();
  assert.deepEqual(record.parts, ["wingl", "wingr", "tail"]);
  for (const tool of TOOLS) assert.deepEqual(Object.keys(triangleCounts(glbs[tool]!)).sort(), ["default", "default-tail", "default-wingl", "default-wingr"], tool);
});

test("a state is held together with its parts: the ceiling is over both", () => {
  const { record, glbs } = bee();
  for (const tool of TOOLS) {
    const body = record.versions[tool].triangles.default!;
    const tight = { ...factory, style: { ...factory.style, ceilings: { ...factory.style.ceilings, animal: body + 1 } } };
    const problems = checkAsset({ id: "bee", record, glbs }, tight);
    assert.ok(problems.some((problem) => problem.startsWith(`budget: bee (${tool}):`)), `${tool}: the body alone fits, with its wings it does not: ${problems.join(" | ")}`);
  }
});

test("a mesh that is neither a state nor one of the asset's named parts fails, and so does a part named nowhere", () => {
  const { record, glbs } = bee();
  const without = checkAsset({ id: "bee", record: { ...record, parts: undefined, joints: undefined }, glbs }, factory);
  for (const tool of TOOLS) assert.ok(without.some((problem) => problem.startsWith(`states: bee (${tool}):`)), without.join(" | "));
  const extra = checkAsset({ id: "bee", record: { ...record, parts: [...record.parts!, "sting"] }, glbs }, factory);
  for (const tool of TOOLS) assert.ok(extra.some((problem) => problem.startsWith(`states: bee (${tool}):`)), extra.join(" | "));
  const clash = checkAsset({ id: "bee", record: { ...record, states: ["default", "default-wingl"] }, glbs }, factory);
  assert.ok(clash.some((problem) => problem.startsWith("record:")), clash.join(" | "));
  const odd = checkAsset({ id: "bee", record: { ...record, parts: ["Wings!"] }, glbs }, factory);
  assert.ok(odd.some((problem) => problem.startsWith("record:")), odd.join(" | "));
});

test("a joint names a part's mesh, sits by that part in both versions, and may hang on another part of its state", () => {
  const { record, glbs } = bee();
  const problems = (joints: unknown) => checkAsset({ id: "bee", record: { ...record, joints } as AssetRecord, glbs }, factory);
  assert.deepEqual(problems({ "default-wingl": { at: [0, 0.12, 0] } }), [], "where the wing meets the back");
  const fails = (joints: unknown, check: string, says: string) => {
    const found = problems(joints);
    assert.ok(found.some((problem) => problem.startsWith(`${check}:`) && problem.includes(says)), `${JSON.stringify(joints)}: ${found.join(" | ")}`);
  };
  fails([], "record", "joints");
  fails({ wingl: { at: [0, 0.12, 0] } }, "record", '"wingl"');
  fails({ "default-sting": { at: [0, 0.12, 0] } }, "record", '"default-sting"');
  fails({ "default-wingl": { at: [0, 0.12] } }, "record", "three numbers");
  fails({ "default-wingl": { at: [0, 0.12, 0], on: "sting" } }, "record", '"sting"');
  fails({ "default-wingl": { at: [0, 0.12, 0], on: "wingl" } }, "record", "round to itself");
  for (const tool of TOOLS) fails({ "default-wingl": { at: [0, 2, 0] } }, "joints", `bee (${tool})`);
});

test("an asset's light is the game's banded toon or the scenery's smooth light, nothing else", () => {
  const { record, glbs } = faceted();
  for (const light of [undefined, "toon", "smooth"] as const) {
    assert.deepEqual(checkAsset({ id: "rabbit", record: { ...record, light }, glbs }, factory), [], `light ${light}`);
  }
  const problems = checkAsset({ id: "rabbit", record: { ...record, light: "glossy" as AssetRecord["light"] }, glbs }, factory);
  assert.ok(problems.some((problem) => problem.startsWith("record:") && problem.includes("glossy")), problems.join("\n"));
});

// The faceted rabbit with every corner's normal turned a little its own way in one tool's GLB: rounded faces.
function rounded(tool: Tool): Asset {
  return changed(tool, (glb) => {
    const normal = accessor(glb, glb.json.meshes![0]!.primitives[0]!.attributes.NORMAL!);
    for (let i = 0; i < normal.count; i += 1) {
      const n = [0, 1, 2].map((c) => normal.get(i, c) + (c === i % 3 ? 0.4 : 0));
      const length = Math.hypot(...n);
      for (let c = 0; c < 3; c += 1) normal.raw[i * 3 + c] = n[c]! / length;
    }
  }, faceted());
}

test("an asset's faces are flat unless its surface is smooth, and then they are rounded, in both tools' versions", () => {
  for (const tool of TOOLS) {
    failsWith(rounded(tool), "surface", tool);
    const { record, glbs } = rounded(tool);
    const problems = problemsOf({ record: { ...record, surface: "smooth", light: "smooth" }, glbs });
    const other = TOOLS.find((each) => each !== tool)!;
    assert.ok(problems.length > 0 && problems.every((problem) => problem.startsWith(`surface: rabbit (${other}):`)), `only the version left flat fails: ${problems.join(" | ")}`);
  }
});

test("a surface is faceted or smooth, and a smooth one takes the scenery's soft light, never the hard bands", () => {
  const { record, glbs } = faceted();
  assert.deepEqual(problemsOf({ record: { ...record, surface: "faceted" }, glbs }), []);
  failsWith({ record: { ...record, surface: "furry" as AssetRecord["surface"] }, glbs }, "record");
  failsWith({ record: { ...record, surface: "smooth", light: "toon" }, glbs }, "record");
  failsWith({ record: { ...record, surface: "smooth", light: undefined }, glbs }, "record");
});

test("a record's faces names one of its states and the way it faces, +X or +Z", () => {
  const { record, glbs } = rabbit();
  assert.deepEqual(problemsOf({ record: { ...record, faces: { default: "+X" } }, glbs }), []);
  failsWith({ record: { ...record, faces: { stand: "+X" } }, glbs }, "record");
  failsWith({ record: { ...record, faces: { default: "up" as "+X" } }, glbs }, "record");
  failsWith({ record: { ...record, faces: "+X" as unknown as AssetRecord["faces"] }, glbs }, "record");
});
