// How a rabbit moves (ADR-0045 D1): its head, ears, legs and tail turn at their joints, never one stiff shape tilted
// whole. Each thing it does (nibbling, sniffing hungry, lapping, digging, napping, sitting still) is a pose of its own
// that keeps moving; a rabbit passes from one to the next smoothly, and hops on top of whichever it is in. rabbits.ts
// draws the rabbits by it, each in its own time.
//
// To give it something new to do: name it in DOES, write its pose in POSES, and have rabbits.ts say when it does it.
import { type InstancedMesh, Matrix4, Quaternion, Euler, Vector3 } from "three";

import { LEAP_SECONDS } from "@little-forest/animals/rabbits";

import { type Joint, posePart } from "./art-kinds.ts";
import { AZIMUTH_DEGREES } from "./meadow-stage.ts";

// The parts the art factory's rabbit is made of, each hung on its body or, as its ears are, on its head ("l" is its own
// left), from the body outward; and where each turns: a test keeps these the asset.json's own.
export const RABBIT_PARTS = ["head", "lids", "earl", "earr", "forel", "forer", "hindl", "hindr", "tail"] as const;
export type RabbitPart = (typeof RABBIT_PARTS)[number];
export const RABBIT_JOINTS: Readonly<Record<RabbitPart, Joint>> = {
  head: { at: [0.165, 0.306, 0] },
  lids: { at: [0.249, 0.385, 0], on: "head" },
  earl: { at: [0.179, 0.472, -0.057], on: "head" },
  earr: { at: [0.179, 0.472, 0.057], on: "head" },
  forel: { at: [0.142, 0.199, -0.063] },
  forer: { at: [0.142, 0.199, 0.063] },
  hindl: { at: [-0.122, 0.157, -0.111] },
  hindr: { at: [-0.122, 0.157, 0.111] },
  tail: { at: [-0.247, 0.255, 0] },
};

// Angles are in radians. Turned up is above 0 for the body and the head; an ear lies back, a leg swings forward and the
// tail lifts as theirs grow.
export interface RabbitPose {
  // The body: tipped nose up, sunk into the grass (in cells), and its height and width as shares of its own.
  pitch: number;
  sunk: number;
  high: number;
  wide: number;
  // The whole of it: over on its side, in quarter turns to its right; turned about; lifted off the ground, in cells; and
  // reaching out ahead, 1 as far as it takes to touch her.
  side: number;
  turn: number;
  lift: number;
  reach: number;
  // The head, nodding, turned to its left and tilted to its right; each ear, laid back; both, drooped out to its sides.
  nod: number;
  look: number;
  tilt: number;
  earL: number;
  earR: number;
  droop: number;
  // Its eyes, 1 shut.
  shut: number;
  foreL: number;
  foreR: number;
  hindL: number;
  hindR: number;
  tail: number;
}
const KEYS = ["pitch", "sunk", "high", "wide", "side", "turn", "lift", "reach", "nod", "look", "tilt", "earL", "earR", "droop", "shut", "foreL", "foreR", "hindL", "hindR", "tail"] as const satisfies readonly (keyof RabbitPose)[];

export const DOES = ["sit", "nibble", "search", "want", "seek", "lap", "dig", "nap", "tuck", "stare", "limp", "lie", "stand", "sniff", "rub", "flop"] as const;
export type Does = (typeof DOES)[number];

// 1 for a moment now and then (every `every` seconds or so), 0 between.
const nowAndThen = (seconds: number, every: number): number => Math.max(0, Math.sin((seconds * Math.PI * 2) / every)) ** 24;

