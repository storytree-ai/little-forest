// The girl Mick locked, as the game draws her (ADR-0061): contracts 2.24 to 2.30 (her idles are in girl-idles.test.ts). That she is the same girl to look at is
// judged by eye, from seen-locked-girl.ts's pictures.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { type Mesh, Quaternion, ShaderMaterial, Vector3 } from "three";

import { SPIRIT_COLOURS, SPIRIT_SCALE } from "./forest-spirit.ts";
import { buildLockedGirl, CALM, GIRL_PLAYS, type GirlFiles, type LockedGirl, readGirl } from "./locked-girl.ts";
import { AZIMUTH_DEGREES, towardCamera } from "./meadow-stage.ts";
import { DANCES, IDLES, MOMENTS, WAKES_BY, WAKES_FROM, wakesAlong } from "./spirit-puppet.ts";

const file = (name: string): ArrayBuffer => new Uint8Array(readFileSync(new URL(`../art/girl/${name}`, import.meta.url))).buffer;
const json = (name: string) => JSON.parse(Buffer.from(file(name)).toString());
const files = async (): Promise<GirlFiles> => ({ model: await readGirl(file("girl.vrm")), facts: json("girl.json"), stand: json("movements/stand.json"), walk: json("movements/walk.json"), run: json("movements/run.json"), jump: json("movements/jump.json"), skip: json("movements/skip.json"), happy: json("movements/happy.json") });
const girl = async (ground?: (x: number, y: number) => number): Promise<LockedGirl> => buildLockedGirl(await files(), 48, ground);

// How every bone of hers is turned and where it is, in numbers; or only those so named.
const held = ({ bones }: LockedGirl, named = /./): number[] => Object.entries(bones).filter(([name]) => named.test(name)).flatMap(([, bone]) => bone.matrixWorld.toArray());
const furthest = (a: number[], b: number[]): number => a.reduce((most, value, k) => Math.max(most, Math.abs(value - b[k]!)), 0);
const where = ({ bones }: LockedGirl, bone: string): Vector3 => new Vector3().setFromMatrixPosition(bones[bone]!.matrixWorld);

// Stands her there from second 1 on, for so long, at so many frames a second.
function stands(her: LockedGirl, seconds: number, fps: number, see: () => void = () => {}): void {
  for (let frame = 0; frame <= seconds * fps; frame += 1) {
    her.place(20, 20, 1 + frame / fps, false);
    see();
  }
}

test("2.24 she stands where the hands put her, over her soft spot, square to the camera and at the depth of her feet", async () => {
  const her = await girl(() => 0.4);
  her.place(30.5, 20.25, 0.5, false);
  const at = new Vector3().setFromMatrixPosition(her.figure.matrix);
  assert.ok(at.distanceTo(new Vector3(30.5 - 24, 0.4, 20.25 - 24)) < 1e-6, "her soles on the land at her place");
  assert.ok(Math.hypot(her.shadow.position.x - at.x, her.shadow.position.z - at.z) < 1e-6 && her.shadow.position.y > 0.4 && her.shadow.position.y < 0.6, "her soft spot under her, just over the ground");
  const [x, y, z] = [new Vector3(), new Vector3(), new Vector3()];
  her.figure.matrix.extractBasis(x, y, z);
  assert.ok(z.dot(towardCamera()) > 0.999 && y.y > 0.5, "a picture facing the camera, head up");
  const { material } = her.figure;
  assert.match(material.vertexShader, /gl_Position\.z = feet\.z/);
  her.before(2);
  assert.equal(material.uniforms.nearer!.value, 2, "and nearer, before her home");
});

