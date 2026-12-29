import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { Box3, type BufferAttribute, InstancedMesh, Matrix4, Quaternion, Vector3 } from "three";

import { createRabbits, DIGGING, DRINKING, FLOPS, GRAZING, HUNGRY, LEAP_SECONDS, LEAPS, RUBS, SHELTERING, SLEEPING, SNIFFS, STANDS_UP, THIRSTY, WARY, WITH_HER } from "@little-forest/animals/rabbits";
import { createMeadow } from "@little-forest/meadow/meadow";

import { loadArtKinds, type ArtRecord } from "./art-kinds.ts";
import { buildMeadowStage } from "./meadow-stage.ts";
import { RABBIT_JOINTS, RABBIT_PARTS, type RabbitPart } from "./rabbit-moves.ts";
import { buildRabbits } from "./rabbits.ts";

const folder = new URL("../art/assets/rabbit/", import.meta.url);
const record = JSON.parse(readFileSync(new URL("asset.json", folder), "utf8")) as ArtRecord;
const bytes = readFileSync(fileURLToPath(new URL(record.versions[record.drawn].glb.file, folder)));
const glb = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;

// One rabbit, as the game draws it from its asset, facing +x.
async function one() {
  const meadow = createMeadow({ seed: 1 });
  const rabbits = createRabbits(meadow);
  rabbits.crowdIn(24, 24);
  rabbits.heading[0] = 0;
  rabbits.home[0] = -1;
  rabbits.state[0] = GRAZING;
  const drawn = buildRabbits(await loadArtKinds([{ record, glb }]), buildMeadowStage().ramp, 48);
  const herd = () => (drawn.hungry.count === 1 ? drawn.hungry : drawn.grazing);
  const place = (seconds = 0, alpha = 1) => drawn.place(rabbits, alpha, seconds);
  // The turn of a part (or the body, ""), as drawn; and where a point of it, in the finished model's cells, is.
  const matrix = (part: RabbitPart | "") => {
    const mesh = part === "" ? herd() : (herd().userData.parts as Record<string, InstancedMesh>)[part]!;
    const m = new Matrix4();
    mesh.getMatrixAt(0, m);
    return m;
  };
  const point = (part: RabbitPart | "", x: number, y: number, z = 0) => new Vector3(x, y, z).applyMatrix4(matrix(part));
  // How far a part has turned from its rest on what it hangs on.
  const turned = (part: RabbitPart) => {
    const [body, own] = [new Quaternion().setFromRotationMatrix(rigid(matrix((RABBIT_JOINTS[part].on as RabbitPart | undefined) ?? ""))), new Quaternion().setFromRotationMatrix(rigid(matrix(part)))];
    return body.angleTo(own);
  };
  return { rabbits, drawn, place, matrix, point, turned };
}
const rigid = (m: Matrix4) => new Matrix4().extractRotation(m);
const NOSE = [0.35, 0.35] as const;
const EARTIP = [0.09, 0.78] as const;

test("ADR-0045 D1 the rabbit is made of the parts that move, each turning where its asset says", () => {
  assert.deepEqual([...record.parts!].sort(), [...RABBIT_PARTS].sort());
  for (const part of RABBIT_PARTS) {
    const { at, on } = RABBIT_JOINTS[part];
    assert.deepEqual({ at, on }, { at: record.joints![`default-${part}`]!.at, on: record.joints![`default-${part}`]!.on }, part);
  }
});

test("nibbling and lapping put its head down to the ground, on its neck, while its hind feet stay on the ground", async () => {
  const { rabbits, place, point, turned } = await one();
  place();
  const up = point("head", ...NOSE).y;
  for (const [state, column] of [[GRAZING, "munching"], [DRINKING, "drinking"]] as const) {
    rabbits.state[0] = state;
    rabbits.munching[0] = rabbits.drinking[0] = 0;
    rabbits[column][0] = 1;
    const heights: number[] = [];
    for (let k = 0; k < 12; k += 1) {
      place(10 + k * 0.05);
      heights.push(point("head", ...NOSE).y);
    }
    assert.ok(Math.max(...heights) < up * 0.55, `${column}: its nose is down (${Math.max(...heights)} from ${up})`);
    assert.ok(Math.min(...heights) > -0.03, `${column}: not in the ground (${Math.min(...heights)})`);
    assert.ok(Math.max(...heights) - Math.min(...heights) > 0.01, `${column}: and it moves there`);
    assert.ok(turned("head") > 0.3, "its head turns on its neck");
    assert.ok(Math.abs(point("hindl", -0.05, 0, -0.13).y) < 0.04, "its hind foot on the ground");
  }
});

