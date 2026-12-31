// How a bee moves (ADR-0045 D1): it beats its two wings at their shoulders and lets its tail end hang and trail, never
// one stiff shape tilted whole. Hovering, it sways round its
// bloom and dips to it; flying, it leans along its way and into its turns; hungry, it flies low and tired, its wings slow
// and sagging; settled on her, it sits with its wings folded, only stirring. It passes from one to the next as flier-moves.ts says; bees.ts draws the bees by it.
import { Euler, type InstancedMesh, Quaternion } from "three";

import { posePart } from "./art-kinds.ts";
import { type Flight, type FlierMoves, flierMoves, type FlierPose } from "./flier-moves.ts";

// The moving parts of the art factory's bee: its left and right wing, and its tail end. They turn about its asset.json's joints.
export const BEE_JOINTED = ["wingl", "wingr", "tail"] as const;

const FLIGHT: Flight = {
  // A real bee's beat is a blur; this one is slow enough to be seen beating at her tablet's frame rate.
  beats: {
    hover: { rate: 9.5, reach: 0.72, middle: 0.2 },
    fly: { rate: 8.5, reach: 0.66, middle: 0.15 },
    want: { rate: 3.2, reach: 0.42, middle: -0.3 },
    sit: { rate: 0.9, reach: 0.12, middle: -0.15 },
  },
  twist: 0.4,
  behind: 0,
  heave: 0,
  poses: {
    // Round its bloom in a lazy figure of eight, looking this way and that, dipping its face to it now and then.
    hover: (t) => {
      const dip = Math.max(0, Math.sin(t * 2.6)) ** 2;
      return {
        pitch: 0.12 - 0.42 * dip,
        roll: 0.18 * Math.cos(t * 2.1),
        along: 0.025 * Math.sin(t * 4.2),
        aside: 0.05 * Math.sin(t * 2.1),
        up: 0.03 * Math.sin(t * 5) - 0.04 * dip,
        tail: 0.3 + 0.1 * Math.sin(t * 5 - 0.8),
        turn: 0.45 * Math.sin(t * 1.3),
      };
    },
    // Nose a little down and tail out behind, on a quick light bob.
    fly: (t) => ({ pitch: -0.1 + 0.05 * Math.sin(t * 8), up: 0.045 * Math.sin(t * 8), tail: 0.08 * Math.sin(t * 8 - 0.9) }),
    sit: (t) => ({ pitch: 0.05 * Math.sin(t * 1.1), tail: 0.25 + 0.12 * Math.sin(t * 2.3), turn: 0.35 * Math.sin(t * 0.5) }),
    // Heavy: it sinks, and labours up again, rocking, its nose and its tail end hanging.
    want: (t) => ({ pitch: -0.42 + 0.09 * Math.sin(t * 2.5), roll: 0.16 * Math.sin(t * 1.7), up: 0.035 * Math.sin(t * 2.5 + 0.35 * Math.sin(t * 2.5)), tail: 0.62 + 0.07 * Math.sin(t * 2.5 - 0.9) }),
  },
};

export const beeMoves = (): FlierMoves => flierMoves(FLIGHT);

const turn = new Quaternion();
const angles = new Euler();

/** Turns one drawn bee's wings and tail end by its pose; its body's matrix is set first. A bee without parts is left as it is. */
export function poseBee(body: InstancedMesh, instance: number, pose: FlierPose): void {
  // Its left wing lies to its -Z and its right to its +Z, so they rise by opposite turns.
  posePart(body, "wingl", instance, turn.setFromEuler(angles.set(pose.wing, 0, pose.twist)));
  posePart(body, "wingr", instance, turn.setFromEuler(angles.set(-pose.wing, 0, pose.twist)));
  posePart(body, "tail", instance, turn.setFromEuler(angles.set(0, 0, pose.tail)));
}