test("2.24 she is unlit, in the steps of her one violet and no other, with the soft shadow Mick chose", async () => {
  const her = await girl();
  const { material } = her.figure;
  assert.ok(!material.lights && !material.depthWrite);
  for (const [uniform, colour] of [["shade", SPIRIT_COLOURS.shadow], ["halo", SPIRIT_COLOURS.halo], ["light", SPIRIT_COLOURS.light]] as const) assert.equal(`#${material.uniforms[uniform]!.value.getHexString()}`, colour);
  assert.equal(material.uniforms.under!.value, 0.75, "her soft shadow, as locked");
  const steps = Object.fromEntries(her.skins.map((skin: Mesh) => [skin.name, (skin.material as ShaderMaterial).uniforms.shade!.value ** 2]));
  for (const skin of her.skins) assert.ok(skin.material instanceof ShaderMaterial && !skin.material.lights && !skin.frustumCulled, skin.name);
  // Her hair, her head, her dress (a top and a skirt), and her limbs. Nothing is drawn on her head: it is one flat step.
  assert.deepEqual(Object.values(steps).map((step) => step.toFixed(2)).sort(), ["0.05", "0.12", "0.12", "0.14", "0.22"]);
});

test("2.24 her picture has depth, and is taken from as high as the page Mick locked her on, not from the game's height", async () => {
  const her = await girl();
  assert.ok(her.picture.depthBuffer, "her soft shadow is made from it");
  const down = her.eye.getWorldDirection(new Vector3());
  assert.ok(Math.abs(Math.asin(-down.y) - (28 * Math.PI) / 180) < 1e-6);
  const azimuth = (AZIMUTH_DEGREES * Math.PI) / 180;
  assert.ok(new Vector3(-down.x, 0, -down.z).normalize().distanceTo(new Vector3(Math.sin(azimuth), 0, Math.cos(azimuth))) < 1e-6, "from where the camera is");
});

test("2.24 she faces us, as tall as the flat girl, with her hand and the top of her hair where they are drawn", async () => {
  const her = await girl();
  stands(her, 1, 60);
  const toes = where(her, "ball_l").add(where(her, "ball_r")).sub(where(her, "foot_l")).sub(where(her, "foot_r")).setY(0).normalize();
  assert.ok(toes.dot(towardCamera().setY(0).normalize()) > 0.8, "her toes toward us");
  const soles = new Vector3().setFromMatrixPosition(her.figure.matrix);
  const up = new Vector3().setFromMatrixColumn(her.figure.matrix, 1);
  const high = (point: Vector3): number => point.clone().sub(soles).dot(up) / SPIRIT_SCALE;
  const [hair, hand] = [her.hair(new Vector3()), her.hand(new Vector3())];
  assert.ok(high(hair) > 0.6 && high(hair) < 0.76, `her hair is ${high(hair)} up, in cells of the flat girl, who is 0.7 tall`);
  assert.ok(high(hand) > 0.2 && high(hand) < 0.45, `her hand is ${high(hand)} up`);
  for (const point of [hair, hand]) assert.ok(Math.abs(point.clone().sub(soles).dot(towardCamera())) < 1e-6, "on her picture");
});

test("2.25 standing, she breathes and shifts from the recording, her feet on the ground", async () => {
  const her = await girl();
  const [chest, hips, feet]: [number[], Vector3[], number[]] = [[], [], []];
  stands(her, 9, 30, () => {
    chest.push(where(her, "spine_03").y);
    hips.push(where(her, "pelvis"));
    feet.push(Math.min(where(her, "foot_l").y, where(her, "foot_r").y));
  });
  const [l, r] = [where(her, "foot_l"), where(her, "foot_r")];
  assert.ok(Math.hypot(l.x + r.x, l.z + r.z) / 2 < 0.04, "her feet are over the middle of her soft spot, not to one side as the child stood");
  const over = (values: number[]): number => Math.max(...values) - Math.min(...values);
  assert.ok(over(chest) > 0.001 && over(hips.map(({ x }) => x)) + over(hips.map(({ z }) => z)) > 0.005, "she is never a statue");
  assert.ok(over(chest) < 0.1 && over(feet) < 0.04, "and only stands");
});

test("2.25 the same moment looks the same at 30 and at 60 frames a second", async () => {
  const [slow, quick] = [await girl(), await girl()];
  stands(slow, 4, 30);
  stands(quick, 4, 60);
  assert.ok(held(slow).length > 100 * 16);
  assert.deepEqual(held(slow), held(quick));
});

