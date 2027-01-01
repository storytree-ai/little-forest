// How the girl Mick locked goes from place to place with her feet on the ground (contracts 2.28 and 2.29): her recorded walk and
// run, at the pace hands' spirit.ts takes her at. The game goes faster than the children who were recorded, so the difference is
// shared between quicker legs and longer steps (`pacing`), and whatever is left her feet make good: a foot stays just where it came down till it lifts, then
// goes, along the way the recording swings it, to where she will be when it lands. Her knees follow her feet, and her hips come
// down a little if a leg would not reach. So her feet hold however she sets off, turns or stops, and she turns round on the spot by stepping.
// Her recorded skips, in which each foot comes down twice, a step and a hop, go the same way: along her path, or on the spot.
//
// Lengths are in metres at her own size and turns in radians about the upright, 0 facing along z, but for the paces named as cells.
import { type Object3D, Quaternion, Vector3 } from "three";

import type { Movement } from "./locked-girl.ts";

/** How she goes: all numbers to tune by watching. */
export const GOING = {
  // Slower than the first she walks, faster than the second she runs, in cells a second.
  walks: 1.35,
  runs: 1.9,
  // Her legs go up to this much quicker than recorded, and no slower than this; and how much of the difference in pace is theirs, the rest
  // being longer or shorter steps.
  quickest: 1.5,
  slowest: 0.8,
  legs: 0.7,
  // How fast she turns, in radians a second: on the spot, and on her way.
  turns: 4.2,
  turnsGoing: 9,
  // How long she takes to pass into her going from standing, and out of it, in seconds.
  eases: 0.16,
  // The most ground a foot is down for at a step, and the furthest ahead of her it comes down; and how much higher it swings than recorded: the recorded walk's left foot skims the ground.
  reach: 0.4,
  reaches: 0.21,
  clears: 0.018,
} as const;

type Side = "l" | "r";
const SIDES = ["l", "r"] as const;
const UP = new Vector3(0, 1, 0);
const SAMPLES = 16;

interface Moment {
  // The ball of her foot: to her left, off the ground, and how far along its swing it is, 0 to 1.
  readonly x: number;
  readonly high: number;
  readonly along: number;
  readonly turn: Quaternion;
}
interface Step {
  // When in the movement it comes down, 0 to 1, and for how much of it it stays; and how far ahead of her it comes down and lifts.
  readonly lands: number;
  readonly down: number;
  readonly ahead: number;
  readonly behind: number;
  readonly stance: readonly Moment[];
  readonly swing: readonly Moment[];
}
export interface Gait {
  readonly seconds: number;
  readonly speed: number;
  readonly steps: Readonly<Record<Side, Step>>;
}

/** Reads where her feet go in a recorded movement, posing her at moments through it with `poseAt`, held over her footing and turned to 0. */
export function readGait({ fps, frames, seconds, speed }: Movement, poseAt: (seconds: number) => void, bones: Readonly<Record<string, Object3D>>): Gait {
  const ball = (side: Side): Vector3 => bones[`ball_${side}`]!.getWorldPosition(new Vector3());
  const rows = Array.from({ length: frames }, (_, k) => {
    poseAt(k / fps);
    return { l: ball("l").z, r: ball("r").z };
  });
  const step = (side: Side): Step => {
    // It is down for the longest while it keeps pace with the ground.
    const still = rows.map((row, k) => Math.abs(rows[(k + 1) % frames]![side] - row[side] + speed / fps) < (0.35 * speed) / fps);
    let [from, long] = [0, 0];
    for (let k = 0; k < frames; k += 1) {
      let n = 0;
      while (n < frames && still[(k + n) % frames]!) n += 1;
      if (n > long) [from, long] = [k, n];
    }
    if (long === 0 || long === frames) throw new Error("a foot that never comes down, or never lifts");
    const [lands, down] = [from / frames, long / frames];
    const moment = (share: number): { at: Vector3; turn: Quaternion } => {
      poseAt(((lands + share) % 1) * seconds);
      return { at: ball(side), turn: bones[`foot_${side}`]!.getWorldQuaternion(new Quaternion()) };
    };
    const [landed, lifted] = [moment(0).at.z, moment(down).at.z];
    const gone = landed + speed * seconds - lifted - speed * seconds * down;
    const read = (share: number): Moment => {
      const { at, turn } = moment(share);
      return { x: at.x, high: at.y, turn, along: (at.z - lifted + speed * seconds * (share - down)) / gone };
    };
    const through = Array.from({ length: SAMPLES + 1 }, (_, k) => k / SAMPLES);
    return { lands, down, ahead: landed, behind: lifted, stance: through.map((t) => read(t * down)), swing: through.map((t) => read(down + t * (1 - down) * 0.9999)) };
  };
  return { seconds, speed, steps: { l: step("l"), r: step("r") } };
}

