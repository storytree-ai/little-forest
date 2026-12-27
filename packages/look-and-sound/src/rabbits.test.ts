import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { Color, Euler, InstancedMesh, Matrix4, Quaternion, Vector3 } from "three";

import { COMING, createRabbits, DIGGING, DRINKING, GRAZING, HUNGRY, LEAVING, RESTING, SHELTERING, SLEEPING, THIRSTY, WATCHING, WITH_HER } from "@little-forest/animals/rabbits";
import { BURROW_RADIUS, createMeadow } from "@little-forest/meadow/meadow";

import { loadArtKinds, type ArtRecord } from "./art-kinds.ts";
import { BURROW_SUNK } from "./burrow-trip.ts";
import { buildMeadowStage, towardCamera } from "./meadow-stage.ts";
import { BABY_SIZE, BURROW_HOLE, burrowGeometry, buildRabbits, HOP_HEIGHT, HUNGRY_TINT, RABBIT_KIND, THOUGHT_HEIGHT } from "./rabbits.ts";

const ramp = () => buildMeadowStage().ramp;

function placed(mesh: InstancedMesh, index: number): { position: Vector3; turn: Euler; scale: Vector3 } {
  const matrix = new Matrix4();
  mesh.getMatrixAt(index, matrix);
  const position = new Vector3();
  const rotation = new Quaternion();
  const scale = new Vector3();
  matrix.decompose(position, rotation, scale);
  return { position, turn: new Euler().setFromQuaternion(rotation, "YZX"), scale };
}

// A meadow with four rabbits in it, set by hand: one munching facing +y, one mid-hop, one hungry, one on its way out.
function fourRabbits() {
  const meadow = createMeadow({ seed: 1 });
  meadow.grass.fill(0.9);
  const rabbits = createRabbits(meadow);
  for (let k = 0; k < 4; k += 1) rabbits.crowdIn(22, 22);
  assert.equal(rabbits.count, 4);
  const at: [number, number, number, number, number][] = [
    [22, 22, GRAZING, 1, 0],
    [24, 21, GRAZING, 0, 0.5],
    [25, 24, HUNGRY, 0, 0],
    [19.5, 23, LEAVING, 0, 0],
  ];
  at.forEach(([x, y, state, munching, hop], rabbit) => {
    rabbits.x[rabbit] = rabbits.lastX[rabbit] = x;
    rabbits.y[rabbit] = y;
    rabbits.lastY[rabbit] = y - 0.5;
    rabbits.state[rabbit] = state;
    rabbits.munching[rabbit] = munching;
    rabbits.hop[rabbit] = hop;
  });
  rabbits.heading[0] = Math.PI / 2;
  return { meadow, rabbits };
}

test("2.4 rabbits draw on the grass where the animal arrays put them, one instanced mesh per state", async () => {
  const { rabbits } = fourRabbits();
  const drawn = buildRabbits(await loadArtKinds([]), ramp(), 48);
  drawn.place(rabbits, 1, 0);
  const meshes = drawn.group.children.filter((child): child is InstancedMesh => child instanceof InstancedMesh);
  for (const mesh of [drawn.grazing, drawn.hungry, drawn.thoughts, drawn.shadows]) assert.ok(meshes.includes(mesh));
  assert.equal(drawn.grazing.count, 2);
  assert.equal(drawn.hungry.count, 2, "a rabbit leaving still shows its hunger");
  assert.equal(drawn.thoughts.count, 2, "each hungry rabbit thinks of food it has not got");
  assert.equal(drawn.shadows.count, 4);

  const munching = placed(drawn.grazing, 0);
  assert.ok(Math.abs(munching.position.x - (22 - 24)) < 0.01 && Math.abs(munching.position.z - (22 - 24)) < 0.01, "where the rabbit is");
  assert.ok(Math.abs(munching.position.y) < 0.05, "sitting on the grass");
  const face = new Vector3(1, 0, 0).applyEuler(munching.turn);
  assert.ok(face.z > 0.8, `it faces its heading (${face.toArray()})`);
  assert.ok(face.y < -0.1, `it tips down to the grass, nibbling; its head goes the rest of the way (rabbit-moves.test.ts) (${face.toArray()})`);

  const hopping = placed(drawn.grazing, 1);
  assert.ok(Math.abs(hopping.position.y - HOP_HEIGHT) < 0.01 && HOP_HEIGHT > 0.1, `mid-hop it is up in the air (${hopping.position.y})`);

  drawn.place(rabbits, 0.5, 0);
  assert.ok(Math.abs(placed(drawn.grazing, 0).position.z - (21.75 - 24)) < 0.01, "drawn between ticks, so it glides");
});

