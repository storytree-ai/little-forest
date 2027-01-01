// What the girl Mick locked does on her feet, left alone (hands' idles.ts says which and when; contracts 2.31 to 2.33): laid over her
// recorded standing, and, as she plays, her recorded jump. She turns, and steps if she must, toward the thing, bends her back and her
// knees till her hand is on it, and turns her head after an animal. Everything she is asked for here is come to on a spring and left on
// one, so a tap ends it at once and nothing of her jumps.
//
// Lengths are in metres at her own size, from where she stands, and turns in radians about the upright, 0 facing along z.
import { type Object3D, Quaternion, Vector3 } from "three";

import type { SpiritIdling } from "./forest-spirit.ts";
import { wrapped } from "./girl-legs.ts";

type Side = "l" | "r";
const SIDES = ["l", "r"] as const;
const UP = new Vector3(0, 1, 0);

/** How she does them: all numbers to tune by watching. */
export const IDLING = {
  // The furthest she turns from us, so that what she does is seen from the side and never from behind.
  turns: 1.45,
  // How far her head turns from her chest, and nods down and up: a neck's reach.
  neck: 1.15,
  down: 0.95,
  up: 0.8,
  // How far she steps to a thing, how fast, and how gently she sets off, in metres and seconds.
  steps: 0.5,
  stepsAt: 0.45,
  setsOff: 1,
  // How long before its end she leaves off each, in seconds.
  leavesOff: 0.6,
} as const;
// To each thing she reaches for: how near it she would stand, how far she bends her back and her knees at the least, and the more of both it may take.
const REACHES = {
  offers: { near: 0.25, bends: 0.15, crouches: 0.17, more: { bends: 0.8, crouches: 0.08 } },
  smells: { near: 0.3, bends: 0.55, crouches: 0.12, more: { bends: 0.7, crouches: 0.1 } },
  trails: { near: 0.29, bends: 0.3, crouches: 0.2, more: { bends: 0.7, crouches: 0.05 } },
} as const;
// She bends her knees this far while her feet still step.
const EASILY = 0.12;
// Playing by herself: round once with her arms out, a jump as recorded, and her arms flung up; each from when and for how long, in seconds.
const TWIRLS = { from: 0.15, lasts: 1.85 } as const;
const JUMPS = { from: 2.25, lasts: 2.03 } as const;
const CHEERS = { from: 4.3, till: 5.5 } as const;

const smooth = (t: number): number => {
  const s = Math.min(1, Math.max(0, t));
  return s * s * (3 - 2 * s);
};
const clamp = (value: number, most: number, least = -most): number => Math.min(most, Math.max(least, value));
const during = (seconds: number, from: number, to: number, over = 0.3): number => smooth((seconds - from) / over) * smooth((to - seconds) / over);

// A number that goes to where it is sent as a spring does that never overshoots, `quick` of its own times a second.
interface Spring {
  now: number;
  speed: number;
}
const spring = (): Spring => ({ now: 0, speed: 0 });
function springs(one: Spring, to: number, seconds: number, quick: number): void {
  const fade = Math.exp(-quick * seconds);
  const away = one.now - to;
  const carried = (one.speed + quick * away) * seconds;
  one.now = to + (away + carried) * fade;
  one.speed = (one.speed - quick * carried) * fade;
}

interface Arm {
  readonly share: Spring;
  readonly goal: readonly [Spring, Spring, Spring];
  // What it is for, for it is let go before it goes to another.
  what: string;
  // Her fingers point down, 1, or along her arm, 0.
  readonly dips: Spring;
}
interface ArmWanted {
  readonly what: string;
  // Where her knuckles go, as seen with her as she now is.
  readonly to: () => Vector3;
  readonly dips?: number;
}

export interface GirlIdles {
  /** Which way she is to face, if it matters to what she does. */
  readonly facing: number | undefined;
  /** How far she has stepped to the thing. */
  readonly aside: { readonly x: number; readonly z: number };
  /** How far her knees bend, and how far back her hips go with it. */
  readonly crouch: number;
  readonly back: number;
  /** How much of her is in her recorded jump, and how far through it she is, in seconds. */
  readonly jump: { readonly share: number; readonly seconds: number };
  /** The hand she holds out, or last did. */
  readonly hand: Side;
  /** Moves her on, she at this, facing `heading`: `thing` is where what she does it to is. */
  step(seconds: number, idling: SpiritIdling | undefined, thing: Vector3 | undefined, heading: number, rests: number): void;
  /** Bends her back and turns her head; before her legs are placed. */
  bend(heading: number): void;
  /** Holds her arms out; after. */
  reach(heading: number): void;
}