type Landed = Omit<Moment, "along"> & { readonly z: number };
interface Contact {
  // When in the movement the foot comes down, 0 to 1, for how much of it it stays, and how far ahead of her it is halfway through that.
  readonly lands: number;
  readonly down: number;
  readonly middle: number;
}
export interface Skip {
  readonly seconds: number;
  readonly speed: number;
  // When in it both feet are on the ground: she takes it up there, and leaves it only when they are.
  readonly starts: number;
  readonly feet: Readonly<Record<Side, { readonly contacts: readonly Contact[]; readonly rows: readonly Landed[] }>>;
}
// A foot is on the ground while it is no higher than this over the lowest it goes, in metres.
const ON_GROUND = 0.016;

/** Reads where her feet go in a recorded skip, as readGait does in a walk. */
export function readSkip({ fps, frames, seconds, speed }: Movement, poseAt: (seconds: number) => void, bones: Readonly<Record<string, Object3D>>): Skip {
  const moments = Array.from({ length: frames }, (_, k) => {
    poseAt(k / fps);
    return Object.fromEntries(SIDES.map((side) => {
      const { x, y, z } = bones[`ball_${side}`]!.getWorldPosition(new Vector3());
      return [side, { x, high: y, z, turn: bones[`foot_${side}`]!.getWorldQuaternion(new Quaternion()) }];
    })) as Record<Side, Landed>;
  });
  const foot = (side: Side) => {
    const rows = moments.map((moment) => moment[side]);
    const lowest = Math.min(...rows.map(({ high }) => high));
    const low = (k: number): boolean => rows[(k + frames) % frames]!.high < lowest + ON_GROUND;
    const contacts: Contact[] = [];
    for (let k = 0; k < frames; k += 1) {
      if (!low(k) || low(k - 1)) continue;
      let n = 1;
      while (n < frames && low(k + n)) n += 1;
      contacts.push({ lands: k / frames, down: n / frames, middle: (rows[k]!.z + rows[(k + n - 1) % frames]!.z) / 2 });
    }
    if (contacts.length === 0) throw new Error("a foot that never comes down, or never lifts");
    return { contacts, rows };
  };
  const feet = { l: foot("l"), r: foot("r") };
  const down = (side: Side, at: number): boolean => feet[side].contacts.some((contact) => part(at - contact.lands) < contact.down);
  const starts = moments.map((_, k) => k / frames).find((at) => down("l", at) && down("r", at));
  if (starts === undefined) throw new Error("a skip with never both feet on the ground");
  return { seconds, speed, starts, feet };
}

/** How her pace is shared: how much of a run it is, how long a double step takes her, in seconds, and how far her feet are down for, in metres. */
export function pacing(walk: Gait, run: Gait, speed: number, size: number): { run: number; seconds: number; quicker: number; longer: number } {
  const much = smooth((speed * size - GOING.walks) / (GOING.runs - GOING.walks));
  const more = speed / mix(walk.speed, run.speed, much);
  const quicker = Math.min(GOING.quickest, Math.max(GOING.slowest, more ** GOING.legs));
  return { run: much, seconds: mix(walk.seconds, run.seconds, much) / quicker, quicker, longer: more / quicker };
}

interface Foot {
  // Where the ball of it is from her, along the ground, and which way it points from the way it would rest; where it lifted from, and how far through the step.
  x: number;
  z: number;
  way: number;
  fromX: number;
  fromZ: number;
  fromWay: number;
  lifted: number;
  down: boolean;
  // Whether it has come down since it was last to lift: one that has not waits its turn.
  due: boolean;
  // Whether it is down flat from her standing, rather than from a step.
  flat: boolean;
  // How far up on its toes it last was, more than planned.
  tip: number;
  was: number;
  high: number;
  turn: Quaternion;
  // What is left of a change of plan, fading out.
  offHigh: number;
  offTurn: Quaternion;
  // In the air in a skip: how far through that it is, 0 to 1, and how far it was from where the recording has it as it lifted, from her.
  swung: number;
  offX: number;
  offZ: number;
}

