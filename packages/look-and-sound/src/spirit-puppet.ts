// The forest spirit's puppet: how her pieces move (forest-spirit.ts draws them). She is a flat shadow, so all of it is
// in her own plane: u across it (to the screen's right), v up it, in cells of her figure, her sole at 0 and her crown
// at 0.7. A pose says where her hips, feet, arms and head are; her knees bend to reach; her hair and skirt are not
// posed at all but trail behind whatever she does, on springs, so every way she moves, a new dance too, swings them.
//
// To give her another dance: write a (through) => Pose beside the ones below and name it in DANCES. Nothing else.

export type Point = readonly [u: number, v: number];

// The pieces she is cut into, named as in the art factory's asset (its "stand" view's; the "side" view's end in "side").
export const PIECES = [
  "body", "skirt", "thighl", "shinl", "footl", "thighr", "shinr", "footr", "hairl", "hairr", "head", "eyes", "pupils",
  "upperarml", "forearml", "upperarmr", "forearmr",
] as const;
export type Piece = (typeof PIECES)[number];
export type View = "stand" | "side";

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
  readonly tie: Point;
}
const SIDE_ON = 0.012;
export const JOINTS: Readonly<Record<View, Joints>> = {
  stand: { pelvis: [0, 0.3], neck: [0, 0.48], shoulder: [0.049, 0.431], elbow: [0.094, 0.342], wrist: [0.124, 0.244], hip: [0.036, 0.262], knee: [0.041, 0.142], ankle: [0.043, 0.028], tie: [0.106, 0.553] },
  side: { pelvis: [SIDE_ON, 0.3], neck: [SIDE_ON, 0.515], shoulder: [SIDE_ON, 0.43], elbow: [SIDE_ON - 0.02, 0.334], wrist: [SIDE_ON + 0.008, 0.238], hip: [SIDE_ON, 0.262], knee: [SIDE_ON + 0.006, 0.142], ankle: [SIDE_ON, 0.028], tie: [SIDE_ON - 0.055, 0.553] },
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
  // How far open her eyes are, 0 to 1.
  readonly eyes: number;
}

const FOOT = JOINTS.stand.ankle;
export const STAND: Pose = {
  view: "stand", x: 0, y: 0, lean: 0, head: 0, upperL: 0.5, foreL: 0.24, upperR: 0.5, foreR: 0.24, reach: 1,
  footLu: FOOT[0], footLv: FOOT[1], footL: 0, footRu: -FOOT[0], footRv: FOOT[1], footR: 0, lift: 0, spin: 0, glow: 0, eyes: 1,
};

const TURN = Math.PI * 2;
const smooth = (t: number): number => {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
};
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

// One pose part way to another; from a different view, the other whole.
export function between(a: Pose, b: Pose, t: number): Pose {
  if (a.view !== b.view || t >= 1) return b;
  const out: Record<string, number | View> = { ...b };
  for (const key of Object.keys(b) as (keyof Pose)[]) {
    if (key === "view" || key === "spin") continue;
    out[key] = mix(a[key], b[key], t);
  }
  return out as unknown as Pose;
}

// Standing: she breathes, sways a little, looks about and now and then blinks.
const BLINK_EVERY = 4.3;
const BLINK = 0.16;
export function idlePose(seconds: number): Pose {
  const breath = Math.sin((seconds * TURN) / 3.4);
  const drift = Math.sin((seconds * TURN) / 7.3);
  const blink = seconds % BLINK_EVERY;
  return {
    ...STAND,
    eyes: blink < BLINK ? Math.abs(1 - (2 * blink) / BLINK) : 1,
    x: 0.003 * drift, lean: 0.025 * drift, head: 0.07 * Math.sin((seconds * TURN) / 5.1 + 1),
    upperL: 0.5 + 0.05 * breath, foreL: 0.24 + 0.08 * breath, upperR: 0.5 + 0.05 * breath, foreR: 0.24 + 0.08 * breath,
  };
}