// Each thing it does, at this many seconds of its own time, as it differs from standing at rest.
const POSES: Readonly<Record<Does, (t: number) => Partial<RabbitPose>>> = {
  // Sitting still, it breathes, looks about, and flicks an ear.
  sit: (t) => ({
    high: 0.012 * Math.sin(t * 2.4),
    look: 0.4 * Math.tanh(3 * Math.sin(t * 0.55) + 1.5 * Math.sin(t * 0.31)),
    nod: 0.06 * Math.sin(t * 0.7),
    earL: 0.4 * nowAndThen(t, 3.7) * Math.sin(t * 26),
    earR: 0.4 * nowAndThen(t + 1.6, 4.9) * Math.sin(t * 26),
    tail: 0.3 * nowAndThen(t, 6.1) * Math.sin(t * 22),
  }),
  // Its nose down in the grass, chewing quickly; every so often a tug.
  nibble: (t) => ({ pitch: -0.24, nod: -0.62 + 0.09 * Math.sin(t * 9) + 0.12 * nowAndThen(t, 1.9), earL: 0.12 + 0.07 * Math.sin(t * 9), earR: 0.12 - 0.07 * Math.sin(t * 9), foreL: 0.5, foreR: 0.42, hindL: 0.24, hindR: 0.24, tail: 0.15 }),
  // Hungry: thin, its ears drooped, its nose on the ground casting about for food, the whole of it swinging from side to side after it.
  search: (t) => ({ pitch: -0.2, high: -0.08, wide: -0.26, turn: 0.45 * Math.sin(t * 2.6), nod: -0.6 + 0.05 * Math.sin(t * 14), look: 0.55 * Math.sin(t * 2.6 + 0.5), earL: 0.35, earR: 0.35, droop: 1.75, foreL: 0.35, foreR: 0.35, hindL: 0.2, hindR: 0.2, tail: -0.5 }),
  // Thirsty, on its way: its ears drooped, its head high and turning, on the look out for water.
  want: (t) => ({ pitch: 0.2, nod: 0.3, look: 0.5 * Math.tanh(3 * Math.sin(t * 1.7)), earL: 0.35, earR: 0.35, droop: 1.75, foreL: -0.1, foreR: -0.1, hindL: -0.15, hindR: -0.15, tail: -0.5 }),
  // Thirsty, stopped where there is no water: sat up on its haunches, its nose to the sky, where rain comes from, this way and that.
  seek: (t) => ({ pitch: 0.8, lift: 0.09, nod: 0.3 + 0.05 * Math.sin(t * 13), look: 0.6 * Math.tanh(3 * Math.sin(t * 1.7)), earL: 0.5, earR: 0.5, droop: 1.3, foreL: -0.4, foreR: -0.5, hindL: -0.5, hindR: -0.5, tail: -0.3 }),
  // Lapping: leant out and stretched down to the water, ears back out of it.
  lap: (t) => ({ reach: 1, pitch: -0.28, nod: -0.55 + 0.07 * Math.sin(t * 12), earL: 0.5, earR: 0.42, foreL: 0.55, foreR: 0.55, hindL: 0.28, hindR: 0.28 }),
  // Digging: its front paws going by turns, its haunches braced.
  dig: (t) => ({ pitch: -0.24 + 0.05 * Math.sin(t * 18), nod: -0.3 + 0.08 * Math.sin(t * 9), earL: 0.45 + 0.1 * Math.sin(t * 18), earR: 0.45 - 0.1 * Math.sin(t * 18), foreL: 0.55 + 0.75 * Math.sin(t * 18), foreR: 0.55 - 0.75 * Math.sin(t * 18), hindL: 0.1, hindR: 0.1, tail: 0.35 + 0.25 * Math.sin(t * 18) }),
  // Napping, a loaf: its legs folded under it, its chin down, its eyes shut, its ears laid along its back, breathing slowly.
  nap: (t) => ({ sunk: 0.095, high: -0.04 + 0.03 * Math.sin(t * 1.5), wide: 0.08, nod: -0.34 + 0.02 * Math.sin(t * 1.5), earL: 1.5, earR: 1.5, droop: -0.2, shut: 1, foreL: -1.3, foreR: -1.3, hindL: 0.2, hindR: 0.2, tail: -0.4 }),
  // Sitting tight out of the rain: as low, its ears back, but its head up, its nose going.
  tuck: (t) => ({ sunk: 0.085, high: -0.04 + 0.012 * Math.sin(t * 5), wide: 0.05, nod: -0.02 + 0.03 * Math.sin(t * 13), look: 0.25 * Math.sin(t * 0.8), earL: 1.1, earR: 1.1, droop: -0.15, foreL: -1.3, foreR: -1.3, hindL: 0.2, hindR: 0.2, tail: -0.4 }),
  // Frozen, staring at a fox: up tall, its ears straight up, not a whisker moving but for the thump of a hind foot.
  stare: (t) => ({ pitch: 0.16, high: 0.05, nod: 0.02, earL: -0.16, earR: -0.16, foreL: -0.1, foreR: -0.1, hindL: -0.15 + 0.7 * nowAndThen(t, 1.3), hindR: -0.15, tail: 0.4 }),
  // Caught, in a mouth: quite still, everything of it hanging.
  limp: () => ({ nod: -0.75, earL: 0.7, earR: 0.7, droop: 0.9, foreL: -0.45, foreR: -0.3, hindL: -0.6, hindR: -0.45, tail: -0.5 }),
  // Lying where a fox put it down, on its side: stretched out long and still, its head level and its ears back along the ground.
  lie: () => ({ nod: -0.1, earL: 1.45, earR: 1.3, foreL: 0.75, foreR: 0.55, hindL: -0.8, hindR: -0.6, tail: -0.5 }),
  // Its trust in her (ADR-0047 D4). Curious: right up on its back legs to see her, its front paws hung at its chest, its nose going.
  stand: (t) => ({ pitch: 1.3, lift: 0.2, high: 0.04, nod: -1.1 + 0.05 * Math.sin(t * 13), look: 0.3 * Math.tanh(3 * Math.sin(t * 2.1)), earL: -0.2, earR: -0.2, foreL: -0.5 + 0.08 * Math.sin(t * 7), foreR: -0.6 - 0.08 * Math.sin(t * 7), hindL: -0.85, hindR: -0.85, tail: 0.3 }),
  // Trusting: stretched out to her, its nose bobbing quickly over her, up and down, its ears forward.
  sniff: (t) => ({ pitch: 0.08, reach: 0.6 + 0.08 * Math.sin(t * 3), nod: 0.05 + 0.2 * Math.sin(t * 3) + 0.06 * Math.sin(t * 17), earL: -0.25, earR: -0.25, foreL: -0.25, foreR: -0.1, hindL: -0.4, hindR: -0.4, tail: 0.35 }),
  // And up against her, wiping its chin along her from side to side, its head tilted over and its ears back.
  rub: (t) => ({ pitch: 0.12, reach: 1, nod: 0.22 + 0.08 * Math.sin(t * 9), look: 0.55 * Math.sin(t * 4.5), tilt: 0.5 * Math.sin(t * 4.5), earL: 0.75, earR: 0.75, foreL: -0.3, foreR: -0.2, hindL: -0.45, hindR: -0.45, tail: 0.35 + 0.3 * Math.sin(t * 9) }),
  // Bonded: flopped over on its side, its legs stretched out, its head up and looking about, breathing slowly, a foot or an ear going now
  // and then. One a fox put down (lie) is flat and quite still.
  flop: (t) => ({ side: 0.95, wide: 0.03 * Math.sin(t * 1.8), nod: 0.12 + 0.08 * Math.sin(t * 1.1), look: 0.55 + 0.2 * Math.sin(t * 0.9), earL: 0.35 + 0.5 * nowAndThen(t, 3.1) * Math.sin(t * 26), earR: 0.5, foreL: 0.7, foreR: 0.35 + 0.1 * Math.sin(t * 1.8), hindL: -1.25 + 0.35 * nowAndThen(t, 4.3) * Math.sin(t * 20), hindR: -0.95, tail: 0.1 }),
};