export interface Legs {
  /** Which way she faces. */
  readonly heading: number;
  /** How much she is going rather than standing, and that much of it a run; and where in her double step she is, 0 to 1 from her left foot's landing. */
  readonly going: number;
  readonly run: number;
  readonly cycle: number;
  /** How fast she goes, smoothed, in metres a second. */
  readonly velocity: { readonly x: number; readonly z: number };
  readonly stepping: boolean;
  /** How much of her going is a skip; and where in the skip she is, 0 to 1. */
  readonly skips: number;
  readonly skipped: number;
  /** Has her skip so from now on, wherever she goes or on the spot; or, without one, leave off as soon as both feet are on the ground. */
  skip(as: Skip | undefined): void;
  /** Moves her on by `seconds`, in which she went (dx, dz), turning to face `facing` when not going anywhere. */
  step(seconds: number, dx: number, dz: number, facing: number): void;
  /** Turns her in the air, both feet off the ground. */
  turnTo(heading: number): void;
  /** Puts her feet where they are to be, from her pose as recorded, she being `aheadX`, `aheadZ` further on than when last stepped; `hop` is how high they are off the ground; her hips go down
   * by `crouch` and over by `backX`, `backZ`, and her feet stay. */
  place(holder: Object3D, aheadX: number, aheadZ: number, hop: number, crouch: number, backX?: number, backZ?: number): void;
}

const smooth = (t: number): number => {
  const s = Math.min(1, Math.max(0, t));
  return s * s * (3 - 2 * s);
};
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const part = (t: number): number => t - Math.floor(t);
export const wrapped = (turn: number): number => Math.atan2(Math.sin(turn), Math.cos(turn));

// Where she counts as still, in metres a second; as facing the way she is to; and a foot as where it should be.
const STILL = 0.02;
const FACING = 0.03;
const TURNS_FROM = 0.2;
const IN_PLACE = 0.05;
// A foot lifts early if it is left this far behind, or is turned this far from her. One she set off from rolls onto its toes by this far.
const LEFT_BEHIND = 0.27;
const ROLLS = 0.18;
// How much further up onto its toes than recorded a foot goes, in radians, before her hips come down for it. (Skipping, it is as recorded.)
const TIPTOES = 0.7;
const TWISTED = 1;
const FADES = 0.07;

