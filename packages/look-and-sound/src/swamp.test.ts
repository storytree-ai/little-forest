import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { Box3, Color, type InstancedMesh, Matrix4, Vector3 } from "three";

import { type Frog, HOME, SAD } from "@little-forest/animals/frogs";
import type { Lily } from "@little-forest/meadow/lilies";
import { createMeadow } from "@little-forest/meadow/meadow";

import { type ArtRecord, loadArtKinds } from "./art-kinds.ts";
import { buildFrogs, FROG_JOINTS, FROG_PARTS, LEAP_HIGH } from "./frogs.ts";
import { buildLilies, LEAF_HIGH } from "./lilies.ts";
import { buildMeadowStage, GROUND_CELLS } from "./meadow-stage.ts";

// The swamp as drawn (ADR-0040 D7): its ground and water, its lilies and its frogs.

function asset(id: string) {
  const folder = new URL(`../art/assets/${id}/`, import.meta.url);
  const record = JSON.parse(readFileSync(new URL("asset.json", folder), "utf8")) as ArtRecord;
  const bytes = readFileSync(fileURLToPath(new URL(record.versions[record.drawn].glb.file, folder)));
  return { record, glb: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer };
}
const kinds = () => loadArtKinds(["frog", "lily"].map(asset));
const at = (mesh: InstancedMesh, k: number) => {
  const matrix = new Matrix4();
  mesh.getMatrixAt(k, matrix);
  return { spot: new Vector3().setFromMatrixPosition(matrix), size: new Vector3().setFromMatrixScale(matrix).x, matrix };
};
const live = { minX: 0, minY: 0, maxX: 48, maxY: 48 };
const lily = (more: Partial<Lily>): Lily => ({ id: 4, x: 20.5, y: 22.5, growth: 1, flower: 1, health: 1, ...more });
const frog = (more: Partial<Frog>): Frog => ({ id: 1, state: HOME, x: 20, y: 20, lastX: 20, lastY: 20, heading: 0, hop: 0, lastHop: 0, to: { x: 20, y: 20 }, pad: undefined, croak: 0, under: 0, lastUnder: 0, ...more });
const partOf = (mesh: InstancedMesh, name: string): InstancedMesh => (mesh.userData.parts as Record<string, InstancedMesh>)[name]!;

test("ADR-0040 D7 ground turning to swamp is told to the ground's shader cell by cell, and its water goes from blue to a murky green", () => {
  const meadow = createMeadow({ seed: 5 });
  const stage = buildMeadowStage();
  const cell = 20 * GROUND_CELLS + 12;
  meadow.open[cell] = 1;
  meadow.depth[cell] = 0.2;
  const water = (): Color => {
    stage.paintWater(meadow);
    const colours = stage.water.geometry.getAttribute("color");
    return new Color(colours.getX(cell), colours.getY(cell), colours.getZ(cell));
  };
  const blue = water();
  assert.ok(blue.b > blue.g);
  const version = stage.swamp.version;
  water();
  assert.equal(stage.swamp.version, version, "with nothing changed nothing is sent to the GPU again");
  meadow.swamp[cell] = 1;
  const murky = water();
  assert.ok(murky.g > murky.b && murky.g > murky.r, "greener than it is blue");
  assert.ok(stage.swamp.version > version);
  const shades = stage.swamp.image.data as Uint8Array;
  assert.deepEqual([shades[cell], shades[cell + 5]], [255, 0]);
});

test("ADR-0040 D7 a lily lies on the water, small when young, and flowers only when its flower has opened; those far off are not drawn", async () => {
  const drawn = buildLilies(await kinds(), buildMeadowStage().ramp, 48, () => 0.7);
  assert.equal(drawn.leaves.userData.fromAsset, true);
  drawn.place([], live, 0);
  assert.equal(drawn.leaves.visible, false);
  drawn.place([lily({ growth: 0, flower: 0 }), lily({}), lily({ x: 90 })], live, 0);
  assert.equal(drawn.leaves.count, 2);
  const [young, grown] = [at(drawn.leaves, 0), at(drawn.leaves, 1)];
  assert.ok(Math.abs(grown.spot.x + 3.5) < 1e-6 && Math.abs(grown.spot.z + 1.5) < 1e-6 && Math.abs(grown.spot.y - 0.7) < 0.03);
  assert.ok(young.size < 0.4 * grown.size);
  assert.ok(at(partOf(drawn.leaves, "flower"), 0).size < 0.01 && at(partOf(drawn.leaves, "flower"), 1).size > 0.7);
});

