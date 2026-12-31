// The forest spirit's puppet: how her pieces move (forest-spirit.ts draws them). She is a flat shadow, so all of it is
// in her own plane: u across it (to the screen's right), v up it, in cells of her figure, her sole at 0 and her crown
// at 0.7. A pose says where her hips, feet, arms and head are; her knees bend to reach; her hair and skirt are not
// posed at all but trail behind whatever she does, on springs, so every way she moves, a new dance too, swings them.
//
// To give her another dance: write a (through) => Pose beside the ones below and name it in DANCES. Nothing else.

export type Point = readonly [u: number, v: number];

// The pieces she is cut into, named as in the art factory's asset (its "stand" view's; the "side" view's end in "side").
export const PIECES = [
  "hairl", "hairr", "body", "skirt", "thighl", "shinl", "footl", "thighr", "shinr", "footr", "head",
  "upperarml", "forearml", "upperarmr", "forearmr",
] as const;
export type Piece = (typeof PIECES)[number];
export type View = "stand" | "side";
// No facial pieces at all: the natural outline of her whole head turns and nods with her body (ADR-0054).
export const FACE: readonly Piece[] = [];
// The pieces from the furthest to the nearest, as she is seen: facing us, spun round with her back to us, or in profile.
const LEGS = ["thighr", "shinr", "footr", "thighl", "shinl", "footl"] as const;
export const LAYERS: Readonly<Record<View | "back", readonly Piece[]>> = {
  stand: ["hairl", "hairr", ...LEGS, "body", "skirt", "head", ...FACE, "upperarml", "forearml", "upperarmr", "forearmr"],
  back: [...FACE, ...LEGS, "upperarml", "forearml", "upperarmr", "forearmr", "body", "skirt", "head", "hairl", "hairr"],
  side: ["upperarmr", "forearmr", ...LEGS, "body", "skirt", "hairr", "hairl", "head", ...FACE, "upperarml", "forearml"],
};

// Where her pieces are joined, as drawn. "l" is the screen's right as she faces us, or her nearer side in profile.
export interface Joints {
  readonly pelvis: Point;
  readonly neck: Point;
  readonly shoulder: Point;
  readonly elbow: Point;
  readonly wrist: Point;
  readonly hip: Point;
  readonly knee: Point;
  readonly ankle: Point;
  // Where her hair begins to hang free of her head.
  readonly hair: Point;
}
const SIDE_ON = 0.0095;
export const JOINTS: Readonly<Record<View, Joints>> = {
  stand: { pelvis: [0, 0.28], neck: [0, 0.462], shoulder: [0.05, 0.4], elbow: [0.09, 0.328], wrist: [0.114, 0.25], hip: [0.034, 0.23], knee: [0.038, 0.12], ankle: [0.04, 0.028], hair: [0, 0.53] },
  side: { pelvis: [SIDE_ON, 0.28], neck: [SIDE_ON, 0.475], shoulder: [SIDE_ON, 0.4], elbow: [SIDE_ON - 0.016, 0.324], wrist: [SIDE_ON + 0.008, 0.246], hip: [SIDE_ON, 0.23], knee: [SIDE_ON + 0.006, 0.12], ankle: [SIDE_ON, 0.028], hair: [SIDE_ON - 0.07, 0.53] },
};

// Angles are in radians. An arm's are from hanging straight down, out to its own side (in profile, forward); a lean is
// to the screen's right (in profile, forward). A foot is where its ankle is.
export interface Pose {
  readonly view: View;
  // Her hips, from where they are standing.
  readonly x: number;
  readonly y: number;
  readonly lean: number;
  readonly head: number;
  readonly upperL: number;
  readonly foreL: number;
  readonly upperR: number;
  readonly foreR: number;
  // How far her arms stretch, 1 as drawn: a shadow's arms can reach further than a girl's.
  readonly reach: number;
  readonly footLu: number;
  readonly footLv: number;
  readonly footL: number;
  readonly footRu: number;
  readonly footRv: number;
  readonly footR: number;
  // How high off the ground all of her is.
  readonly lift: number;
  // How far round she has spun, facing us at 0; and how brightly she glows, 0 to 1.
  readonly spin: number;
  readonly glow: number;
  // How her whole head turns to the screen's right, in radians, and nods up, 1 as far as it goes (ADR-0054 D3).
  readonly turn: number;
  readonly nod: number;
  // Her skirt, on the ground or under her as she sits and lies: how long and how wide, 1 as it hangs; and how far her hair is
  // swept to the right (in profile, forward), in radians, from where it would hang.
  readonly skirtLong: number;
  readonly skirtWide: number;
  readonly hair: number;
  // How big all of her is, and how much of her is seen: less of both only as she goes in at her own door.
  readonly size: number;
  readonly shown: number;
}

const FOOT = JOINTS.stand.ankle;
// How her arms hang as she stands, upper and fore: held a little out from her dress, as a small child holds them.
const ARM = [0.62, 0.5] as const;
export const STAND: Pose = {
  view: "stand", x: 0, y: 0, lean: 0, head: 0, upperL: ARM[0], foreL: ARM[1], upperR: ARM[0], foreR: ARM[1], reach: 1,
  footLu: FOOT[0], footLv: FOOT[1], footL: 0, footRu: -FOOT[0], footRv: FOOT[1], footR: 0, lift: 0, spin: 0, glow: 0, turn: 0, nod: 0, skirtLong: 1, skirtWide: 1, hair: 0, size: 1, shown: 1,
};

const TURN = Math.PI * 2;
const smooth = (t: number): number => {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
};
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

// One pose part way to another. Even where her cut-out changes view, every joint eases from the pose just shown; a turn
// goes the short way round, so a dance's whole turns never make her spin back to where she stands.
export function between(a: Pose, b: Pose, t: number): Pose {
  if (t >= 1) return b;
  const share = smooth(t);
  const out: Record<string, number | View> = { ...b };
  for (const key of Object.keys(b) as (keyof Pose)[]) {
    if (key === "view") continue;
    if (key === "spin") {
      const away = b.spin - a.spin;
      out.spin = a.spin + (away - TURN * Math.round(away / TURN)) * share;
    } else out[key] = mix(a[key], b[key], share);
  }
  return out as unknown as Pose;
}