// How high a leap for joy takes it, in cells.
export const LEAP_HEIGHT = 0.8;
// A leap for joy (a binky), `through` of the way along: it crouches, springs straight up, and at the top throws its head one way and
// its hips the other, its hind legs kicked out, and comes down again as it was.
function leapt(pose: RabbitPose, through: number): void {
  const [from, till] = [0.14, 0.86];
  const crouch = through < from ? Math.sin((through / from) * Math.PI) : through > till ? Math.sin(((through - till) / (1 - till)) * Math.PI) : 0;
  pose.sunk += 0.05 * crouch;
  pose.nod -= 0.2 * crouch;
  if (through <= from || through >= till) return;
  const air = (through - from) / (till - from);
  const [up, swing] = [Math.sin(air * Math.PI), Math.sin(air * Math.PI * 2)];
  pose.lift += LEAP_HEIGHT * 4 * air * (1 - air);
  pose.pitch += 0.45 * swing;
  pose.side += 0.75 * up * up;
  pose.turn += 0.95 * up;
  pose.look -= 0.9 * up;
  pose.nod += 0.2 * up;
  pose.hindL -= 1.5 * up;
  pose.hindR -= 1.1 * up;
  pose.foreL -= 0.7 * up;
  pose.foreR -= 0.4 * up;
  pose.earL += 0.7 * up;
  pose.earR += 0.5 * up;
  pose.droop += 0.5 * up;
  pose.tail += 0.4 * up;
}