test("2.25 her dress and hair hang settled from the first, and stir as she does", async () => {
  const her = await girl();
  const loose = /^(hair|skirt)_/;
  her.place(20, 20, 1, false);
  const first = held(her, loose);
  let [step, before] = [0, first];
  stands(her, 5, 60, () => {
    const now = held(her, loose);
    step = Math.max(step, furthest(now, before));
    before = now;
  });
  assert.ok(step > 1e-5, "they are not stiff");
  assert.ok(step < 0.03, `nothing falls into place or jumps: ${step} in a frame`);
  // Her dress hangs: every chain of it ends well below where it starts.
  for (let chain = 0; her.bones[`skirt_${chain}_0`] !== undefined; chain += 1) assert.ok(where(her, `skirt_${chain}_0`).y - where(her, `skirt_${chain}_3`).y > 0.08, `skirt ${chain}`);
});

test("2.25 neither a long gap nor being put somewhere else throws her dress and hair about", async () => {
  const her = await girl();
  stands(her, 1, 60);
  const before = held(her);
  her.place(5, 40, 500, false);
  assert.ok(furthest(held(her), before) < 0.1);
  her.place(25, 10, 500, false);
  her.place(25, 10, 500.02, false);
  assert.ok(furthest(held(her), before) < 0.1);
});

test("2.26 a list says what she plays for everything the game can ask of her, and what is not yet made plays as standing", async () => {
  const asked = ["standing", "going", "chasing", "noticing", ...Object.keys(DANCES), ...Object.keys(MOMENTS), ...Object.keys(IDLES)];
  assert.deepEqual(Object.keys(GIRL_PLAYS).sort(), asked.sort(), "a name the game has and the list has not, or the other way about: say what she plays for it, or \"not yet\"");
  assert.deepEqual([GIRL_PLAYS.standing, GIRL_PLAYS.going, GIRL_PLAYS.chasing, GIRL_PLAYS.noticing], ["stand", "goes", "chases", "notices"]);
  assert.match(GIRL_PLAYS.wakes, /skip.*stand-in/, "the opening, till its own dance is made");
  assert.match(GIRL_PLAYS.rain, /skip.*stand-in/, "and the rain");
  const [her, still] = [await girl(), await girl()];
  still.place(20, 20, 1, false);
  still.place(20, 20, 1.05, false);
  her.place(20, 20, 1, false);
  her.place(20, 20, 1.05, false, "green", 0.5);
  assert.deepEqual(held(her), held(still));
});

test("2.30 the wind of her going on her dress is the calmer one Mick chose", () => {
  assert.equal(Number(/CALM = ([\d.]+)/.exec(readFileSync(new URL("../art/girl/look/wind.js", import.meta.url), "utf8"))![1]), CALM);
});

// Every pace the game moves her at, in cells a second: her stroll, the opening, going home, a chase, her quickest trip, and the foxes' scene.
const PACES = [0.6, 1.3, 1.9, 2.2, 2.5, 3.4, 4.6];
const SIDES = ["l", "r"] as const;
interface Seen {
  readonly x: number;
  readonly y: number;
  readonly seconds: number;
  readonly speed: number;
}
// Takes her off from standing facing us, `way` round, up to this pace, and stops her, and then the next way; `see` looks at every frame.
function takes(her: LockedGirl, pace: number, ways: readonly number[], fps: number, see: (now: Seen) => void, also: Parameters<LockedGirl["place"]>[7] = {}): void {
  let [x, y, seconds, speed] = [20, 20, 1, 0];
  her.place(x, y, seconds, false);
  for (const way of ways)
    for (let frame = 0; frame < 5 * fps; frame += 1) {
      const wanted = frame < 0.3 * fps || frame > 3 * fps ? 0 : pace;
      speed = Math.min(speed + 4 / fps, Math.max(speed - 5 / fps, wanted));
      x += (Math.cos(way) * speed) / fps;
      y += (Math.sin(way) * speed) / fps;
      seconds += 1 / fps;
      her.place(x, y, seconds, speed > 0, undefined, undefined, undefined, also);
      see({ x, y, seconds, speed });
    }
}
const body = ({ bones }: LockedGirl): [string, Quaternion][] => Object.entries(bones).filter(([name]) => !/^(hair|skirt)_/.test(name)).map(([name, bone]) => [name, bone.getWorldQuaternion(new Quaternion())]);

