import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { InstancedMesh, Matrix4, Vector3 } from "three";

import { CARRYING, CUBS, createFoxes, DEN_FACES, type Fox, type Foxes, type FoxScene } from "@little-forest/animals/foxes";
import { CAUGHT, createRabbits, WARY } from "@little-forest/animals/rabbits";
import { createMeadow } from "@little-forest/meadow/meadow";

import { loadArtKinds, type ArtRecord } from "./art-kinds.ts";
import { FOX_DOES, FOX_JOINTS, FOX_PARTS, foxMoves } from "./fox-moves.ts";
import { buildFoxes, CUB_SIZE } from "./foxes.ts";
import { buildMeadowStage } from "./meadow-stage.ts";
import { buildRabbits } from "./rabbits.ts";
import { createCues } from "./sound.ts";

function asset(id: string) {
  const folder = new URL(`../art/assets/${id}/`, import.meta.url);
  const record = JSON.parse(readFileSync(new URL("asset.json", folder), "utf8")) as ArtRecord;
  const bytes = readFileSync(fileURLToPath(new URL(record.versions[record.drawn].glb.file, folder)));
  return { record, glb: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer };
}
const kinds = () => loadArtKinds(["fox", "den", "rabbit"].map(asset));

const at = (mesh: InstancedMesh, k: number) => {
  const matrix = new Matrix4();
  mesh.getMatrixAt(k, matrix);
  return { spot: new Vector3().setFromMatrixPosition(matrix), size: new Vector3().setFromMatrixScale(matrix).y, matrix };
};

test("ADR-0045 D1 the fox is made of the parts that move, each turning where its asset says", () => {
  const { record } = asset("fox");
  assert.deepEqual([...record.parts!].sort(), [...FOX_PARTS].sort());
  for (const part of FOX_PARTS) assert.deepEqual(FOX_JOINTS[part].at, record.joints![`default-${part}`]!.at, part);
});

test("a family is drawn from its assets: a mother, her small cubs, and their den, each where it is", async () => {
  const meadow = createMeadow({ seed: 1 });
  const foxes = createFoxes(meadow, createRabbits(meadow));
  const drawn = buildFoxes(await kinds(), buildMeadowStage().ramp, meadow.size);
  drawn.place(foxes, 1, 0);
  assert.deepEqual([drawn.foxes.visible, drawn.dens.visible, drawn.ring.visible], [false, false, false], "none before they come");
  foxes.crowdIn(24, 24);
  drawn.place(foxes, 1, 0);
  assert.equal(drawn.foxes.count, 1 + CUBS);
  assert.equal(drawn.dens.count, 1);
  const half = meadow.size / 2;
  const [fox] = foxes.foxes;
  assert.ok(at(drawn.foxes, 0).spot.distanceTo(new Vector3(fox!.x - half, 0, fox!.y - half)) < 0.3);
  fox!.cubs.forEach((cub, k) => {
    const { spot, size } = at(drawn.foxes, k + 1);
    assert.ok(Math.abs(size - CUB_SIZE) < 1e-6 && Math.hypot(spot.x - (cub.x - half), spot.z - (cub.y - half)) < 0.05);
  });
  // Its mouth is turned to the camera.
  const mouth = new Vector3(1, 0, 0).transformDirection(at(drawn.dens, 0).matrix);
  assert.ok(Math.abs(Math.atan2(mouth.z, mouth.x) - DEN_FACES) < 1e-6);
});

test("ADR-0046 D7 while the forest waits for her tap the cubs show their hunger and a ring breathes round the rabbit, and only then", async () => {
  const meadow = createMeadow({ seed: 1 });
  const foxes = createFoxes(meadow, createRabbits(meadow));
  foxes.crowdIn(24, 24);
  const drawn = buildFoxes(await kinds(), buildMeadowStage().ramp, meadow.size);
  const fox = foxes.foxes[0]!;
  const at = (phase: FoxScene["phase"], since: number): Foxes => ({ foxes: foxes.foxes, dens: foxes.dens, scene: { phase, since, lasts: undefined, fox, rabbit: { x: 26, y: 26 } } }) as Foxes;
  const shown = (phase: FoxScene["phase"], since = 2.5) => {
    drawn.place(at(phase, since), 1, 1);
    return [drawn.bowls.count === 1, drawn.ring.visible];
  };
  assert.deepEqual(shown("carry"), [false, false]);
  assert.deepEqual(shown("cubs", 0.5), [false, false], "first she sees them come");
  assert.deepEqual(shown("cubs"), [true, false]);
  assert.deepEqual(shown("ask"), [true, true]);
  assert.ok(Math.hypot(drawn.ring.position.x - 2, drawn.ring.position.z - 2) < 1e-6, "round the rabbit");
  assert.deepEqual(shown("give"), [false, false]);
});

