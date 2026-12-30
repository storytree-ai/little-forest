// What it is for on the screen: contract_a92343ccd5e0 (docs/screen-language.md, ADR-0058).
// A want, told as a thought (art/assets/thought, ADR-0045): a white cloud with an empty bowl in it, over the hungry fox cubs
// in the first fox scene, which asks for a tap (foxes.ts). No other animal has one: what it wants is seen in what it does (ADR-0052
// D7). It faces the fixed camera whichever way its thinker does, pops up from its thinker when the want comes and settles, and
// then bobs slowly.
import { type BufferGeometry, IcosahedronGeometry, type Matrix4, Quaternion, Vector3 } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import { AZIMUTH_DEGREES } from "./meadow-stage.ts";
import { coloured } from "./shapes.ts";

export const THOUGHT_KIND = "thought";

export const POP_SECONDS = 0.5;
// How far past its size it pops: about a tenth.
const PAST = 1.70158;
// Drawn this much bigger than it is made, about as wide as a rabbit is long, so that its picture reads at game size.
export const THOUGHT_SCALE = 1.3;
const BOB = 0.04;
// The asset leans back to the camera's height by itself, so only its front, its +x, is turned to the camera.
export const THOUGHT_TURN = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), ((AZIMUTH_DEGREES - 90) * Math.PI) / 180);
// Its lowest puff, from its middle: where it grows from.
const FOOT = new Vector3(0.28 * THOUGHT_SCALE, 0, 0).applyQuaternion(THOUGHT_TURN);

// How big a thought is this long after it came, of its full size.
export function popped(age: number): number {
  if (age <= 0) return 0;
  if (age >= POP_SECONDS) return 1;
  const left = age / POP_SECONDS - 1;
  return 1 + (PAST + 1) * left ** 3 + PAST * left ** 2;
}

const at = new Vector3();
const size = new Vector3();

// Where the thought of someone standing at (x, z) is drawn, its foot's height at y, this long after it came.
export function placeThought(matrix: Matrix4, x: number, y: number, z: number, age: number, seconds: number, phase = 0): Matrix4 {
  const big = popped(age);
  at.set(x, y + BOB * Math.sin(seconds * 2 + phase), z).addScaledVector(FOOT, 1 - big);
  return matrix.compose(at, THOUGHT_TURN, size.setScalar(THOUGHT_SCALE * big));
}

// A plain cloud and its two puffs, while there is no thought asset.
export function thoughtGeometry(): BufferGeometry {
  return mergeGeometries([
    coloured(new IcosahedronGeometry(0.28, 1).scale(1, 0.85, 1).translate(0, 0.5, 0), "#ffffff"),
    coloured(new IcosahedronGeometry(0.07, 0).translate(0.06, 0.17, 0), "#ffffff"),
    coloured(new IcosahedronGeometry(0.04, 0).translate(0.1, 0.04, 0), "#ffffff"),
  ])!;
}