test("2.4 a rabbit that has stopped to watch her stands up tall and still, ears up, and one settled by her sits low", async () => {
  const drawnAs = async (state: number, tucked: number): Promise<{ nose: number; high: number }> => {
    const { rabbits } = fourRabbits();
    [rabbits.state[0], rabbits.munching[0], rabbits.tucked[0]] = [state, 0, tucked];
    const drawn = buildRabbits(await loadArtKinds([]), ramp(), 48);
    drawn.place(rabbits, 1, 0);
    const { turn, position } = placed(drawn.grazing, 0);
    return { nose: new Vector3(1, 0, 0).applyEuler(turn).y, high: position.y };
  };
  const [watching, stopped, sitting, settled] = [await drawnAs(WATCHING, 0), await drawnAs(COMING, 0), await drawnAs(WITH_HER, 0), await drawnAs(WITH_HER, 1)];
  assert.ok(watching.nose > 0.1, `up tall, watching (${watching.nose})`);
  assert.ok(stopped.nose > 0.1, `and as it stops on its way to her (${stopped.nose})`);
  assert.ok(Math.abs(sitting.nose) < 0.05, `at ease by her (${sitting.nose})`);
  assert.ok(settled.high < sitting.high - 0.05, `low, settled (${settled.high}, ${sitting.high})`);
});

test("2.4 a hungry rabbit shows it: thin, nose to the bare ground, dulled, and a pictured empty tummy over it", async () => {
  const { rabbits } = fourRabbits();
  const drawn = buildRabbits(await loadArtKinds([]), ramp(), 48);
  drawn.place(rabbits, 1, 0);
  const well = placed(drawn.grazing, 1);
  const hungry = placed(drawn.hungry, 0);
  assert.ok(Math.abs(hungry.position.x - (25 - 24)) < 0.01 && Math.abs(hungry.position.z - (24 - 24)) < 0.01, "where the hungry rabbit is");
  assert.ok(hungry.scale.z < well.scale.z * 0.85, `thin (${hungry.scale.z} against ${well.scale.z})`);
  const nose = new Vector3(1, 0, 0).applyEuler(hungry.turn);
  assert.ok(nose.y < -0.08, `tipped down to the ground it sniffs, its head hung lower still (rabbit-moves.test.ts) (${nose.toArray()})`);
  const tint = new Color();
  drawn.hungry.getColorAt(0, tint);
  assert.equal(tint.getHex(), HUNGRY_TINT.getHex());
  assert.ok(HUNGRY_TINT.getHSL({ h: 0, s: 0, l: 0 }).s < 0.35, "a grey, sad tint");
  const thought = placed(drawn.thoughts, 0);
  assert.ok(Math.abs(thought.position.x - hungry.position.x) < 0.5 && Math.abs(thought.position.z - hungry.position.z) < 0.5, "the thought is over that rabbit");
  assert.ok(thought.position.y > THOUGHT_HEIGHT - 0.1 && THOUGHT_HEIGHT > 0.8, "above its ears");
});

