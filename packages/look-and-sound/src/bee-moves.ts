// How a bee moves (ADR-0045 D1): it beats its two wings at their shoulders and lets its tail end hang and trail, never
// one stiff shape tilted whole. Each thing it does is a pose of its own that keeps moving: hovering, it sways round its
// bloom and dips to it; flying, it leans along its way and into its turns; hungry, it flies low and tired, its wings slow
// and sagging. A bee passes from one to the next smoothly, each in its own time. bees.ts draws the bees by it.
import { Euler, type InstancedMesh, Quaternion } from "three";

import { posePart } from "./art-kinds.ts";

// The moving parts of the art factory's bee: its left and right wing, and its tail end. They turn about its asset.json's joints.
export const BEE_JOINTED = ["wingl", "wingr", "tail"] as const;

// Angles are in radians and lengths in cells.
export interface BeePose {
  // The body: tipped nose up, leaning to its right, and where it is off its place, along the way it faces, to its right
  // and up.
  pitch: number;
  roll: number;
  along: number;
  aside: number;
  up: number;
  // Both wings, raised from how they lie at rest, and twisted, leading edge up; and the tail end, hanging down.
  wing: number;
  twist: number;
  tail: number;
  // How far down it is from flying well (0) to flying low (1), and which way it is drawn facing.
  low: number;
  faces: number;
}

export const DOES = ["hover", "fly", "want"] as const;
export type Does = (typeof DOES)[number];

// Its wings: how many beats a second, how far up and down from the middle of the beat, and where that middle is. A real
// bee's beat is a blur; this one is slow enough to be seen beating at her tablet's frame rate.
interface Beat {
  readonly rate: number;
  readonly reach: number;
  readonly middle: number;
}
const BEATS: Readonly<Record<Does, Beat>> = {
  hover: { rate: 9.5, reach: 0.72, middle: 0.2 },
  fly: { rate: 8.5, reach: 0.66, middle: 0.15 },
  want: { rate: 3.2, reach: 0.42, middle: -0.3 },
};

type Body = Omit<BeePose, "wing" | "twist" | "low" | "faces"> & { turn: number };
const BODY = ["pitch", "roll", "along", "aside", "up", "tail", "turn"] as const satisfies readonly (keyof Body)[];

const POSES: Readonly<Record<Does, (t: number) => Partial<Body>>> = {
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
  // Heavy: it sinks, and labours up again, rocking, its nose and its tail end hanging.
  want: (t) => ({ pitch: -0.42 + 0.09 * Math.sin(t * 2.5), roll: 0.16 * Math.sin(t * 1.7), up: 0.035 * Math.sin(t * 2.5 + 0.35 * Math.sin(t * 2.5)), tail: 0.62 + 0.07 * Math.sin(t * 2.5 - 0.9) }),
};

// How quickly a bee passes into the next thing it does, and turns to a new way: the share of what is left that goes each
// second, as an exponent. It leans LEAN for each radian a second it turns,
// no further than LEAN_MOST, and into it at LEANS.
const PASSES = 5;
const TURNS = 8;
const LEAN = 0.16;
const LEANS = 12;
const LEAN_MOST = 0.6;

// How one bee was last drawn: how much of each thing it did was in its pose, how far through a beat its wings were, which
// way it faced and leaned, and when.
interface Was {
  readonly share: Record<Does, number>;
  beat: number;
  faces: number;
  lean: number;
  seconds: number;
}

export interface BeeMoves {
  /** Bee `id`'s pose now, doing `does` and turning to `faces`. The first time, and with no time passed since, it is all
   * of that at once. The pose is this one's until the next is asked for. */
  pose(id: number, does: Does, faces: number, seconds: number): BeePose;
  /** Forgets every bee but these. */
  keep(ids: ReadonlySet<number>): void;
  readonly known: number;
}

export function beeMoves(): BeeMoves {
  const all = new Map<number, Was>();
  const pose = {} as BeePose;
  return {
    get known() {
      return all.size;
    },
    keep(ids) {
      for (const id of all.keys()) if (!ids.has(id)) all.delete(id);
    },
    pose(id, does, faces, seconds) {
      let was = all.get(id);
      if (was === undefined) all.set(id, (was = { share: { hover: 0, fly: 0, want: 0 }, beat: id * 0.37, faces, lean: 0, seconds: -Infinity }));
      const passed = seconds - was.seconds;
      const left = passed > 0 ? Math.exp(-passed * PASSES) : 0;
      const turnLeft = passed > 0 ? Math.exp(-passed * TURNS) : 0;
      was.seconds = seconds;
      const round = Math.PI * 2;
      const away = was.faces - faces;
      const before = was.faces;
      was.faces = faces + (away - round * Math.round(away / round)) * turnLeft;
      const turning = passed > 0 && passed < 1 ? (was.faces - before - round * Math.round((was.faces - before) / round)) / passed : 0;
      was.lean += (Math.max(-LEAN_MOST, Math.min(LEAN_MOST, turning * LEAN)) - was.lean) * (passed > 0 ? 1 - Math.exp(-passed * LEANS) : 1);

      // Each bee in its own time.
      const own = seconds + id * 1.7;
      const body: Body = { pitch: 0, roll: 0, along: 0, aside: 0, up: 0, tail: 0, turn: 0 };
      let [rate, reach, middle] = [0, 0, 0];
      for (const thing of DOES) {
        const target = thing === does ? 1 : 0;
        const share = (was.share[thing] = target + (was.share[thing] - target) * left);
        if (share < 1e-3) continue;
        const doing = POSES[thing](own);
        for (const key of BODY) body[key] += share * (doing[key] ?? 0);
        rate += share * BEATS[thing].rate;
        reach += share * BEATS[thing].reach;
        middle += share * BEATS[thing].middle;
      }
      // The beat runs on from where it was, so its wings never jump as it quickens or slows.
      if (Number.isFinite(passed) && passed > 0) was.beat = (was.beat + passed * rate) % 1;
      const through = was.beat * round;
      pose.pitch = body.pitch;
      pose.roll = body.roll + was.lean;
      pose.along = body.along;
      pose.aside = body.aside;
      pose.up = body.up;
      pose.tail = body.tail;
      pose.wing = middle + reach * Math.sin(through);
      pose.twist = 0.4 * reach * Math.cos(through);
      pose.low = was.share.want;
      pose.faces = was.faces + body.turn;
      return pose;
    },
  };
}

const turn = new Quaternion();
const angles = new Euler();

/** Turns one drawn bee's wings and tail end by its pose; its body's matrix is set first. A bee without parts is left as it is. */
export function poseBee(body: InstancedMesh, instance: number, pose: BeePose): void {
  // Its left wing lies to its -Z and its right to its +Z, so they rise by opposite turns.
  posePart(body, "wingl", instance, turn.setFromEuler(angles.set(pose.wing, 0, pose.twist)));
  posePart(body, "wingr", instance, turn.setFromEuler(angles.set(-pose.wing, 0, pose.twist)));
  posePart(body, "tail", instance, turn.setFromEuler(angles.set(0, 0, pose.tail)));
}
