// What the girl Mick locked does on her feet, left alone: contracts 2.31 to 2.33. That what she is at can be told from her body, and that her dress
// covers her in it, is judged from seen-girl-idles.ts's pictures.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { Quaternion, Vector3 } from "three";

import type { Place, SpiritIdling } from "./forest-spirit.ts";
import { IDLING } from "./girl-idles.ts";
import { buildLockedGirl, type LockedGirl, readGirl } from "./locked-girl.ts";
import { AZIMUTH_DEGREES, towardCamera } from "./meadow-stage.ts";
import type { SpiritIdle } from "./spirit-puppet.ts";

const file = (name: string): ArrayBuffer => new Uint8Array(readFileSync(new URL(`../art/girl/${name}`, import.meta.url))).buffer;
const json = (name: string) => JSON.parse(Buffer.from(file(name)).toString());
const girl = async (): Promise<LockedGirl> => buildLockedGirl({ model: await readGirl(file("girl.vrm")), facts: json("girl.json"), stand: json("movements/stand.json"), walk: json("movements/walk.json"), run: json("movements/run.json"), jump: json("movements/jump.json"), skip: json("movements/skip.json"), happy: json("movements/happy.json") }, 48);
const where = ({ bones }: LockedGirl, bone: string): Vector3 => new Vector3().setFromMatrixPosition(bones[bone]!.matrixWorld);
const body = ({ bones }: LockedGirl): [string, Quaternion][] => Object.entries(bones).filter(([name]) => !/^(hair|skirt)_/.test(name)).map(([name, bone]) => [name, bone.getWorldQuaternion(new Quaternion())]);

const FRAME = 1 / 60;
const round = (AZIMUTH_DEGREES * Math.PI) / 180;
const screenRight = new Vector3(Math.cos(round), 0, -Math.sin(round));
// A place this far to the screen's right of where she stands, in cells, and this much nearer us.
const from = (across: number, nearer: number, high: number): Place => ({ x: 20 + across * Math.cos(round) + nearer * Math.sin(round), y: 20 - across * Math.sin(round) + nearer * Math.cos(round), high });
// Has her idle at this for `lasts` seconds, as hands' idles.ts says it, from second 1 on.
function idles(her: LockedGirl, doing: SpiritIdle, lasts: number, thing: (seconds: number) => Partial<SpiritIdling>, see: (seconds: number) => void = () => {}, till = lasts): number {
  her.place(20, 20, 1, false);
  for (let frame = 1; frame * FRAME <= till; frame += 1) {
    const seconds = frame * FRAME;
    her.place(20, 20, 1 + seconds, false, undefined, undefined, { doing, seconds, left: lasts - seconds, side: 1, held: 0, ...thing(seconds) });
    see(seconds);
  }
  return 1 + till;
}
// How far off a place her hand is, as it is seen: over the screen.
const misses = (her: LockedGirl, { x, y, high }: Place): number => {
  const away = her.hand(new Vector3()).sub(new Vector3(x - 24, high, y - 24));
  return away.addScaledVector(towardCamera(), -away.dot(towardCamera())).length();
};

test("2.31 her hand is on the rabbit beside her, the flower she smells and the water she trails it in, within a tenth of a cell, wherever they are by her", async () => {
  const things: [SpiritIdle, Place][] = [];
  for (const side of [1, -1]) {
    for (const nearer of [-0.35, 0, 0.35]) things.push(["offers", from(0.37 * side, nearer, 0.3)]);
    for (const across of [0.25, 0.6, 0.9]) for (const nearer of [-0.5, 0, 0.5]) things.push(["smells", from(across * side, nearer, 0.46)]);
    for (const across of [0.45, 0.7]) things.push(["trails", from(across * side, 0, -0.1)], ["trails", from(across * side, 0, 0)]);
  }
  for (const [doing, at] of things) {
    const her = await girl();
    const side = (at.x - 20) * Math.cos(round) - (at.y - 20) * Math.sin(round) < 0 ? -1 : 1;
    let [worst, sum, many] = [0, 0, 0];
    idles(her, doing, 6, () => ({ side, at }), (seconds) => {
      if (seconds < 2.6) return;
      const miss = misses(her, at);
      const head = her.hair(new Vector3()).sub(new Vector3().setFromMatrixPosition(her.figure.matrix)).dot(screenRight);
      assert.ok(Math.abs(head) < 0.87, `all of her is in her picture: her hair is ${head.toFixed(2)} cells to the side`);
      [worst, sum, many] = [Math.max(worst, miss), sum + miss, many + 1];
    }, 4.8);
    assert.ok(worst < 0.1, `${doing} at ${JSON.stringify(at)}: ${worst.toFixed(3)} cells off, ${(sum / many).toFixed(3)} on the whole`);
    assert.ok(where(her, "pelvis").y > 0.16, "never sunk in the ground");
  }
});