test("ADR-0040 D8 a baby rabbit draws as the same rabbit, small, hopping lower with a smaller shadow, and grows", async () => {
  const { rabbits } = fourRabbits();
  const drawn = buildRabbits(await loadArtKinds([]), ramp(), 48);
  drawn.place(rabbits, 1, 0);
  const [grownUp, grownShadow] = [placed(drawn.grazing, 1), placed(drawn.shadows, 1)];
  const sizes: number[] = [];
  for (const grown of [0, 0.5, 1]) {
    rabbits.grown[1] = grown;
    drawn.place(rabbits, 1, 0);
    const baby = placed(drawn.grazing, 1);
    sizes.push(baby.scale.y / grownUp.scale.y);
    if (grown > 0) continue;
    assert.ok(baby.position.y < grownUp.position.y * 0.6, "its hops are little");
    assert.ok(placed(drawn.shadows, 1).scale.x < grownShadow.scale.x * 0.7, "and its shadow small");
  }
  assert.ok(Math.abs(sizes[0]! - BABY_SIZE) < 1e-3 && BABY_SIZE >= 0.35 && BABY_SIZE <= 0.6, `small, but seen (${sizes[0]})`);
  assert.ok(sizes[1]! > sizes[0]! && Math.abs(sizes[2]! - 1) < 1e-3, `it grows to a grown rabbit's size (${sizes})`);
});

test("2.4 rabbits draw through the art seam: the accepted rabbit asset in both states", async () => {
  const folder = new URL("../art/assets/rabbit/", import.meta.url);
  const record = JSON.parse(readFileSync(new URL("asset.json", folder), "utf8")) as ArtRecord;
  const bytes = readFileSync(fileURLToPath(new URL(record.versions[record.drawn].glb.file, folder)));
  const kinds = await loadArtKinds([{ record, glb: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer }]);
  assert.equal(record.kind, RABBIT_KIND);
  const drawn = buildRabbits(kinds, ramp(), 48);
  assert.equal(drawn.grazing.userData.fromAsset, true);
  assert.equal(drawn.hungry.geometry, drawn.grazing.geometry, "a hungry rabbit is the same rabbit, posed, thinned and tinted");
});

// Four more set by hand: one thirsty, one drinking facing +x, one digging, and one resting at home in its burrow.
function fourMore() {
  const { meadow, rabbits } = fourRabbits();
  const at: [number, number, number][] = [
    [26, 26, THIRSTY],
    [23, 25, DRINKING],
    [21, 21, DIGGING],
    [24.5, 22.5, RESTING],
  ];
  at.forEach(([x, y, state], k) => {
    const rabbit = rabbits.crowdIn(x, y);
    rabbits.state[rabbit] = state;
    rabbits.thirsty[rabbit] = state === THIRSTY ? 1 : 0;
    rabbits.drinking[rabbit] = state === DRINKING ? 1 : 0;
    rabbits.digging[rabbit] = state === DIGGING ? 1 : 0;
    rabbits.home[rabbit] = state === RESTING ? 0 : -1;
    rabbits.heading[rabbit] = 0;
    assert.equal(rabbit, 4 + k);
  });
  meadow.dig(24.5, 22.5);
  meadow.dig(20, 26);
  return { meadow, rabbits };
}

test("a thirsty rabbit shows it as a hungry one does, but over it a pictured drop of water, never a bar", async () => {
  const { meadow, rabbits } = fourMore();
  const drawn = buildRabbits(await loadArtKinds([]), ramp(), 48);
  drawn.place(rabbits, 1, 0, meadow.burrows);
  assert.equal(drawn.hungry.count, 3, "thin and dulled: the hungry, the thirsty and the one leaving");
  assert.equal(drawn.thoughts.count, 2, "a thought of grass over each hungry one");
  assert.equal(drawn.thirsts.count, 1, "a drop of water over the thirsty one");
  const thirsty = placed(drawn.hungry, 2);
  assert.ok(Math.abs(thirsty.position.x - 2) < 0.01 && Math.abs(thirsty.position.z - 2) < 0.01, "the thirsty rabbit, drawn sad");
  const drop = placed(drawn.thirsts, 0);
  assert.ok(Math.hypot(drop.position.x - 2, drop.position.z - 2) < 0.5 && drop.position.y > THOUGHT_HEIGHT - 0.1, "the drop is over it");
});