// On her way, in profile: `cycle` is how many double steps she has taken, `run` 0 for a walk to 1 for a run. A foot on
// the ground goes back under her; in the air it kicks up behind and reaches out in front.
export function goingPose(cycle: number, run: number): Pose {
  const c = cycle - Math.floor(cycle);
  const middle = JOINTS.side.ankle;
  const reach = mix(0.07, 0.125, run);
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

// Her dances (ADR-0040 D2), told apart by shape and motion alone, four beats each. The power works halfway through a
// beat (hands' spirit.ts), as the stamp lands or the leap leaves the ground, and there she glows.
export const DANCE_BEATS = 4;
const beats = (through: number): { beat: number; t: number; along: number } => {
  const along = Math.min(DANCE_BEATS - 1e-6, Math.max(0, through * DANCE_BEATS));
  const beat = Math.floor(along);
  return { beat, t: along - beat, along };
};
const shine = (t: number): number => (t < 0.5 ? smooth((t - 0.38) / 0.12) : 1 - smooth((t - 0.5) / 0.4));

// A pose given for one side, the other way about.
function mirrored(pose: Pose): Pose {
  return {
    ...pose, x: -pose.x, lean: -pose.lean, head: -pose.head,
    upperL: pose.upperR, foreL: pose.foreR, upperR: pose.upperL, foreR: pose.foreL,
    footLu: -pose.footRu, footLv: pose.footRv, footL: -pose.footR, footRu: -pose.footLu, footRv: pose.footLv, footR: -pose.footL,
  };
}

// Greening: she spins round and round, a turn a beat, on one toe with her arms and her other foot out.
function twirl(through: number): Pose {
  const { t, along } = beats(through);
  const rise = Math.sin(Math.PI * t);
  const open = smooth(along * 4) * smooth((DANCE_BEATS - along) * 4);
  return {
    ...STAND, y: 0.012 * open, head: 0.1 * Math.sin(along * TURN),
    upperL: mix(0.5, 1.62 + 0.1 * rise, open), foreL: mix(0.24, 1.95 + 0.1 * rise, open), upperR: mix(0.5, 1.62 + 0.1 * rise, open), foreR: mix(0.24, 1.95 + 0.1 * rise, open),
    footRu: mix(-FOOT[0], -0.004, open), footRv: FOOT[1] + 0.012 * open, footR: 0.35 * open,
    reach: mix(1, 1.15, open),
    footLu: mix(FOOT[0], 0.17, open), footLv: mix(FOOT[1], 0.115, open), footL: -0.5 * open,
    lift: 0.02 * rise, spin: along * TURN, glow: shine(t),
  };
}

// Lowering the land: one knee up high and her fists with it, then down hard, low onto that foot; then the other.
function stamp(through: number): Pose {
  const { beat, t } = beats(through);
  const up = t < 0.5 ? smooth(t / 0.24) * (1 - smooth((t - 0.32) / 0.18)) : 0;
  const low = t < 0.5 ? 0 : smooth((t - 0.5) / 0.05) * (1 - smooth((t - 0.66) / 0.32));
  const pose: Pose = {
    ...STAND,
    x: -0.016 * up, y: 0.004 * up - 0.085 * low, lean: -0.1 * up, head: 0.08 * up - 0.05 * low,
    upperL: 0.55 + 0.75 * up + 0.35 * low, foreL: 0.24 + 2.3 * up - 0.15 * low, upperR: 0.55 + 0.75 * up + 0.35 * low, foreR: 0.24 + 2.3 * up - 0.15 * low,
    footLu: FOOT[0] + 0.012 + 0.035 * up + 0.022 * low, footLv: FOOT[1] + 0.12 * up, footL: -0.25 * up,
    footRu: -FOOT[0] - 0.034 * low, footRv: FOOT[1], footR: 0, glow: shine(t),
  };
  return beat % 2 === 0 ? pose : mirrored(pose);
}

// Raising it: crouched low with her hands by the ground, then springing up with everything flung wide, higher each time.
const LEAP = 0.17;
const LEAP_MORE = 0.075;
function leap(through: number): Pose {
  const { beat, t } = beats(through);
  const low = t < 0.5 ? (beat === 0 ? smooth(t / 0.25) : 1) * (1 - smooth((t - 0.36) / 0.14)) : smooth((t - 0.88) / 0.12);
  const high = t < 0.5 ? smooth((t - 0.2) / 0.3) : 1 - smooth((t - 0.7) / 0.3);
  const air = t < 0.5 ? 0 : Math.sin((Math.PI * (t - 0.5)) / 0.5);
  const flung = Math.max(high, air);
  const arm = mix(mix(0.5, 0.42, low), 2.2, flung);
  const fore = mix(mix(0.24, 0.1, low), 2.45, flung);
  return {
    ...STAND, y: -0.115 * low,
    upperL: arm, foreL: fore, upperR: arm, foreR: fore, reach: mix(1, 1.3, flung),
    footLu: FOOT[0] + 0.035 * low + 0.1 * air, footLv: FOOT[1] + 0.03 * air, footL: -0.7 * air,
    footRu: -FOOT[0] - 0.035 * low - 0.1 * air, footRv: FOOT[1] + 0.03 * air, footR: 0.7 * air,
    lift: (LEAP + LEAP_MORE * beat) * air, glow: shine(t),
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
  const arm = (way: number): [number, number] => [mix(0.5, 1.95 - 0.25 * way * over, open), mix(0.24, 2.12 - 0.42 * way * over + 0.14 * ripple, open)];
  const [upperL, foreL] = arm(1);
  const [upperR, foreR] = arm(-1);
  return {
    ...STAND, x: -0.026 * over, y: -0.004 * Math.abs(over), lean: SWAY * over, head: 0.16 * over,
    upperL, foreL, upperR, foreR, reach: mix(1, 1.4, open),
    footLu: FOOT[0] + 0.012, footRu: -FOOT[0] - 0.012, footLv: FOOT[1] + 0.018 * Math.max(0, -over), footRv: FOOT[1] + 0.018 * Math.max(0, over),
    footL: 0.35 * Math.max(0, -over), footR: -0.35 * Math.max(0, over), glow: shine(t),
  };
}

export type SpiritDance = "green" | "dig" | "raise" | "rain";
export const DANCES: Readonly<Record<SpiritDance, (through: number) => Pose>> = { green: twirl, dig: stamp, raise: leap, rain: sway };

// What trails behind her: how far each bunch of her hair and her skirt have swung (radians, to the right), and how far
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
      const thrown = Math.min(1.25, Math.abs(spinning) * 0.1);
      // Which way hair hangs in the wind she makes: down, blown back, and up as she falls.
      const hang = (out: number): number => Math.max(-2, Math.min(2, Math.atan2(-0.62 * u + 0.35 * out * Math.max(0, -v), Math.max(0.12, 1 + 0.5 * v)) + out * thrown + tilt));
      for (let left = Math.min(seconds, 0.25); left > 1e-9; left -= STEP) {
        const dt = Math.min(STEP, left);
        spring("hairL", hang(1), 190, 15, dt);
        spring("hairR", hang(-1), 170, 14, dt);
        spring("skirt", Math.max(-0.3, Math.min(0.3, -0.085 * u)), 240, 17, dt);
        spring("puff", Math.min(1, thrown * 0.85 + Math.max(0, -v) * 0.4) - Math.max(0, v) * 0.12, 200, 17, dt);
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
export function placePieces(pose: Pose, trailing: Trailing): Record<Piece, Placed> {
  const j = JOINTS[pose.view];
  const facing = pose.view === "stand";
  const torso: Placed = { from: j.pelvis, at: [j.pelvis[0] + pose.x, j.pelvis[1] + pose.y], angle: pose.lean };
  const other = ([u, v]: Point): Point => (facing ? [-u, v] : [u, v]);
  const head: Placed = { from: j.neck, at: put(torso, j.neck), angle: pose.lean + pose.head };
  const hair = (tie: Point, angle: number): Placed => ({ from: tie, at: put(head, tie), angle: head.angle - angle });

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
    body: torso, skirt: torso, head, eyes: head, pupils: head,
    hairl: hair(j.tie, trailing.hairL), hairr: hair(other(j.tie), trailing.hairR),
    upperarml, forearml, upperarmr, forearmr, thighl, shinl, footl, thighr, shinr, footr,
  };
}

// How high her eyes are; and her head's radius, which her eyes ride round as she spins.
const EYES_AT = 0.573;
const ROUND = 0.1;
// Moves one piece's drawn corners (u, v, sway by threes) into the pose, two numbers each, from `at` in `out`.
export function posePiece(piece: Piece, corners: Float32Array, pose: Pose, placed: Placed, trailing: Trailing, out: Float32Array, at: number): void {
  const turned = pose.spin !== 0;
  const cos = Math.cos(pose.spin);
  const middle = pose.x + JOINTS[pose.view].pelvis[0];
  const swing = piece === "hairl" ? trailing.hairL : piece === "hairr" ? trailing.hairR : 0;
  // Her eyes slide round her face as she spins, and go behind it.
  const seen = piece !== "eyes" && piece !== "pupils" ? true : cos > 0.15;
  for (let i = 0; i < corners.length / 3; i += 1) {
    let u = corners[i * 3]!;
    let v = corners[i * 3 + 1]!;
    const sway = corners[i * 3 + 2]!;
    if (piece === "skirt") {
      // It flies out wider and higher, its hem swinging behind her.
      const centre = JOINTS[pose.view].pelvis[0];
      u = centre + (u - centre) * (1 + 0.75 * trailing.puff * sway) + trailing.skirt * 0.32 * sway * sway;
      v += (0.085 * Math.max(0, trailing.puff) + 0.05 * Math.abs(trailing.skirt)) * sway;
    } else if (swing !== 0) {
      // It bends as it swings, its tip last.
      u += -swing * 0.035 * sway * sway;
    }
    if (piece === "eyes" || piece === "pupils") v = EYES_AT + (v - EYES_AT) * pose.eyes;
    if (turned && (piece === "eyes" || piece === "pupils")) u = ROUND * Math.sin(Math.asin(Math.max(-1, Math.min(1, u / ROUND))) + pose.spin);
    let [x, y] = put(placed, [u, v]);
    if (turned) {
      if (placed.bone !== undefined) {
        // A limb's line goes round with her, seen shorter; its own thickness stays.
        const along = (u - placed.from[0]) * placed.bone[0] + (v - placed.from[1]) * placed.bone[1];
        const [line] = put(placed, [placed.from[0] + along * placed.bone[0], placed.from[1] + along * placed.bone[1]]);
        x += (line - middle) * (cos - 1);
      } else if (piece === "hairl" || piece === "hairr") x += (placed.at[0] - middle) * (cos - 1);
      else if (piece === "body" || piece === "head") x = middle + (x - middle) * (0.86 + 0.14 * Math.abs(cos));
    }
    if (!seen) [x, y] = placed.at;
    out[at + i * 2] = x;
    out[at + i * 2 + 1] = y;
  }
}