test("a hop pushes off with the hind legs, reaches out with the front ones, and trails the ears", async () => {
  const { rabbits, place, point, turned } = await one();
  const at = (hop: number) => {
    rabbits.hop[0] = hop;
    place();
    const joint = (part: RabbitPart) => new Vector3().fromArray(RABBIT_JOINTS[part].at as number[]);
    const swing = (part: RabbitPart, foot: [number, number, number]) => point(part, ...foot).x - point("", ...(joint(part).toArray() as [number, number, number])).x;
    return { hind: swing("hindl", [-0.04, 0.02, -0.13]), fore: swing("forel", [0.16, 0.02, -0.07]), ear: turned("earl") };
  };
  const [still, off, top, land] = [at(0), at(0.25), at(0.5), at(0.75)];
  assert.ok(off.hind < still.hind - 0.08, "the hind legs push back as it leaves the ground");
  assert.ok(land.hind > off.hind + 0.1, "and come forward to land");
  assert.ok(land.fore > still.fore + 0.05, "the front legs reach out for the ground");
  assert.ok(top.ear > still.ear + 0.25, "its ears trail");
});

test("between ticks a hop glides, so it never jumps from height to height", async () => {
  const { rabbits, place, point } = await one();
  rabbits.lastX[0] = rabbits.x[0]! - 0.15;
  rabbits.hop[0] = 0.5;
  const heights = [0, 0.5, 1].map((alpha) => (place(0, alpha), point("", 0, 0).y));
  assert.ok(heights[0]! < heights[1]! && heights[1]! < heights[2]!, heights.join());
});

test("2.4 a hungry rabbit shows it in its body: head hung, ears drooped out to its sides, thin", async () => {
  const { rabbits, place, point, matrix } = await one();
  place();
  const well = { nose: point("head", ...NOSE).y, tip: point("earr", ...EARTIP, 0.12) };
  rabbits.state[0] = HUNGRY;
  place(10);
  assert.ok(point("head", ...NOSE).y < well.nose * 0.7, "its head hangs");
  const tip = point("earr", ...EARTIP, 0.12);
  assert.ok(tip.y < well.tip.y - 0.2, `its ears droop (${tip.y} from ${well.tip.y})`);
  assert.ok(new Vector3().setFromMatrixScale(matrix("")).z < 0.85, "thin");
});

test("ADR-0052 D7 a hungry rabbit casts its nose about over the ground; a thirsty one stops and sits up to look for water", async () => {
  const { rabbits, place, point, matrix } = await one();
  place();
  const rest = point("head", ...NOSE).y;
  const nose = (state: number, thirsty: number, from: number) => {
    [rabbits.state[0], rabbits.thirsty[0]] = [state, thirsty];
    const at = Array.from({ length: 80 }, (_, k) => (place(from + k * 0.05), point("head", ...NOSE))).slice(20);
    return { low: Math.min(...at.map(({ y }) => y)), high: Math.max(...at.map(({ y }) => y)), sways: Math.max(...at.map(({ z }) => z)) - Math.min(...at.map(({ z }) => z)) };
  };
  const [hungry, thirsty] = [nose(HUNGRY, 0, 10), nose(THIRSTY, 1, 20)];
  assert.ok(hungry.high < rest * 0.6 && hungry.low > -0.03, `its nose stays down on the ground (${hungry.low} to ${hungry.high})`);
  assert.ok(hungry.sways > 0.3, `casting from side to side (${hungry.sways})`);
  assert.ok(thirsty.low > rest * 1.2, `its head is up, over what it is at rest (${thirsty.low}, ${rest})`);
  assert.ok(thirsty.sways > 0.1, `looking round (${thirsty.sways})`);
  const snout = point("head", ...NOSE).sub(point("head", 0.2, 0.35));
  assert.ok(snout.y > 0.6 * snout.length(), `its nose to the sky, where rain comes from (${snout.y / snout.length()})`);
  assert.ok(new Vector3().setFromMatrixScale(matrix("")).z > 0.95, "and not thin: that is hunger's");
  // And on its way to the next hollow it keeps its head up, never as one that eats.
  rabbits.hop[0] = 0.02;
  for (let k = 0; k < 40; k += 1) {
    place(30 + k * 0.05);
    if (k > 15) assert.ok(point("head", ...NOSE).y > rest * 0.9, `${point("head", ...NOSE).y}, ${rest}`);
  }
});