test("ADR-0045 a hungry rabbit thinks of grass and a thirsty one of water, each thought popping up as the want comes", async () => {
  const folder = new URL("../art/assets/thought/", import.meta.url);
  const record = JSON.parse(readFileSync(new URL("asset.json", folder), "utf8")) as ArtRecord;
  const bytes = readFileSync(fileURLToPath(new URL(record.versions[record.drawn].glb.file, folder)));
  const kinds = await loadArtKinds([{ record, glb: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer }]);
  const { meadow, rabbits } = fourMore();
  const drawn = buildRabbits(kinds, ramp(), 48);
  const none = () => assert.fail("drawn from the asset");
  assert.equal(drawn.thoughts.geometry, kinds.geometry(record.kind, "grass", none));
  assert.equal(drawn.thirsts.geometry, kinds.geometry(record.kind, "water", none));
  const big = (mesh: InstancedMesh, seconds: number) => {
    drawn.place(rabbits, 1, seconds, meadow.burrows);
    return placed(mesh, 0).scale.x;
  };
  big(drawn.thirsts, 5);
  const coming = big(drawn.thirsts, 5.03);
  const full = big(drawn.thirsts, 8);
  assert.ok(full > 1 && coming < full / 2, `it comes up from nothing, and stays (${coming}, then ${full})`);
  assert.ok(big(drawn.thoughts, 8.5) === full, "a hungry one's is as big");
  // The thirsty one is hungry now instead: that is a new thought.
  rabbits.thirsty[4] = 0;
  drawn.place(rabbits, 1, 9, meadow.burrows);
  drawn.place(rabbits, 1, 9.03, meadow.burrows);
  assert.ok(placed(drawn.thoughts, 2).scale.x < full / 2 && placed(drawn.thoughts, 0).scale.x === full);
});

test("drinking, digging and resting at home are told by what the rabbit does", async () => {
  const { meadow, rabbits } = fourMore();
  const drawn = buildRabbits(await loadArtKinds([]), ramp(), 48);
  drawn.place(rabbits, 1, 0.3, meadow.burrows);
  // The well rabbits in order: the munching one, the hopping one, then drinking, digging and resting.
  assert.equal(drawn.grazing.count, 5);
  const drinking = placed(drawn.grazing, 2);
  const nose = new Vector3(1, 0, 0).applyEuler(drinking.turn);
  assert.ok(nose.x > 0.5 && nose.y < -0.2, `nose down to the water it faces (${nose.toArray()})`);
  const digging = placed(drawn.grazing, 3);
  const down = new Vector3(1, 0, 0).applyEuler(digging.turn);
  assert.ok(down.y < -0.2, `digging, head down (${down.toArray()})`);
  const resting = placed(drawn.grazing, 4);
  assert.ok(Math.hypot(resting.position.x - 0.5, resting.position.z + 1.5) < 0.8, "at its burrow, before the mouth (burrow-trip.test.ts)");
  assert.ok(Math.abs(resting.position.y) < 0.01, "not yet gone down, it stands on the ground: never sunk in sitting on top");
});

test("a rabbit run off by a flood hops off as a happy one does: no hunger shown, no thought over it", async () => {
  const { rabbits } = fourRabbits();
  rabbits.flooded[3] = 1;
  const drawn = buildRabbits(await loadArtKinds([]), ramp(), 48);
  drawn.place(rabbits, 1, 0);
  assert.equal(drawn.hungry.count, 1, "only the hungry one shows hunger");
  assert.equal(drawn.thoughts.count, 1);
  assert.equal(drawn.grazing.count, 3, "the one run off by the flood hops as it ever does");
});