// Standing: she breathes, sways a little, turns and tilts her whole head to look about, and every so often goes up on
// her toes and tips her head back to look at something above her.
const TIPTOE_EVERY = 11;
const TIPTOE = 2.4;
export function idlePose(seconds: number): Pose {
  const breath = Math.sin((seconds * TURN) / 3.4);
  const drift = Math.sin((seconds * TURN) / 7.3);
  const about = Math.sin((seconds * TURN) / 9.1 + 1);
  const up = Math.sin(Math.PI * Math.min(1, ((seconds + 4) % TIPTOE_EVERY) / TIPTOE)) ** 2;
  const arm = 0.05 * breath + 0.3 * up;
  return {
    ...STAND,
    x: 0.003 * drift, y: 0.018 * up, lean: 0.025 * drift, head: 0.08 * Math.sin((seconds * TURN) / 5.1 + 1) - 0.05 * up,
    turn: 0.24 * smooth(0.5 + 1.4 * about) - 0.12, nod: 0.9 * up,
    upperL: ARM[0] + arm, foreL: ARM[1] + 1.4 * arm, upperR: ARM[0] + arm, foreR: ARM[1] + 1.4 * arm,
    footLv: FOOT[1] + 0.018 * up, footRv: FOOT[1] + 0.018 * up, footL: -0.4 * up, footR: 0.4 * up,
  };
}

// On her way, in profile: `cycle` is how many double steps she has taken, `run` 0 for a walk to 1 for a run. A foot on
// the ground goes back under her; in the air it kicks up behind and reaches out in front.
export function goingPose(cycle: number, run: number): Pose {
  const c = cycle - Math.floor(cycle);
  const middle = JOINTS.side.ankle;
  const reach = mix(0.06, 0.108, run);
  const down = mix(0.56, 0.34, run);
  const foot = (phase: number): { u: number; v: number; turn: number } => {
    const p = phase - Math.floor(phase);
    if (p < down) {
      const t = p / down;
      return { u: middle[0] + reach * (1 - 2 * t), v: middle[1] + mix(0.016, 0.034, run) * smooth((t - 0.6) / 0.4), turn: 0.18 * (1 - smooth(t * 4)) - mix(0.45, 0.8, run) * smooth((t - 0.6) / 0.4) };
    }
    const t = (p - down) / (1 - down);
    const up = Math.sin(Math.PI * Math.min(1, t * mix(1, 1.05, run)));
    return {
      u: middle[0] + reach * (2 * smooth(t) - 1) - mix(0.01, 0.05, run) * Math.sin(Math.PI * t) * (1 - t),
      v: middle[1] + mix(0.016, 0.034, run) * (1 - t) + mix(0.035, 0.12, run) * up * mix(1, 1.35 - 0.7 * t, run),
      turn: mix(mix(-0.45, -0.8, run), 0.18, smooth(t)),
    };
  };
  const near = foot(c);
  const far = foot(c + 0.5);
  const swing = Math.cos(c * TURN);
  const arm = mix(0.42, 0.95, run);
  // Twice a cycle: over the standing foot walking, off the ground between the feet running.
  const bob = -Math.cos(2 * TURN * (c - down / 2));
  return {
    ...STAND, view: "side",
    y: mix(-0.006, -0.02, run) + mix(-0.005, 0.004, run) * bob, lean: mix(0.05, 0.24, run), head: mix(-0.02, -0.14, run),
    upperL: -arm * swing, foreL: -arm * swing + mix(0.3, 1.25, run), upperR: arm * swing, foreR: arm * swing + mix(0.3, 1.25, run),
    footLu: near.u, footLv: near.v, footL: near.turn, footRu: far.u, footRv: far.v, footR: far.turn,
    lift: 0.045 * run * Math.max(0, bob),
  };
}

// After a rabbit in play (hands' work.ts): running, however slowly she covers the ground, both hands out before her to it, opening
// and closing, and never pumping as they do when she runs to a tap.
export const CHASING_RUN = 0.6;
export function chasingPose(cycle: number, seconds: number): Pose {
  const run = goingPose(cycle, CHASING_RUN);
  const grasps = Math.sin(seconds * 9);
  return { ...run, lean: 0.27, head: -0.12, nod: 0.25, upperL: 1.5 + 0.1 * grasps, foreL: 1.72 + 0.16 * grasps, upperR: 1.34 - 0.1 * grasps, foreR: 1.52 - 0.16 * grasps, reach: 1.15 };
}

// She has noticed a tap (hands' play.ts; ADR-0051 D2), laid over whatever she is at, this far through it: she lights up and hops,
// looking up; and standing, she leans the way it was with her arms flung up, as a child called to play.
export function noticing(pose: Pose, through: number, side: 1 | -1, standing: boolean): Pose {
  const up = smooth(through / 0.22) * (1 - smooth((through - 0.55) / 0.45));
  const hop = Math.sin(Math.PI * Math.min(1, Math.max(0, through / 0.8)));
  const lit = { ...pose, glow: Math.max(pose.glow, up), lift: pose.lift + (standing ? 0.06 : 0.025) * hop, nod: mix(pose.nod, 0.6, up) };
  if (!standing || pose.view !== "stand") return lit;
  return {
    ...lit, lean: pose.lean + 0.13 * side * up, turn: mix(pose.turn, 0.5 * side, up), head: mix(pose.head, 0.08 * side, up),
    upperL: mix(pose.upperL, side > 0 ? 2.25 : 1.75, up), foreL: mix(pose.foreL, side > 0 ? 2.6 : 2.2, up),
    upperR: mix(pose.upperR, side < 0 ? 2.25 : 1.75, up), foreR: mix(pose.foreR, side < 0 ? 2.6 : 2.2, up), reach: mix(pose.reach, 1.15, up),
  };
}

// Her dances (ADR-0040 D2), told apart by shape and motion alone, four beats each. The power works halfway through a
// beat (hands' spirit.ts), and there she glows.
export const DANCE_BEATS = 4;
const beats = (through: number): { t: number; along: number } => {
  const along = Math.min(DANCE_BEATS - 1e-6, Math.max(0, through * DANCE_BEATS));
  return { t: along - Math.floor(along), along };
};
const shine = (t: number): number => (t < 0.5 ? smooth((t - 0.38) / 0.12) : 1 - smooth((t - 0.5) / 0.4));