test("ADR-0046 D5 a lily whose water has gone pales to straw and shrivels, its flower bowed", async () => {
  const drawn = buildLilies(await kinds(), buildMeadowStage().ramp, 48);
  drawn.place([lily({}), lily({ health: 0.2 })], live, 0);
  const [well, ill] = [new Color(), new Color()];
  drawn.leaves.getColorAt(0, well);
  drawn.leaves.getColorAt(1, ill);
  assert.ok(ill.r > well.r && ill.b < well.b);
  assert.ok(at(drawn.leaves, 1).size < 0.85 * at(drawn.leaves, 0).size);
  const upright = (k: number): number => new Vector3(0, 1, 0).transformDirection(at(partOf(drawn.leaves, "flower"), k).matrix).y;
  assert.ok(upright(0) > 0.98 && upright(1) < 0.75);
});

test("ADR-0045 D1 the frog is made of the parts that move, each turning where its asset says", () => {
  const { record } = asset("frog");
  assert.deepEqual([...record.parts!].sort(), [...FROG_PARTS].sort());
  for (const part of FROG_PARTS) assert.deepEqual(FROG_JOINTS[part].at, record.joints![`default-${part}`]!.at, part);
});

test("ADR-0040 D7 a frog sits on its leaf, floats low in the water, leaps in an arc with its legs behind it, and puffs its throat", async () => {
  const drawn = buildFrogs(await kinds(), buildMeadowStage().ramp, 48, () => 0.5, () => true);
  const high = (one: Frog, alpha = 1): number => {
    drawn.place([one], alpha, 0);
    return at(drawn.frogs, 0).spot.y;
  };
  assert.ok(Math.abs(high(frog({ pad: lily({}) })) - 0.5 - LEAF_HIGH) < 1e-6);
  assert.ok(high(frog({ id: 2 })) < 0.45, "in the water, only the top of it shows");
  high(frog({ id: 3, pad: lily({}) }));
  const foot = (): number => {
    const legs = partOf(drawn.frogs, "hindl");
    legs.geometry.computeBoundingBox();
    const box = legs.geometry.boundingBox!.clone().applyMatrix4(at(legs, 0).matrix);
    return box.min.x - at(drawn.frogs, 0).spot.x;
  };
  const folded = foot();
  const midway = high(frog({ id: 3, x: 20.5, lastX: 20.3, hop: 0.5, lastHop: 0.3, to: { x: 21, y: 20 }, pad: lily({}) }));
  assert.ok(Math.abs(midway - 0.5 - LEAF_HIGH - LEAP_HIGH) < 0.01, `${midway}`);
  assert.ok(foot() < folded - 0.1, "stretched out behind");
  high(frog({ id: 5, under: 1, lastUnder: 1 }));
  assert.ok(new Box3().setFromBufferAttribute(drawn.frogs.geometry.getAttribute("position").clone().applyMatrix4(at(drawn.frogs, 0).matrix) as never).max.y < 0.5, "and one that has dived does not show");
  high(frog({ id: 4, croak: 0.257 }), 1);
  assert.ok(at(partOf(drawn.frogs, "throat"), 0).size > 1.6);
});

test("ADR-0040 D7 a frog whose water has gone shows it: its green dulls and it sinks its head", async () => {
  const drawn = buildFrogs(await kinds(), buildMeadowStage().ramp, 48);
  const look = (state: Frog["state"], seconds: number): { shade: Color; nose: number } => {
    drawn.place([frog({ state })], 1, seconds);
    const shade = new Color();
    drawn.frogs.getColorAt(0, shade);
    return { shade, nose: new Vector3(1, 0, 0).transformDirection(at(drawn.frogs, 0).matrix).y };
  };
  const well = look(HOME, 0);
  look(SAD, 1);
  const sad = look(SAD, 4);
  assert.ok(sad.shade.g < 0.8 * well.shade.g && sad.nose < well.nose - 0.1);
});
