import {
  type BufferGeometry,
  CircleGeometry,
  ConeGeometry,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshToonMaterial,
  Quaternion,
  RingGeometry,
  Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import { SHOWER_FULL, SHOWER_REACH } from "@little-forest/meadow/meadow";

import { AZIMUTH_DEGREES, ELEVATION_DEGREES } from "./meadow-stage.ts";

// Her rain as seen (ADR-0040 D2): where she danced for it, puffy clouds gather and rain streaks fall on the ground near
// there, just as far as it wets, in a soft pool of grey light; everywhere else the forest lies in its sun, so she sees
// where it is raining and where it is not. The sun is the default weather (ADR-0041 D4), so a clear sky is simply the
// forest in its low sun; but as the rain stops the sun is seen to come back out, a big warm sun with a warm light over
// the ground it rained on, and then keeps out of the way. Each gathers in and clears away over a moment, so cause and
// effect are plain; what lasts is in the meadow (wetter, greener, drier ground).

// How long the weather takes to gather in, or to clear, in seconds.
export const GATHER_SECONDS = 0.6;
// How long the sun stays out in sight once the rain has stopped, in seconds: while the wet draws back most plainly.
export const SUN_OUT_SECONDS = 12;
// How high the clouds float and the rain falls from, and the sun, in cells.
const CLOUD_HEIGHT = 6;
const SUN_HEIGHT = 7;
// And where the sun hangs from what the camera looks at, in cells: high in the top-right of the screen.
const [SUN_RIGHT, SUN_BACK] = [5.4, -4];
const DROPS = 220;
const FALL_SPEED = 7;
// How quickly the shower drifts to where she next dances for rain, a share of the way a second (eased).
const DRIFT = 2.5;
// Where the clouds float over the shower, in cells to the screen's right of its middle and away up it, and how big each
// is: over the top of the rain on her screen, so they hide neither her nor much of the ground it falls on.
const CLOUDS: ReadonlyArray<readonly [number, number, number]> = [
  [-3, -0.4, 1.2],
  [-1.5, 0.8, 1.3],
  [0.1, -0.3, 1.5],
  [1.7, 0.9, 1.3],
  [3.1, -0.3, 1.2],
];

export interface Weather {
  readonly group: Group;
  readonly clouds: Group;
  readonly drops: InstancedMesh;
  readonly grey: Mesh;
  readonly sun: Group;
  readonly glow: Mesh;
  // Draws the weather at this many seconds of real time, raining round this point (from the meadow's middle), or clear;
  // the sun in the sky over what the camera looks at (the middle, unless told).
  update(seconds: number, shower: { readonly x: number; readonly z: number } | undefined, looking?: { readonly x: number; readonly z: number }): void;
  // Whether anything is showing, so the drawing must go on between the meadow's ticks.
  busy(): boolean;
}

// A disc of light as wide as her rain, whole out to SHOWER_FULL and fading to nothing at SHOWER_REACH.
function pool(): BufferGeometry {
  const disc = new RingGeometry(0, SHOWER_REACH, 40, 10).rotateX(-Math.PI / 2);
  const position = disc.getAttribute("position");
  const colour: number[] = [];
  for (let k = 0; k < position.count; k += 1) {
    const t = Math.min(1, Math.max(0, (SHOWER_REACH - Math.hypot(position.getX(k), position.getZ(k))) / (SHOWER_REACH - SHOWER_FULL)));
    colour.push(1, 1, 1, t * t * (3 - 2 * t));
  }
  return disc.setAttribute("color", new Float32BufferAttribute(colour, 4));
}

export function buildWeather(): Weather {
  const group = new Group();
  // What lies where it rains: the clouds, the drops and the light on the ground.
  const here = new Group();
  group.add(here);

  const puffs = mergeGeometries(
    [
      [0, 0, 0, 0.62],
      [0.55, -0.08, 0.1, 0.45],
      [-0.55, -0.1, -0.05, 0.48],
      [0.2, 0.25, -0.2, 0.42],
      [-0.2, 0.2, 0.25, 0.4],
    ].map(([x, y, z, r]) => new IcosahedronGeometry(r, 1).translate(x!, y!, z!)),
  );
  const cloudColour = new MeshToonMaterial({ color: "#e9eef4", transparent: true, opacity: 0.9 });
  const clouds = new Group();
  const cloudSize: number[] = [];
  const azimuth = (AZIMUTH_DEGREES * Math.PI) / 180;
  const cloudX: number[] = [];
  for (const [right, away, size] of CLOUDS) {
    const cloud = new Mesh(puffs, cloudColour);
    cloud.position.set(right * Math.cos(azimuth) - away * Math.sin(azimuth), CLOUD_HEIGHT, -right * Math.sin(azimuth) - away * Math.cos(azimuth));
    clouds.add(cloud);
    cloudX.push(cloud.position.x);
    cloudSize.push(size);
  }
  const drops = new InstancedMesh(new ConeGeometry(0.05, 0.42, 4).rotateX(Math.PI), new MeshBasicMaterial({ color: "#6fb6ef" }), DROPS);
  drops.frustumCulled = false;
  // Where each drop falls, scattered evenly over the shower (a low-discrepancy spread, the same every time), and how far
  // through its fall it starts.
  const dropTurn = (k: number): number => 2 * Math.PI * ((k * 0.754877666) % 1);
  const dropAway = (k: number): number => 0.98 * SHOWER_REACH * Math.sqrt((k * 0.569840291) % 1);
  const dropX = Float32Array.from({ length: DROPS }, (_, k) => dropAway(k) * Math.cos(dropTurn(k)));
  const dropZ = Float32Array.from({ length: DROPS }, (_, k) => dropAway(k) * Math.sin(dropTurn(k)));
  const dropPhase = Float32Array.from({ length: DROPS }, (_, k) => (k * 0.618034) % 1);
  // Under the rain the light cools and dims: laid over everything there, hills and hollows alike (no depth test), and
  // under the clouds.
  const greyness = new MeshBasicMaterial({ color: "#56677a", vertexColors: true, transparent: true, opacity: 0, depthWrite: false, depthTest: false });
  const wide = pool();
  const grey = new Mesh(wide, greyness);
  grey.renderOrder = 1;
  for (const cloud of clouds.children) cloud.renderOrder = 2;
  here.add(clouds, drops, grey);

  // The sun faces the fixed camera: a round yellow face with rays about it, high in the top-right of the screen.
  const sun = new Group();
  const face = new Mesh(new CircleGeometry(1.1, 28), new MeshBasicMaterial({ color: "#ffd23f" }));
  const rays = mergeGeometries(
    Array.from({ length: 12 }, (_, k) => {
      const turn = (k * Math.PI * 2) / 12;
      return new ConeGeometry(0.24, 0.7, 3).translate(0, 1.6, 0).rotateZ(turn);
    }),
  );
  const halo = new Mesh(rays, new MeshBasicMaterial({ color: "#ffb02e" }));
  sun.add(halo, face);
  const elevation = (ELEVATION_DEGREES * Math.PI) / 180;
  const toCamera = new Vector3(Math.cos(elevation) * Math.sin(azimuth), Math.sin(elevation), Math.cos(elevation) * Math.cos(azimuth));
  sun.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), toCamera);
  const warmth = new MeshBasicMaterial({ color: "#ffe066", vertexColors: true, transparent: true, opacity: 0, depthWrite: false, depthTest: false });
  const glow = new Mesh(wide, warmth);
  glow.renderOrder = 1;
  group.add(sun);
  here.add(glow);

  let raining = 0;
  let shining = 0;
  // Seconds the sun has still to stay out: set by the rain, spent under a clear sky.
  let sunLeft = 0;
  let last: number | undefined;
  const matrix = new Matrix4();
  const at = new Vector3();
  const upright = new Quaternion();
  const one = new Vector3(1, 1, 1);

  function update(seconds: number, shower: { readonly x: number; readonly z: number } | undefined, looking: { readonly x: number; readonly z: number } = { x: 0, z: 0 }): void {
    sun.position.set(looking.x + SUN_RIGHT, SUN_HEIGHT, looking.z + SUN_BACK);
    const passed = last === undefined ? 0 : Math.min(0.1, Math.max(0, seconds - last));
    const step = passed / GATHER_SECONDS;
    last = seconds;
    if (shower !== undefined) {
      // A new shower gathers where she danced; one still falling drifts over to there.
      const drift = raining === 0 ? 1 : 1 - Math.exp(-DRIFT * passed);
      here.position.x += (shower.x - here.position.x) * drift;
      here.position.z += (shower.z - here.position.z) * drift;
    }
    raining = Math.min(1, Math.max(0, raining + (shower !== undefined ? step : -step)));
    shining = Math.min(1, Math.max(0, shining + (shower === undefined && sunLeft > 0 ? step : -step)));
    // Rain just come shows at once, small, and gathers from there.
    if (shower !== undefined && raining === 0) raining = 0.01;
    sunLeft = shower !== undefined ? SUN_OUT_SECONDS : Math.max(0, sunLeft - passed);

    clouds.visible = drops.visible = grey.visible = raining > 0;
    if (clouds.visible) {
      greyness.opacity = 0.3 * raining;
      clouds.children.forEach((cloud, k) => {
        cloud.scale.setScalar(cloudSize[k]! * (0.4 + 0.6 * raining));
        cloud.position.x = cloudX[k]! + Math.sin(seconds * 0.15 + k) * 0.4;
      });
      // The rain thickens as the clouds gather: only some of the drops fall at first.
      drops.count = Math.round(DROPS * raining);
      for (let k = 0; k < drops.count; k += 1) {
        const fall = (dropPhase[k]! + (seconds * FALL_SPEED) / CLOUD_HEIGHT) % 1;
        drops.setMatrixAt(k, matrix.compose(at.set(dropX[k]!, (CLOUD_HEIGHT - 0.5) * (1 - fall), dropZ[k]!), upright, one));
      }
      drops.instanceMatrix.needsUpdate = true;
    }

    sun.visible = glow.visible = shining > 0;
    if (sun.visible) {
      sun.scale.setScalar(0.4 + 0.6 * shining);
      halo.rotation.z = seconds * 0.4;
      warmth.opacity = 0.2 * shining;
    }
  }

  update(0, undefined);
  return {
    group,
    clouds,
    drops,
    grey,
    sun,
    glow,
    update,
    busy: () => raining > 0 || shining > 0 || sunLeft > 0,
  };
}