// Greening: a slow skipping dance, one little hop and half a turn a beat. Each foot lifts in turn, her arms opening as
// the green grows; her sway, skips and glow all return to rest at a beat's edge, so changing feet never snaps her pose.
function twirl(through: number): Pose {
  const { t, along } = beats(through);
  const rise = Math.sin(Math.PI * t);
  const skip = rise * rise;
  const way = Math.floor(along) % 2 === 0 ? 1 : -1;
  const sway = Math.sin(along * Math.PI);
  const open = smooth(along * 4) * smooth((DANCE_BEATS - along) * 4);
  const left = Math.max(0, way);
  const right = Math.max(0, -way);
  return {
    ...STAND, x: 0.018 * sway * open, y: 0.012 * open, head: 0.08 * sway * open,
    upperL: mix(ARM[0], 1.5 + 0.1 * rise + 0.08 * sway, open), foreL: mix(ARM[1], 1.72 + 0.1 * rise, open),
    upperR: mix(ARM[0], 1.5 + 0.1 * rise - 0.08 * sway, open), foreR: mix(ARM[1], 1.72 + 0.1 * rise, open),
    footLu: mix(FOOT[0], 0.12, open), footLv: FOOT[1] + (0.018 + 0.05 * left * rise) * open, footL: -0.4 * left * rise * open,
    footRu: mix(-FOOT[0], -0.12, open), footRv: FOOT[1] + (0.018 + 0.05 * right * rise) * open, footR: 0.4 * right * rise * open,
    reach: mix(1, 1.15, open),
    lift: 0.045 * skip * open, spin: (along * TURN) / 2, glow: shine(t),
  };
}

// Rain: her arms up wide, bending to one side and the other like a young tree in the wind.
const SWAY = 0.3;
function sway(through: number): Pose {
  const { t, along } = beats(through);
  const over = Math.sin(Math.PI * along);
  const ripple = Math.sin(3 * Math.PI * along);
  const open = smooth(along * 4) * smooth((DANCE_BEATS - along) * 4);
  // Both arms reach up wide, clear of her head, one rising and the other falling the way she bends.
  const arm = (way: number): [number, number] => [mix(ARM[0], 1.95 - 0.25 * way * over, open), mix(ARM[1], 2.12 - 0.42 * way * over + 0.14 * ripple, open)];
  const [upperL, foreL] = arm(1);
  const [upperR, foreR] = arm(-1);
  return {
    ...STAND, x: -0.026 * over, y: -0.004 * Math.abs(over), lean: SWAY * over, head: 0.16 * over,
    upperL, foreL, upperR, foreR, reach: mix(1, 1.4, open),
    footLu: FOOT[0] + 0.012, footRu: -FOOT[0] - 0.012, footLv: FOOT[1] + 0.018 * Math.max(0, -over), footRv: FOOT[1] + 0.018 * Math.max(0, over),
    footL: 0.35 * Math.max(0, -over), footR: -0.35 * Math.max(0, over), glow: shine(t),
  };
}

export type SpiritDance = "green" | "rain";
export const DANCES: Readonly<Record<SpiritDance, (through: number) => Pose>> = { green: twirl, rain: sway };

// What she does in the foxes' scene (ADR-0046 D7), each held as long as it lasts: she sinks into a still cower, both hands
// covering her bowed face; she looks down at the rabbit beside her, and up at the cubs; and she bends, both arms out, to lift it and to give it.
function dismay(through: number): Pose {
  const up = smooth(through * 5);
  const shakes = Math.sin(through * 34) * (1 - smooth(through * 1.4));
  return {
    ...STAND, x: 0.01 * shakes, y: -0.14 * up, head: -0.65 * up + 0.1 * shakes, lean: -0.12 * up, nod: -0.8 * up,
    upperL: mix(ARM[0], 2.4, up), foreL: mix(ARM[1], 4.4, up), upperR: mix(ARM[0], 2.4, up), foreR: mix(ARM[1], 4.4, up),
  };
}

function looks(through: number): Pose {
  const down = smooth(through * 5) * (1 - smooth((through - 0.5) * 6));
  const over = smooth((through - 0.5) * 6);
  return { ...STAND, y: -0.012 * down, lean: 0.13 * down + 0.05 * over, head: 0.32 * down + 0.13 * over, nod: -0.55 * down + 0.35 * over, turn: 0.22 * over, upperL: 0.32, foreL: 0.12, upperR: mix(ARM[0], 0.75, over), foreR: mix(ARM[1], 0.9, over) };
}

function gives(through: number): Pose {
  const bend = 1 - smooth((through - 0.22) * 6) + smooth((through - 0.62) * 6) * (1 - smooth((through - 0.9) * 10));
  return { ...STAND, view: "side", y: -0.055 * bend, lean: mix(0.1, 0.5, bend), head: 0.1, nod: -0.35 * bend, upperL: mix(0.9, 0.75, bend), foreL: mix(1.35, 0.85, bend), upperR: mix(0.95, 0.85, bend), foreR: mix(1.4, 0.95, bend), footLu: JOINTS.side.ankle[0] + 0.05, footRu: JOINTS.side.ankle[0] - 0.05 };
}

// Her opening dance (ADR-0051 D6), no power's: she plants her feet, sinking a little into her knees; then she skips along, in no
// hurry, from one foot to the other with her arms out, once round where she stopped and back to it (wakesAlong), and the green
// comes up behind her; then she lifts her arms to the sky, up on her toes, and lets them float down. She never spins, as she does
// to green. She skips, and the green spreads, from WAKES_FROM of the way through to WAKES_BY.
export const WAKES_FROM = 0.1;
export const WAKES_BY = 0.84;
const WAKES_SKIPS = 8;
// How far out she goes, in cells.
export const WAKES_ROUND = 1.5;

// Where she has skipped to, in cells from where she stopped: over to the screen's right, and nearer us along the ground.
export function wakesAlong(through: number): { over: number; nearer: number } {
  const t = Math.min(1, Math.max(0, (through - WAKES_FROM) / (WAKES_BY - WAKES_FROM)));
  const out = WAKES_ROUND * smooth(t / 0.28) * smooth((1 - t) / 0.28);
  return { over: out * Math.sin(t * TURN), nearer: out * Math.cos(t * TURN) };
}

