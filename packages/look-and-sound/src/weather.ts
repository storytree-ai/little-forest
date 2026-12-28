import {
  AdditiveBlending,
  BufferAttribute,
  type BufferGeometry,
  CircleGeometry,
  DynamicDrawUsage,
  Group,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PlaneGeometry,
  Quaternion,
  RingGeometry,
  Texture,
  Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import type { ArtKinds } from "./art-kinds.ts";
import { AZIMUTH_DEGREES, CELLS_ACROSS, ELEVATION_DEGREES, towardCamera } from "./meadow-stage.ts";
import { coloured } from "./shapes.ts";

// The weather as seen, over the whole map (ADR-0043 D3): while it rains, fine pale streaks fall all over what she sees, each
// leaving a small ring where it lands, soft clouds (art/assets/rain-cloud) hang along the top of her screen and the light
// greys (forest-mood.ts, by how overcast it is), wherever she walks. The clouds drift in over the top of the screen, one
// after another, as the rain thickens, and back out as it thins. The sun
// is the weather a forest starts in, so a clear sky is simply the forest in its low sun; but as the rain stops the sun is
// seen to come back out: a small soft sun (art/assets/sun) drifts in beside her switch, on the side the forest's shadows fall
// from, and its light falls across all she sees in soft warm shafts, which thin away in a few seconds, before the sun goes
// in again. The forest is seen through them all the while. The sky turns as she taps, in a moment, so cause and
// effect are plain; what lasts is in the meadow, and comes slowly (wetter, greener, drier ground).

export const CLOUD_KIND = "rain-cloud";
export const SUN_KIND = "sun";
// How long the weather takes to gather in, or to clear, in seconds.
export const GATHER_SECONDS = 0.8;
// How long the sun stays out in sight once the rain has stopped, in seconds.
export const SUN_OUT_SECONDS = 8;
// How high the clouds float and the rain falls from, in cells.
const CLOUD_HEIGHT = 6;
// Where the sun hangs, in cells to the screen's right of its middle and up it: beside the switch, clear of the emblem tree's
// picture in the other corner, and on a tall screen too. It drifts down into place from this far up, over the top of the screen.
const SUN_AT = [-5.7, 5.55] as const;
const SUN_DRIFTS = 1.6;
// How big it is drawn, of the size it is made, which is that of the old sun: about two cells over its rays, a cloud's width.
const SUN_DRAWN = 0.35;
const SUN_TURNS = 0.12;
// Its face pales this far toward its middle, its rays hardly, and both are softened at the rim over this much of their turning
// from her (0 edge on, 1 square on). It glows by itself, whatever the light on the ground.
const [FACE_PALES, RAYS_PALE] = [0.5, 0.08];
const SUN_SOFT = "0.45";
// Its light: each shaft by how far it turns from straight down the screen toward its right, in degrees, how wide it is at its
// far end, in cells, and how plain. They stay whole this long after the rain stops, and are gone this long after that.
const SHAFTS: ReadonlyArray<readonly [number, number, number]> = [
  [-14, 3.2, 0.2],
  [1, 2.2, 0.15],
  [15, 4, 0.24],
  [30, 2.4, 0.17],
  [42, 4.4, 0.26],
  [55, 2.6, 0.18],
  [67, 3.8, 0.22],
];
const SHAFT_LONG = 23;
const SHAFT_COLOUR = "#ffd98c";
const [SHINES_FOR, SHINE_THINS] = [2.4, 3.2];
// The rain falls over this many cells round what the camera looks at, either way: past every edge of her screen, on a tall
// one too.
export const RAIN_REACH = CELLS_ACROSS / 2 + 5;
const DROPS = 1100;
const FALL_SPEED = 7;
// Where a drop comes into sight, how long its streak is, and how wide to each side of its middle, in cells.
const DROP_TOP = CLOUD_HEIGHT - 0.5;
const [STREAK_LONG, STREAK_HALF] = [0.62, 0.032];
const RAIN_COLOUR = "#d5e8f6";
// The ring a drop leaves: how wide it spreads, in cells from its middle, over how much of the next drop's fall; and how far
// it is drawn toward the camera, which moves it nowhere on her screen but keeps a slope or a pool's edge from cutting it.
const RING_WIDE = 0.18;
const RING_LASTS = 0.4;
const RING_NEARER = 0.25;
// How far, in cells, a cloud drifts down into its place from beyond the top of the screen; how much later each comes than the
// one before it, of the gathering; and which comes when.
const CLOUD_DRIFTS = 1.4;
const CLOUD_AFTER = 0.08;
const CLOUD_TURNS = [3, 0, 4, 1, 5, 2];
// A cloud thins to nothing toward its outline, where it turns this far from facing her (0 edge on, 1 square on).
const CLOUD_SOFT = 0.75;
// And it is this much lighter than the rain's grey light would have it.
const CLOUD_LIGHTER = 1.3;
// Where the clouds float, in cells to the screen's right of what the camera looks at and away up it, and how big each is:
// along the top of her screen, so they hide neither her nor much of the ground.
const CLOUDS: ReadonlyArray<readonly [number, number, number]> = [
  [-6.9, 2.95, 1.05],
  [-4.1, 3.2, 1.3],
  [-1.1, 2.9, 1],
  [1.8, 3.2, 1.25],
  [4.8, 2.95, 1.1],
  [7.7, 3.2, 1.3],
];
// The middle of those sizes: how big one cloud stands for the six in the art factory's line-up.
const CLOUD_SIZES = CLOUDS.map(([, , big]) => big);
export const CLOUD_SCALE = (Math.min(...CLOUD_SIZES) + Math.max(...CLOUD_SIZES)) / 2;

// What the camera looks at on the ground: y how high the land's slope stands there (0 if not told).
export interface Looking {
  readonly x: number;
  readonly y?: number;
  readonly z: number;
}

export interface Weather {
  readonly group: Group;
  readonly clouds: Group;
  readonly drops: InstancedMesh;
  // Where drops have just landed.
  readonly rings: InstancedMesh;
  // The sun, and in it its face and rays, and the shafts of its light.
  readonly sun: Group;
  readonly face: Group;
  readonly shafts: InstancedMesh;
  // How far the rainy sky has drawn over, 0 clear to 1: how grey the light is.
  readonly overcast: number;
  // How full the burst of sunshine after the rain is, 0 to 1: how much warmer and brighter the light is.
  readonly sunshine: number;
  // Draws the weather at this many seconds of real time, raining or clear, over what the camera looks at (in cells from the
  // map's middle, which it is unless told). By night (how far fallen, 0 to 1) no sun comes out after the rain.
  update(seconds: number, raining: boolean, looking?: Looking, night?: number): void;
  // Whether anything is showing, so the drawing must go on between the meadow's ticks.
  busy(): boolean;
}

const ease = (t: number): number => t * t * (3 - 2 * t);

// A plain cloud, while there is no cloud asset.
function cloudGeometry(): BufferGeometry {
  return mergeGeometries(
    [
      [0, 0, 0.5],
      [0.55, -0.1, 0.4],
      [-0.55, -0.1, 0.4],
    ].map(([x, y, r]) => coloured(new IcosahedronGeometry(r!, 2).scale(1, 0.8, 0.5).translate(x!, y!, 0), "#ffffff")),
  )!;
}

// Many of one mark, each as plain as its own `fade` (0 to 1) and, within it, as each corner's own alpha.
function marks(geometry: BufferGeometry, alpha: (x: number, y: number) => number, count: number, colour = RAIN_COLOUR): { mesh: InstancedMesh; matrices: Float32Array; fades: Float32Array } {
  const at = geometry.getAttribute("position");
  geometry.setAttribute("color", new BufferAttribute(Float32Array.from({ length: at.count * 4 }, (_, k) => (k % 4 === 3 ? alpha(at.getX((k - 3) / 4), at.getY((k - 3) / 4)) : 1)), 4));
  const fade = new InstancedBufferAttribute(new Float32Array(count), 1).setUsage(DynamicDrawUsage);
  geometry.setAttribute("fade", fade);
  const material = new MeshBasicMaterial({ color: colour, vertexColors: true, transparent: true, depthWrite: false });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nattribute float fade;\nvarying float vFade;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvFade = fade;");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vFade;").replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.a *= vFade;");
  };
  material.customProgramCacheKey = () => "little-forest-rain";
  const mesh = new InstancedMesh(geometry, material, count);
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.frustumCulled = false;
  const matrices = mesh.instanceMatrix.array as Float32Array;
  for (let k = 0; k < count; k += 1) for (let one = 0; one < 16; one += 5) matrices[k * 16 + one] = 1;
  return { mesh, matrices, fades: fade.array as Float32Array };
}