test("ADR-0052 D7 drinking, a rabbit leans out to the water, its nose well ahead of one that only nibbles", async () => {
  const { rabbits, place, point } = await one();
  const nose = (state: number, column: "munching" | "drinking", seconds: number): number => {
    rabbits.state[0] = state;
    rabbits.munching[0] = rabbits.drinking[0] = 0;
    rabbits[column][0] = 1;
    place(seconds);
    place(seconds + 3);
    return point("head", ...NOSE).x;
  };
  const [nibbles, drinks] = [nose(GRAZING, "munching", 10), nose(DRINKING, "drinking", 20)];
  assert.ok(drinks > nibbles + 0.12, `${drinks} from ${nibbles}`);
});

test("digging, its front paws go by turns; napping, it lies low, ears back, and only breathes", async () => {
  const { rabbits, place, point, turned } = await one();
  place();
  const [back, tip] = [point("", -0.12, 0.38).y, point("earl", ...EARTIP).y];
  rabbits.state[0] = DIGGING;
  rabbits.digging[0] = 1;
  let apart = 0;
  for (let k = 0; k < 20; k += 1) {
    place(10 + k * 0.04);
    apart = Math.max(apart, Math.abs(point("forel", 0.16, 0.02).x - point("forer", 0.16, 0.02).x));
  }
  assert.ok(apart > 0.12, `(${apart})`);
  rabbits.digging[0] = 0;
  for (const state of [SLEEPING, SHELTERING]) {
    rabbits.state[0] = state;
    rabbits.tucked[0] = 1;
    place(20);
    assert.ok(point("", -0.12, 0.38).y < back - 0.05, "low");
    assert.ok(point("earl", ...EARTIP).y < tip - 0.2 && turned("earl") > 0.5, "its ears laid back");
  }
});

test("it passes smoothly from one thing to the next, never in a jump", async () => {
  const { rabbits, place, point } = await one();
  let seconds = 10;
  place(seconds);
  let last = point("head", ...NOSE);
  rabbits.munching[0] = 1;
  rabbits.heading[0] = 2;
  let most = 0;
  for (let k = 0; k < 60; k += 1) {
    place((seconds += 1 / 60));
    const now = point("head", ...NOSE);
    most = Math.max(most, now.distanceTo(last));
    last = now;
  }
  assert.ok(most < 0.15, `(${most} in a frame)`);
  assert.ok(last.y < 0.2, "and is there within a second");
});

test("ADR-0040 D8 a baby has a baby's own shape, a big head and short ears, and grows out of it", async () => {
  const { rabbits, place, matrix } = await one();
  const of = (grown: number) => {
    rabbits.grown[0] = grown;
    place();
    const [body, head, ear] = (["", "head", "earl"] as const).map((part) => new Vector3().setFromMatrixScale(matrix(part)).y);
    return { head: head! / body!, ear: ear! / head! };
  };
  const [baby, half, grown] = [of(0), of(0.5), of(1)];
  assert.ok(Math.abs(grown.head - 1) < 1e-3 && Math.abs(grown.ear - 1) < 1e-3);
  assert.ok(baby.head > 1.25 && baby.ear < 0.8, `${baby.head}, ${baby.ear}`);
  assert.ok(half.head < baby.head && half.head > grown.head, "little by little");
});

test("a rabbit going into its burrow is the whole rabbit, every part of it", async () => {
  const { drawn } = await one();
  const parts = Object.values(drawn.grazing.userData.parts as Record<string, InstancedMesh>);
  const corners = [drawn.grazing, ...parts].reduce((sum, mesh) => sum + mesh.geometry.getAttribute("position").count, 0);
  assert.equal(drawn.going.geometry.getAttribute("position").count, corners);
  assert.equal(Object.keys(drawn.hungry.userData.parts as object).length, RABBIT_PARTS.length, "and a hungry one too");
});

// Every corner of the rabbit as drawn: the lowest, and the lowest of one part.
type One = Awaited<ReturnType<typeof one>>;
function lowest({ drawn, matrix }: One, part: RabbitPart | ""): number {
  const mesh = part === "" ? drawn.grazing : (drawn.grazing.userData.parts as Record<string, InstancedMesh>)[part]!;
  const [at, m] = [mesh.geometry.getAttribute("position"), matrix(part)];
  let low = Infinity;
  for (let k = 0; k < at.count; k += 1) low = Math.min(low, new Vector3().fromBufferAttribute(at, k).applyMatrix4(m).y);
  return low;
}
const lowestOfAll = (rabbit: One): number => Math.min(...(["", ...RABBIT_PARTS] as const).map((part) => lowest(rabbit, part)));
// It shows this by her, `into` seconds in, long enough into it that its pose is whole.
function show({ rabbits, place }: One, what: number, into = 1, seconds = 10): void {
  rabbits.state[0] = WITH_HER;
  rabbits.showing[0] = what;
  rabbits.shown[0] = into;
  place(seconds);
}