function wakes(through: number): Pose {
  const t = Math.min(1, Math.max(0, through));
  const skipped = Math.min(1, Math.max(0, (t - WAKES_FROM) / (WAKES_BY - WAKES_FROM))) * WAKES_SKIPS;
  const planted = smooth(t / 0.05) * (1 - smooth((t - 0.06) / 0.05));
  const open = smooth((t - 0.06) / 0.08) * (1 - smooth((t - WAKES_BY + 0.02) / 0.06));
  const up = smooth((t - WAKES_BY + 0.02) / 0.08) * (1 - smooth((t - 0.93) / 0.07));
  const rise = Math.sin(Math.PI * (skipped % 1));
  const left = Math.floor(skipped) % 2 === 0;
  const [liftL, liftR] = left ? [rise * rise, 0] : [0, rise * rise];
  // She leans a little the way she is going, and her arms and head swing from side to side once in two skips.
  const going = (wakesAlong(t + 0.01).over - wakesAlong(t - 0.01).over) / 0.02;
  const swing = Math.sin(skipped * Math.PI) * open;
  const arm = (way: number): [number, number] => [
    mix(mix(ARM[0], 1.2 + 0.28 * way * swing, open), 2.2, up) - 0.2 * planted,
    mix(mix(ARM[1], 1.5 + 0.36 * way * swing, open), 2.62, up) - 0.2 * planted,
  ];
  const [upperL, foreL] = arm(1);
  const [upperR, foreR] = arm(-1);
  return {
    ...STAND, y: -0.03 * planted + 0.012 * up, lean: 0.006 * going * open + 0.03 * swing, head: 0.09 * swing, turn: 0.012 * going * open,
    upperL, foreL, upperR, foreR, reach: 1 + 0.12 * open + 0.35 * up,
    footLu: FOOT[0] + 0.012 * open, footLv: FOOT[1] + 0.075 * liftL * open + 0.02 * up, footL: -0.45 * liftL * open - 0.3 * up,
    footRu: -FOOT[0] - 0.012 * open, footRv: FOOT[1] + 0.075 * liftR * open + 0.02 * up, footR: 0.45 * liftR * open + 0.3 * up,
    lift: 0.055 * rise * rise * open, glow: Math.max(0.55 * open, up), nod: -0.35 * planted + 0.5 * up,
  };
}

// Growing her home (contract_48a67b77a921, 2.4): beside it, three times she sinks down with her hands to the ground and draws them up over her
// head, higher each time, as if she drew it up out of the ground.
const RAISES_LIFTS = 3;
function raises(through: number): Pose {
  const at = Math.min(RAISES_LIFTS - 1e-6, Math.max(0, through * RAISES_LIFTS));
  const [lift, t] = [Math.floor(at), at - Math.floor(at)];
  const on = smooth(through * 9) * smooth((1 - through) * 9);
  const down = smooth(t / 0.3) * (1 - smooth((t - 0.34) / 0.4));
  const up = smooth((t - 0.36) / 0.38) * (1 - smooth((t - 0.86) / 0.14)) * (0.8 + 0.1 * lift);
  const arm = (more: number): [number, number] => [mix(mix(ARM[0], 0.3, down), 2.35 + more, up), mix(mix(ARM[1], 0.1, down), 2.7 + more, up)];
  const [[upperL, foreL], [upperR, foreR]] = [arm(0), arm(0.12)];
  const eases = (rest: number, to: number): number => mix(rest, to, on);
  return {
    ...STAND, y: (-0.075 * down + 0.014 * up) * on, lean: (0.2 * down - 0.05 * up) * on, head: (0.16 * down - 0.06 * up) * on, turn: 0.4 * on, nod: (-0.5 * down + 0.7 * up) * on,
    upperL: eases(ARM[0], upperL), foreL: eases(ARM[1], foreL), upperR: eases(ARM[0], upperR), foreR: eases(ARM[1], foreR), reach: 1 + 0.25 * up * on,
    footLv: FOOT[1] + 0.016 * up * on, footRv: FOOT[1] + 0.016 * up * on, footL: -0.3 * up * on, footR: 0.3 * up * on, glow: 0.9 * up * on,
  };
}

// Going to bed in it: a hop up onto it, and she tips over to lie along it on her back, her head on the pillow at its left; so she
// sleeps, breathing, and once in a while rolls her head over and flings an arm out; and gets up as she lay down.
export const SLEEP_SECONDS = 20;
const ABED: Pose = {
  ...STAND, x: 0.01, y: -0.145, lean: -1.46, head: 0.1, upperL: 0.3, foreL: 0.2, upperR: 0.42, foreR: 0.9,
  footLu: 0.245, footLv: 0.11, footL: 1.2, footRu: 0.245, footRv: 0.155, footR: 1.2, skirtWide: 0.8, hair: 1.36,
};
// Asleep from 0, for this many of SLEEP_SECONDS.
function abed(through: number): Pose {
  const seconds = Math.max(0, through) * SLEEP_SECONDS;
  const breath = Math.sin((seconds * TURN) / 3.6) * smooth(seconds);
  const over = smooth((seconds - 6.5) / 1.2) * (1 - smooth((seconds - 13) / 1.4));
  return {
    ...ABED, y: ABED.y + 0.004 * breath, turn: 0.55 * over, head: ABED.head - 0.14 * over + 0.012 * breath, hair: ABED.hair + 0.14 * over,
    upperR: ABED.upperR + 1.3 * over, foreR: ABED.foreR + 1.5 * over,
  };
}
function climbs(through: number): Pose {
  const steps = Math.sin(through * 6 * Math.PI) * smooth(through / 0.08) * (1 - smooth((through - 0.28) / 0.1));
  const lies = smooth((through - 0.5) / 0.45);
  const hop = Math.sin(Math.PI * Math.min(1, Math.max(0, (through - 0.34) / 0.42)));
  const walks = { ...STAND, lean: 0.03 * steps, footLv: FOOT[1] + 0.04 * Math.max(0, steps), footRv: FOOT[1] + 0.04 * Math.max(0, -steps) };
  const pose = between(walks, abed(0), lies);
  return { ...pose, lift: 0.17 * hop, upperL: pose.upperL + 0.7 * hop, upperR: pose.upperR + 0.7 * hop, foreL: pose.foreL + 0.9 * hop, foreR: pose.foreR + 0.9 * hop };
}
const rises = (through: number): Pose => climbs(1 - through);