// A hop, `through` of the way along (0 and 1 on the ground): it pushes off with its hind legs, nose up, its front ones
// tucked, and comes down reaching out with them, its hind legs swinging forward under it; its ears trail.
function hopped(pose: RabbitPose, through: number, strength: number): void {
  const [round, up] = [Math.sin(through * Math.PI * 2) * strength, Math.sin(through * Math.PI) * strength];
  const [off, down] = [Math.max(0, round), Math.max(0, -round)];
  pose.pitch += 0.2 * round;
  pose.nod += -0.14 * round;
  pose.look *= 1 - up;
  const hind = -1.05 * off + 0.55 * down;
  pose.hindL += hind;
  pose.hindR += hind;
  pose.foreL += -0.75 * off + 0.75 * down;
  pose.foreR += -0.75 * off + 0.62 * down;
  pose.earL += 0.6 * up;
  pose.earR += 0.55 * up;
  pose.tail += 0.35 * up;
}

// How quickly a rabbit passes into the next thing it does, and turns to a new way: the share of what is left that goes
// each second, as an exponent.
const PASSES = 9;
const TURNS = 13;

// How one rabbit was last drawn: how much of each thing it did was in its pose, which way it faced, and when.
interface Was {
  readonly share: Record<Does, number>;
  faces: number;
  seconds: number;
  // How far through a leap it is, 0 for none; and which side it flopped on: 1 its right, -1 its left.
  leap: number;
  side: number;
}

// The camera's way round. One that flops does it on the side that shows her its belly.
const CAMERA = (AZIMUTH_DEGREES * Math.PI) / 180;

export interface RabbitMoves {
  /** Rabbit `id`'s pose now, doing `does` (or, given none, standing on its way) and `through` a hop this strong; and the
   * way it is drawn facing, turning to `faces`. The first time, and with no time passed since, it is all of that at
   * once. `leap` is how far through a leap for joy it is, 0 for none; one begun is finished, whatever it does next. The pose is
   * this one's until the next is asked for. */
  pose(id: number, does: Does | undefined, through: number, strength: number, faces: number, seconds: number, leap?: number): { pose: RabbitPose; faces: number };
  /** Forgets every rabbit but these. */
  keep(ids: ReadonlySet<number>): void;
  readonly known: number;
}

export function rabbitMoves(): RabbitMoves {
  const all = new Map<number, Was>();
  const pose = {} as RabbitPose;
  return {
    get known() {
      return all.size;
    },
    keep(ids) {
      for (const id of all.keys()) if (!ids.has(id)) all.delete(id);
    },
    pose(id, does, through, strength, faces, seconds, leap = 0) {
      let was = all.get(id);
      if (was === undefined) all.set(id, (was = { share: { sit: 0, nibble: 0, search: 0, want: 0, seek: 0, lap: 0, dig: 0, nap: 0, tuck: 0, stare: 0, limp: 0, lie: 0, stand: 0, sniff: 0, rub: 0, flop: 0 }, faces, seconds: -Infinity, leap: 0, side: 1 }));
      const passed = seconds - was.seconds;
      const left = passed > 0 ? Math.exp(-passed * PASSES) : 0;
      const turnLeft = passed > 0 ? Math.exp(-passed * TURNS) : 0;
      was.seconds = seconds;
      const round = Math.PI * 2;
      const away = was.faces - faces;
      was.faces = faces + (away - round * Math.round(away / round)) * turnLeft;

      if (leap > 0) was.leap = leap;
      else if (was.leap > 0) was.leap += passed / LEAP_SECONDS;
      if (was.leap >= 1 || does === "limp" || does === "lie") was.leap = 0;
      if (was.share.flop < 1e-3) was.side = Math.cos(was.faces - CAMERA) < 0 ? 1 : -1;

      for (const key of KEYS) pose[key] = 0;
      pose.high = pose.wide = 1;
      // Each rabbit in its own time.
      const own = seconds + id * 1.7;
      for (const thing of DOES) {
        const target = thing === does ? 1 : 0;
        const share = (was.share[thing] = target + (was.share[thing] - target) * left);
        if (share < 1e-3) continue;
        const doing = POSES[thing](own);
        // Over on its left side, it is the same pose in a mirror.
        const mirrored = thing === "flop" ? was.side : 1;
        for (const key of KEYS) pose[key] += share * (doing[key] ?? 0) * (key === "side" || key === "look" ? mirrored : 1);
      }
      if (through > 0) hopped(pose, through, strength);
      if (was.leap > 0) leapt(pose, was.leap);
      return { pose, faces: was.faces };
    },
  };
}