export function createLegs(bones: Readonly<Record<string, Object3D>>, walk: Gait, run: Gait, stand: Readonly<Record<Side, { x: number; z: number }>>, size: number, heading: number): Legs {
  const foot = (): Foot => ({ x: 0, z: 0, way: 0, fromX: 0, fromZ: 0, fromWay: 0, lifted: 0, down: true, due: false, flat: true, tip: 0, was: 0, high: 0, turn: new Quaternion(), offHigh: 0, offTurn: new Quaternion(), swung: 0, offX: 0, offZ: 0 });
  const feet = { l: foot(), r: foot() };
  // The ball of her foot from its ankle, in her foot's own turn.
  const toe = Object.fromEntries(SIDES.map((side) => [side, bones[`ball_${side}`]!.position.clone()])) as Record<Side, Vector3>;
  const velocity = { x: 0, z: 0 };
  let turning = 0;
  let [going, much, cycle, stepping, held, fresh] = [0, 0, 0, false, 0, true];
  // The skip she is to do, and the one she is in; how much of her going it is; and where in it she is.
  let [asked, skipping]: (Skip | undefined)[] = [];
  let [skips, skipped] = [0, 0];

  const ahead = (x: number, z: number, way = heading): { x: number; z: number } => ({ x: x * Math.cos(way) + z * Math.sin(way), z: z * Math.cos(way) - x * Math.sin(way) });
  const sample = (list: readonly Moment[], through: number): { x: number; high: number; along: number; turn: Quaternion } => {
    const at = Math.min(1, Math.max(0, through)) * SAMPLES;
    const k = Math.min(SAMPLES - 1, Math.floor(at));
    const [a, b, t] = [list[k]!, list[k + 1]!, at - k];
    return { x: mix(a.x, b.x, t), high: mix(a.high, b.high, t), along: mix(a.along, b.along, t), turn: a.turn.clone().slerp(b.turn, t) };
  };
  const both = (side: Side, which: "stance" | "swing", through: number) => {
    const [a, b] = [sample(walk.steps[side][which], through), sample(run.steps[side][which], through)];
    return { x: mix(a.x, b.x, much), high: mix(a.high, b.high, much), along: mix(a.along, b.along, much), turn: a.turn.slerp(b.turn, much) };
  };
  const stepOf = (side: Side, key: "lands" | "down" | "ahead" | "behind"): number => mix(walk.steps[side][key], run.steps[side][key], much);
  // When in her double step a foot comes down: her left foot's landing is the start of it.
  const landsAt = (side: Side): number => (side === "l" ? 0 : mix(part(walk.steps.r.lands - walk.steps.l.lands), part(run.steps.r.lands - run.steps.l.lands), much));

  const inverse = new Quaternion();
  // Keeps how a foot is shown across a change of plan, to fade out of.
  function keep(one: Foot, change: () => void, next: () => { high: number; turn: Quaternion }): void {
    const [high, turn] = [one.high + one.offHigh, one.offTurn.clone().multiply(one.turn)];
    change();
    const to = next();
    one.offHigh = high - to.high;
    one.offTurn.copy(turn.multiply(inverse.copy(to.turn).invert()));
  }

  const behind = ({ x, z }: Foot): number => Math.max(0, -(x * velocity.x + z * velocity.z) / (Math.hypot(velocity.x, velocity.z) || 1));
  const planned = (side: Side): { high: number; turn: Quaternion } => {
    const one = feet[side];
    if (skipping !== undefined) return inSkip(skipping, side, skipped);
    const p = part(cycle - landsAt(side));
    if (!one.down) {
      const q = (p - one.lifted) / (1 - one.lifted);
      const { high, turn } = both(side, "swing", q);
      // Stepping on the spot, she lifts them less.
      const lifts = mix(0.5, 1, smooth((Math.hypot(velocity.x, velocity.z) * size) / 0.8));
      const low = mix(both(side, "stance", 1).high, both(side, "stance", 0).high, q);
      return { high: low + (high - low + GOING.clears * Math.sin(Math.PI * q)) * lifts, turn };
    }
    const { high, turn } = both(side, "stance", one.flat ? 0.4 + (0.6 * behind(one)) / ROLLS : p / downFor(side));
    return { high, turn };
  };
  let pace = { run: 0, seconds: walk.seconds, quicker: 1, longer: 1 };
  const downFor = (side: Side): number => Math.min(stepOf(side, "down"), GOING.reach / Math.max(1e-6, Math.hypot(velocity.x, velocity.z) * pace.seconds));

  function setOff(afresh = going === 0): void {
    stepping = true;
    // The foot further behind the way she is to go lifts first.
    const way = Math.hypot(velocity.x, velocity.z) > STILL ? velocity : { x: 0, z: 0 };
    const first: Side = feet.l.x * way.x + feet.l.z * way.z < feet.r.x * way.x + feet.r.z * way.z ? "l" : "r";
    // Still passing out of her last steps, she goes on with them.
    if (afresh) cycle = part(landsAt(first) + downFor(first) + 1e-6);
    for (const side of SIDES) {
      const one = feet[side];
      keep(one, () => {
        one.down = true;
        one.due = !afresh || side === first;
        one.flat = true;
        one.was = part(cycle - landsAt(side));
      }, () => planned(side));
    }
  }

  const inSkip = ({ feet: recorded }: Skip, side: Side, through: number): Landed => {
    const { rows } = recorded[side];
    const at = part(through) * rows.length;
    const [a, b, t] = [rows[Math.floor(at) % rows.length]!, rows[(Math.floor(at) + 1) % rows.length]!, part(at)];
    return { x: mix(a.x, b.x, t), high: mix(a.high, b.high, t), z: mix(a.z, b.z, t), turn: a.turn.clone().slerp(b.turn, t) };
  };

  // Takes up a skip from however she stands or goes, her feet where they are.
  function takeUp(skip: Skip): void {
    if (going === 0) skips = 1;
    [stepping, skipped] = [true, skip.starts];
    for (const side of SIDES) keep(feet[side], () => ((skipping = skip), (feet[side].down = true)), () => planned(side));
  }

  // Moves her feet on in her skip: one on the ground stays there, and one in the air goes as recorded, from where it lifted to where it is to land.
  function skipOn(skip: Skip, seconds: number): void {
    const speed = Math.hypot(velocity.x, velocity.z);
    const more = speed / skip.speed;
    const rate = Math.min(GOING.quickest, Math.max(1, more ** GOING.legs)) / skip.seconds;
    skipped = part(skipped + seconds * rate);
    for (const side of SIDES) {
      const one = feet[side];
      const { contacts } = skip.feet[side];
      const down = contacts.some(({ lands, down }) => part(skipped - lands) < down);
      const now = inSkip(skip, side, skipped);
      if (one.down && !down) {
        const from = ahead(one.x, one.z, -heading);
        Object.assign(one, { down, offX: from.x - now.x, offZ: from.z - now.z, fromWay: one.way });
      }
      one.down = down;
      if (!down) {
        const next = contacts.reduce((a, b) => (part(a.lands - skipped) < part(b.lands - skipped) ? a : b));
        const since = Math.min(...contacts.map(({ lands, down }) => part(skipped - lands - down)));
        one.swung = since / (since + part(next.lands - skipped));
        // It lands as far ahead of her as she will pass over it; on the spot, under her.
        const to = inSkip(skip, side, next.lands);
        const lands = next.middle * Math.min(1, more) + Math.min(GOING.reaches, (speed * next.down) / rate / 2);
        const share = smooth(one.swung);
        const at = ahead(now.x + one.offX * (1 - share), now.z + one.offZ * (1 - share) + (lands - to.z) * share);
        [one.x, one.z] = [at.x, at.z];
        one.way = one.fromWay + wrapped(heading - one.fromWay) * share;
      }
      Object.assign(one, { high: now.high, turn: now.turn });
    }
  }

  // Where a foot is to come down, from where she now is, in `left` seconds.
  function landing(side: Side, left: number, x: number): { x: number; z: number } {
    const speed = Math.hypot(velocity.x, velocity.z);
    const over = speed * pace.seconds * downFor(side);
    const [front, back] = [stepOf(side, "ahead"), stepOf(side, "behind")];
    const on = smooth((speed * size) / 0.7);
    const rests = ahead(mix(stand[side].x, x, on), stand[side].z * (1 - on));
    const reach = left + (speed < 1e-6 ? 0 : Math.min(GOING.reaches, (over * front) / (front - back)) / speed);
    return { x: rests.x + velocity.x * reach, z: rests.z + velocity.z * reach };
  }

  // She goes on by (dx, dz), and a foot is that much further behind her.
  function goesOn(one: Foot, seconds: number, dx: number, dz: number): void {
    one.x -= dx;
    one.z -= dz;
    one.fromX -= dx;
    one.fromZ -= dz;
    const fade = Math.exp(-seconds / FADES);
    one.offHigh *= fade;
    one.offTurn.slerp(inverse.identity(), 1 - fade);
  }

  function step(seconds: number, dx: number, dz: number, facing: number): void {
    const quick = 1 - Math.exp(-seconds / 0.05);
    velocity.x += (dx / seconds - velocity.x) * quick;
    velocity.z += (dz / seconds - velocity.z) * quick;
    const speed = Math.hypot(velocity.x, velocity.z);
    if (speed < STILL / 4) velocity.x = velocity.z = 0;
    const off = wrapped(facing - heading);
    const stopped = Math.hypot(dx, dz) < STILL * seconds;
    if (asked !== undefined && skipping === undefined) takeUp(asked);
    if (!stepping && (speed > STILL || Math.abs(off) > TURNS_FROM) && !fresh) setOff();
    fresh = false;
    going = Math.min(1, Math.max(0, going + ((stepping ? 1 : -1) * seconds) / GOING.eases));
    // Her feet keep hold of where they are a while longer than she goes.
    held = stepping ? 1 : Math.max(0, held - seconds / 0.35);
    skips = Math.min(1, Math.max(0, skips + ((skipping !== undefined ? 1 : -1) * seconds) / GOING.eases));
    if (!stepping) {
      turning = 0;
      return;
    }

    const most = mix(GOING.turns, GOING.turnsGoing, smooth(speed * size));
    turning += (Math.min(most, Math.max(-most, off * 10)) - turning) * quick;
    heading = wrapped(heading + turning * seconds);
    pace = pacing(walk, run, speed, size);
    if (skipping !== undefined) {
      for (const side of SIDES) goesOn(feet[side], seconds, dx, dz);
      skipOn(skipping, seconds);
      if (asked === skipping || !feet.l.down || !feet.r.down) return;
      // She steps out of it.
      skipping = undefined;
      setOff(true);
      for (const side of SIDES) Object.assign(feet[side], planned(side));
      return;
    }
    if (skips > 0) skipped = part(skipped + seconds / walk.seconds);
    much += (pace.run - much) * (1 - Math.exp(-seconds / 0.12));
    // Turning, and putting her feet together as she sets off and stops, she steps briskly.
    const brisk = stopped || (feet.l.down && feet.l.flat) || (feet.r.down && feet.r.flat) ? GOING.quickest : Math.max(pace.quicker, mix(pace.quicker, GOING.quickest, smooth(Math.abs(off) / 0.6)));
    pace = { ...pace, seconds: (pace.seconds * pace.quicker) / brisk };
    cycle = part(cycle + seconds / pace.seconds);

    let placed = true;
    for (const side of SIDES) {
      const one = feet[side];
      goesOn(one, seconds, dx, dz);
      const p = part(cycle - landsAt(side));
      const wraps = p < one.was - 0.5;
      one.was = p;
      const rests = ahead(stand[side].x, stand[side].z);
      const astray = Math.hypot(one.x - rests.x, one.z - rests.z);
      const twist = Math.abs(wrapped(heading - one.way));
      const near = astray < IN_PLACE && twist < 0.25;
      if (!one.down && wraps) {
        keep(one, () => {
          one.down = one.due = true;
          one.flat = false;
        }, () => planned(side));
      } else if (one.down && !one.due && wraps) keep(one, () => (one.due = true), () => planned(side));
      if (one.down) {
        const over = p >= downFor(side);
        const early = Math.hypot(one.x, one.z) > LEFT_BEHIND || twist > TWISTED;
        if ((one.due && over) || (early && p < 0.9)) {
          if (stopped && speed < 0.1 && Math.abs(off) < 0.1 && near) keep(one, () => ((one.due = false), (one.flat = true)), () => planned(side));
          else
            keep(one, () => {
              Object.assign(one, { down: false, lifted: p, fromX: one.x, fromZ: one.z, fromWay: one.way });
            }, () => planned(side));
        }
      }
      if (!one.down) {
        const q = Math.min(1, (p - one.lifted) / (1 - one.lifted));
        const { x, along } = both(side, "swing", q);
        const to = landing(side, (1 - p) * pace.seconds, x);
        // The recording's own swing, but always there as it comes down.
        const share = along + (1 - along) * smooth((q - 0.8) / 0.2);
        [one.x, one.z] = [one.fromX + (to.x - one.fromX) * share, one.fromZ + (to.z - one.fromZ) * share];
        one.way = one.fromWay + wrapped(heading - one.fromWay) * smooth(q);
      }
      Object.assign(one, planned(side));
      placed &&= one.down && near;
    }
    if (speed < STILL && Math.abs(wrapped(facing - heading)) < FACING && placed) stepping = false;
  }

  const at = (bone: string): Vector3 => bones[bone]!.getWorldPosition(new Vector3());
  const parent = new Quaternion();
  const setTurn = (bone: Object3D, turn: Quaternion): void => {
    bone.quaternion.copy(bone.parent!.getWorldQuaternion(parent).invert().multiply(turn));
    bone.updateMatrixWorld(true);
  };
  const turnBy = (bone: Object3D, from: Vector3, to: Vector3): void => setTurn(bone, new Quaternion().setFromUnitVectors(from.normalize(), to.normalize()).multiply(bone.getWorldQuaternion(new Quaternion())));

  return {
    get heading() {
      return heading;
    },
    get going() {
      return smooth(going);
    },
    get run() {
      return much;
    },
    get cycle() {
      return cycle;
    },
    get stepping() {
      return stepping;
    },
    get skips() {
      return skips;
    },
    get skipped() {
      return skipped;
    },
    skip(as) {
      asked = as;
    },
    velocity,
    step,
    turnTo(to) {
      heading = wrapped(to);
    },
    place(holder, aheadX, aheadZ, hop, crouch, backX = 0, backZ = 0) {
      const hold = smooth(held);
      // As recorded standing, which she goes from and comes back to.
      const plan = Object.fromEntries(SIDES.map((side) => {
        const one = feet[side];
        const ball = at(`ball_${side}`);
        const turn = bones[`foot_${side}`]!.getWorldQuaternion(new Quaternion());
        if (!stepping && held === 0) {
          // Standing, her feet are where the recording has them: that is where she sets off from.
          [one.x, one.z, one.way, one.high, one.offHigh] = [ball.x + aheadX, ball.z + aheadZ, heading, ball.y, 0];
          one.turn.setFromAxisAngle(UP, -heading).multiply(turn);
          one.offTurn.identity();
        } else {
          const own = new Quaternion().setFromAxisAngle(UP, one.way).multiply(one.offTurn).multiply(one.turn);
          turn.slerp(own, hold);
          ball.lerp(new Vector3(one.x - aheadX, one.high + one.offHigh, one.z - aheadZ), hold);
        }
        ball.y += hop;
        return [side, { ankle: ball.sub(toe[side].clone().applyQuaternion(turn)), turn }];
      })) as Record<Side, { ankle: Vector3; turn: Quaternion }>;
      if (hold === 0 && hop === 0 && Math.abs(crouch) + Math.abs(backX) + Math.abs(backZ) < 1e-5) return;

      const long = (side: Side): number => bones[`calf_${side}`]!.position.length() + bones[`foot_${side}`]!.position.length();
      // A leg that would not reach the ground goes up on its toes, and then her hips come down for it.
      const lift = hop - crouch;
      let drop = 0;
      for (const side of SIDES) {
        const one = feet[side];
        const hip = at(`thigh_${side}`);
        const { ankle, turn } = plan[side];
        const most = long(side) * 0.997;
        hip.add({ x: backX, y: lift, z: backZ });
        const p = part(cycle - landsAt(side));
        const q = one.down ? 0 : skipping !== undefined ? one.swung : (p - one.lifted) / (1 - one.lifted);
        const axis = new Vector3(1, 0, 0).applyAxisAngle(UP, one.way);
        const ball = ankle.clone().add(toe[side].clone().applyQuaternion(turn));
        const from = ankle.clone().sub(ball);
        const tipped = (by: number): Vector3 => from.clone().applyAxisAngle(axis, by).add(ball);
        if (one.down) {
          let [low, high] = [0, hold > 0 && ankle.distanceTo(hip) > most ? TIPTOES * (1 - skips) : 0];
          for (let k = 0; k < 9; k += 1) {
            const by = (low + high) / 2;
            if (tipped(by).distanceTo(hip) > most) low = by;
            else high = by;
          }
          one.tip = high;
        }
        const tip = one.tip * (1 - smooth(q / 0.5));
        ankle.copy(tipped(tip));
        turn.premultiply(new Quaternion().setFromAxisAngle(axis, tip));
        const flat = Math.min(Math.hypot(ankle.x - hip.x, ankle.z - hip.z), most * 0.9);
        const weighs = one.down ? 1 : Math.max(1 - smooth(q / 0.25), smooth((q - 0.85) / 0.15));
        drop = Math.max(drop, (hip.y - ankle.y - Math.sqrt(most * most - flat * flat)) * weighs * hold);
      }
      holder.position.add({ x: backX, y: lift - drop, z: backZ });
      holder.updateMatrixWorld(true);

      for (const side of SIDES) {
        const [thigh, calf, end] = [bones[`thigh_${side}`]!, bones[`calf_${side}`]!, bones[`foot_${side}`]!];
        const [hip, knee, was] = [at(`thigh_${side}`), at(`calf_${side}`), at(`foot_${side}`)];
        const { ankle, turn } = plan[side];
        const [one, two] = [hip.distanceTo(knee), knee.distanceTo(was)];
        const way = ankle.clone().sub(hip);
        const far = Math.min((one + two) * 0.9995, Math.max(0.05, way.length()));
        way.normalize();
        // Her knee goes the way the recording bends it, and forward when that leg is straight.
        const face = ahead(0, 1);
        const bends = knee.clone().sub(hip).addScaledVector(was.clone().sub(hip).normalize(), -knee.clone().sub(hip).dot(was.clone().sub(hip).normalize()));
        bends.add(new Vector3(face.x, 0, face.z).multiplyScalar(0.03));
        bends.addScaledVector(way, -bends.dot(way)).normalize();
        const along = (one * one - two * two + far * far) / (2 * far);
        const bent = hip.clone().addScaledVector(way, along).addScaledVector(bends, Math.sqrt(Math.max(0, one * one - along * along)));
        turnBy(thigh, knee.sub(hip), bent.clone().sub(hip));
        const shin = at(`foot_${side}`).sub(at(`calf_${side}`));
        turnBy(calf, shin, hip.addScaledVector(way, far).sub(bent));
        setTurn(end, turn);
      }
    },
  };
}