// Going into her house: she lays both hands on its door, and glows; steps in, as small as it is by then; is not seen but in the window
// while she sleeps; comes out, facing us; and stretches, up on her toes with her arms high and her head tipped back, to one side and
// the other, and lets them down.
export const DOOR_SIZE = 0.62;
function touches(through: number): Pose {
  const up = smooth(through * 4);
  return {
    ...STAND, spin: Math.PI * smooth(through * 7), y: 0.01 * up, head: 0.06 * Math.sin(through * 7),
    upperL: mix(ARM[0], 2.25, up), foreL: mix(ARM[1], 2.85, up), upperR: mix(ARM[0], 2.25, up), foreR: mix(ARM[1], 2.85, up), reach: 1 + 0.25 * up,
    footLv: FOOT[1] + 0.016 * up, footRv: FOOT[1] + 0.016 * up, footL: -0.3 * up, footR: 0.3 * up, glow: smooth((through - 0.15) * 4) * (1 - smooth((through - 0.85) * 7)),
  };
}

// How near the door she is, 0 before it to 1 inside: her little steps, her size and how much of her is seen.
function atDoor(near: number, steps: number, spin: number): Pose {
  const c = Math.sin(steps * TURN) * Math.min(1, near * 6) * Math.min(1, (1 - near) * 6);
  return {
    ...STAND, spin, lean: 0.03 * c, footLv: FOOT[1] + 0.04 * Math.max(0, c), footRv: FOOT[1] + 0.04 * Math.max(0, -c),
    upperL: ARM[0] + 0.1 * c, upperR: ARM[0] - 0.1 * c, size: mix(1, DOOR_SIZE, smooth(near / 0.8)), shown: 1 - smooth((near - 0.82) / 0.18),
  };
}
const enters = (through: number): Pose => atDoor(through, through * 3, Math.PI);
const sleeps = (): Pose => ({ ...atDoor(1, 0, 0), shown: 0 });
const leaves = (through: number): Pose => atDoor(1 - through, through * 3, 0);

function stretches(through: number): Pose {
  const up = smooth(through / 0.25) * (1 - smooth((through - 0.72) / 0.28));
  const over = Math.sin(((through - 0.25) / 0.5) * TURN) * (through > 0.25 && through < 0.75 ? 1 : 0);
  const arm = (way: number): [number, number] => [mix(ARM[0], 2.55 + 0.12 * way * over, up), mix(ARM[1], 2.95 + 0.12 * way * over, up)];
  const [upperL, foreL] = arm(1);
  const [upperR, foreR] = arm(-1);
  return {
    ...STAND, x: 0.012 * over, y: 0.024 * up, lean: 0.15 * over, head: 0.12 * over, upperL, foreL, upperR, foreR, reach: 1 + 0.35 * up,
    footLv: FOOT[1] + 0.02 * up, footRv: FOOT[1] + 0.02 * up, footL: -0.4 * up, footR: 0.4 * up, nod: 0.75 * up,
  };
}

export type SpiritMoment = "dismay" | "looks" | "gives" | "wakes" | "raises" | "climbs" | "abed" | "rises" | "touches" | "enters" | "sleeps" | "leaves" | "stretches";
export const MOMENTS: Readonly<Record<SpiritMoment, (through: number) => Pose>> = { dismay, looks, gives, wakes, raises, climbs, abed, rises, touches, enters, sleeps, leaves, stretches };

// Left alone (ADR-0047 D2; hands' idles.ts, which says which of these and when): each a pose at so many seconds into it, with so many
// left, her hand held out for a butterfly from 0 to 1. All but looking about and playing are in profile, toward the thing.
export type SpiritIdle = "about" | "offers" | "smells" | "trails" | "plays" | "watches" | "sits" | "lies";
const LOW = JOINTS.side.ankle;
const eased = (seconds: number, left: number, over = 0.8): number => smooth(seconds / over) * smooth(left / over);

// Looking round: far to one side and the other, her whole head turning, swaying from foot to foot, and once with a hand up to her brow.
function about(seconds: number, left: number): Pose {
  const e = eased(seconds, left);
  const way = Math.sin((seconds * TURN) / 4);
  const far = Math.sign(way) * smooth(Math.abs(way) * 1.5) * e;
  const shades = smooth((seconds - 2.1) / 0.5) * smooth((4.4 - seconds) / 0.5) * e;
  return {
    ...STAND, x: 0.014 * far, lean: 0.06 * far, head: 0.1 * far, turn: 0.62 * far, nod: 0.3 * e,
    upperL: ARM[0] + 0.16 * far, foreL: ARM[1] + 0.2 * far, upperR: mix(ARM[0] - 0.16 * far, 1.75, shades), foreR: mix(ARM[1] - 0.2 * far, 3.95, shades),
    footLv: FOOT[1] + 0.014 * Math.max(0, -far), footRv: FOOT[1] + 0.014 * Math.max(0, far), footL: 0.3 * Math.max(0, -far), footR: -0.3 * Math.max(0, far),
  };
}

// Nothing near: a little stepping game by herself, hopping from one foot to the other with her arms out.
function plays(seconds: number, left: number): Pose {
  const e = eased(seconds, left);
  const c = Math.sin((seconds * TURN) / 1.5) * e;
  const up = Math.abs(Math.cos((seconds * TURN) / 1.5)) * e;
  return {
    ...STAND, x: 0.02 * c, lean: 0.12 * c, head: 0.1 * c,
    upperL: mix(ARM[0], 1.25 - 0.35 * c, e), foreL: mix(ARM[1], 1.55 - 0.45 * c, e), upperR: mix(ARM[0], 1.25 + 0.35 * c, e), foreR: mix(ARM[1], 1.55 + 0.45 * c, e),
    footLu: FOOT[0] + 0.03 * Math.max(0, -c), footRu: -FOOT[0] - 0.03 * Math.max(0, c), footLv: FOOT[1] + 0.06 * Math.max(0, -c), footRv: FOOT[1] + 0.06 * Math.max(0, c),
    footL: -0.4 * Math.max(0, -c), footR: 0.4 * Math.max(0, c), lift: 0.035 * up * up,
  };
}

// She crouches and holds a hand out low, still but for her fingers, for a rabbit to come to.
function offers(seconds: number, left: number): Pose {
  const e = eased(seconds, left);
  const beckons = Math.sin(seconds * 5) * smooth((Math.sin(seconds * 1.3) + 0.2) * 2);
  return {
    ...STAND, view: "side", x: -0.03 * e, y: -0.09 * e, lean: 0.42 * e, head: -0.1 * e + 0.05 * Math.sin(seconds * 1.7) * e,
    upperL: mix(0.1, 1.35, e), foreL: mix(0.2, 1.42 + 0.14 * beckons, e), upperR: mix(-0.05, 0.6, e), foreR: mix(0.1, 0.95, e), reach: 1 + 0.35 * e,
    footLu: LOW[0] + 0.06 * e, footRu: LOW[0] - 0.07 * e, footRv: LOW[1] + 0.014 * e, footR: -0.45 * e,
  };
}