// The cloud's own light, thinning toward its outline, so it has no hard edge.
function cloudMaterial(): MeshLambertMaterial {
  const material = new MeshLambertMaterial({ vertexColors: true, transparent: true });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>\ndiffuseColor.a *= smoothstep(0.0, ${CLOUD_SOFT.toFixed(2)}, normal.z);`);
  };
  material.color.setScalar(CLOUD_LIGHTER);
  material.customProgramCacheKey = () => "little-forest-cloud";
  return material;
}

// The sun's own glow, in its own colours: paler toward the middle, thinning at its rim.
function sunMaterial(pales: number): MeshLambertMaterial {
  const pale = { value: pales };
  const material = new MeshLambertMaterial({ vertexColors: true, transparent: true, depthTest: false, depthWrite: false });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.pale = pale;
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float pale;")
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>\ndiffuseColor.a *= smoothstep(0.0, ${SUN_SOFT}, normal.z);`)
      .replace("#include <opaque_fragment>", `outgoingLight = mix(diffuseColor.rgb, vec3(1.0, 0.95, 0.72), pale * pow(max(normal.z, 0.0), 10.0));\n#include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => "little-forest-sun";
  return material;
}

// Draws the clouds and the sun from the art factory's assets, given the kinds, and lands the rain on the land's surface, the water's
// where it stands, given its height at (x, z) in cells from the map's middle.
export function buildWeather(kinds?: Pick<ArtKinds, "geometry" | "draw">, surface: (x: number, z: number) => number = () => 0): Weather {
  const group = new Group();
  const azimuth = (AZIMUTH_DEGREES * Math.PI) / 180;
  const right = new Vector3(Math.cos(azimuth), 0, -Math.sin(azimuth));
  const away = new Vector3(-Math.sin(azimuth), 0, -Math.cos(azimuth));

  // Each cloud by its middle, its front (+z) turned to the camera; the asset leans back to the camera's height by itself.
  const front = (kinds?.geometry(CLOUD_KIND, "default", cloudGeometry) ?? cloudGeometry()).clone().center();
  const clouds = new Group();
  const cloudAt: Vector3[] = [];
  for (const [across, up] of CLOUDS) {
    const cloud = new Mesh(front, cloudMaterial());
    cloud.rotation.y = azimuth;
    // Over the rain, which falls from under it.
    cloud.renderOrder = 3;
    clouds.add(cloud);
    cloudAt.push(new Vector3(0, CLOUD_HEIGHT, 0).addScaledVector(right, across).addScaledVector(away, up));
  }

  // A drop is a streak standing square to the camera's side, brightest just over its foot, thinning up to nothing.
  const streak = new PlaneGeometry(2 * STREAK_HALF, STREAK_LONG, 2, 2).translate(0, STREAK_LONG / 2, 0);
  const streakAt = streak.getAttribute("position");
  for (let k = 0; k < streakAt.count; k += 1) if (Math.abs(streakAt.getY(k) - STREAK_LONG / 2) < 1e-6) streakAt.setY(k, STREAK_LONG * 0.18);
  const { mesh: drops, matrices, fades } = marks(streak, (x, y) => (Math.abs(x) > 1e-6 || y > STREAK_LONG * 0.9 ? 0 : y < 1e-6 ? 0.3 : 0.95), DROPS);
  streak.rotateY(azimuth);
  drops.renderOrder = 2;
  // And its ring, a soft line spreading flat on the ground.
  const ring = new RingGeometry(0.55, 1, 10, 2);
  const { mesh: rings, matrices: ringMatrices, fades: ringFades } = marks(ring, (x, y) => (Math.abs(Math.hypot(x, y) - 0.775) < 0.01 ? 0.6 : 0), DROPS);
  ring.rotateX(-Math.PI / 2);
  rings.renderOrder = 1;

  // Where each drop falls, scattered evenly over a square of the ground (a low-discrepancy spread, the same every time) that
  // repeats over the whole map, so as she walks the rain stays where it falls, and moved on together from one fall to the next,
  // so no spot is rained on twice running; and how far through its fall it starts.
  const side = 2 * RAIN_REACH;
  const dropPhase = Float32Array.from({ length: DROPS }, (_, k) => (k * 0.618034) % 1);
  // Which fall each drop is in, where it will land, and where it landed last: x, height and z.
  const falls = new Float64Array(DROPS).fill(-1);
  const landing = new Float32Array(DROPS * 3);
  const landed = new Float32Array(DROPS * 3);
  // The repeat of `at` nearest `middle`.
  const near = (at: number, middle: number): number => at + side * Math.round((middle - at) / side);
  const toward = towardCamera().multiplyScalar(RING_NEARER);
  group.add(clouds, drops, rings);

  // Draws the rain, `thick` of it (0 to 1): the last of the drops come in, each fading up, only as it thickens.
  function rain(seconds: number, thick: number, looking: Looking): void {
    const top = DROP_TOP + (looking.y ?? 0);
    drops.count = Math.min(DROPS, Math.ceil(DROPS * thick * 1.25));
    let ringed = 0;
    for (let k = 0; k < drops.count; k += 1) {
      const gone = dropPhase[k]! + (seconds * FALL_SPEED) / CLOUD_HEIGHT;
      const fall = Math.floor(gone);
      const through = gone - fall;
      const x = near(side * ((k * 0.754877666 + fall * 0.618034) % 1), looking.x);
      const z = near(side * ((k * 0.569840291 + fall * 0.41421356) % 1), looking.z);
      const own = k * 3;
      if (falls[k] !== fall || Math.abs(landing[own]! - x) > 1 || Math.abs(landing[own + 2]! - z) > 1) {
        // A drop just come has landed nowhere yet.
        if (falls[k] === fall - 1) landed.set(landing.subarray(own, own + 3), own);
        else if (falls[k] !== fall) landed[own + 1] = NaN;
        falls[k] = fall;
        landing[own] = x;
        landing[own + 1] = surface(x, z);
        landing[own + 2] = z;
      }
      const foot = landing[own + 1]!;
      const shown = Math.min(1, (thick * 1.25 - k / DROPS) * 4);
      matrices[k * 16 + 5] = 0.75 + 0.5 * dropPhase[k]!;
      matrices[k * 16 + 12] = x;
      matrices[k * 16 + 13] = foot + Math.max(0, top - foot) * (1 - through);
      matrices[k * 16 + 14] = z;
      fades[k] = shown * Math.min(1, through * 5);
      if (through >= RING_LASTS || Number.isNaN(landed[own + 1]!)) continue;
      const age = through / RING_LASTS;
      const to = ringed * 16;
      ringMatrices[to] = ringMatrices[to + 5] = ringMatrices[to + 10] = RING_WIDE * (0.2 + 0.8 * Math.sqrt(age));
      ringMatrices[to + 12] = landed[own]! + toward.x;
      ringMatrices[to + 13] = landed[own + 1]! + toward.y;
      ringMatrices[to + 14] = landed[own + 2]! + toward.z;
      ringFades[ringed] = shown * (1 - age);
      ringed += 1;
    }
    rings.count = ringed;
    for (const { instanceMatrix, geometry } of [drops, rings]) instanceMatrix.needsUpdate = geometry.getAttribute("fade").needsUpdate = true;
  }

  // The sun: its face and its rays behind it, square to the camera by the asset's own lean, about the middle of its face.
  const sun = new Group();
  const face = new Group();
  const [towards, up] = [towardCamera(), towardCamera().cross(right)];
  const sunAt = right.clone().multiplyScalar(SUN_AT[0]).addScaledVector(up, SUN_AT[1]);
  // Along the camera's own line, which moves it nowhere on her screen, up to the height of the clouds.
  sunAt.addScaledVector(towards, (CLOUD_HEIGHT - sunAt.y) / towards.y);
  const plain = () => coloured(new CircleGeometry(3, 28).rotateX((-ELEVATION_DEGREES * Math.PI) / 180), "#f7d45c");
  const made = kinds?.draw(SUN_KIND, "default", 1, plain, new Texture());
  const disc = (made?.geometry ?? plain()).clone();
  disc.computeBoundingBox();
  const middle = disc.boundingBox!.getCenter(new Vector3());
  const rays = (made?.userData.parts as Record<string, InstancedMesh> | undefined)?.rays?.geometry;
  for (const geometry of rays === undefined ? [disc] : [rays.clone(), disc]) {
    const mesh = new Mesh(geometry.translate(-middle.x, -middle.y, -middle.z), sunMaterial(geometry === disc ? FACE_PALES : RAYS_PALE));
    // Over its own light, and under the clouds that part before it.
    mesh.renderOrder = 2;
    face.add(mesh);
  }
  face.rotation.y = azimuth;
  face.scale.setScalar(SUN_DRAWN);
  const turning = rays === undefined ? undefined : face.children[0]!;
  // The way it faces, in its own frame: what its rays turn about.
  const facing = new Vector3(0, Math.sin((ELEVATION_DEGREES * Math.PI) / 180), Math.cos((ELEVATION_DEGREES * Math.PI) / 180));

  // A shaft of its light widens as it goes, plainest down its middle, and thins to nothing at its sides and its far end.
  const shaft = new PlaneGeometry(1, 1, 6, 8).translate(0, 0.5, 0);
  const shaftAt = shaft.getAttribute("position");
  const widens = (y: number): number => 0.06 + 0.94 * y;
  for (let k = 0; k < shaftAt.count; k += 1) shaftAt.setX(k, shaftAt.getX(k) * widens(shaftAt.getY(k)));
  const across = (x: number, y: number): number => Math.max(0, 1 - Math.abs((2 * x) / widens(y)));
  const { mesh: shafts, fades: shaftFades } = marks(shaft, (x, y) => ease(across(x, y)) * Math.min(1, 0.35 + y * 5) * (1 - y) ** 0.8, SHAFTS.length, SHAFT_COLOUR);
  Object.assign(shafts.material, { blending: AdditiveBlending, depthTest: false });
  shafts.renderOrder = 1;
  const square = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(right, up, towards));
  const [shaftMatrix, shaftTurn, shaftSize, still, straightOut] = [new Matrix4(), new Quaternion(), new Vector3(), new Vector3(), new Vector3(0, 0, 1)];
  sun.add(shafts, face);
  group.add(sun);

  // Draws the shafts, this full of light (0 to 1), each swaying and brightening a little in its own slow time.
  function shine(seconds: number, full: number): void {
    SHAFTS.forEach(([turn, wide, bright], k) => {
      shaftTurn.setFromAxisAngle(straightOut, Math.PI + ((turn + 1.5 * Math.sin(seconds * 0.5 + k * 1.7)) * Math.PI) / 180).premultiply(square);
      shafts.setMatrixAt(k, shaftMatrix.compose(still, shaftTurn, shaftSize.set(wide, SHAFT_LONG, 1)));
      shaftFades[k] = full * bright * (1 + 0.2 * Math.sin(seconds * 0.9 + k * 2.4));
    });
    shafts.instanceMatrix.needsUpdate = shafts.geometry.getAttribute("fade").needsUpdate = true;
  }

  let overcast = 0;
  let shining = 0;
  let sunshine = 0;
  // Seconds the sun has still to stay out: set by the rain, spent under a clear sky.
  let sunLeft = 0;
  let last: number | undefined;

  function update(seconds: number, raining: boolean, looking: Looking = { x: 0, z: 0 }, night = 0): void {
    clouds.position.set(looking.x, looking.y ?? 0, looking.z);
    const passed = last === undefined ? 0 : Math.min(0.1, Math.max(0, seconds - last));
    const step = passed / GATHER_SECONDS;
    last = seconds;
    overcast = Math.min(1, Math.max(0, overcast + (raining ? step : -step)));
    shining = Math.min(1, Math.max(0, shining + (!raining && sunLeft > 0 && night === 0 ? step : -step)));
    // Rain just come shows at once, thin, and gathers from there.
    if (raining && overcast === 0) overcast = 0.01;
    sunLeft = raining ? SUN_OUT_SECONDS : Math.max(0, sunLeft - passed);

    clouds.visible = drops.visible = rings.visible = overcast > 0;
    if (clouds.visible) {
      clouds.children.forEach((cloud, k) => {
        const come = ease(Math.min(1, Math.max(0, overcast * (1 + 5 * CLOUD_AFTER) - CLOUD_TURNS[k]! * CLOUD_AFTER)));
        // In its place it drifts a little from side to side, and swells and sinks as slowly.
        cloud.position.copy(cloudAt[k]!).addScaledVector(away, CLOUD_DRIFTS * (1 - come)).addScaledVector(right, Math.sin(seconds * 0.15 + k) * 0.3);
        cloud.scale.setScalar(CLOUDS[k]![2] * (0.7 + 0.3 * come));
        // Every other one the other way round, so no two side by side are alike.
        if (k % 2 === 1) cloud.scale.x *= -1;
        cloud.scale.y *= 1 + 0.02 * Math.sin(seconds * 0.5 + k * 1.9);
        ((cloud as Mesh).material as MeshLambertMaterial).opacity = come;
      });
      rain(seconds, overcast, looking);
    }

    sun.visible = shining > 0;
    const come = ease(shining);
    // The light comes with the sun, a little ahead of it, and thins away while the sun is still out.
    sunshine = (1 - (1 - shining) ** 2) * (1 - ease(Math.min(1, Math.max(0, (SUN_OUT_SECONDS - sunLeft - SHINES_FOR) / SHINE_THINS))));
    shafts.visible = sunshine > 0;
    if (!sun.visible) return;
    sun.position.set(looking.x, looking.y ?? 0, looking.z).add(sunAt).addScaledVector(up, SUN_DRIFTS * (1 - come));
    sun.scale.setScalar(1);
    for (const mesh of face.children) ((mesh as Mesh).material as MeshLambertMaterial).opacity = come;
    turning?.quaternion.setFromAxisAngle(facing, seconds * SUN_TURNS);
    if (shafts.visible) shine(seconds, sunshine);
  }

  update(0, false);
  return {
    group,
    clouds,
    drops,
    rings,
    sun,
    face,
    shafts,
    get overcast() {
      return overcast;
    },
    get sunshine() {
      return sunshine;
    },
    update,
    busy: () => overcast > 0 || shining > 0 || sunLeft > 0,
  };
}