// And catching up in the foxes' scene, for a moment, about as fast as the last.
for (const pace of [...PACES, 7])
  test(`2.28 at ${pace} cells a second a foot on the ground stays where it landed, and both feet come forward and land, stride after stride`, async () => {
    for (const fps of pace === 2.5 ? [30, 60, 47] : [30, 60]) {
      const her = await girl();
      const landed: Record<string, { x: number; y: number } | undefined> = {};
      const steps: string[] = [];
      const ahead = { l: 0, r: 0 };
      let furthest = 0;
      takes(her, pace, [0.3, 3.3, 1.9], fps, ({ x, y, speed }) => {
        for (const side of SIDES) {
          const ball = where(her, `ball_${side}`);
          const at = { x: x + ball.x * her.size, y: y + ball.z * her.size };
          if (ball.y > 0.042) landed[side] = undefined;
          else {
            if (landed[side] === undefined && speed === pace) steps.push(side);
            const from = (landed[side] ??= at);
            furthest = Math.max(furthest, Math.hypot(at.x - from.x, at.y - from.y));
          }
          assert.ok(ball.y > 0, "never in the ground");
          if (speed === pace) ahead[side] = Math.max(ahead[side], ball.x * Math.sin(her.heading) + ball.z * Math.cos(her.heading));
        }
      });
      assert.ok(furthest < 0.1, `a foot slid ${furthest.toFixed(3)} cells at ${fps} frames a second`);
      assert.ok(Math.min(ahead.l, ahead.r) > 0.1, `both come well forward: ${ahead.l.toFixed(2)}, ${ahead.r.toFixed(2)} m`);
      assert.ok(steps.filter((side) => side === "l").length >= 4 && steps.filter((side) => side === "r").length >= 4, `and land: ${steps.join("")}`);
    }
  });

test("2.29, 2.30 she passes between standing, walking and running without a jump in her pose, turns to where she is going and back to us, and her dress hangs over her thighs all the while", async () => {
  for (const pace of PACES) {
    const her = await girl();
    let before: [string, Quaternion][] | undefined;
    let [quickest, hips] = [0, 1];
    takes(her, pace, [0.3, 3.3, 5.1], 60, ({ seconds, speed }) => {
      const now = body(her);
      for (const [k, [name, turn]] of now.entries()) if (before !== undefined) {
        const turned = turn.angleTo(before[k]![1]) * 60;
        quickest = Math.max(quickest, turned);
        assert.ok(turned < 45, `${name} turns at ${turned.toFixed(0)} radians a second, ${seconds.toFixed(2)} s in, at ${pace}`);
      }
      before = now;
      hips = Math.min(hips, where(her, "pelvis").y);
      for (let chain = 0; her.bones[`skirt_${chain}_0`] !== undefined; chain += 1) {
        const falls = where(her, `skirt_${chain}_0`).y - where(her, `skirt_${chain}_3`).y;
        assert.ok(falls > 0.04, `skirt ${chain} falls ${falls.toFixed(3)} m, ${seconds.toFixed(2)} s in, at ${pace}`);
      }
      const through = (seconds - 1) % 5;
      const way = [0.3, 3.3, 5.1][Math.min(2, Math.floor((seconds - 1) / 5))]!;
      if (speed === pace && through > 1.9 && through < 2.9) assert.ok(Math.cos(her.heading - (Math.PI / 2 - way)) > 0.99, "she faces where she is going");
      if (through > 4.8) assert.ok(Math.cos(her.heading - (AZIMUTH_DEGREES * Math.PI) / 180) > 0.99, "and then us");
    });
    assert.ok(hips > 0.33, `she never squats: her hips come down to ${hips.toFixed(2)} m, from 0.45, at ${pace}`);
  }
});

test("2.29 sent off again at any moment of drawing up, she goes on without a jump", async () => {
  for (let wait = 0; wait < 80; wait += 8) {
    const her = await girl();
    let [x, speed] = [20, 0];
    let before: [string, Quaternion][] | undefined;
    for (let frame = 0; frame < 200 + wait; frame += 1) {
      speed = Math.min(speed + 4 / 60, Math.max(speed - 5 / 60, frame > 60 && frame < 100 + wait ? 0 : 2.5));
      x += (frame < 100 ? speed : -speed) / 60;
      her.place(x, 20, 1 + frame / 60, speed > 0);
      const now = body(her);
      for (const [k, [name, turn]] of now.entries()) if (before !== undefined) assert.ok(turn.angleTo(before[k]![1]) * 60 < 45, `${name}, ${frame} frames in, sent off after ${wait}`);
      before = now;
    }
  }
});