test("a fox passes smoothly from one thing it does to the next, and its legs go as it does", () => {
  const moves = foxMoves();
  let [x, last] = [0, undefined as number[] | undefined];
  for (const does of FOX_DOES) {
    for (let frame = 0; frame < 40; frame += 1) {
      const going = does === "go" || does === "carry";
      if (going) x += 2.2 / 60;
      const { pose } = moves.pose(1, does, x, 0, 1, 0, (FOX_DOES.indexOf(does) * 40 + frame) / 60);
      const now = Object.values(pose);
      assert.ok(now.every(Number.isFinite));
      if (last !== undefined) for (const [k, turned] of now.entries()) assert.ok(Math.abs(turned - last[k]!) < 0.42, `${does} ${Object.keys(pose)[k]} jumps by ${Math.abs(turned - last[k]!).toFixed(2)}`);
      last = [...now];
    }
  }
  const still = foxMoves();
  const swings = (speed: number) => {
    const all: number[] = [];
    for (let frame = 0; frame < 120; frame += 1) all.push(still.pose(2, "go", (frame * speed) / 60, 0, 1, 0, frame / 60 + speed * 10).pose.foreL);
    return Math.max(...all.slice(30)) - Math.min(...all.slice(30));
  };
  assert.ok(swings(0) < 0.01 && swings(2.2) > 0.6, "its legs swing only as it covers ground");
});

test("ADR-0046 D6 a wary rabbit stands tall and still; a caught one hangs, and put down lies on its side, quite still", async () => {
  const meadow = createMeadow({ seed: 1 });
  const rabbits = createRabbits(meadow);
  rabbits.crowdIn(24, 24);
  rabbits.home[0] = -1;
  const drawn = buildRabbits(await kinds(), buildMeadowStage().ramp, meadow.size);
  const parts = (seconds: number): number[] => {
    drawn.place(rabbits, 1, seconds);
    const all = [...at(drawn.grazing, 0).matrix.elements];
    for (const mesh of Object.values(drawn.grazing.userData.parts as Record<string, InstancedMesh>)) all.push(...at(mesh, 0).matrix.elements);
    return all;
  };
  const up = () => new Vector3(0, 1, 0).transformDirection(at(drawn.grazing, 0).matrix).y;
  rabbits.state[0] = WARY;
  parts(0);
  parts(5);
  assert.ok(up() > 0.95, "on its feet");
  rabbits.state[0] = CAUGHT;
  for (const [aloft, high] of [[0.3, true], [0, false]] as const) {
    rabbits.aloft[0] = aloft;
    parts(6);
    const before = parts(20);
    const after = parts(23.7);
    assert.ok(before.every((value, k) => Math.abs(value - after[k]!) < 1e-6), "it does not struggle, nor breathe");
    assert.equal(up() > 0.9, high, high ? "hanging as it is held" : "on its side");
  }
});

test("ADR-0046 D6 a rabbit thumps as it grows wary of a fox, once", () => {
  const cues = createCues(5, WARY);
  cues(2, [1, 2], [0, 0]);
  assert.deepEqual(cues(2, [1, 2], [0, WARY]), [1]);
  assert.deepEqual(cues(2, [1, 2], [0, WARY]), []);
  assert.deepEqual(cues(2, [1, 2], [5, 0]), [0]);
});

// CARRYING is what a fox with a rabbit does: it holds its head up for it.
test("ADR-0046 D6 a fox carrying a rabbit goes at a trot with its head up", async () => {
  const meadow = createMeadow({ seed: 1 });
  const foxes = createFoxes(meadow, createRabbits(meadow));
  foxes.crowdIn(24, 24);
  const drawn = buildFoxes(await kinds(), buildMeadowStage().ramp, meadow.size);
  const head = (state: Fox["state"]) => {
    const fox = { ...foxes.foxes[0]!, state, id: state + 50 } as Fox;
    for (let k = 0; k < 40; k += 1) drawn.place({ foxes: [fox], dens: [], scene: undefined } as unknown as Foxes, 1, k / 20);
    return new Vector3(1, 0, 0).transformDirection(at((drawn.foxes.userData.parts as Record<string, InstancedMesh>)["head"]!, 0).matrix).y;
  };
  assert.ok(head(CARRYING) > head(1) + 0.2, "a stalking one's is low");
});
