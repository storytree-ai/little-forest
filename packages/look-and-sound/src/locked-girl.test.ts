// The girl Mick locked, as the game draws her (ADR-0061): contracts 2.24, 2.25 and 2.26. That she is the same girl to look at is
// judged by eye, from seen-locked-girl.ts's pictures.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { type Mesh, ShaderMaterial, Vector3 } from "three";

import { SPIRIT_COLOURS, SPIRIT_SCALE } from "./forest-spirit.ts";
import { buildLockedGirl, GIRL_PLAYS, type GirlFiles, type LockedGirl, readGirl } from "./locked-girl.ts";
import { AZIMUTH_DEGREES, towardCamera } from "./meadow-stage.ts";
import { DANCES, IDLES, MOMENTS } from "./spirit-puppet.ts";

const file = (name: string): ArrayBuffer => new Uint8Array(readFileSync(new URL(`../art/girl/${name}`, import.meta.url))).buffer;
const json = (name: string) => JSON.parse(Buffer.from(file(name)).toString());
const files = async (): Promise<GirlFiles> => ({ model: await readGirl(file("girl.vrm")), facts: json("girl.json"), stand: json("movements/stand.json") });
const girl = async (ground?: (x: number, y: number) => number): Promise<LockedGirl> => buildLockedGirl(await files(), 48, ground);

// How every bone of hers is turned and where it is, in numbers; or only those so named.
const held = ({ bones }: LockedGirl, named = /./): number[] => Object.entries(bones).filter(([name]) => named.test(name)).flatMap(([, bone]) => bone.matrixWorld.toArray());
const furthest = (a: number[], b: number[]): number => a.reduce((most, value, k) => Math.max(most, Math.abs(value - b[k]!)), 0);
const where = ({ bones }: LockedGirl, bone: string): Vector3 => new Vector3().setFromMatrixPosition(bones[bone]!.matrixWorld);

// Stands her there from second 1 on, for so long, at so many frames a second.
function stands(her: LockedGirl, seconds: number, fps: number, see: () => void = () => {}): void {
  for (let frame = 0; frame <= seconds * fps; frame += 1) {
    her.place(20, 20, 1 + frame / fps, false);
    see();
  }
}

test("2.24 she stands where the hands put her, over her soft spot, square to the camera and at the depth of her feet", async () => {
  const her = await girl(() => 0.4);
  her.place(30.5, 20.25, 0.5, false);
  const at = new Vector3().setFromMatrixPosition(her.figure.matrix);
  assert.ok(at.distanceTo(new Vector3(30.5 - 24, 0.4, 20.25 - 24)) < 1e-6, "her soles on the land at her place");
  assert.ok(Math.hypot(her.shadow.position.x - at.x, her.shadow.position.z - at.z) < 1e-6 && her.shadow.position.y > 0.4 && her.shadow.position.y < 0.6, "her soft spot under her, just over the ground");
  const [x, y, z] = [new Vector3(), new Vector3(), new Vector3()];
  her.figure.matrix.extractBasis(x, y, z);
  assert.ok(z.dot(towardCamera()) > 0.999 && y.y > 0.5, "a picture facing the camera, head up");
  const { material } = her.figure;
  assert.match(material.vertexShader, /gl_Position\.z = feet\.z/);
  her.before(2);
  assert.equal(material.uniforms.nearer!.value, 2, "and nearer, before her home");
});

test("2.24 she is unlit, in the steps of her one violet and no other, with the soft shadow Mick chose", async () => {
  const her = await girl();
  const { material } = her.figure;
  assert.ok(!material.lights && !material.depthWrite);
  for (const [uniform, colour] of [["shade", SPIRIT_COLOURS.shadow], ["halo", SPIRIT_COLOURS.halo], ["light", SPIRIT_COLOURS.light]] as const) assert.equal(`#${material.uniforms[uniform]!.value.getHexString()}`, colour);
  assert.equal(material.uniforms.under!.value, 0.75, "her soft shadow, as locked");
  const steps = Object.fromEntries(her.skins.map((skin: Mesh) => [skin.name, (skin.material as ShaderMaterial).uniforms.shade!.value ** 2]));
  for (const skin of her.skins) assert.ok(skin.material instanceof ShaderMaterial && !skin.material.lights && !skin.frustumCulled, skin.name);
  // Her hair, her head, her dress (a top and a skirt), and her limbs. Nothing is drawn on her head: it is one flat step.
  assert.deepEqual(Object.values(steps).map((step) => step.toFixed(2)).sort(), ["0.05", "0.12", "0.12", "0.14", "0.22"]);
});

test("2.24 her picture has depth, and is taken from as high as the page Mick locked her on, not from the game's height", async () => {
  const her = await girl();
  assert.ok(her.picture.depthBuffer, "her soft shadow is made from it");
  const down = her.eye.getWorldDirection(new Vector3());
  assert.ok(Math.abs(Math.asin(-down.y) - (28 * Math.PI) / 180) < 1e-6);
  const azimuth = (AZIMUTH_DEGREES * Math.PI) / 180;
  assert.ok(new Vector3(-down.x, 0, -down.z).normalize().distanceTo(new Vector3(Math.sin(azimuth), 0, Math.cos(azimuth))) < 1e-6, "from where the camera is");
});