// She bends right down to a flower with her hands behind her and breathes it in twice, her body deepening its bend and her
// whole head tipping down with each breath.
function smells(seconds: number, left: number): Pose {
  const e = eased(seconds, left);
  const breathes = smooth(0.5 - 1.2 * Math.cos((Math.max(0, seconds - 0.8) * TURN) / 2.3));
  const down = e * (0.8 + 0.2 * breathes);
  return {
    ...STAND, view: "side", x: -0.045 * down, y: -0.02 * down, lean: (0.78 + 0.18 * breathes) * e, head: 0.2 * down - 0.12 * breathes * e, nod: -0.55 * breathes * e,
    upperL: mix(0.1, 0.1, e), foreL: mix(0.2, 0.35, e), upperR: mix(-0.05, 0.2, e), foreR: mix(0.1, 0.5, e),
    footLu: LOW[0] + 0.02 * e, footRu: LOW[0] - 0.05 * e, footRv: LOW[1] + 0.016 * e, footR: -0.5 * e, hair: -0.3 * down,
  };
}

// She takes a little step to the water's edge, crouches there and trails her fingers through it, to and fro.
function trails(seconds: number, left: number): Pose {
  const e = eased(seconds, left);
  const to = Math.sin(seconds * 2.4);
  return {
    ...STAND, view: "side", x: 0.05 * e, y: -0.125 * e, lean: (0.78 + 0.05 * to) * e, head: -0.12 * e,
    upperL: mix(0.1, 1.86 + 0.14 * to, e), foreL: mix(0.2, 1.62 + 0.24 * to, e), upperR: mix(-0.05, 0.9, e), foreR: mix(0.1, 1.5, e), reach: 1 + 0.65 * e,
    footLu: LOW[0] + 0.13 * e, footRu: LOW[0] + 0.02 * e, footRv: LOW[1] + 0.016 * e, footR: -0.5 * e, skirtLong: 1 - 0.35 * e, hair: -0.2 * e,
  };
}

// Watching an animal (ADR-0052 D4), her body and her whole head following it, `high` from -1, on the ground, to 1, in the air: she points
// it out at arm's length, up on her toes; then, her hands on her knees, bows to see it the better, or tips right back for one overhead;
// and points again. She has no eyes to do it with (ADR-0054 D3).
function watches(seconds: number, left: number, _held = 0, high = 0): Pose {
  const e = eased(seconds, left, 0.5);
  const again = (from: number, to: number): number => smooth((seconds - from) / 0.45) * smooth((to - seconds) / 0.45);
  const points = Math.max(again(0.1, 2.2), again(4.6, 6.4)) * e;
  const looks = e * (1 - points);
  const low = Math.max(0, -high);
  const up = Math.max(0, high);
  const shifts = Math.sin(seconds * 1.9);
  const toes = points * (0.6 + 0.4 * Math.sin(seconds * 7));
  return {
    ...STAND, view: "side", x: (-0.03 * low + 0.02 * up) * looks, y: 0.018 * toes - (0.045 + 0.03 * low) * looks,
    lean: (0.1 - 0.12 * up) * points + (0.26 + 0.24 * low - 0.44 * up + 0.03 * shifts) * looks,
    head: (0.06 * low - 0.16 * up) * e + 0.05 * shifts * looks, nod: (0.8 * high + 0.1 * shifts) * e,
    upperL: mix(0.1, mix(0.62 - 0.3 * up, 1.42 + 0.62 * up - 0.34 * low, points), e), foreL: mix(0.2, mix(0.42, 1.5 + 0.72 * up - 0.34 * low, points), e),
    upperR: mix(-0.05, mix(0.5 - 0.5 * up, -0.3, points), e), foreR: mix(0.1, mix(0.3, 0.1, points), e), reach: 1 + 0.25 * points,
    footLu: LOW[0] + 0.03 * e, footRu: LOW[0] - 0.045 * e, footRv: LOW[1] + 0.02 * toes, footLv: LOW[1] + 0.018 * toes, footL: -0.4 * toes, footR: -0.45 * toes,
  };
}

// Sitting in the grass, her legs out before her, leaning back on one hand, her feet wagging, looking about her.
function sits(seconds: number, _left = Infinity, held = 0): Pose {
  const d = smooth(seconds / 1.2);
  const drift = Math.sin(seconds * 0.9);
  const wag = Math.sin(seconds * 2.6) * smooth((Math.sin(seconds * 0.7) + 0.3) * 2);
  const holds = smooth(held);
  return {
    ...STAND, view: "side", x: -0.05 * d, y: -0.205 * d, lean: (-0.14 + 0.03 * drift) * d, head: (0.06 * Math.sin(seconds * 0.6) + 0.12 * holds) * d, nod: 0.5 * d * Math.max(0, drift) * (1 - holds),
    upperL: mix(0.1, mix(0.62, 1.32, holds), d), foreL: mix(0.2, mix(0.95, 1.75, holds), d), upperR: mix(-0.05, -0.8, d), foreR: mix(0.1, -0.6, d), reach: 1 + 0.12 * holds,
    footLu: LOW[0] + 0.13 * d, footLv: LOW[1] - 0.004 * d, footL: (0.85 + 0.2 * wag) * d, footRu: LOW[0] + 0.1 * d, footRv: LOW[1] - 0.004 * d, footR: (0.85 - 0.2 * wag) * d,
    skirtLong: 1 - 0.62 * d, skirtWide: 1 + 0.2 * d, hair: 0.1 * d,
  };
}

