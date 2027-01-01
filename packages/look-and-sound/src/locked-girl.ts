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
import { AT_HER_FEET, FEET_NEARER, type ForestSpirit, PICTURE as FLAT_PICTURE, SHADES, softSpot, SPIRIT_COLOURS, SPIRIT_SCALE, squareToCamera } from "./forest-spirit.ts";
import { AZIMUTH_DEGREES } from "./meadow-stage.ts";
import type { SpiritDance, SpiritIdle, SpiritMoment } from "./spirit-puppet.ts";

/** Everything the game can ask of her. */
export type Asked = "standing" | "going" | "chasing" | "noticing" | SpiritDance | SpiritMoment | SpiritIdle;

/** What plays on her for each. What is not yet made plays as standing. */
export const GIRL_PLAYS: Readonly<Record<Asked, "stand" | "not yet">> = {
  standing: "stand",
  going: "not yet",
  chasing: "not yet",
  noticing: "not yet",
  // Her dances.
  green: "not yet",
  rain: "not yet",
  // The foxes' scene.
  dismay: "not yet",
  looks: "not yet",
  gives: "not yet",
  // The opening.
  wakes: "not yet",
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
  // Left alone.
  about: "not yet",
  offers: "not yet",
  smells: "not yet",
  trails: "not yet",
  plays: "not yet",
  watches: "not yet",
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
  readonly tracks: Readonly<Record<string, readonly number[]>>;
  readonly pelvis: readonly number[];
}

export interface GirlFiles {
  readonly model: VRM;
  readonly facts: GirlFacts;
  readonly stand: Movement;
}

export interface LockedGirl extends ForestSpirit {
  // Her bones by name, her hair's and dress's chains among them, and the pieces of her.
  readonly bones: Readonly<Record<string, Object3D>>;
  readonly skins: readonly SkinnedMesh[];
  // The small picture of her, and what it is taken with.
  readonly picture: WebGLRenderTarget;
  readonly eye: OrthographicCamera;
}

/** Her files, as Mick locked them. */
export async function gameGirl(load: LoadFile = loadOnce): Promise<GirlFiles> {
  const urls = import.meta.glob<string>(["../art/girl/girl.vrm", "../art/girl/girl.json", "../art/girl/movements/stand.json"], { eager: true, query: "?url", import: "default" });
  const url = (name: string): string => urls[`../art/girl/${name}`]!;
  const json = <T>(file: ArrayBuffer): T => JSON.parse(new TextDecoder().decode(file)) as T;
  const [model, facts, stand] = await Promise.all([load(url("girl.vrm"), readGirl), load(url("girl.json"), json<GirlFacts>), load(url("movements/stand.json"), json<Movement>)]);
  return { model, facts, stand };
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

// She stands on the land at the height `ground` gives at her (x, y) in meadow cells.
export function buildLockedGirl({ model, facts, stand }: GirlFiles, meadowSize: number, ground: (x: number, y: number) => number = () => 0): LockedGirl {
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

  const mixer = new AnimationMixer(model.scene);
  mixer.clipAction(clipOf("stand", stand)).play();
  holder.position.copy(footingOf(mixer, stand.seconds, holder, bones, skins));
  mixer.setTime(0);
  const pose = (): void => {
    holder.updateMatrixWorld(true);
    followLegs();
  };
  const step = (): void => {
    mixer.update(STEP);
    pose();
    springs.update(STEP);
  };
  pose();
  springs.reset();
  for (let k = 0; k < SETTLING; k += 1) step();

  // Her own size to the forest's.
  const size = TALL / (facts.tall * Math.cos(EYE_UP) + 0.1 * Math.sin(EYE_UP));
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

  // The steps of the clock she has been moved on to.
  let stepped: number | undefined;
  // All she is asked plays as standing (GIRL_PLAYS), so only where and when matter yet; and going somewhere, she is carried there in her
  // picture, so that no wind of it blows her dress.
  function place(x: number, y: number, seconds: number): void {
    const due = Math.floor(seconds / STEP + 1e-3);
    const steps = stepped === undefined ? 0 : Math.min(MOST_STEPS, due - stepped);
    for (let k = 0; k < steps; k += 1) step();
    stepped = due;
    stale ||= steps > 0;
    const floor = ground(x, y);
    figure.matrix.copy(square).setPosition(x - half, floor, y - half);
    figure.matrixWorldNeedsUpdate = true;
    material.uniforms.seconds!.value = seconds % 1000;
    shadow.position.set(x - half, floor + 0.1, y - half);
  }

  // Where in the scene a point of her is drawn: on her picture, as its eye sees it.
  const drawnAt = (point: Vector3): Vector3 => {
    const { x, y } = point.applyMatrix4(eye.matrixWorldInverse);
    return point.setFromMatrixPosition(figure.matrix).addScaledVector(right, x * size).addScaledVector(up, y * size);
  };

  place(half, half, 0);
  return {
    group,
    figure,
    shadow,
    bones,
    skins,
    picture,
    eye,
    place,
    before(cells = FEET_NEARER) {
      material.uniforms.nearer!.value = cells;
    },
    hand: (out) => drawnAt(bones.middle_01_l!.getWorldPosition(out)),
    hair: (out) => drawnAt(head.localToWorld(out.copy(crown))),
  };
}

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