test("2.31 to a rabbit too far off to touch she holds her hand out its way, and for a butterfly out before her, where hand() says", async () => {
  for (const side of [1, -1] as const) {
    const her = await girl();
    idles(her, "offers", 6, () => ({ side, at: from(1.8 * side, 0, 0.3) }), () => {}, 3);
    const out = her.hand(new Vector3()).sub(new Vector3().setFromMatrixPosition(her.figure.matrix)).dot(screenRight) * side;
    assert.ok(out > 0.4, `${out.toFixed(2)} cells out`);
    const sits = await girl();
    idles(sits, "sits", 24, (seconds) => ({ side, held: Math.min(1, seconds / 2) }), () => {}, 4);
    const hand = sits.hand(new Vector3()).sub(new Vector3().setFromMatrixPosition(sits.figure.matrix));
    assert.ok(hand.dot(screenRight) * side > 0.2, "out to its side");
    const still = sits.hand(new Vector3());
    for (let frame = 1; frame <= 60; frame += 1) {
      sits.place(20, 20, 5 + frame * FRAME, false, undefined, undefined, { doing: "sits", seconds: 4 + frame * FRAME, left: 10, side, held: 1 });
      assert.ok(sits.hand(new Vector3()).distanceTo(still) < 0.06, "and still, for it to sit on");
    }
  }
});

// Which way her head faces, and her chest: found from how they are as she stands, facing us.
function faces(her: LockedGirl): { head: () => Vector3; chest: () => Vector3 } {
  const way = (bone: string): (() => Vector3) => {
    const own = new Vector3(0, 0, 1).applyAxisAngle(new Vector3(0, 1, 0), her.heading).applyQuaternion(her.bones[bone]!.getWorldQuaternion(new Quaternion()).invert());
    return () => own.clone().applyQuaternion(her.bones[bone]!.getWorldQuaternion(new Quaternion()));
  };
  return { head: way("head"), chest: way("spine_03") };
}
const headingOf = ({ x, z }: Vector3): number => Math.atan2(x, z);
const apart = (a: number, b: number): number => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

test("2.32 she turns her head and body to the animal she watches, and after it as it passes, down to one on the ground and up to one in the air, no further than a neck turns", async () => {
  for (const [high, up] of [[-0.6, 0.3], [0.5, 1.9]] as const) {
    const her = await girl();
    const { head, chest } = faces(her);
    const across = (seconds: number): number => -2.5 + 0.7 * seconds;
    let widest = 0;
    idles(her, "watches", 8, (seconds) => ({ at: from(across(seconds), 0.9, up), side: across(seconds) < 0 ? -1 : 1, high }), (seconds) => {
      widest = Math.max(widest, apart(headingOf(head()), her.heading));
      const neck = head().angleTo(chest());
      assert.ok(neck < 1.75, `her neck turns ${neck.toFixed(2)}, ${seconds.toFixed(2)} s in`);
      if (seconds < 1.3 || seconds > 7.2) return;
      const to = from(across(seconds), 0.9, up);
      const [away, at] = [headingOf(head()), Math.atan2(to.x - 20 - where(her, "head").x * her.size, to.y - 20 - where(her, "head").z * her.size)];
      // (Not quite: she faces it as it is seen, from her lower picture.)
      assert.ok(apart(away, at) < 0.6, `her head is ${apart(away, at).toFixed(2)} off it, ${seconds.toFixed(2)} s in`);
      assert.ok(high < 0 ? head().y < -0.12 : head().y > 0.12, `${high < 0 ? "down" : "up"} to it: ${head().y.toFixed(2)}, ${seconds.toFixed(2)} s in`);
      if (Math.abs(across(seconds)) > 1.3) assert.ok(Math.sign(Math.sin(her.heading - round)) === Math.sign(across(seconds)), "her body too");
    });
    assert.ok(widest < IDLING.neck + 0.2, `${widest.toFixed(2)}`);
  }
});