test("2.29 a tap noticed standing is a small hop toward it, and after a rabbit both hands are out ahead of her", async () => {
  for (const side of [1, -1] as const) {
    const her = await girl();
    stands(her, 0.5, 60);
    const [stood, middle] = [Math.min(where(her, "ball_l").y, where(her, "ball_r").y), where(her, "pelvis")];
    let high = 0;
    for (let frame = 1; frame <= 36; frame += 1) {
      her.place(20, 20, 1.5 + frame / 60, false, undefined, undefined, undefined, { noticed: { through: frame / 36, side } });
      high = Math.max(high, Math.min(where(her, "ball_l").y, where(her, "ball_r").y) - stood);
    }
    assert.ok(high > 0.04 && high < 0.12, `both feet ${high.toFixed(3)} m off the ground`);
    const right = new Vector3().setFromMatrixColumn(her.figure.matrix, 0);
    assert.ok(where(her, "pelvis").sub(middle).dot(right) * side > 0.02, "toward it");
    const turned = (): number => Math.sin(her.heading - (AZIMUTH_DEGREES * Math.PI) / 180) * side;
    assert.ok(turned() > 0.3, "turned to it");
    for (let frame = 1; frame <= 40; frame += 1) {
      const gone = (2 * (frame / 60) ** 2 * side) * Math.SQRT1_2;
      her.place(20 + gone, 20 - gone, 2.1 + frame / 60, true);
      assert.ok(turned() > 0.3, "and sets off that way, without turning back to us first");
    }
  }
  const her = await girl();
  takes(her, 2.5, [0.3], 60, ({ seconds, speed }) => {
    if (speed < 2.5 || seconds < 2.5) return;
    const forward = new Vector3(Math.sin(her.heading), 0, Math.cos(her.heading));
    for (const side of SIDES) {
      const reach = where(her, `hand_${side}`).sub(where(her, `upperarm_${side}`));
      assert.ok(reach.dot(forward) > 0.2, `her ${side} hand is ${reach.dot(forward).toFixed(2)} m ahead of her shoulder`);
    }
  }, { chasing: true });
});

// Her feet through a dance from standing to standing again, at so many frames a second: how far one slides while it is on the ground, in cells,
// how often each comes down, how high both are off it at once, and that nothing of her jumps.
async function dances(dance: "rain" | "wakes", seconds: number, fps: number, see: (her: LockedGirl, through: number) => void = () => {}): Promise<{ slid: number; lands: Record<string, number>; high: number }> {
  const her = await girl();
  const landed: Record<string, { x: number; y: number } | undefined> = {};
  const lands = { l: 0, r: 0 };
  let [slid, high] = [0, 0];
  let before: [string, Quaternion][] | undefined;
  const turn = (AZIMUTH_DEGREES * Math.PI) / 180;
  her.place(20, 20, 1, false);
  for (let frame = 1; frame <= (seconds + 2) * fps; frame += 1) {
    const through = frame / fps / seconds;
    const { over, nearer } = dance === "wakes" ? wakesAlong(through) : { over: 0, nearer: 0 };
    const [x, y] = [20 + over * Math.cos(turn) + nearer * Math.sin(turn), 20 - over * Math.sin(turn) + nearer * Math.cos(turn)];
    her.place(x, y, 1 + frame / fps, false, through < 1 ? dance : undefined, through);
    const up = SIDES.map((side) => {
      const ball = where(her, `ball_${side}`);
      assert.ok(ball.y > 0, "never in the ground");
      const at = { x: x + ball.x * her.size, y: y + ball.z * her.size };
      if (ball.y > 0.038) landed[side] = undefined;
      else {
        if (landed[side] === undefined) lands[side] += 1;
        const from = (landed[side] ??= at);
        slid = Math.max(slid, Math.hypot(at.x - from.x, at.y - from.y));
      }
      return ball.y;
    });
    high = Math.max(high, Math.min(...up));
    const now = body(her);
    for (const [k, [name, turned]] of now.entries()) if (before !== undefined && fps === 60) assert.ok(turned.angleTo(before[k]![1]) * 60 < 45, `${name} turns at ${(turned.angleTo(before[k]![1]) * 60).toFixed(0)} radians a second, ${(through * seconds).toFixed(2)} s in`);
    before = now;
    see(her, through);
  }
  assert.ok(Math.cos(her.heading - turn) > 0.99, "and then she faces us");
  return { slid, lands, high };
}