test("ADR-0039 D5 a rabbit goes down into its burrow out of sight, and comes back up out of it", async () => {
  const { meadow, rabbits } = fourMore();
  const drawn = buildRabbits(await loadArtKinds([]), ramp(), 48);
  const resting = 7;
  rabbits.under[resting] = 0.5;
  drawn.place(rabbits, 1, 0.3, meadow.burrows);
  assert.equal(drawn.grazing.count, 4);
  assert.equal(drawn.going.count, 1, "half way in at its burrow's mouth (burrow-trip.test.ts)");
  rabbits.under[resting] = 1;
  drawn.place(rabbits, 1, 0.3, meadow.burrows);
  assert.equal(drawn.going.count, 0);
  assert.equal(drawn.grazing.count, 4, "down in it, out of sight: not drawn");
  assert.equal(drawn.shadows.count, rabbits.count - 1, "nor its shadow");
  assert.equal(drawn.burrows.count, 2, "its burrow still there");
  rabbits.under[resting] = 0;
  drawn.place(rabbits, 1, 0.3, meadow.burrows);
  assert.equal(drawn.grazing.count, 5, "back up out of it");
});

test("ADR-0039 D5 a sleepy rabbit with no burrow naps in the open, lying low and still", async () => {
  const { meadow, rabbits } = fourMore();
  rabbits.state[5] = SLEEPING;
  rabbits.drinking[5] = 0;
  const drawn = buildRabbits(await loadArtKinds([]), ramp(), 48);
  drawn.place(rabbits, 1, 0.3, meadow.burrows);
  const napping = placed(drawn.grazing, 2);
  assert.ok(Math.abs(napping.position.x + 1) < 0.01 && Math.abs(napping.position.z - 1) < 0.01, "where it is");
  assert.ok(napping.position.y < -0.05, `folded down low on its legs (${napping.position.y})`);
  const nose = new Vector3(1, 0, 0).applyEuler(napping.turn);
  assert.ok(Math.abs(nose.y) < 0.05, "its head resting, not nibbling or lapping");
});

test("2.4 a rabbit bolting from the rain is drawn hopping well, and sat tight under a bush, low and still", async () => {
  const { meadow, rabbits } = fourMore();
  rabbits.state[5] = SHELTERING;
  rabbits.drinking[5] = 0;
  rabbits.hop[5] = 0.5;
  const drawn = buildRabbits(await loadArtKinds([]), ramp(), 48);
  drawn.place(rabbits, 1, 0.3, meadow.burrows);
  const bolting = placed(drawn.grazing, 2);
  assert.ok(Math.abs(bolting.position.y - HOP_HEIGHT) < 0.01 && bolting.scale.y > 0.95, "up in the air, no hunger shown");
  rabbits.hop[5] = 0;
  rabbits.tucked[5] = 1;
  drawn.place(rabbits, 1, 0.3, meadow.burrows);
  const sat = placed(drawn.grazing, 2);
  assert.ok(sat.position.y < -0.05 && sat.position.y > -0.12, `sat low (${sat.position.y})`);
  assert.ok(Math.abs(sat.position.x + 1) < 0.01 && Math.abs(sat.position.z - 1) < 0.01, "where it is");
});

test("2.4 a rabbit bolting home goes round to its burrow's mouth as one going to rest does", async () => {
  const { meadow, rabbits } = fourMore();
  const drawnAs = async (state: number) => {
    rabbits.state[7] = state;
    rabbits.x[7] = rabbits.lastX[7] = 24.5;
    rabbits.y[7] = rabbits.lastY[7] = 21.9;
    rabbits.heading[7] = Math.PI / 2;
    const drawn = buildRabbits(await loadArtKinds([]), ramp(), 48);
    drawn.place(rabbits, 1, 0.3, meadow.burrows);
    return placed(drawn.grazing, 4).position;
  };
  const [resting, bolting] = [await drawnAs(RESTING), await drawnAs(SHELTERING)];
  assert.ok(resting.distanceTo(bolting) < 1e-6, "the same way in");
});