test("ADR-0047 D4 curious, it stands up on its back legs, far taller than one frozen in fear, on the ground", async () => {
  const rabbit = await one();
  const { rabbits, place, point } = rabbit;
  rabbits.state[0] = WARY;
  place();
  const [frozen, chest] = [point("earl", ...EARTIP).y, point("forel", 0.16, 0.02).y];
  for (const grown of [1, 0]) {
    rabbits.grown[0] = grown;
    show(rabbit, STANDS_UP, 1, 10 + grown);
    assert.ok(Math.abs(lowestOfAll(rabbit)) < 0.05, `on the ground, not in it (${lowestOfAll(rabbit)}, grown ${grown})`);
    if (grown === 0) continue;
    assert.ok(point("earl", ...EARTIP).y > frozen + 0.12, `${point("earl", ...EARTIP).y} from ${frozen}`);
    assert.ok(point("forel", 0.16, 0.02).y > chest + 0.2, "its front paws off the ground");
  }
});

test("ADR-0047 D4 trusting, it reaches out to sniff her, its nose going, then nearer to rub its chin from side to side", async () => {
  const rabbit = await one();
  const { place, point } = rabbit;
  place();
  const rest = point("head", ...NOSE).x;
  const nose = (what: number) => {
    const at: Vector3[] = [];
    for (let k = 0; k < 40; k += 1) {
      show(rabbit, what, 1, 10 + what * 10 + k * 0.05);
      at.push(point("head", ...NOSE));
    }
    const range = (axis: "x" | "y" | "z") => Math.max(...at.map((p) => p[axis])) - Math.min(...at.map((p) => p[axis]));
    return { reach: at.at(-1)!.x, bobs: range("y"), sways: range("z") };
  };
  const [sniffs, rubs] = [nose(SNIFFS), nose(RUBS)];
  assert.ok(sniffs.reach > rest + 0.05 && rubs.reach > sniffs.reach, `${rest}, ${sniffs.reach}, ${rubs.reach}`);
  assert.ok(sniffs.bobs > 0.02, `its nose goes (${sniffs.bobs})`);
  assert.ok(rubs.sways > 0.1, `its chin goes from side to side (${rubs.sways})`);
});

test("ADR-0047 D4 bonded, it flops over on its side, its head up and still moving, never like one a fox put down", async () => {
  const rabbit = await one();
  const { point, matrix } = rabbit;
  for (const heading of [0, 1.6, 3.1, 4.7]) {
    rabbit.rabbits.heading[0] = heading;
    show(rabbit, 0, 0, 10 + heading * 10);
    const back = point("", -0.05, 0.4).y;
    show(rabbit, FLOPS, 1, 12 + heading * 10);
    const up = new Vector3(0, 1, 0).transformDirection(matrix(""));
    assert.ok(Math.abs(up.y) < 0.5, `over on its side (${up.y})`);
    assert.ok(point("", -0.05, 0.4).y < back - 0.08, "low");
    const belly = new Vector3(0, -1, 0).transformDirection(matrix(""));
    assert.ok(belly.x + belly.z > 0.3, `its belly to the camera (${belly.x}, ${belly.z}, heading ${heading})`);
    assert.ok(Math.abs(lowestOfAll(rabbit)) < 0.06, `on the ground (${lowestOfAll(rabbit)})`);
    const nose: number[] = [];
    for (let k = 0; k < 40; k += 1) {
      show(rabbit, FLOPS, 1, 13 + heading * 10 + k * 0.1);
      nose.push(point("head", ...NOSE).y);
    }
    assert.ok(Math.min(...nose) > 0.1, `its head is up (${Math.min(...nose)})`);
    assert.ok(Math.max(...nose) - Math.min(...nose) > 0.02, "and it looks about");
  }
});

