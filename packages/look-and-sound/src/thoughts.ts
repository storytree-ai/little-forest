// A want, told as a thought (art/assets/thought, ADR-0045): a white cloud over whoever wants something, with a picture of it
// in the cloud. A hungry rabbit thinks of grass and a thirsty one of a drop of water, the two things she can give them; a
// hungry fox cub, which eats neither, of an empty bowl. It faces the fixed camera whichever way its thinker does, pops up
// from its thinker when the want comes and settles, and then bobs slowly.
import { type BufferGeometry, IcosahedronGeometry, type Matrix4, Quaternion, Vector3 } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import { AZIMUTH_DEGREES } from "./meadow-stage.ts";
import { coloured } from "./shapes.ts";

export const THOUGHT_KIND = "thought";
export type Picture = "grass" | "water" | "bowl";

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

export interface ThoughtsSince {
  // How long, in seconds, this one has been thinking of this.
  age(id: number, picture: Picture, seconds: number): number;
  // Ends a frame: whoever was not asked after in it wants nothing now.
  settle(): void;
}

export function thoughtsSince(): ThoughtsSince {
  const thoughts = new Map<number, { picture: Picture; since: number; asked: boolean }>();
  return {
    age(id, picture, seconds) {
      let thought = thoughts.get(id);
      if (thought?.picture !== picture) thoughts.set(id, (thought = { picture, since: seconds, asked: true }));
      thought.asked = true;
      return seconds - thought.since;
    },
    settle() {
      for (const [id, thought] of thoughts) {
        if (thought.asked) thought.asked = false;
        else thoughts.delete(id);
      }
    },
  };
}

// A plain cloud and its two puffs, while there is no thought asset.
export function thoughtGeometry(): BufferGeometry {
  return mergeGeometries([
    coloured(new IcosahedronGeometry(0.28, 1).scale(1, 0.85, 1).translate(0, 0.5, 0), "#ffffff"),
    coloured(new IcosahedronGeometry(0.07, 0).translate(0.06, 0.17, 0), "#ffffff"),
    coloured(new IcosahedronGeometry(0.04, 0).translate(0.1, 0.04, 0), "#ffffff"),
  ])!;
}
