// How a butterfly moves (ADR-0045 D1): it folds its wings up over its back and opens them out, each turning at its body,
// the hind wings a moment behind the fore, and its body rides up as they press down. Flying, it drifts: a few flutters and
// a glide, wandering off its line and back. At a bloom it sinks toward it, slowly folding and opening. Hungry, it flies low,
// its nose down, its wings slow and sagging. It passes from one to the next as flier-moves.ts says; bees.ts draws it.
import { Euler, type InstancedMesh, Quaternion } from "three";

import { posePart } from "./art-kinds.ts";
import { type Flight, type FlierMoves, flierMoves, type FlierPose } from "./flier-moves.ts";

// The moving parts of the art factory's butterfly: its fore and hind wings, left and right. They turn about its asset.json's joints.
export const BUTTERFLY_JOINTED = ["forel", "forer", "hindl", "hindr"] as const;

// At a bloom and on her hand its wings go alike.
const SLOWLY = { rate: 1.3, reach: 0.5, middle: 0.85 } as const;
const FLIGHT: Flight = {
  beats: {
    hover: SLOWLY,
    sit: SLOWLY,
    // A glide, its wings all but still in a shallow V, comes round every two and a half seconds or so.
    fly: { rate: 4, reach: 0.82, middle: 0.45, flutter: (t) => 1 - 0.85 * Math.max(0, Math.min(1, 2.5 * Math.sin(t * 2.5) - 1.1)) },
    want: { rate: 1.7, reach: 0.4, middle: 0.05 },
  },
  twist: 0.12,
  behind: 0.13,
  heave: 0.03,
  poses: {
    hover: (t) => ({ pitch: -0.1 + 0.06 * Math.sin(t * 1.9), up: -0.12 + 0.02 * Math.sin(t * 2.3), aside: 0.02 * Math.sin(t * 1.4), turn: 0.3 * Math.sin(t * 0.9) }),
    sit: (t) => ({ pitch: 0.05 * Math.sin(t * 1.9), turn: 0.3 * Math.sin(t * 0.9) }),
    fly: (t) => ({
      pitch: 0.08 + 0.12 * Math.cos(t * 2.5),
      roll: 0.22 * Math.cos(t * 1.9),
      up: 0.07 * Math.sin(t * 2.5),
      aside: 0.075 * Math.sin(t * 1.9) + 0.03 * Math.sin(t * 3.7),
      turn: 0.3 * Math.cos(t * 1.9),
    }),
    want: (t) => ({ pitch: -0.4 + 0.08 * Math.sin(t * 1.9), roll: 0.14 * Math.sin(t * 1.3), up: 0.03 * Math.sin(t * 1.9) }),
  },
};

export const butterflyMoves = (): FlierMoves => flierMoves(FLIGHT);

const turn = new Quaternion();
const angles = new Euler();

/** Turns one drawn butterfly's wings by its pose; its body's matrix is set first. One without parts is left as it is. */
export function poseButterfly(body: InstancedMesh, instance: number, pose: FlierPose): void {
  // Its left wings lie to its -Z and its right to its +Z, so they rise by opposite turns.
  posePart(body, "forel", instance, turn.setFromEuler(angles.set(pose.wing, 0, pose.twist)));
  posePart(body, "forer", instance, turn.setFromEuler(angles.set(-pose.wing, 0, pose.twist)));
  posePart(body, "hindl", instance, turn.setFromEuler(angles.set(pose.hind, 0, 0)));
  posePart(body, "hindr", instance, turn.setFromEuler(angles.set(-pose.hind, 0, 0)));
}
