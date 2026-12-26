import { BufferAttribute, InstancedBufferAttribute, InstancedMesh, MeshDepthMaterial, RGBADepthPacking, type BufferGeometry, type Material, type WebGLProgramParametersWithUniforms } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import { babyScale, legsShort, RABBIT_JOINTS, type RabbitPart } from "./rabbit-moves.ts";

// A rabbit's trip into its burrow and out of it, as drawn (increment_f6f65fa3f386; Mick, voice.note_6bff9137f4b4: "the
// rabbit going into its burrow looks buggy"). The meadow has a rabbit hop to its burrow's middle, wait there while it
// goes down, and hop off from there: drawn just so, it climbed the bank and dropped through its roof. Drawn here, the
// burrow's middle is the ground before its mouth: going home a rabbit comes round the bank to there, ducks, its ears
// laid back, and goes in at the hole nose first; it comes out nose first, stands up, and hops off. Whatever of it is in
// past the mouth is drawn flat behind the hole's dark, so none of it shows through the bank or the ground. When it goes,
// and how long it stays, are the meadow's alone.

// The burrow's mouth, in the burrow's own frame: the dark of the hole in the burrow asset (art/assets/burrow, whose test
// holds the two together). It lies in one plane that meets the ground MOUTH_X out from the burrow's middle, MOUTH_DOWN
// below it, and leans back by MOUTH_LEAN (radians), its top MOUTH_LONG up it.
export const MOUTH_X = 0.29;
export const MOUTH_DOWN = 0;
export const MOUTH_LEAN = (57 * Math.PI) / 180;
export const MOUTH_LONG = 0.325;
// The asset stands on its foot; the game sinks it this far, so on a slope its edges go into the land.
export const BURROW_SUNK = 0.05;
// How far the bank reaches from the burrow's middle, to its sides and behind.
export const BANK_REACH = 0.49;
// How near its burrow a rabbit going home begins to come round to its mouth; and how far off, leaving, it is drawn
// just where it is again: nearer, so one grazing by its burrow is at the grass it eats.
export const GOING_REACH = 1.6;
export const OUT_REACH = 1.1;

// A grown rabbit is this long before and behind its middle.
const HALF_LONG = 0.375;
// Its nose keeps this far off the mouth as it stands before it.
const NOSE_OFF = 0.08;
// Of the way down: the first DUCKED of it the rabbit ducks where it stands, the rest it goes in. Ducked, it is this
// much smaller, and flatter besides, to pass under the arch.
const DUCKED = 0.25;
const SMALLER = 0.78;
const FLATTER = 0.62;
// The hidden part of it is drawn this far behind the hole's dark.
const BEHIND = 0.015;

const smooth = (t: number): number => {
  const k = Math.min(1, Math.max(0, t));
  return k * k * (3 - 2 * k);
};

/** How far before its burrow's middle a rabbit this big stands at the mouth. */
export function doorAt(big: number): number {
  return MOUTH_X + NOSE_OFF + HALF_LONG * big;
}

/** Where a rabbit is drawn that is `away` from its burrow's middle, `turned` (radians) from straight out of its mouth: in
 * the same frame, x out of the mouth. At the middle it is at the door; from `reach` on it is where it is; between, it
 * goes round the bank. */
export function roundToMouth(away: number, turned: number, door: number, reach: number): { x: number; z: number } {
  if (away >= reach) return { x: away * Math.cos(turned), z: away * Math.sin(turned) };
  const k = away / reach;
  const [out, round] = [door + (reach - door) * k, turned * smooth(k)];
  return { x: out * Math.cos(round), z: out * Math.sin(round) };
}

/** How a rabbit `under` of the way down its burrow is posed: its middle this far out from the burrow's, its length and
 * height as shares of its own, and how far it has ducked and gone in, 0 to 1. */
export function goingPose(under: number, big: number): { x: number; long: number; high: number; ducked: number; gone: number } {
  const ducked = smooth(under / DUCKED);
  const gone = Math.min(1, Math.max(0, (under - DUCKED) / (1 - DUCKED)));
  const long = 1 - (1 - SMALLER) * ducked;
  const door = doorAt(big);
  // All the way in, its tail is just in past the arch's leaning top.
  const deep = MOUTH_X - MOUTH_LONG * Math.sin(MOUTH_LEAN) - BEHIND - HALF_LONG * SMALLER * big;
  return { x: door + (deep - door) * gone, long, high: long * (1 - (1 - FLATTER) * ducked), ducked, gone };
}

// The rabbits on their way in or out: one instanced mesh of the same whole rabbit, all its parts in one, its shader
// turning each at its joint (the head ducked, the ears laid back, the legs creeping), and keeping all of it that is in
// past the mouth flat behind the mouth's dark: in the picture and in the shadow it casts alike.
export interface GoingRabbits {
  readonly mesh: InstancedMesh;
  // Sets rabbit `index`'s pose for the shader: whether it goes in (or comes out), where it is, its drawn length and
  // height (as scales), how far it has ducked, and how young it is (1 newborn, 0 grown).
  pose(index: number, inward: boolean, x: number, long: number, high: number, ducked: number, young: number): void;
}

