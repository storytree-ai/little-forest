/// <reference types="vite/client" />
// The girl Mick locked (ADR-0061), as the forest spirit: one 3D model with a skeleton (../art/girl), moved by her recorded
// movements, her dress and hair on the springs in her own file. Like the flat girl (forest-spirit.ts) she is drawn, in no light
// at all, to a small picture, and that picture stands in the forest square to the camera at the depth of her feet: one violet in
// flat steps, a thin halo, no face, and a soft shadow under whatever part of her is in front. Her look is the code she was
// locked with, look/girl.js, ported: a change to it is Mick's to make.
//
// She is drawn only on a page a parent opens with ?girl (contract_81a71551c091, tablet's girl-switch.ts), until he says she takes
// the flat girl's place (ADR-0061 D3).
import {
  AnimationClip,
  AnimationMixer,
  type Bone,
  Color,
  DoubleSide,
  Group,
  HalfFloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  NoBlending,
  type Object3D,
  OrthographicCamera,
  PlaneGeometry,
  Quaternion,
  QuaternionKeyframeTrack,
  Scene,
  ShaderMaterial,
  type SkinnedMesh,
  type Texture,
  Vector3,
  Vector4,
  VectorKeyframeTrack,
  type WebGLRenderer,
  WebGLRenderTarget,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { type VRM, VRMLoaderPlugin, VRMSpringBoneCollider, VRMSpringBoneColliderShapePlane } from "@pixiv/three-vrm";

import { type LoadFile, loadOnce, readModel } from "./files.ts";
import { AT_HER_FEET, FEET_NEARER, type ForestSpirit, PICTURE as FLAT_PICTURE, SHADES, softSpot, SPIRIT_COLOURS, SPIRIT_SCALE, type Place, type SpiritAlso, type SpiritIdling, squareToCamera } from "./forest-spirit.ts";
import { createGirlIdles } from "./girl-idles.ts";
import { createLegs, readGait, readSkip, wrapped } from "./girl-legs.ts";
import { AZIMUTH_DEGREES, ELEVATION_DEGREES } from "./meadow-stage.ts";
import { type SpiritDance, type SpiritIdle, type SpiritMoment, WAKES_BY, WAKES_FROM } from "./spirit-puppet.ts";

/** Everything the game can ask of her. */
export type Asked = "standing" | "going" | "chasing" | "noticing" | SpiritDance | SpiritMoment | SpiritIdle;

/** What plays on her for each. What is not yet made plays as standing. */
export const GIRL_PLAYS: Readonly<Record<Asked, "stand" | "goes" | "chases" | "notices" | "looks about" | "holds out a hand" | "bends to it" | "trails her fingers" | "twirls and jumps" | "turns to it" | "happy skip on the spot, a stand-in" | "skips round, a stand-in" | "not yet">> = {
  standing: "stand",
  // Her walk and her run (girl-legs.ts): wherever the game moves her, whatever it asks of her there.
  going: "goes",
  chasing: "chases",
  noticing: "notices",
  // Her dances. For rain, a movement she already has, till its own dance is made.
  green: "not yet",
  rain: "happy skip on the spot, a stand-in",
  // The foxes' scene.
  dismay: "not yet",
  looks: "not yet",
  gives: "not yet",
  // The opening: the same, till its own dance is made.
  wakes: "skips round, a stand-in",
  // Her home.
  raises: "not yet",
  climbs: "not yet",
  abed: "not yet",
  rises: "not yet",
  touches: "not yet",
  enters: "not yet",
  sleeps: "not yet",
  leaves: "not yet",
  stretches: "not yet",
  // Left alone (girl-idles.ts). Sitting, she stands yet, but holds her hand out for a butterfly.
  about: "looks about",
  offers: "holds out a hand",
  smells: "bends to it",
  trails: "trails her fingers",
  plays: "twirls and jumps",
  watches: "turns to it",
  sits: "not yet",
  lies: "not yet",
};

/** Her measurements (girl.json) that her look needs: how tall she is to her crown, and the edge of her jaw. */
export interface GirlFacts {
  readonly tall: number;
  readonly crown: number;
  readonly jaw: readonly [number, number, number, number];
}

/** A movement's file: each bone's own turns, four numbers a frame, and where her pelvis is, three. */
export interface Movement {
  readonly fps: number;
  readonly frames: number;
  readonly seconds: number;
  // How fast the recorded child went, in metres a second at her size.
  readonly speed: number;
  readonly tracks: Readonly<Record<string, readonly number[]>>;
  readonly pelvis: readonly number[];
}

export interface GirlFiles {
  readonly model: VRM;
  readonly facts: GirlFacts;
  readonly stand: Movement;
  readonly walk: Movement;
  readonly run: Movement;
  readonly jump: Movement;
  readonly skip: Movement;
  readonly happy: Movement;
}

export interface LockedGirl extends ForestSpirit {
  // Her bones by name, her hair's and dress's chains among them, and the pieces of her.
  readonly bones: Readonly<Record<string, Object3D>>;
  readonly skins: readonly SkinnedMesh[];
  // The small picture of her, and what it is taken with.
  readonly picture: WebGLRenderTarget;
  readonly eye: OrthographicCamera;
  // Which way she faces, in radians from the scene's z toward its x.
  readonly heading: number;
  // How many cells of the forest a metre of her own is.
  readonly size: number;
}

/** Her files, as Mick locked them. */
export async function gameGirl(load: LoadFile = loadOnce): Promise<GirlFiles> {
  const urls = import.meta.glob<string>(["../art/girl/girl.vrm", "../art/girl/girl.json", "../art/girl/movements/{stand,walk,run,jump,skip,happy}.json"], { eager: true, query: "?url", import: "default" });
  const url = (name: string): string => urls[`../art/girl/${name}`]!;
  const json = <T>(file: ArrayBuffer): T => JSON.parse(new TextDecoder().decode(file)) as T;
  const movement = (name: string): Promise<Movement> => load(url(`movements/${name}.json`), json<Movement>);
  const [model, facts, stand, walk, run, jump, skip, happy] = await Promise.all([load(url("girl.vrm"), readGirl), load(url("girl.json"), json<GirlFacts>), movement("stand"), movement("walk"), movement("run"), movement("jump"), movement("skip"), movement("happy")]);
  return { model, facts, stand, walk, run, jump, skip, happy };
}

export async function readGirl(file: ArrayBuffer): Promise<VRM> {
  const loader = new GLTFLoader();
  loader.register((parser) => new VRMLoaderPlugin(parser));
  return (await loader.parseAsync(readModel(file), "")).userData.vrm as VRM;
}

// Her picture, in cells: it holds her at full stretch, and her hair and dress thrown out.
const PICTURE = { half: 0.95, low: -0.36, pixels: 512 } as const;
// It is taken from this high up, as on the page Mick locked her on: the game's own height looks down on her head.
const EYE_UP = (28 * Math.PI) / 180;
const ROUND = (AZIMUTH_DEGREES * Math.PI) / 180;
// As tall on the screen as the flat girl, whose figure is this many cells of her own.
const TALL = 0.7 * SPIRIT_SCALE;
// How strong the soft shadow under what is in front of her is: Mick's choice.
const UNDER = 0.75;
// How much of that shadow falls on each part of her.
const TAKES = { hair: 0, head: 1, dress: 0.5, limbs: 1 } as const;
// She moves on by this much at a time, in seconds, however fast she is drawn; by this many of them at the most, so that a long gap
// never throws her about; and by this many before she is first seen, for her dress and hair to settle.
const STEP = 1 / 60;
const MOST_STEPS = 6;
const SETTLING = 120;
// Further than this in a second is no going, but being put somewhere else, in cells.
const PUT = 16;
// The wind of her own going on her dress is this much less than on her hair, which Mick chose (art/girl/look/wind.js); and on neither is it ever
// stronger than at her recorded run, in metres a second, however fast the game takes her.
export const CALM = 0.85;
const WINDIEST = 1.6;
// Noticing a tap, she hops this high and this far toward it, in metres, turning this far to it, in radians; in the air between these
// shares of it, and bending her knees this much before and after.
const HOPS = { high: 0.07, over: 0.06, turns: 0.6, from: 0.22, to: 0.64, bends: 0.035 } as const;
// The lowest her hand goes, in metres: her fingers, on the ground.
const LOWEST = 0.03;
// In the water it is this high by her, and so nearer us, for her to reach it without folding right over.
const OVER_WATER = 0.13;
// Which way her arms go from her shoulders and her elbows, to her left, up and ahead: both out to a rabbit, up as she is called, and up to the rain.
const ARMS = {
  chase: { upper: [0.2, -0.3, 1], lower: [-0.1, 0.12, 1] },
  notice: { upper: [0.9, 0.25, 0.25], lower: [0.5, 0.9, 0.3] },
  rain: { upper: [0.75, 0.75, 0.2], lower: [0.3, 1, 0.15] },
} as const;

// She walks and runs wherever she is moved (girl-legs.ts), turned the way she goes, and turns back to face us as she stops.
// She stands on the land at the height `ground` gives at her (x, y) in meadow cells.
export function buildLockedGirl({ model, facts, stand, walk, run, jump, skip, happy }: GirlFiles, meadowSize: number, ground: (x: number, y: number) => number = () => 0): LockedGirl {
  model.humanoid.autoUpdateHumanBones = false;
  // She faces us.
  const holder = new Group();
  holder.rotation.y = ROUND;
  holder.add(model.scene);
  const inner = new Scene();
  inner.add(holder);
  const { bones, skins } = partsOf(model, facts);
  inner.updateMatrixWorld(true);
  // The top of her hair, a little to one side as on the flat girl, held to her head.
  const head = bones.head!;
  const crown = head.worldToLocal(model.scene.localToWorld(new Vector3(0.03, facts.crown, model.scene.worldToLocal(head.getWorldPosition(new Vector3())).z)));

  const followLegs = dressOverLegs(model.scene, bones);
  const springs = model.springBoneManager!;
  springs.setInitState();
  // Her hair and dress lie on the ground, not in it.
  const floor = new VRMSpringBoneCollider(new VRMSpringBoneColliderShapePlane({ offset: new Vector3(0, 0.004, 0), normal: new Vector3(0, 1, 0) }));
  inner.add(floor);
  for (const joint of springs.joints) joint.colliderGroups = [...joint.colliderGroups, { name: "floor", colliders: [floor] }];

  // The air she goes through, for her hair, and that round her dress, which goes most of the way with her, and turns, rises and falls with her: she stays
  // where she is in her picture, and they pass her.
  const [air, calm] = [new Group(), new Group()];
  for (const round of [air, calm]) round.matrixAutoUpdate = false;
  const passes = new Matrix4();
  inner.add(air, calm);
  for (const joint of springs.joints) joint.center = joint.bone.name.startsWith("skirt_") ? calm : air;

  // Her own size to the forest's.
  const size = TALL / (facts.tall * Math.cos(EYE_UP) + 0.1 * Math.sin(EYE_UP));
  const mixer = new AnimationMixer(model.scene);
  holder.rotation.y = 0;
  const moves = { stand: readMove("stand", stand), walk: readMove("walk", walk), run: readMove("run", run), jump: readMove("jump", jump), skip: readMove("skip", skip), happy: readMove("happy", happy) };
  function readMove(name: string, movement: Movement) {
    const action = mixer.clipAction(clipOf(name, movement)).play();
    holder.position.set(0, 0, 0);
    const footing = footingOf(mixer, movement.seconds, holder, bones, skins);
    const poseAt = (seconds: number): void => {
      mixer.setTime(seconds);
      holder.position.copy(footing);
      holder.updateMatrixWorld(true);
    };
    const skips = name === "skip" || name === "happy" ? readSkip(movement, poseAt, bones) : undefined;
    const gait = movement.speed > 0 && skips === undefined ? readGait(movement, poseAt, bones) : undefined;
    poseAt(movement.seconds / 2);
    const rests = Object.fromEntries((["l", "r"] as const).map((side) => [side, bones[`ball_${side}`]!.getWorldPosition(new Vector3())])) as Record<"l" | "r", Vector3>;
    action.stop();
    return { action, footing, gait, skips, rests };
  }
  const legs = createLegs(bones, moves.walk.gait!, moves.run.gait!, moves.stand.rests, size, ROUND);
  for (const { action } of Object.values(moves)) action.reset().play().setEffectiveWeight(0);
  mixer.setTime(0);
  for (const name of ["walk", "run", "jump", "skip", "happy"] as const) moves[name].action.setEffectiveTimeScale(0);

  // What is laid over the recordings, and how the recordings had it: put back before they next play.
  const laidOver = ["thigh_l", "calf_l", "foot_l", "thigh_r", "calf_r", "foot_r", "upperarm_l", "lowerarm_l", "upperarm_r", "lowerarm_r", "hand_l", "hand_r", "neck_01", "head", "spine_01", "spine_02", "spine_03"].map((name) => ({ bone: bones[name]!, turn: bones[name]!.quaternion.clone() }));
  const recorded = (): void => laidOver.forEach(({ bone, turn }) => bone.quaternion.copy(turn));
  // What she does on her feet, left alone: read as she stands at rest, and laid over her standing.
  const idles = createGirlIdles(bones);
  let idling: SpiritIdling | undefined;
  let thing: Vector3 | undefined;
  // How far through noticing a tap she is, and to which side; whether she hops for it, standing; how far she has hopped over; and how much
  // her arms are out to a rabbit.
  let notice: { through: number; side: 1 | -1 } | undefined;
  let hops = false;
  let hopsFrom = ROUND;
  let chasing = false;
  let reaching = 0;
  // The skip she is to do, and the one she last did; and how much her arms are up to the rain.
  let skipsAs: "skip" | "happy" | undefined;
  let skipped: "skip" | "happy" = "skip";
  let raised = 0;
  const over = { x: 0, z: 0 };
  // Which way the game takes her, smoothed, in metres a second; and which way she looked as she noticed a tap, for how much longer, if
  // she does not go.
  const taken = { x: 0, z: 0 };
  let looks = ROUND;
  let looksFor = 0;

  const footing = new Vector3();
  // Holds her as she now is, `aheadX` and `aheadZ` further on than when she last stepped.
  const pose = (aheadX = 0, aheadZ = 0): void => {
    recorded();
    holder.rotation.y = legs.heading;
    holder.position.copy(footing).applyAxisAngle(holder.up, legs.heading).add({ x: over.x + idles.aside.x, y: 0, z: over.z + idles.aside.z });
    holder.updateMatrixWorld(true);
    idles.bend(legs.heading);
    const through = notice?.through ?? 0;
    const called = notice === undefined ? 0 : smooth(through / 0.3) * (1 - smooth((through - 0.6) / 0.4));
    if (reaching > 0) armsOut(ARMS.chase, smooth(reaching));
    if (raised > 0) armsOut(ARMS.rain, smooth(raised));
    if (called > 0) {
      if (hops) armsOut(ARMS.notice, 0.75 * called);
      // She looks up.
      const head = bones.head!;
      const across = new Vector3(1, 0, 0).applyQuaternion(holder.quaternion);
      head.quaternion.premultiply(inParent(head, new Quaternion().setFromAxisAngle(across, -0.25 * called)));
      head.updateMatrixWorld(true);
    }
    const air = hops ? Math.sin(Math.PI * between(through, HOPS.from, HOPS.to)) : 0;
    const bent = hops ? Math.sin(Math.PI * between(through, 0, HOPS.from + 0.04)) + Math.sin(Math.PI * between(through, HOPS.to - 0.04, 0.96)) : 0;
    const back = idles.back;
    legs.place(holder, aheadX - over.x - idles.aside.x, aheadZ - over.z - idles.aside.z, HOPS.high * Math.max(0, air), HOPS.bends * Math.max(0, bent) + idles.crouch, -back * Math.sin(legs.heading), -back * Math.cos(legs.heading));
    holder.updateMatrixWorld(true);
    idles.reach(legs.heading);
    followLegs();
  };
  // A turn of the world's as one of a bone's parent's.
  const inParent = (bone: Object3D, turn: Quaternion): Quaternion => {
    const of = bone.parent!.getWorldQuaternion(new Quaternion());
    return of.clone().invert().multiply(turn).multiply(of);
  };
  function armsOut({ upper, lower }: (typeof ARMS)[keyof typeof ARMS], share: number): void {
    for (const side of ["l", "r"] as const)
      for (const [from, to, [left, up, ahead]] of [["upperarm", "lowerarm", upper], ["lowerarm", "hand", lower]] as const) {
        const bone = bones[`${from}_${side}`]!;
        const now = bones[`${to}_${side}`]!.getWorldPosition(new Vector3()).sub(bone.getWorldPosition(new Vector3())).normalize();
        const way = new Vector3(side === "l" ? left : -left, up, ahead).normalize().applyQuaternion(holder.quaternion);
        bone.quaternion.premultiply(inParent(bone, new Quaternion().slerp(new Quaternion().setFromUnitVectors(now, way), share)));
        bone.updateMatrixWorld(true);
      }
  }
  // Moves her on by a step, in which she went (dx, dz), in metres, `until` seconds before the moment she is drawn at.
  const step = (dx = 0, dz = 0, until = 0): void => {
    const quick = 1 - Math.exp(-STEP / 0.05);
    [taken.x, taken.z] = [taken.x + (dx / STEP - taken.x) * quick, taken.z + (dz / STEP - taken.z) * quick];
    const goes = Math.hypot(taken.x, taken.z) * size > 0.15;
    looksFor = Math.max(0, looksFor - STEP);
    const stood = { ...idles.aside };
    idles.step(STEP, idling === undefined ? undefined : { ...idling, seconds: idling.seconds - until, left: idling.left + until }, thing, legs.heading, ROUND);
    let facing = looksFor > 0 ? looks : idles.facing ?? ROUND;
    const was = { ...over };
    if (notice !== undefined && hops) {
      facing = looks = ROUND + HOPS.turns * notice.side;
      looksFor = 0.5;
      const share = smooth(between(notice.through, HOPS.from, HOPS.to));
      if (!legs.stepping) legs.turnTo(hopsFrom + wrapped(looks - hopsFrom) * share);
      [over.x, over.z] = [Math.cos(ROUND) * HOPS.over * notice.side * share, -Math.sin(ROUND) * HOPS.over * notice.side * share];
    } else if (goes || looksFor === 0) {
      const left = Math.hypot(over.x, over.z);
      const keeps = left === 0 ? 0 : Math.max(0, 1 - (0.15 * STEP) / left);
      [over.x, over.z] = [over.x * keeps, over.z * keeps];
    }
    // Hopping over is no step of hers; coming back from it is.
    const back = notice !== undefined && hops ? { x: 0, z: 0 } : { x: over.x - was.x, z: over.z - was.z };
    const { velocity, heading: faced } = legs;
    if (goes) facing = Math.atan2(taken.x, taken.z);
    if (skipsAs !== undefined) skipped = skipsAs;
    legs.skip(skipsAs === undefined ? undefined : moves[skipsAs].skips);
    legs.step(STEP, dx + back.x + idles.aside.x - stood.x, dz + back.z + idles.aside.z - stood.z, facing);
    reaching = Math.min(1, Math.max(0, reaching + ((chasing ? 1 : -1) * STEP) / 0.3));
    raised = Math.min(1, Math.max(0, raised + ((skipsAs === "happy" ? 1 : -1) * STEP) / 0.4));

    const { going, run: much, skips } = legs;
    const jumps = idles.jump.share * (1 - going);
    const shares = { stand: 1 - going - jumps, walk: going * (1 - much) * (1 - skips), run: going * much * (1 - skips), jump: jumps, skip: 0, happy: 0, [skipped]: going * skips };
    moves.jump.action.time = idles.jump.seconds;
    recorded();
    footing.set(0, 0, 0);
    for (const name of ["stand", "walk", "run", "jump", "skip", "happy"] as const) {
      const { action, footing: own, gait, skips: recorded } = moves[name];
      action.setEffectiveWeight(shares[name]);
      if (gait !== undefined) action.time = ((gait.steps.l.lands + legs.cycle) % 1) * gait.seconds;
      if (recorded !== undefined) action.time = legs.skipped * recorded.seconds;
      footing.addScaledVector(own, shares[name]);
    }
    mixer.update(STEP);
    for (const one of laidOver) one.turn.copy(one.bone.quaternion);
    pose();
    const speed = Math.hypot(velocity.x, velocity.z);
    const hipsNow = bones.pelvis!.getWorldPosition(new Vector3()).y;
    const wind = speed === 0 ? 0 : (Math.min(WINDIEST, speed) / speed) * STEP;
    for (const [round, share] of [[air, 1], [calm, 1 - CALM]] as const) {
      round.matrix.premultiply(passes.makeTranslation(-velocity.x * wind * share, 0, -velocity.z * wind * share));
      if (round === calm) round.matrix.premultiply(passes.makeRotationY(wrapped(legs.heading - faced)).setPosition(0, CALM * (hipsNow - hips), 0));
      round.updateMatrixWorld(true);
    }
    hips = hipsNow;
    springs.update(STEP);
  };
  // How high her hips last were.
  let hips = bones.pelvis!.getWorldPosition(new Vector3()).y;
  step();
  springs.reset();
  for (let k = 0; k < SETTLING; k += 1) step();

  const eye = eyeFor(size);
  // With depth, which her soft shadow is made from.
  const picture = new WebGLRenderTarget(PICTURE.pixels, PICTURE.pixels, { type: HalfFloatType, samples: 4, depthBuffer: true, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter });
  const material = lookMaterial(picture.texture);
  const across = PICTURE.half * 2;
  // Her soles at its origin.
  const figure = new Mesh(new PlaneGeometry(across, across).translate(0, across / 2 + PICTURE.low, 0), material);
  figure.frustumCulled = false;
  figure.matrixAutoUpdate = false;
  // After the water and the other see-through things on the ground.
  figure.renderOrder = 2;
  let stale = true;
  figure.onBeforeRender = (renderer) => {
    if (!stale) return;
    stale = false;
    takePicture(renderer as WebGLRenderer, inner, eye, picture);
  };
  const shadow = new Mesh(softSpot(0.27), new MeshBasicMaterial({ color: SPIRIT_COLOURS.shadow, vertexColors: true, transparent: true, depthWrite: false }));
  const group = new Group();
  group.add(shadow, figure);

  const half = meadowSize / 2;
  const square = squareToCamera();
  const [right, up] = [new Vector3().setFromMatrixColumn(square, 0), new Vector3().setFromMatrixColumn(square, 1)];

  // The steps of the clock she has been moved on to; where she had got to by then; and when and where she was last put.
  let stepped: number | undefined;
  const at = { x: 0, y: 0 };
  let last = { x: 0, y: 0, seconds: 0 };
  function place(x: number, y: number, seconds: number, running: boolean, dance?: SpiritDance | SpiritMoment, through = 0, idlingAt?: SpiritIdling, also: SpiritAlso = {}): void {
    const due = Math.floor(seconds / STEP + 1e-3);
    const passed = Math.min(MOST_STEPS * STEP, seconds - last.seconds);
    const gone = Math.hypot(x - last.x, y - last.y);
    // Put somewhere else, she is as she was, there.
    if (stepped === undefined || gone > PUT * Math.max(0, passed)) {
      at.x += x - last.x;
      at.y += y - last.y;
      last = { x, y, seconds: last.seconds };
    }
    if (also.noticed === undefined) hops = false;
    else if (notice === undefined) {
      hops = gone === 0 && (!legs.stepping || idling !== undefined);
      hopsFrom = legs.heading;
    }
    notice = also.noticed;
    idling = dance === undefined && notice === undefined && !running ? idlingAt : undefined;
    thing = idling?.at === undefined ? undefined : seenFrom(x, y, idling.at, idling.doing === "trails" ? OVER_WATER : LOWEST);
    chasing = also.chasing === true;
    skipsAs = dance === "rain" ? "happy" : dance === "wakes" && through >= WAKES_FROM && through < WAKES_BY ? "skip" : undefined;
    const steps = stepped === undefined ? 0 : Math.min(MOST_STEPS, due - stepped);
    for (let k = 1; k <= steps; k += 1) {
      const share = passed <= 0 ? 1 : Math.min(1, Math.max(0, 1 - (seconds - (due - steps + k) * STEP) / passed));
      const [toX, toY] = [last.x + (x - last.x) * share, last.y + (y - last.y) * share];
      step((toX - at.x) / size, (toY - at.y) / size, (steps - k) * STEP);
      [at.x, at.y] = [toX, toY];
    }
    stepped = due;
    last = { x, y, seconds };
    // And the last of the way, less than a step: her feet stay where they are as she is drawn there.
    const moved = at.x !== x || at.y !== y;
    if (moved) pose((x - at.x) / size, (y - at.y) / size);
    stale ||= steps > 0 || moved;
    const floor = ground(x, y);
    figure.matrix.copy(square).setPosition(x - half, floor, y - half);
    figure.matrixWorldNeedsUpdate = true;
    material.uniforms.seconds!.value = seconds % 1000;
    shadow.position.set(x - half + idles.aside.x * size, floor + 0.1, y - half + idles.aside.z * size);
  }

  // A place in the forest as one in her own scene, in metres from her feet, that is drawn just where it is. Her picture is taken from lower
  // than the game looks from, so the same spot on the screen is not the same spot by her: near and far stay as they are, and the height
  // makes it up; or, where that would be underground, it comes nearer.
  const [sine, cosine, steep, flat] = [Math.sin(EYE_UP), Math.cos(EYE_UP), Math.sin((ELEVATION_DEGREES * Math.PI) / 180), Math.cos((ELEVATION_DEGREES * Math.PI) / 180)];
  function seenFrom(x: number, y: number, to: Place, lowest: number): Vector3 {
    const [dx, dz] = [(to.x - x) / size, (to.y - y) / size];
    const across = dx * Math.cos(ROUND) - dz * Math.sin(ROUND);
    let nearer = dx * Math.sin(ROUND) + dz * Math.cos(ROUND);
    const seen = ((to.high - ground(x, y)) / size) * flat - nearer * steep;
    let up = (seen + nearer * sine) / cosine;
    if (up < lowest) [up, nearer] = [lowest, (lowest * cosine - seen) / sine];
    return new Vector3(across * Math.cos(ROUND) + nearer * Math.sin(ROUND), up, nearer * Math.cos(ROUND) - across * Math.sin(ROUND));
  }

  // Where in the scene a point of her is drawn: on her picture, as its eye sees it.
  const drawnAt = (point: Vector3): Vector3 => {
    const { x, y } = point.applyMatrix4(eye.matrixWorldInverse);
    return point.setFromMatrixPosition(figure.matrix).addScaledVector(right, x * size).addScaledVector(up, y * size);
  };

  place(half, half, 0, false);
  return {
    group,
    figure,
    shadow,
    bones,
    skins,
    picture,
    eye,
    size,
    get heading() {
      return legs.heading;
    },
    place,
    before(cells = FEET_NEARER) {
      material.uniforms.nearer!.value = cells;
    },
    hand: (out) => drawnAt(bones[`middle_01_${idles.hand}`]!.getWorldPosition(out)),
    hair: (out) => drawnAt(head.localToWorld(out.copy(crown))),
  };
}

const between = (t: number, from: number, to: number): number => Math.min(1, Math.max(0, (t - from) / (to - from)));
const smooth = (t: number): number => {
  const s = Math.min(1, Math.max(0, t));
  return s * s * (3 - 2 * s);
};

// Her bones by name, and the pieces of her, each given its one flat step of her violet.
function partsOf(model: VRM, facts: GirlFacts): { bones: Record<string, Object3D>; skins: SkinnedMesh[] } {
  const bones: Record<string, Object3D> = {};
  const skins: SkinnedMesh[] = [];
  model.scene.traverse((part) => {
    if ((part as Bone).isBone) bones[part.name] = part;
    if (!(part as SkinnedMesh).isSkinnedMesh) return;
    const skin = part as SkinnedMesh;
    const own = Array.isArray(skin.material) ? skin.material[0]! : skin.material;
    const name = own.name.replace(/ \(Outline\)$/, "") as keyof typeof SHADES;
    if (!(name in SHADES)) throw new Error(`she has a part "${own.name}" with no shade`);
    // A cartoon material has a second pass, for its outline: she has none.
    if (Array.isArray(skin.material)) skin.geometry.clearGroups();
    skin.material = maskMaterial(SHADES[name], TAKES[name], name === "head" ? facts.jaw : undefined);
    // Three would leave her out by where she stood at rest.
    skin.frustumCulled = false;
    skins.push(skin);
  });
  return { bones, skins };
}

// A looped movement, its last frame passing on to its first.
function clipOf(name: string, { fps, frames, seconds, tracks, pelvis }: Movement): AnimationClip {
  const times = [...Array.from({ length: frames }, (_, k) => k / fps), seconds];
  const turns = Object.entries(tracks).map(([bone, values]) => {
    const last = values.slice(-4);
    const first = values.slice(0, 4);
    // The same turn is two sets of numbers: the one on this side, so she does not go the long way round.
    const near = last.reduce((sum, value, k) => sum + value * first[k]!, 0) < 0 ? -1 : 1;
    return new QuaternionKeyframeTrack(`${bone}.quaternion`, times, [...values, ...first.map((value) => value * near)]);
  });
  return new AnimationClip(name, seconds, [...turns, new VectorKeyframeTrack("pelvis.position", times, [...pelvis, ...pelvis.slice(0, 3)])]);
}

// Where to hold her for her feet to be over her place and her soles on the ground through a movement: by the middle of her feet, and
// the second lowest of her, hair and skirt apart, at moments through it. (A recorded child stood a little to one side.)
function footingOf(mixer: AnimationMixer, seconds: number, holder: Object3D, bones: Readonly<Record<string, Object3D>>, skins: readonly SkinnedMesh[]): Vector3 {
  const MOMENTS = 14;
  const point = new Vector3();
  const body = skins.filter(({ name }) => !/skirt|hair/.test(name));
  const middle = new Vector3();
  const lows = Array.from({ length: MOMENTS }, (_, moment) => {
    mixer.setTime((seconds * (moment + 0.5)) / MOMENTS);
    holder.updateMatrixWorld(true);
    for (const foot of [bones.foot_l!, bones.foot_r!]) middle.addScaledVector(foot.getWorldPosition(point), 0.5 / MOMENTS);
    let low = Infinity;
    for (const skin of body) for (let k = 0; k < skin.geometry.getAttribute("position").count; k += 3) low = Math.min(low, skin.getVertexPosition(k, point).applyMatrix4(skin.matrixWorld).y);
    return low;
  });
  return new Vector3(-middle.x, -lows.sort((a, b) => a - b)[1]!, -middle.z);
}

// The front of her dress is lifted by her thighs as they come forward, before its springs have it, so they never come through it.
function dressOverLegs(scene: Object3D, bones: Readonly<Record<string, Object3D>>): () => void {
  const pelvis = bones.pelvis!;
  const at = (bone: Object3D): Vector3 => bone.getWorldPosition(new Vector3());
  const turned = new Quaternion();
  const inPelvis = (way: Vector3): Vector3 => way.applyQuaternion(pelvis.getWorldQuaternion(turned).invert());
  const facing = scene.getWorldQuaternion(new Quaternion());
  const way = (x: number, y: number, z: number): Vector3 => inPelvis(new Vector3(x, y, z).applyQuaternion(facing));
  const [side, ahead, down] = [way(1, 0, 0), way(0, 0, 1), way(0, -1, 0)];
  const pitch = (to: Vector3): number => Math.atan2(to.dot(ahead), to.dot(down));
  const middle = scene.worldToLocal(at(pelvis));
  const chains: { lift: Group; x: number; front: number; rest: number }[] = [];
  for (let k = 0; bones[`skirt_${k}_0`] !== undefined; k += 1) {
    const root = bones[`skirt_${k}_0`]!;
    let tip = root;
    while (tip.children.length > 0) tip = tip.children[0]!;
    const from = at(root);
    const { x, z } = scene.worldToLocal(from.clone()).sub(middle);
    const rest = pitch(inPelvis(at(tip).sub(from)));
    const lift = new Group();
    lift.position.copy(root.position);
    pelvis.add(lift);
    lift.add(root);
    root.position.set(0, 0, 0);
    chains.push({ lift, x, front: z / Math.hypot(x, z), rest });
  }
  scene.updateMatrixWorld(true);
  const leg = (s: "l" | "r"): number => pitch(inPelvis(at(bones[`calf_${s}`]!).sub(at(bones[`thigh_${s}`]!))));
  return () => {
    const [l, r] = [leg("l"), leg("r")];
    for (const { lift, x, front, rest } of chains) {
      const share = Math.min(1, Math.max(0, front) / 0.55);
      const near = Math.min(1, Math.max(0, 0.5 + x / 0.05));
      const under = Math.abs(x) < 0.02 ? Math.max(l, r) : l * near + r * (1 - near);
      lift.quaternion.setFromAxisAngle(side, -Math.max(0, under + 0.07 - rest) * share * share * (3 - 2 * share));
    }
  };
}

// What her picture is taken with: it looks at her soles, from the side the camera is on, and holds PICTURE of her at her size.
function eyeFor(size: number): OrthographicCamera {
  const [half, low] = [PICTURE.half / size, PICTURE.low / size];
  const eye = new OrthographicCamera(-half, half, low + 2 * half, low, 0.1, 40);
  eye.position.set(Math.sin(ROUND) * Math.cos(EYE_UP), Math.sin(EYE_UP), Math.cos(ROUND) * Math.cos(EYE_UP)).multiplyScalar(EYE_AWAY);
  eye.lookAt(0, 0, 0);
  eye.updateMatrixWorld(true);
  return eye;
}
const EYE_AWAY = 10;

const kept = new Color();
function takePicture(renderer: WebGLRenderer, inner: Scene, eye: OrthographicCamera, picture: WebGLRenderTarget): void {
  const target = renderer.getRenderTarget();
  const shadows = renderer.shadowMap.autoUpdate;
  renderer.getClearColor(kept);
  const alpha = renderer.getClearAlpha();
  renderer.shadowMap.autoUpdate = false;
  renderer.setRenderTarget(picture);
  renderer.setClearColor(0x000000, 0);
  renderer.clear();
  renderer.render(inner, eye);
  renderer.setClearColor(kept, alpha);
  renderer.shadowMap.autoUpdate = shadows;
  renderer.setRenderTarget(target);
}

// A part of her in her picture: red where she is, green how near it is, blue its step of shade, and how much of the soft shadow it takes.
// Under her jaw's edge her head takes none, or her chin would be lost.
function maskMaterial(shade: number, takes: number, jaw: readonly [number, number, number, number] = [99, 1, 99, 0]): ShaderMaterial {
  return new ShaderMaterial({
    side: DoubleSide,
    blending: NoBlending,
    uniforms: { shade: { value: Math.sqrt(shade) }, takes: { value: takes }, jaw: { value: new Vector4(...jaw) } },
    vertexShader: `#include <common>
#include <skinning_pars_vertex>
varying vec3 seen;
varying vec2 rests;
void main() {
  rests = position.yz;
  #include <skinbase_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  #include <project_vertex>
  seen = mvPosition.xyz;
}`,
    fragmentShader: `uniform float shade;
uniform float takes;
uniform vec4 jaw;
varying vec3 seen;
varying vec2 rests;
void main() {
  float back = clamp( ( jaw.y - rests.y ) / ( jaw.y - jaw.w ), 0.0, 1.0 );
  float under = mix( jaw.x, jaw.z, back * back * back ) - 0.003;
  gl_FragColor = vec4( 1.0, clamp( ( seen.z + ${EYE_AWAY.toFixed(1)} ) / 1.4 + 0.5, 0.0, 1.0 ), shade, rests.x > under ? 0.0 : takes );
}`,
  });
}

// Herself, from her picture: each part one flat shade, a little deeper at her crown and thinning at her feet; a soft shadow under what is
// in front (`ahead`), though her dress casts none on itself; and outside her edge the halo, brightest where it touches her.
function lookMaterial(picture: Texture): ShaderMaterial {
  // The halo is as wide as round the flat girl, whose picture is smaller.
  const reach = (FLAT_PICTURE.half * SPIRIT_SCALE) / PICTURE.half;
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      picture: { value: picture },
      shade: { value: new Color(SPIRIT_COLOURS.shadow) },
      halo: { value: new Color(SPIRIT_COLOURS.halo) },
      light: { value: new Color(SPIRIT_COLOURS.light) },
      seconds: { value: 0 },
      nearer: { value: FEET_NEARER },
      under: { value: UNDER },
    },
    vertexShader: AT_HER_FEET,
    fragmentShader: `uniform sampler2D picture;
uniform vec3 shade;
uniform vec3 halo;
uniform vec3 light;
uniform float seconds;
uniform float under;
varying vec2 at;
float ring( float away, float blur ) {
  float sum = 0.0;
  for ( int k = 0; k < 8; k ++ ) {
    float turn = 0.7853982 * float( k ) + away * 9.0;
    sum += textureLod( picture, at + away * ${reach.toFixed(4)} * vec2( cos( turn ), sin( turn ) ), blur ).r;
  }
  return sum / 8.0;
}
bool isDress( vec4 seen ) {
  return abs( seen.a - 0.5 ) < 0.2 && abs( seen.b / max( seen.r, 0.01 ) - 0.3464 ) < 0.012;
}
float ahead( vec2 spot, float here, bool dress ) {
  vec4 there = textureLod( picture, spot, 0.0 );
  if ( there.r < 0.6 || ( dress && isDress( there ) ) ) return 0.0;
  return smoothstep( 0.022, dress ? 0.044 : 0.045, 1.4 * ( there.g / there.r - here ) );
}
void main() {
  vec4 her = texture2D( picture, at, -0.7 );
  float near = ring( 0.022, 2.6 );
  float wide = ring( 0.055, 3.8 );
  float moon = 0.42 * smoothstep( 0.0, 0.7, near ) + wide * ( 0.4 + 0.05 * sin( seconds * 1.8 ) );
  float step = her.b / max( her.r, 0.01 );
  vec3 body = mix( shade * 0.5, halo, step * step ) * mix( 1.1, 0.95, smoothstep( 0.1, 0.8, at.y ) );
  if ( her.r > 0.6 ) {
    vec4 sharp = textureLod( picture, at, 0.0 );
    float here = sharp.g / max( sharp.r, 0.01 );
    float open = smoothstep( 0.2, 0.45, sharp.a );
    float pixel = fwidth( at.y );
    float shaded = 0.0;
    float fall = max( 0.036, 2.2 * pixel );
    float steps = clamp( ceil( fall / max( pixel, 0.0008 ) ), 8.0, 56.0 );
    for ( int k = 1; k <= 56; k ++ ) {
      float far = float( k ) / steps;
      if ( far > 1.0 ) break;
      shaded = max( shaded, ahead( at + vec2( -0.11 * fall, fall ) * far, here, isDress( sharp ) ) * ( 1.0 - far * far ) );
    }
    body = mix( body, shade * 0.38, under * shaded * open );
  }
  float solid = mix( 0.86, 0.98, smoothstep( 0.08, 0.35, at.y ) );
  vec3 colour = mix( mix( halo, light, 0.22 ), body, her.r );
  float alpha = mix( min( moon, 0.85 ), solid, her.r );
  gl_FragColor = vec4( colour, alpha );
  #include <colorspace_fragment>
}`,
  });
}