export function createGirlIdles(bones: Readonly<Record<string, Object3D>>): GirlIdles {
  const at = (bone: string): Vector3 => bones[bone]!.getWorldPosition(new Vector3());
  const arm = (): Arm => ({ share: spring(), goal: [spring(), spring(), spring()], what: "", dips: spring() });
  const arms = { l: arm(), r: arm() };
  // Her back, forward; her chest, round; how much her head is turned, and where to, from her chest and from level; her knees; and her jump.
  const [bends, twists, looks, looksRound, looksUp, crouches, jumps] = [spring(), spring(), spring(), spring(), spring(), spring(), spring()];
  const aside = { x: 0, z: 0 };
  let hand: Side = "l";
  let facing: number | undefined;
  let jumped = 0;
  let pace = 0;
  let settled = 0;
  let strained = 0;
  let missed = 0;
  let doing: string | undefined;
  let before = 0;

  const ahead = (heading: number, left: number, up: number, on: number): Vector3 => new Vector3(left, up, on).applyAxisAngle(UP, heading);
  const headingTo = (to: Vector3, from: { x: number; z: number }): number => Math.atan2(to.x - from.x, to.z - from.z);

  function step(seconds: number, idling: SpiritIdling | undefined, thing: Vector3 | undefined, heading: number, rests: number): void {
    const now = idling?.seconds ?? 0;
    // Each begins afresh.
    if (idling?.doing !== doing || now < before) strained = missed = 0;
    doing = idling?.doing;
    before = now;
    const on = idling !== undefined && idling.left > IDLING.leavesOff ? idling : undefined;
    const side = idling?.side ?? 1;
    const near: Side = side > 0 ? "l" : "r";
    let [bend, twist, crouch, jump] = [0, 0, 0, 0];
    let look = undefined as { round: number; up: number } | undefined;
    let stepTo = { x: 0, z: 0 };
    const wanted: Partial<Record<Side, ArmWanted>> = {};
    const turnsTo = (round: number): number => rests + clamp(wrapped(round - rests), IDLING.turns);
    const lookAt = (to: Vector3): void => {
      const head = at("head");
      const away = to.clone().sub(head);
      look = { round: wrapped(Math.atan2(away.x, away.z) - heading), up: Math.atan2(away.y, Math.hypot(away.x, away.z)) };
    };
    if (idling === undefined) facing = undefined;

    const what = idling?.doing;
    if ((what === "offers" || what === "smells" || what === "trails") && idling !== undefined) {
      const how = REACHES[what];
      const to = thing ?? ahead(rests + 1.2 * side, 0, 0.2, 0.45);
      // She stands to the side of it as we see it, so that what she does is seen from the side and the thing is not behind her. One too far
      // off to touch, a rabbit that has yet to come, she only leans out to.
      const by = ahead(rests, side, 0, 0);
      const beyond = ahead(-rests, to.x, 0, to.z);
      by.copy(ahead(rests, side * Math.max(0.12, Math.abs(beyond.x)), 0, 0.35 * beyond.z)).normalize();
      const [goX, goZ] = [to.x - by.x * how.near, to.z - by.z * how.near];
      const far = Math.hypot(goX, goZ);
      const touches = what !== "offers" || far < IDLING.steps + 0.06;
      const goes = Math.min(touches ? IDLING.steps : 0.12, far);
      if (goes > 0.05) stepTo = { x: (goX / far) * goes, z: (goZ / far) * goes };
      const round = turnsTo(headingTo(to, stepTo));
      if (facing === undefined || Math.abs(wrapped(round - facing)) > 0.3) facing = round;
      if (on !== undefined) {
        // There first, and then down.
        const there = 1 - smooth((Math.hypot(stepTo.x - aside.x, stepTo.z - aside.z) - 0.03) / 0.12);
        if (touches) strained = clamp(strained + clamp(missed - 0.015, 0.1, 0) * 12 * seconds * there, 1);
        bend = (how.bends + how.more.bends * strained) * (0.3 + 0.7 * there);
        // Right down only once both her feet are.
        settled = there > 0.99 ? settled + seconds : 0;
        const deep = how.crouches + how.more.crouches * strained;
        crouch = (Math.min(deep, EASILY) + Math.max(0, deep - EASILY) * smooth((settled - 0.3) / 0.5)) * there;
        // Over the flower she goes down to it and breathes it in, and comes up again, and again. She strokes the rabbit, and sweeps the water.
        const breathes = smooth(0.5 - 1.1 * Math.cos(now * 2.9));
        if (what === "smells") bend += (0.34 * breathes - 0.14) * there;
        const sways = Math.sin(now * (what === "trails" ? 2.6 : 3.4));
        const sweeps = what === "trails" ? 0.06 * sways : what === "offers" && touches ? 0.035 * sways : 0;
        const beckons = what === "offers" ? 0.25 + 0.25 * Math.sin(now * 5) * smooth((Math.sin(now * 1.3) + 0.2) * 2) : what === "trails" ? 0.9 : 0.1;
        const spot = to.clone().add(ahead(facing, sweeps, 0, 0));
        if (now > 0.35) wanted[near] = { what, to: () => spot, dips: beckons };
        // Her other hand is round the flower too; or on her knee.
        const other: Side = near === "l" ? "r" : "l";
        const over = ahead(facing, near === "l" ? -0.045 : 0.045, -0.02, -0.01).add(to);
        if (there > 0.5) wanted[other] = what === "smells" ? { what: "cups", to: () => over, dips: beckons } : { what: "knees", to: () => knee(other, heading), dips: 0.6 };
        lookAt(to);
        // Her head is up, and tips as she does it: hung down it would look sad, and her hair would hide her.
        look!.up = what === "smells" ? -0.15 - 0.4 * breathes : Math.max(look!.up, what === "offers" ? -0.3 : -0.4) + 0.08 * sways;
        look!.round += what === "trails" ? 0.14 * sways : 0;
      } else stepTo = aside;
    } else if (what === "watches" && idling !== undefined) {
      const high = idling.high ?? 0;
      const to = thing ?? ahead(rests + 1.3 * side, 0, 0.75 + 0.9 * high, 1.5);
      const round = turnsTo(headingTo(to, aside));
      if (facing === undefined || Math.abs(wrapped(round - facing)) > 0.35) facing = round;
      if (on !== undefined) {
        lookAt(to);
        if (high < 0) look!.up = Math.max(look!.up, -0.35);
        // One in the air is over her, though it is no higher than her head.
        if (high > 0) look!.up = Math.max(look!.up, 0.25);
        // She points it out; then gets down lower to see one on the ground, her hand still out to it, or waves to one in the air; and points again.
        const low = high < 0;
        const closer = now >= 2.4 && now <= 4.9;
        bend = low ? (closer ? 0.22 : 0.14) : -0.1;
        crouch = low && closer ? 0.12 : 0;
        const shoulder = `upperarm_${near}`;
        const waves = closer ? (low ? 0.03 : 0.11) * Math.sin(now * (low ? 4 : 7)) : 0;
        if (now > 0.35) wanted[near] = { what: "points", to: () => at(shoulder).add(to.clone().sub(at(shoulder)).setLength(0.32).add(ahead(heading, low ? 0 : waves, low ? waves : closer ? 0.06 : 0, 0)).setLength(0.32)) };
      }
    } else if (what === "about" && idling !== undefined) {
      // Far to one side and then the other, a hand up to her brow, and last up into the air.
      const way = now < 2.5 ? -1 : now < 4.6 ? 1 : 0;
      facing = rests + 0.55 * way;
      if (on !== undefined) {
        look = { round: 0.75 * way + 0.12 * Math.sin(now * 1.7), up: way === 0 ? 0.45 : 0.06 };
        twist = 0.3 * way;
        bend = way === 0 ? -0.1 : 0.08;
        const one: Side = way < 0 ? "r" : "l";
        if (way !== 0 && now > 0.4 && (now < 2.1 || now > 2.8)) wanted[one] = { what: "brow", to: () => brow(one) };
      }
    } else if (what === "plays" && idling !== undefined) {
      const round = clamp((now - TWIRLS.from) / TWIRLS.lasts, 1, 0);
      facing = rests + side * Math.PI * 2 * round;
      if (on !== undefined) {
        jump = now > JUMPS.from && now < JUMPS.from + JUMPS.lasts ? 1 : 0;
        if (jump === 1 && jumps.now < 0.05) jumped = 0;
        const out = now > TWIRLS.from && round < 1;
        const up = now > CHEERS.from && now < CHEERS.till;
        for (const [one, left] of [["l", 1], ["r", -1]] as const) {
          if (out) wanted[one] = { what: "out", to: () => at(`upperarm_${one}`).add(ahead(heading, left * 0.3, 0.06, 0.05)) };
          if (up) wanted[one] = { what: "up", to: () => at(`upperarm_${one}`).add(ahead(heading, left * 0.2 + 0.05 * Math.sin((now - CHEERS.from) * 7), 0.25, 0.05)) };
        }
        if (up) look = { round: 0, up: 0.4 };
        if (up) bend = -0.08;
      }
    } else if (what === "sits" && idling !== undefined) {
      // A butterfly is coming to her hand, or on it: it is held out before her, up where she can see it, and she keeps quite still. (Sitting itself is not yet made.)
      if (idling.held > 0) {
        facing = rests + 0.6 * side;
        const spot = (): Vector3 => at(`upperarm_${near}`).add(ahead(heading, near === "l" ? 0.05 : -0.05, -0.02, 0.27));
        if (idling.held > 0.1 && on !== undefined) {
          wanted[near] = { what: "holds", to: spot };
          lookAt(at(`hand_${near}`));
        }
      } else facing = undefined;
    }

    const ends = idling === undefined;
    const quick = ends ? 13 : 7;
    springs(bends, bend, seconds, quick);
    springs(twists, twist, seconds, quick);
    springs(crouches, crouch, seconds, quick);
    springs(jumps, jump, seconds, ends ? 14 : 18);
    jumped = Math.min(JUMPS.lasts - 0.04, jumped + seconds);
    if (look !== undefined) {
      // Starting to look, her head goes from where it is.
      springs(looksRound, clamp(look.round, IDLING.neck), seconds, 13);
      springs(looksUp, clamp(look.up, IDLING.up, -IDLING.down), seconds, 9);
    }
    springs(looks, look === undefined ? 0 : 1, seconds, quick);
    for (const one of SIDES) {
      const mine = arms[one];
      const want = wanted[one];
      const lets = want === undefined || (mine.what !== want.what && mine.share.now > 0.04);
      springs(mine.share, lets ? 0 : 1, seconds, ends ? 13 : lets ? 10 : 6.5);
      if (lets) continue;
      const to = want.to().toArray();
      const begins = mine.what !== want.what;
      mine.what = want.what;
      mine.goal.forEach((each, k) => {
        if (begins) [each.now, each.speed] = [to[k]!, 0];
        else springs(each, to[k]!, seconds, 16);
      });
      springs(mine.dips, want.dips ?? 0.1, seconds, 9);
      if (want.what !== "knees" && want.what !== "cups") hand = one;
    }

    const [x, z] = [stepTo.x - aside.x, stepTo.z - aside.z];
    const left = Math.hypot(x, z);
    pace = left > 1e-4 ? Math.min(pace + IDLING.setsOff * seconds, IDLING.stepsAt, left * 9 + 0.02) : 0;
    if (left > 1e-4) {
      const goes = Math.min(left, pace * seconds);
      aside.x += (x / left) * goes;
      aside.z += (z / left) * goes;
    }
  }

  const knee = (side: Side, heading: number): Vector3 => at(`calf_${side}`).lerp(at(`thigh_${side}`), 0.2).add(ahead(heading, side === "l" ? 0.015 : -0.015, 0.065, 0.045));

  // Which way her head faces, in its own turn, and where her brow is from it, found once as she stands at rest.
  const headFaces = new Vector3(0, 0, 1).applyQuaternion(bones.head!.getWorldQuaternion(new Quaternion()).invert());
  const headUp = UP.clone().applyQuaternion(bones.head!.getWorldQuaternion(new Quaternion()).invert());
  function brow(side: Side): Vector3 {
    const own = bones.head!.getWorldQuaternion(new Quaternion());
    const [faces, up] = [headFaces.clone().applyQuaternion(own), headUp.clone().applyQuaternion(own)];
    const left = up.clone().cross(faces).multiplyScalar(side === "l" ? 1 : -1);
    return at("head").addScaledVector(faces, 0.105).addScaledVector(up, 0.085).addScaledVector(left, 0.025);
  }

  const parent = new Quaternion();
  const turned = new Quaternion();
  // Turns a bone, and all that hangs from it, by a turn of the world's.
  function turnBy(bone: Object3D, turn: Quaternion): void {
    bone.parent!.getWorldQuaternion(parent);
    bone.quaternion.premultiply(parent.clone().invert().multiply(turn).multiply(parent));
    bone.updateMatrixWorld(true);
  }
  const aim = (bone: Object3D, from: Vector3, to: Vector3): void => turnBy(bone, new Quaternion().setFromUnitVectors(from.normalize(), to.normalize()));

  function bend(heading: number): void {
    const across = ahead(heading, 1, 0, 0);
    if (Math.abs(bends.now) + Math.abs(twists.now) > 1e-4)
      for (const [name, share] of [["spine_01", 0.35], ["spine_02", 0.35], ["spine_03", 0.3]] as const)
        turnBy(bones[name]!, turned.setFromAxisAngle(UP, twists.now * share).multiply(new Quaternion().setFromAxisAngle(across, bends.now * share)).clone());
    const share = smooth(looks.now);
    if (share < 1e-4) return;
    // Her neck turns some of the way and her head the rest, and neither leans to a side.
    const wants = { round: heading + looksRound.now, up: looksUp.now };
    for (const [name, part] of [["neck_01", 0.4], ["head", 1]] as const) {
      const own = headFaces.clone().applyQuaternion(bones.head!.getWorldQuaternion(new Quaternion()));
      const [round, up] = [Math.atan2(own.x, own.z), Math.asin(clamp(own.y, 1))];
      turnBy(bones[name]!, new Quaternion().setFromAxisAngle(UP, wrapped(wants.round - round) * part * share));
      const axis = ahead(wants.round * part * share + round * (1 - part * share), 1, 0, 0);
      turnBy(bones[name]!, new Quaternion().setFromAxisAngle(axis, -(wants.up - up) * part * share));
    }
  }

  function reach(heading: number): void {
    for (const side of SIDES) {
      const { share, goal, dips, what } = arms[side];
      const much = smooth(share.now);
      if (much < 1e-4) continue;
      const [upper, lower, palm] = [bones[`upperarm_${side}`]!, bones[`lowerarm_${side}`]!, bones[`hand_${side}`]!];
      const kept = [upper, lower, palm].map((bone) => bone.quaternion.clone());
      const to = new Vector3(goal[0].now, goal[1].now, goal[2].now);
      const shoulder = at(`upperarm_${side}`);
      const [one, two, three] = [lower.position.length(), palm.position.length(), bones[`middle_01_${side}`]!.position.length()];
      const fingers = to.clone().sub(shoulder).normalize().multiplyScalar(1 - 0.7 * dips.now).add(new Vector3(0, 0.12 - dips.now, 0));
      if (what === "brow") fingers.copy(ahead(heading + looksRound.now, side === "l" ? -1 : 1, 0.15, 0.25));
      fingers.normalize();
      const wrist = to.clone().addScaledVector(fingers, -three).sub(shoulder);
      const far = clamp(wrist.length(), (one + two) * 0.99, 0.06);
      wrist.normalize();
      // Her elbow hangs, a little out from her side.
      const pole = ahead(heading, (side === "l" ? 1 : -1) * (what === "brow" ? 1.2 : 0.35), -1, 0);
      pole.addScaledVector(wrist, -pole.dot(wrist)).normalize();
      const along = (one * one - two * two + far * far) / (2 * far);
      const elbow = wrist.clone().multiplyScalar(along).addScaledVector(pole, Math.sqrt(Math.max(0, one * one - along * along)));
      aim(upper, at(`lowerarm_${side}`).sub(shoulder), elbow.clone());
      aim(lower, at(`hand_${side}`).sub(at(`lowerarm_${side}`)), wrist.clone().multiplyScalar(far).sub(elbow));
      aim(palm, at(`middle_01_${side}`).sub(at(`hand_${side}`)), fingers.clone());
      if (what === "offers" || what === "smells" || what === "trails") if (doing === what && share.now > 0.8) missed = at(`middle_01_${side}`).distanceTo(to);
      [upper, lower, palm].forEach((bone, k) => bone.quaternion.copy(kept[k]!.slerp(bone.quaternion, much)));
      upper.updateMatrixWorld(true);
    }
  }

  return {
    get facing() {
      return facing;
    },
    aside,
    get crouch() {
      return crouches.now;
    },
    get back() {
      return 0.07 * Math.max(0, bends.now) + 0.12 * crouches.now;
    },
    get jump() {
      return { share: smooth(jumps.now), seconds: jumped };
    },
    get hand() {
      return hand;
    },
    step,
    bend,
    reach,
  };
}