// On her tummy in the grass, her chin on her hands and her feet resting behind her; she comes to it from sitting, and back.
function lies(seconds: number, left: number): Pose {
  const d = eased(seconds, left, 1.4);
  const down: Pose = {
    ...STAND, view: "side", x: -0.11, y: -0.205 + 0.002 * Math.sin(seconds * 1.3), lean: 1.4, head: 0.06 + 0.02 * Math.sin(seconds * 1.1),
    upperL: 1.95, foreL: 3.75, upperR: 1.9, foreR: 3.7, nod: 0.05 * Math.sin(seconds * 0.8),
    footLu: LOW[0] - 0.25, footLv: 0.115, footL: -1.5, footRu: LOW[0] - 0.25, footRv: 0.115, footR: -1.5,
    skirtLong: 0.8, skirtWide: 0.5, hair: -1.2,
  };
  if (d >= 1) return down;
  // Over her knees on the way, her feet low till she is down, so her legs come round under her.
  const over = between(sits(seconds + 2), down, d);
  const kicks = smooth((d - 0.6) / 0.4);
  return { ...over, y: over.y + 0.115 * Math.sin(Math.PI * d), footLv: mix(LOW[1], down.footLv, kicks), footRv: mix(LOW[1], down.footRv, kicks) };
}

export const IDLES: Readonly<Record<SpiritIdle, (seconds: number, left: number, held: number, high?: number) => Pose>> = { about, offers, smells, trails, plays, watches, sits, lies };

// Where the palm of her nearer hand is, in her own plane.
export function handAt(pose: Pose): Point {
  return put(placePieces(pose).forearml, JOINTS[pose.view].wrist);
}

// The top of her hair, a little to one side, in her own plane.
export function hairAt(pose: Pose): Point {
  const [u, v] = JOINTS[pose.view].neck;
  return put(placePieces(pose).head, [u + 0.03, v + 0.24]);
}

// What trails behind her: how far each side of her loose hair and her skirt have swung (radians, to the right), and how far
// her skirt has flown out and up.
export interface Trailing {
  hairL: number;
  hairR: number;
  skirt: number;
  puff: number;
}

export interface Trail {
  readonly now: Trailing;
  // Moves on by this long, she moving across and up her plane this fast (cells a second) and spinning this fast
  // (radians a second), her head tilted this far to the right.
  step(seconds: number, across: number, up: number, spinning: number, tilt: number): void;
}

const STEP = 1 / 120;
export function createTrail(): Trail {
  const now: Trailing = { hairL: 0, hairR: 0, skirt: 0, puff: 0 };
  const speed: Trailing = { hairL: 0, hairR: 0, skirt: 0, puff: 0 };
  const spring = (key: keyof Trailing, to: number, stiff: number, damp: number, dt: number): void => {
    speed[key] += (stiff * (to - now[key]) - damp * speed[key]) * dt;
    now[key] += speed[key] * dt;
  };
  return {
    now,
    step(seconds, across, up, spinning, tilt) {
      const u = Math.max(-3.2, Math.min(3.2, across));
      const v = Math.max(-2.2, Math.min(2.2, up));
      const thrown = Math.min(0.85, Math.abs(spinning) * 0.07);
      // Which way hair hangs in the wind she makes: down, blown back, and up as she falls.
      const hang = (out: number): number => Math.max(-1.5, Math.min(1.5, Math.atan2(-0.62 * u + 0.35 * out * Math.max(0, -v), Math.max(0.12, 1 + 0.5 * v)) + out * thrown + tilt));
      for (let left = Math.min(seconds, 0.25); left > 1e-9; left -= STEP) {
        const dt = Math.min(STEP, left);
        spring("hairL", hang(1), 190, 15, dt);
        spring("hairR", hang(-1), 170, 14, dt);
        spring("skirt", Math.max(-0.3, Math.min(0.3, -0.085 * u)), 240, 17, dt);
        spring("puff", Math.min(1, thrown * 1.2 + Math.max(0, -v) * 0.4) - Math.max(0, v) * 0.12, 200, 17, dt);
      }
    },
  };
}