test("2.26, 2.28 at the opening she skips round where she stopped, facing the way she goes, each foot staying where it lands", async () => {
  for (const fps of [30, 60]) {
    const ways: number[] = [];
    const { slid, lands, high } = await dances("wakes", 8, fps, (her, through) => {
      if (through > WAKES_FROM + 0.1 && through < WAKES_BY - 0.1) ways.push(her.heading);
    });
    assert.ok(slid < 0.1, `a foot slid ${slid.toFixed(3)} cells at ${fps} frames a second`);
    assert.ok(Math.min(lands.l!, lands.r!) >= 8, `a step and a hop on each foot, again and again: ${JSON.stringify(lands)}`);
    assert.ok(high > 0.04, `off the ground: ${high.toFixed(3)} m`);
    assert.ok(Math.max(...ways.map(Math.sin)) > 0.9 && Math.min(...ways.map(Math.sin)) < -0.9, "she turns as she goes round");
  }
});

test("2.26, 2.28 for rain she skips on the spot, both hands over her head, her feet under her", async () => {
  for (const fps of [30, 60]) {
    const { slid, lands, high } = await dances("rain", 3.2, fps, (her, through) => {
      for (const side of SIDES) {
        const ball = where(her, `ball_${side}`);
        if (through < 1 && ball.y < 0.038) assert.ok(Math.hypot(ball.x, ball.z) < 0.22, `under her: ${Math.hypot(ball.x, ball.z).toFixed(2)} m`);
        if (through > 0.25 && through < 1) assert.ok(where(her, `hand_${side}`).y > where(her, "head").y + 0.05, "her arms lifted");
      }
    });
    assert.ok(slid < 0.1, `a foot slid ${slid.toFixed(3)} cells at ${fps} frames a second`);
    assert.ok(Math.min(lands.l!, lands.r!) >= 4, `${JSON.stringify(lands)}`);
    assert.ok(high > 0.04, `off the ground: ${high.toFixed(3)} m`);
  }
});

test("2.26, 2.29 she takes up the rain from her last steps, and a tap takes her out of it at any moment, without a jump in her pose or a foot sliding", async () => {
  for (let wait = 0; wait < 72; wait += 9) {
    const her = await girl();
    let [x, speed] = [20, 0];
    let before: [string, Quaternion][] | undefined;
    const landed: Record<string, number | undefined> = {};
    for (let frame = 0; frame < 210 + wait; frame += 1) {
      const rains = frame >= 64 && frame < 100 + wait;
      speed = Math.min(speed + 4 / 60, Math.max(speed - 5 / 60, frame > 30 && frame < 100 + wait ? 0 : 2.5));
      x += (frame < 100 ? speed : -speed) / 60;
      her.place(x, 20, 1 + frame / 60, speed > 0, rains ? "rain" : undefined, rains ? (frame - 64) / 192 : -1);
      const now = body(her);
      for (const [k, [name, turn]] of now.entries()) if (before !== undefined) assert.ok(turn.angleTo(before[k]![1]) * 60 < 45, `${name} turns at ${(turn.angleTo(before[k]![1]) * 60).toFixed(0)}, ${frame} frames in, sent off after ${wait}`);
      before = now;
      for (const side of SIDES) {
        const ball = where(her, `ball_${side}`);
        if (ball.y > 0.036) landed[side] = undefined;
        else {
          const at = x + ball.x * her.size;
          assert.ok(Math.abs(at - (landed[side] ??= at)) < 0.1, `her ${side} foot slid, ${frame} frames in, sent off after ${wait}`);
        }
      }
    }
  }
});