test("the burrows are drawn where the meadow holds them, each a hole in a low bank of dug earth", async () => {
  const { meadow, rabbits } = fourMore();
  const drawn = buildRabbits(await loadArtKinds([]), ramp(), 48);
  drawn.place(rabbits, 1, 0, meadow.burrows);
  assert.equal(drawn.burrows.count, 2);
  const second = placed(drawn.burrows, 1);
  assert.ok(Math.abs(second.position.x + 4) < 0.01 && Math.abs(second.position.z - 2) < 0.01);
  drawn.burrows.geometry.computeBoundingBox();
  const box = drawn.burrows.geometry.boundingBox!;
  assert.ok(box.max.x - box.min.x <= 2 * BURROW_RADIUS + 0.2 && box.max.x - box.min.x >= 2 * BURROW_RADIUS - 0.1, "its footprint's size");
  assert.ok(box.max.y < 0.25, "low: nothing a rabbit cannot hop over");
  assert.ok(drawn.group.children.includes(drawn.burrows));
});

test("the burrow asset is drawn sunk to its ground line, so its foot goes into the land", async () => {
  const { meadow, rabbits } = fourMore();
  const folder = new URL("../art/assets/burrow/", import.meta.url);
  const record = JSON.parse(readFileSync(new URL("asset.json", folder), "utf8")) as ArtRecord;
  const file = readFileSync(new URL(record.versions[record.drawn].glb.file, folder));
  const kinds = await loadArtKinds([{ record, glb: file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer }]);
  const drawn = buildRabbits(kinds, ramp(), 48, undefined, () => 0.3);
  drawn.place(rabbits, 1, 0, meadow.burrows);
  assert.equal(drawn.burrows.userData.fromAsset, true);
  assert.ok(Math.abs(placed(drawn.burrows, 0).position.y - (0.3 - BURROW_SUNK)) < 1e-6);
});

// Mick, 2026-12-21 (voice.note_b67976f611d0, ADR-0039 D5): "maybe even add topology so it looks like a burrow into a
// hill." The burrow is an opening in the slope's face, not a mark on flat ground.
test("ADR-0039 D5 a burrow is an opening dug into the slope, facing down the hill", async () => {
  const { meadow, rabbits } = fourMore();
  const facing = async (ground: (x: number, y: number) => number): Promise<Vector3> => {
    const drawn = buildRabbits(await loadArtKinds([]), ramp(), 48, undefined, ground);
    drawn.place(rabbits, 1, 0, meadow.burrows);
    const matrix = new Matrix4();
    drawn.burrows.getMatrixAt(0, matrix);
    return new Vector3(1, 0, 0).transformDirection(matrix);
  };
  // The hole: the dark of it stands in the burrow's face, its opening out along +x more than up.
  const geometry = burrowGeometry();
  const [colours, normals] = [geometry.getAttribute("color"), geometry.getAttribute("normal")];
  const dark = new Color(BURROW_HOLE);
  const out = new Vector3();
  for (let vertex = 0; vertex < colours.count; vertex += 1) {
    if (Math.abs(colours.getX(vertex) - dark.r) + Math.abs(colours.getY(vertex) - dark.g) + Math.abs(colours.getZ(vertex) - dark.b) < 1e-3) out.add(new Vector3().fromBufferAttribute(normals, vertex));
  }
  assert.ok(out.normalize().x > 0.75 && out.x > out.y, `the opening faces out of the slope, not up at the sky (${out.toArray().map((n) => n.toFixed(2))})`);
  // Downhill toward +x on the land (meadow x): it faces that way, tipped down with the slope.
  const east = await facing((x) => 0.3 * (40 - x));
  assert.ok(east.x > 0.9 && east.y < -0.15, `down the hill toward +x (${east.toArray().map((n) => n.toFixed(2))})`);
  // Downhill toward -y on the land (world -z).
  const north = await facing((_x, y) => 0.3 * y);
  assert.ok(north.z < -0.9 && north.y < -0.15, `down the hill toward -z (${north.toArray().map((n) => n.toFixed(2))})`);
  // On even ground it faces the camera, so she sees into it.
  const even = await facing(() => 0);
  const camera = towardCamera().setY(0).normalize();
  assert.ok(even.dot(camera) > 0.9, "on even ground, toward the camera");
});