// A piece as it is turned and moved: a point p of it goes to `at` + turn(p - from).
interface Placed {
  readonly from: Point;
  readonly at: Point;
  readonly angle: number;
  // A limb's own way, from the joint it hangs from to the next, a unit long; and how far it is stretched along it.
  readonly bone?: Point;
  readonly stretch?: number;
}
const bone = (a: Point, b: Point): Point => {
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
  return [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
};
const turnBy = ([u, v]: Point, angle: number): Point => {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  return [u * c + v * s, v * c - u * s];
};
const put = (placed: Placed, p: Point): Point => {
  let [du, dv]: Point = [p[0] - placed.from[0], p[1] - placed.from[1]];
  if (placed.bone !== undefined && placed.stretch !== undefined) {
    const more = (du * placed.bone[0] + dv * placed.bone[1]) * (placed.stretch - 1);
    [du, dv] = [du + more * placed.bone[0], dv + more * placed.bone[1]];
  }
  const [u, v] = turnBy([du, dv], placed.angle);
  return [placed.at[0] + u, placed.at[1] + v];
};
// The angle of the way from a to b, clockwise from straight up, as `turnBy` turns.
const heading = (a: Point, b: Point): number => Math.atan2(b[0] - a[0], b[1] - a[1]);

// Where a pose puts every piece. Her knees bend outward as she faces us, forward in profile.
export function placePieces(pose: Pose): Record<Piece, Placed> {
  const j = JOINTS[pose.view];
  const facing = pose.view === "stand";
  const torso: Placed = { from: j.pelvis, at: [j.pelvis[0] + pose.x, j.pelvis[1] + pose.y], angle: pose.lean };
  const other = ([u, v]: Point): Point => (facing ? [-u, v] : [u, v]);
  const head: Placed = { from: j.neck, at: put(torso, j.neck), angle: pose.lean + pose.head };
  

  const arm = (left: boolean, upper: number, fore: number): [Placed, Placed] => {
    const [shoulder, elbow, wrist] = left || !facing ? [j.shoulder, j.elbow, j.wrist] : [other(j.shoulder), other(j.elbow), other(j.wrist)];
    const out = left || !facing ? 1 : -1;
    // Hanging down is half a turn from up; out to its side is back round from there.
    const toward = (angle: number): number => Math.PI - out * angle + pose.lean;
    const above: Placed = { from: shoulder, at: put(torso, shoulder), angle: toward(upper) - heading(shoulder, elbow), bone: bone(shoulder, elbow), stretch: pose.reach };
    return [above, { from: elbow, at: put(above, elbow), angle: toward(fore) - heading(elbow, wrist), bone: bone(elbow, wrist), stretch: pose.reach }];
  };
  const leg = (left: boolean, u: number, v: number, turn: number): [Placed, Placed, Placed] => {
    const [hip, knee, ankle] = left || !facing ? [j.hip, j.knee, j.ankle] : [other(j.hip), other(j.knee), other(j.ankle)];
    const from = put({ ...torso, angle: pose.lean * 0.5 }, hip);
    const thigh = Math.hypot(knee[0] - hip[0], knee[1] - hip[1]);
    const shin = Math.hypot(ankle[0] - knee[0], ankle[1] - knee[1]);
    const far = Math.max(Math.abs(thigh - shin) + 1e-4, Math.min(thigh + shin - 1e-4, Math.hypot(u - from[0], v - from[1])));
    const down = heading(from, [u, v]);
    const bend = Math.acos(Math.max(-1, Math.min(1, (thigh ** 2 + far ** 2 - shin ** 2) / (2 * thigh * far))));
    const way = down - (left || !facing ? 1 : -1) * bend;
    const upper: Placed = { from: hip, at: from, angle: way - heading(hip, knee), bone: bone(hip, knee) };
    const at = put(upper, knee);
    const end: Point = [from[0] + Math.sin(down) * far, from[1] + Math.cos(down) * far];
    const lower: Placed = { from: knee, at, angle: heading(at, end) - heading(knee, ankle), bone: bone(knee, ankle) };
    return [upper, lower, { from: ankle, at: put(lower, ankle), angle: -turn, bone: [0, 0] }];
  };
  const [upperarml, forearml] = arm(true, pose.upperL, pose.foreL);
  const [upperarmr, forearmr] = arm(false, pose.upperR, pose.foreR);
  const [thighl, shinl, footl] = leg(true, pose.footLu, pose.footLv, pose.footL);
  const [thighr, shinr, footr] = leg(false, pose.footRu, pose.footRv, pose.footR);
  return {
    body: torso, skirt: torso, head, hairl: head, hairr: head,
    upperarml, forearml, upperarmr, forearmr, thighl, shinl, footl, thighr, shinr, footr,
  };
}

// Her head's radius, which its whole outline rides round as she turns.
const ROUND = 0.137;
// Loose hair hangs from her head and bends as it swings: over this much of its length it comes round to the way it is
// swung, and from there it streams straight. Half its width, across which it goes from one side's swing to the other's.
const BENDS_OVER = 0.13;
const HAIR_WIDE = 0.12;
const quarter = (angle: number): number => Math.max(-Math.PI / 2, Math.min(Math.PI / 2, angle));
function hangs([u, v]: Point, root: Point, trailing: Trailing): Point {
  const long = root[1] - v;
  if (long <= 0) return [u, v];
  const out = u - root[0];
  const swing = mix(trailing.hairR, trailing.hairL, Math.min(1, Math.max(0, 0.5 + out / (2 * HAIR_WIDE))));
  // Down the bend in short straight steps, each a little further round.
  const STEPS = 3;
  const step = Math.min(long, BENDS_OVER) / STEPS;
  let [x, y] = root;
  for (let k = 0; k < STEPS; k += 1) {
    const angle = swing * smooth(((k + 0.5) * step) / BENDS_OVER);
    x += Math.sin(angle) * step;
    y -= Math.cos(angle) * step;
  }
  const angle = swing * smooth(long / BENDS_OVER);
  const rest = Math.max(0, long - BENDS_OVER);
  return [x + Math.sin(angle) * rest + Math.cos(angle) * out, y - Math.cos(angle) * rest + Math.sin(angle) * out];
}

// Moves one piece's drawn corners (u, v, sway by threes) into the pose, two numbers each, from `at` in `out`.
export function posePiece(piece: Piece, corners: Float32Array, pose: Pose, placed: Placed, trailing: Trailing, out: Float32Array, at: number): void {
  const turned = pose.spin !== 0;
  const cos = Math.cos(pose.spin);
  const middle = pose.x + JOINTS[pose.view].pelvis[0];
  const hair = piece === "hairl" || piece === "hairr";
  const onHead = piece === "head" || hair;
  // Her whole head turns and nods, with no separate face to give a direction or mood.
  const turn = quarter(pose.turn);
  const neck = JOINTS[pose.view].neck;
  for (let i = 0; i < corners.length / 3; i += 1) {
    let u = corners[i * 3]!;
    let v = corners[i * 3 + 1]!;
    const sway = corners[i * 3 + 2]!;
    if (piece === "skirt") {
      // It flies out wider and higher, its hem swinging behind her.
      const centre = JOINTS[pose.view].pelvis[0];
      u = centre + (u - centre) * (1 + (pose.skirtWide - 1) * sway) * (1 + 0.6 * trailing.puff * sway) + trailing.skirt * 0.32 * sway * sway;
      v += (0.075 * Math.max(0, trailing.puff) + 0.05 * Math.abs(trailing.skirt)) * sway;
      const waist = JOINTS[pose.view].pelvis[1];
      if (v < waist) v = waist - (waist - v) * pose.skirtLong;
    } else if (hair) [u, v] = hangs([u, v], JOINTS[pose.view].hair, trailing);
    if (onHead) {
      // A nod lifts or bows her face and crown together. Hair follows at its root, still hanging free at its tips.
      const follows = hair ? 1 - sway : 1;
      const rise = v - neck[1];
      v += (0.026 * pose.nod - 0.1 * Math.abs(pose.nod) * rise) * follows;
      u += 0.2 * pose.nod * rise * follows;
      if (pose.view === "stand") {
        if (piece === "head") u = ROUND * Math.sin(Math.asin(Math.max(-1, Math.min(1, u / ROUND))) + turn);
        else u = u * Math.cos(turn) + 0.045 * Math.sin(turn);
      }
    }
    let [x, y] = put(placed, [u, v]);
    if (turned) {
      if (placed.bone !== undefined) {
        // A limb's line goes round with her, seen shorter; its own thickness stays.
        const along = (u - placed.from[0]) * placed.bone[0] + (v - placed.from[1]) * placed.bone[1];
        const [line] = put(placed, [placed.from[0] + along * placed.bone[0], placed.from[1] + along * placed.bone[1]]);
        x += (line - middle) * (cos - 1);
      } else if (piece === "body" || piece === "head" || hair) x = middle + (x - middle) * (0.86 + 0.14 * Math.abs(cos));
    }
    out[at + i * 2] = x;
    out[at + i * 2 + 1] = y;
  }
}