const IDLED: [SpiritIdle, number, Partial<SpiritIdling>][] = [
  ["about", 6, {}],
  ["offers", 6, { at: from(0.37, 0.1, 0.3) }],
  ["smells", 6, { at: from(-0.8, 0.3, 0.46), side: -1 }],
  ["trails", 6, { at: from(0.7, 0, -0.05) }],
  ["plays", 6, {}],
  ["watches", 8, { at: from(-2, 0.5, 0.3), side: -1, high: -0.5 }],
  ["watches", 8, { at: from(2, -1, 2.5), high: 0.9 }],
  ["sits", 24, { held: 1 }],
];

test("2.33 a tap ends whatever she is at, and she passes into noticing it, and off to it, with no jump in her pose", async () => {
  for (const [doing, lasts, thing] of IDLED)
    for (let till = 0.4; till < Math.min(lasts, 8); till += 1.9) {
      const her = await girl();
      let before: [string, Quaternion][] | undefined;
      let hips: Vector3 | undefined;
      const see = (seconds: number): void => {
        const now = body(her);
        const pelvis = where(her, "pelvis");
        if (before !== undefined) for (const [k, [name, turn]] of now.entries()) {
          const turned = turn.angleTo(before[k]![1]) * 60;
          assert.ok(turned < 45, `${name} turns at ${turned.toFixed(0)} radians a second, ${seconds.toFixed(2)} s in; ${doing}, tapped at ${till.toFixed(1)}`);
        }
        if (hips !== undefined) assert.ok(pelvis.distanceTo(hips) * 60 < 3.5, `her hips go at ${(pelvis.distanceTo(hips) * 60).toFixed(1)} m a second, ${seconds.toFixed(2)} s in; ${doing}, tapped at ${till.toFixed(1)}`);
        [before, hips] = [now, pelvis];
      };
      const at = idles(her, doing, lasts, () => thing, see, till);
      let rose = -Infinity;
      for (let frame = 1; frame <= 36; frame += 1) {
        her.place(20, 20, at + frame * FRAME, false, undefined, undefined, undefined, { noticed: { through: frame / 36, side: 1 } });
        see(till + frame * FRAME);
        rose = Math.max(rose, where(her, "hand_l").y, where(her, "hand_r").y);
      }
      assert.ok(rose > 0.6, `her hands come up as she hops: ${rose.toFixed(2)}, ${doing}`);
      for (let frame = 1; frame <= 60; frame += 1) {
        const gone = 1.5 * (frame * FRAME) ** 2;
        her.place(20 + gone * Math.cos(round), 20 - gone * Math.sin(round), at + 0.6 + frame * FRAME, true);
        see(till + 0.6 + frame * FRAME);
      }
    }
});

test("2.33 going from one idle to the next she never jumps either, and plays on her feet: round once, and off the ground", async () => {
  const her = await girl();
  let before: [string, Quaternion][] | undefined;
  let clock = 1;
  let high = 0;
  let round = 0;
  let faced = her.heading;
  her.place(20, 20, clock, false);
  for (const [doing, lasts, thing] of IDLED)
    for (let frame = 1; frame * FRAME <= Math.min(8, lasts); frame += 1) {
      her.place(20, 20, (clock += FRAME), false, undefined, undefined, { doing, seconds: frame * FRAME, left: Math.min(8, lasts) - frame * FRAME, side: 1, held: 0, ...thing });
      const now = body(her);
      if (before !== undefined) for (const [k, [name, turn]] of now.entries()) assert.ok(turn.angleTo(before[k]![1]) * 60 < 45, `${name}, ${doing}, ${(frame * FRAME).toFixed(2)} s in: ${(turn.angleTo(before[k]![1]) * 60).toFixed(0)}`);
      before = now;
      if (doing === "plays") {
        high = Math.max(high, Math.min(where(her, "ball_l").y, where(her, "ball_r").y));
        round += Math.atan2(Math.sin(her.heading - faced), Math.cos(her.heading - faced));
      }
      faced = her.heading;
    }
  assert.ok(high > 0.08, `both feet ${high.toFixed(3)} m up`);
  assert.ok(Math.abs(round) > 4.5, `${round.toFixed(1)} radians round`);
});
