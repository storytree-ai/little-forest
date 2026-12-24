import { InstancedBufferAttribute, InstancedMesh, MeshDepthMaterial, RGBADepthPacking, type BufferGeometry, type Material, type WebGLProgramParametersWithUniforms } from "three";

// A rabbit's trip into its burrow and out of it, as drawn (increment_f6f65fa3f386; Mick, voice.note_6bff9137f4b4: "the
// rabbit going into its burrow looks buggy"). The meadow has a rabbit hop to its burrow's middle, wait there while it
// goes down, and hop off from there: drawn just so, it climbed the bank and dropped through its roof. Drawn here, the
// burrow's middle is the ground before its mouth: going home a rabbit comes round the bank to there, ducks, its ears
// laid back, and goes in at the hole nose first; it comes out nose first, stands up, and hops off. Whatever of it is in
// past the mouth is drawn flat behind the hole's dark, so none of it shows through the bank or the ground. When it goes,
// and how long it stays, are the meadow's alone.

// The burrow's mouth, in the burrow's own frame (rabbits.ts, burrowGeometry): an arch MOUTH_RADIUS wide either side, its
// foot MOUTH_X out from the burrow's middle and MOUTH_DOWN below the ground, leaning back by MOUTH_LEAN (radians).
export const MOUTH_RADIUS = 0.24;
export const MOUTH_X = 0.24;
export const MOUTH_DOWN = 0.02;
export const MOUTH_LEAN = 0.55;
// How far the bank reaches from the burrow's middle, to its sides and behind.
export const BANK_REACH = 0.38;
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
  const deep = MOUTH_X - MOUTH_RADIUS * Math.sin(MOUTH_LEAN) - BEHIND - HALF_LONG * SMALLER * big;
  return { x: door + (deep - door) * gone, long, high: long * (1 - (1 - FLATTER) * ducked), ducked, gone };
}

// The rabbits on their way in or out, one instanced mesh of the same rabbit, its shader laying the ears back and keeping
// all of it that is in past the mouth flat behind the mouth's dark: in the picture and in the shadow it casts alike.
export interface GoingRabbits {
  readonly mesh: InstancedMesh;
  // Sets rabbit `index`'s pose for the shader: whether it goes in (or comes out), where it is, its drawn length and
  // height (as scales), and how far it has ducked.
  pose(index: number, inward: boolean, x: number, long: number, high: number, ducked: number): void;
}

export function buildGoingRabbits(rabbit: InstancedMesh, most: number): GoingRabbits {
  // The same rabbit's own arrays, with each instance's pose beside them.
  const geometry: BufferGeometry = rabbit.geometry.clone();
  const trip = new InstancedBufferAttribute(new Float32Array(most * 4), 4);
  geometry.setAttribute("trip", trip);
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
    pose(index, inward, x, long, high, ducked) {
      const tilt = Math.tan(MOUTH_LEAN);
      // The mouth's plane in the rabbit's own frame: how far along its length, toward the burrow, it may be drawn at its
      // feet, and how much further for each bit higher.
      trip.setXYZW(index, inward ? 1 : -1, (x - (MOUTH_X - MOUTH_DOWN * tilt - BEHIND)) / long, (tilt * high) / long, ducked);
      trip.needsUpdate = true;
    },
  };
}

function keptAtMouth(shader: WebGLProgramParametersWithUniforms): void {
  shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 trip;").replace(
    "#include <project_vertex>",
    [
      // Its head sinks between its shoulders and its ears lie back along it.
      "float above = max(0.0, transformed.y - 0.34);",
      "transformed.y -= above * 0.8 * trip.w;",
      "transformed.x -= above * 0.9 * trip.w;",
      "transformed.x = trip.x * min(trip.x * transformed.x, trip.y + trip.z * transformed.y);",
      "#include <project_vertex>",
    ].join("\n"),
  );
}