test("2.24 she faces us, as tall as the flat girl, with her hand and the top of her hair where they are drawn", async () => {
  const her = await girl();
  stands(her, 1, 60);
  const toes = where(her, "ball_l").add(where(her, "ball_r")).sub(where(her, "foot_l")).sub(where(her, "foot_r")).setY(0).normalize();
  assert.ok(toes.dot(towardCamera().setY(0).normalize()) > 0.8, "her toes toward us");
  const soles = new Vector3().setFromMatrixPosition(her.figure.matrix);
  const up = new Vector3().setFromMatrixColumn(her.figure.matrix, 1);
  const high = (point: Vector3): number => point.clone().sub(soles).dot(up) / SPIRIT_SCALE;
  const [hair, hand] = [her.hair(new Vector3()), her.hand(new Vector3())];
  assert.ok(high(hair) > 0.6 && high(hair) < 0.76, `her hair is ${high(hair)} up, in cells of the flat girl, who is 0.7 tall`);
  assert.ok(high(hand) > 0.2 && high(hand) < 0.45, `her hand is ${high(hand)} up`);
  for (const point of [hair, hand]) assert.ok(Math.abs(point.clone().sub(soles).dot(towardCamera())) < 1e-6, "on her picture");
});

test("2.25 standing, she breathes and shifts from the recording, her feet on the ground", async () => {
  const her = await girl();
  const [chest, hips, feet]: [number[], Vector3[], number[]] = [[], [], []];
  stands(her, 9, 30, () => {
    chest.push(where(her, "spine_03").y);
    hips.push(where(her, "pelvis"));
    feet.push(Math.min(where(her, "foot_l").y, where(her, "foot_r").y));
  });
  const [l, r] = [where(her, "foot_l"), where(her, "foot_r")];
  assert.ok(Math.hypot(l.x + r.x, l.z + r.z) / 2 < 0.04, "her feet are over the middle of her soft spot, not to one side as the child stood");
  const over = (values: number[]): number => Math.max(...values) - Math.min(...values);
  assert.ok(over(chest) > 0.001 && over(hips.map(({ x }) => x)) + over(hips.map(({ z }) => z)) > 0.005, "she is never a statue");
  assert.ok(over(chest) < 0.1 && over(feet) < 0.04, "and only stands");
});

test("2.25 the same moment looks the same at 30 and at 60 frames a second", async () => {
  const [slow, quick] = [await girl(), await girl()];
  stands(slow, 4, 30);
  stands(quick, 4, 60);
  assert.ok(held(slow).length > 100 * 16);
  assert.deepEqual(held(slow), held(quick));
});

test("2.25 her dress and hair hang settled from the first, and stir as she does", async () => {
  const her = await girl();
  const loose = /^(hair|skirt)_/;
  her.place(20, 20, 1, false);
  const first = held(her, loose);
  let [step, before] = [0, first];
  stands(her, 5, 60, () => {
    const now = held(her, loose);
    step = Math.max(step, furthest(now, before));
    before = now;
  });
  assert.ok(step > 1e-5, "they are not stiff");
  assert.ok(step < 0.03, `nothing falls into place or jumps: ${step} in a frame`);
  // Her dress hangs: every chain of it ends well below where it starts.
  for (let chain = 0; her.bones[`skirt_${chain}_0`] !== undefined; chain += 1) assert.ok(where(her, `skirt_${chain}_0`).y - where(her, `skirt_${chain}_3`).y > 0.08, `skirt ${chain}`);
});

test("2.25 neither a long gap nor being moved across the glade throws her dress and hair about", async () => {
  const [her, still] = [await girl(), await girl()];
  stands(still, 1, 60);
  for (let frame = 0; frame <= 60; frame += 1) her.place(20 + frame * 0.13, 20, 1 + frame / 60, true);
  assert.deepEqual(held(her), held(still), "moved, she only stands, for now");
  const before = held(her);
  her.place(5, 40, 500, false);
  assert.ok(furthest(held(her), before) < 0.1);
});

test("2.26 a list says what she plays for everything the game can ask of her, and what is not yet made plays as standing", async () => {
  const asked = ["standing", "going", "chasing", "noticing", ...Object.keys(DANCES), ...Object.keys(MOMENTS), ...Object.keys(IDLES)];
  assert.deepEqual(Object.keys(GIRL_PLAYS).sort(), asked.sort(), "a name the game has and the list has not, or the other way about: say what she plays for it, or \"not yet\"");
  assert.equal(GIRL_PLAYS.standing, "stand");
  const [her, still] = [await girl(), await girl()];
  still.place(20, 20, 1, false);
  still.place(20, 20, 1.05, false);
  her.place(20, 20, 1, false);
  her.place(20, 20, 1.05, false, "green", 0.5);
  assert.deepEqual(held(her), held(still));
});