test("ADR-0047 D4 bonded, it leaps: up high, twisting, its hind legs kicked out, and down on its feet again", async () => {
  const rabbit = await one();
  const { rabbits, place, point, matrix } = rabbit;
  place(9);
  const rest = point("", 0, 0.2);
  let [top, over, turned, last, most] = [0, 0, 0, 0, 0];
  const frames = 60;
  for (let k = 0; k <= frames; k += 1) {
    show(rabbit, LEAPS, (k / frames) * LEAP_SECONDS, 10 + (k / frames) * LEAP_SECONDS);
    const low = lowestOfAll(rabbit);
    assert.ok(low > -0.05, `never in the ground (${low} at ${k / frames})`);
    const high = point("", 0, 0.2).y - rest.y;
    if (k > 0) most = Math.max(most, Math.abs(high - last));
    last = high;
    top = Math.max(top, high);
    over = Math.max(over, new Vector3(0, 1, 0).transformDirection(matrix("")).angleTo(new Vector3(0, 1, 0)));
    const ahead = new Vector3(1, 0, 0).transformDirection(matrix(""));
    turned = Math.max(turned, Math.abs(Math.atan2(-ahead.z, ahead.x)));
  }
  assert.ok(top > 0.6, `high (${top})`);
  assert.ok(over > 0.5 && turned > 0.4, `twisting (${over}, ${turned})`);
  assert.ok(most < 0.09, `smoothly (${most} in a frame)`);
  assert.ok(point("", 0, 0.2).distanceTo(rest) < 0.05, "and down where it was");
  // Called away in mid air, it comes down through the rest of its leap, never in a jump.
  show(rabbit, LEAPS, LEAP_SECONDS / 2, 20);
  let height = point("", 0, 0.2).y;
  rabbits.state[0] = GRAZING;
  rabbits.showing[0] = 0;
  for (let k = 1; k <= 60; k += 1) {
    place(20 + k / 60);
    const now = point("", 0, 0.2).y;
    assert.ok(Math.abs(now - height) < 0.09, `${height} to ${now}`);
    height = now;
  }
  assert.ok(Math.abs(height - rest.y) < 0.05);
});

test("ADR-0047 D5 nothing is drawn over a rabbit that trusts her", async () => {
  const rabbit = await one();
  for (const what of [STANDS_UP, SNIFFS, RUBS, FLOPS, LEAPS]) {
    show(rabbit, what);
    assert.deepEqual([rabbit.drawn.hungry.count, rabbit.drawn.grazing.count], [0, 1]);
  }
});

test("increment_06c6ee8f15a5 a napping rabbit shuts its eyes, and opens them as it wakes; one awake beside it keeps its own open", async () => {
  const { rabbits, drawn, place } = await one();
  rabbits.crowdIn(26, 24);
  rabbits.home[1] = -1;
  rabbits.state[1] = GRAZING;
  const parts = drawn.grazing.userData.parts as Record<string, InstancedMesh>;
  const lids = parts["lids"]!;
  // The eyes: the dark corners of the head. And a rabbit's lids, in its head's own frame.
  const [corners, colours] = [parts["head"]!.geometry.getAttribute("position"), parts["head"]!.geometry.getAttribute("color")];
  const eyes = new Box3();
  for (let k = 0; k < corners.count; k += 1) if (colours.getX(k) < 0.1) eyes.expandByPoint(new Vector3().fromBufferAttribute(corners, k));
  const lidsOf = (rabbit: number) => {
    const [head, own] = [new Matrix4(), new Matrix4()];
    parts["head"]!.getMatrixAt(rabbit, head);
    lids.getMatrixAt(rabbit, own);
    return new Box3().setFromBufferAttribute(lids.geometry.getAttribute("position") as BufferAttribute).applyMatrix4(head.invert().multiply(own));
  };
  const open = (rabbit: number) => lidsOf(rabbit).max.z < eyes.max.z - 0.01;

  place();
  assert.ok(!lids.visible && open(0) && open(1), "awake, its lids are out of sight, and not drawn at all");
  rabbits.state[0] = SHELTERING;
  rabbits.tucked[0] = 1;
  place(10);
  assert.ok(!lids.visible, "sitting out the rain it is awake");
  rabbits.state[0] = SLEEPING;
  for (const grown of [1, 0]) {
    rabbits.grown[0] = grown;
    place(20 + 10 * (1 - grown));
    assert.ok(lids.visible);
    assert.ok(lidsOf(0).containsBox(eyes), `its lids cover its eyes, grown ${grown}`);
    assert.ok(open(1), "the other is awake");
  }
  rabbits.state[0] = GRAZING;
  rabbits.tucked[0] = 0;
  place(40);
  assert.ok(!lids.visible && open(0), "awake again");
});