// Ducked all the way, each part has turned this far about its joint (radians); and each leg swings this far as it creeps,
// the front one and the hind one of a side by turns.
const DUCKS: Partial<Record<RabbitPart, number>> = { head: -0.3, earl: 1.25, earr: 1.25, tail: 0.5 };
const CREEPS: Partial<Record<RabbitPart, number>> = { forel: 0.55, hindr: 0.45, forer: -0.55, hindl: -0.45 };

export function buildGoingRabbits(rabbit: InstancedMesh, most: number): GoingRabbits {
  // The same rabbit's own shapes, each corner told how its part turns, with each instance's pose beside them.
  const parts = Object.entries((rabbit.userData.parts ?? {}) as Record<RabbitPart, InstancedMesh>) as [RabbitPart, InstancedMesh][];
  const geometry = mergeGeometries([told(rabbit.geometry), ...parts.map(([name, mesh]) => told(mesh.geometry, name))])!;
  const trip = new InstancedBufferAttribute(new Float32Array(most * 4), 4);
  const young = new InstancedBufferAttribute(new Float32Array(most), 1);
  geometry.setAttribute("trip", trip);
  geometry.setAttribute("young", young);
  const drawnAs = rabbit.material as Material;
  const material = drawnAs.clone();
  material.onBeforeCompile = (shader, renderer) => {
    drawnAs.onBeforeCompile(shader, renderer);
    keptAtMouth(shader);
  };
  material.customProgramCacheKey = () => `${drawnAs.customProgramCacheKey()}-going`;
  const mesh = new InstancedMesh(geometry, material, most);
  const depth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
  depth.onBeforeCompile = keptAtMouth;
  depth.customProgramCacheKey = () => "little-forest-going-depth";
  mesh.customDepthMaterial = depth;
  return {
    mesh,
    pose(index, inward, x, long, high, ducked, newborn) {
      const tilt = Math.tan(MOUTH_LEAN);
      // The mouth's plane in the rabbit's own frame: how far along its length, toward the burrow, it may be drawn at its
      // feet, and how much further for each bit higher.
      trip.setXYZW(index, inward ? 1 : -1, (x - (MOUTH_X - MOUTH_DOWN * tilt - BEHIND)) / long, (tilt * high) / long, ducked);
      young.setX(index, newborn);
      trip.needsUpdate = young.needsUpdate = true;
    },
  };
}

// A part's shape with, at every corner, its joint, how far it turns and swings, and a newborn's scale of it; and the same
// (a turn and one scale) for what it hangs on, as the ears hang on the head.
function told(shape: BufferGeometry, name?: RabbitPart): BufferGeometry {
  const geometry = shape.clone();
  const corners = geometry.getAttribute("position").count;
  // The body turns about nothing, nor does a part that is none of the rabbit's own (the performance harness's).
  const own = name === undefined ? undefined : (RABBIT_JOINTS[name] as (typeof RABBIT_JOINTS)[RabbitPart] | undefined);
  const on = own?.on as RabbitPart | undefined;
  const each = (key: string, values: readonly number[]): void => {
    geometry.setAttribute(key, new BufferAttribute(Float32Array.from({ length: corners * values.length }, (_, i) => values[i % values.length]!), values.length));
  };
  each("joint", own?.at ?? [0, 0, 0]);
  each("turns", [DUCKS[name!] ?? 0, CREEPS[name!] ?? 0, DUCKS[on!] ?? 0]);
  each("newborn", own === undefined ? [1, 1, 1] : babyScale(name!, 1));
  each("hangs", on === undefined ? [0, 0, 0, 1] : [...RABBIT_JOINTS[on].at, babyScale(on, 1)[0]]);
  return geometry;
}

function keptAtMouth(shader: WebGLProgramParametersWithUniforms): void {
  shader.vertexShader = shader.vertexShader
    .replace(
      "#include <common>",
      [
        "#include <common>",
        "attribute vec4 trip;",
        "attribute float young;",
        "attribute vec3 joint;",
        "attribute vec3 turns;",
        "attribute vec3 newborn;",
        "attribute vec4 hangs;",
        "vec3 tipped(vec3 v, float by) { return vec3(cos(by) * v.x - sin(by) * v.y, sin(by) * v.x + cos(by) * v.y, v.z); }",
        // It creeps along as it goes: a step for each bit of the way.
        "float ownTurn() { return trip.w * (turns.x + turns.y * sin(trip.y * 24.0)); }",
      ].join("\n"),
    )
    .replace("#include <defaultnormal_vertex>", "objectNormal = tipped(objectNormal, ownTurn() + turns.z * trip.w);\n#include <defaultnormal_vertex>")
    .replace(
      "#include <project_vertex>",
      [
        "transformed = joint + tipped((transformed - joint) * mix(vec3(1.0), newborn, young), ownTurn());",
        "transformed = hangs.xyz + tipped((transformed - hangs.xyz) * mix(1.0, hangs.w, young), turns.z * trip.w);",
        `transformed.y -= ${legsShort(1).toFixed(4)} * young;`,
        // Its head sinks between its shoulders.
        "transformed.y -= max(0.0, transformed.y - 0.34) * 0.7 * trip.w;",
        "transformed.x = trip.x * min(trip.x * transformed.x, trip.y + trip.z * transformed.y);",
        "#include <project_vertex>",
      ].join("\n"),
    );
}