// A newborn's own shape beside a grown rabbit's: its head this much bigger, its ears and legs this much shorter for it.
// It grows out of it little by little.
export const BABY_SHAPE = { head: 1.5, ear: 0.55, leg: 0.75 } as const;
// How far a part of a baby differs in size from a grown rabbit's, by its young share (1 newborn, 0 grown); an ear's is
// beside its head's.
export function babyScale(part: RabbitPart, young: number): [x: number, y: number, z: number] {
  if (part === "head") return [1, 1, 1].map((one) => one + (BABY_SHAPE.head - 1) * young) as [number, number, number];
  if (part === "earl" || part === "earr") return [1, 1 - (1 - BABY_SHAPE.ear) * young, 1];
  if (part === "tail" || part === "lids") return [1, 1, 1];
  return [1, 1 - (1 - BABY_SHAPE.leg) * young, 1];
}
// A leg shorter by that much is let down to the ground with the rest of it.
export const legsShort = (young: number): number => 0.2 * (1 - BABY_SHAPE.leg) * young;

// Its eyelids rest inside its head, out of sight, and shut its eyes drawn this much bigger about their joint, the middle
// of its head. Under this much shut they are still inside it, and need not be drawn.
const LIDS_OUT = 1.4;
const LIDS_SHOW = 0.02;

const turn = new Quaternion();
const euler = new Euler(0, 0, 0, "YZX");
const own = new Matrix4();
const sizing = new Matrix4();
const joint = new Vector3();

function part(herd: InstancedMesh, name: RabbitPart, instance: number, back: number, out: number, round: number, x = 1, y = 1, z = 1): void {
  posePart(herd, name, instance, turn.setFromEuler(euler.set(out, round, back)));
  if (x === 1 && y === 1 && z === 1) return;
  // Sized about its joint, and what hangs on it with it.
  const mesh = (herd.userData.parts as Record<string, InstancedMesh> | undefined)?.[name];
  if (mesh === undefined) return;
  mesh.getMatrixAt(instance, own);
  joint.fromArray(RABBIT_JOINTS[name].at);
  sizing.makeScale(x, y, z).setPosition(joint.x * (1 - x), joint.y * (1 - y), joint.z * (1 - z));
  mesh.setMatrixAt(instance, own.multiply(sizing));
}

/** Draws a herd's eyelids only while `shut` says one of it has its eyes shut: a part no one sees costs a frame nothing. */
export function showLids(herd: InstancedMesh, shut: boolean): void {
  const lids = (herd.userData.parts as Record<string, InstancedMesh> | undefined)?.["lids"];
  if (lids !== undefined) lids.visible = shut;
}

/** Turns one drawn rabbit's parts to its pose: after its body's matrix is set. `young` is 1 for a newborn, 0 grown. Says
 * whether its eyelids show. */
export function poseRabbit(herd: InstancedMesh, instance: number, pose: RabbitPose, young: number): boolean {
  const [hx, hy, hz] = babyScale("head", young);
  // A thin rabbit's head is not as thin as it is.
  part(herd, "head", instance, pose.nod, pose.tilt, pose.look, hx, hy, hz / (0.4 + 0.6 * pose.wide));
  const shuts = pose.shut > LIDS_SHOW;
  if (shuts) posePart(herd, "lids", instance, turn.identity(), 1 + (LIDS_OUT - 1) * pose.shut);
  const [ex, ey, ez] = babyScale("earl", young);
  part(herd, "earl", instance, pose.earL, -pose.droop, 0, ex, ey, ez);
  part(herd, "earr", instance, pose.earR, pose.droop, 0, ex, ey, ez);
  const [lx, ly, lz] = babyScale("forel", young);
  part(herd, "forel", instance, pose.foreL, 0, 0, lx, ly, lz);
  part(herd, "forer", instance, pose.foreR, 0, 0, lx, ly, lz);
  part(herd, "hindl", instance, pose.hindL, 0, 0, lx, ly, lz);
  part(herd, "hindr", instance, pose.hindR, 0, 0, lx, ly, lz);
  part(herd, "tail", instance, -pose.tail, 0, 0);
  return shuts;
}
