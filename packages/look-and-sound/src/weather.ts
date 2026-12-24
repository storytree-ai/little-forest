import {
  CircleGeometry,
  ConeGeometry,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshToonMaterial,
  Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import { AZIMUTH_DEGREES, CELLS_ACROSS, ELEVATION_DEGREES } from "./meadow-stage.ts";

// The weather as seen, over the whole map (ADR-0043 D3): while it rains, streaks fall all over what she sees, puffy clouds
// hang along the top of her screen and the light greys (forest-mood.ts, by how overcast it is), wherever she walks. The sun
// is the weather a forest starts in, so a clear sky is simply the forest in its low sun; but as the rain stops the sun is
// seen to come back out, big and warm, and then keeps out of the way. The sky turns as she taps, in a moment, so cause and
// effect are plain; what lasts is in the meadow, and comes slowly (wetter, greener, drier ground).

// How long the weather takes to gather in, or to clear, in seconds.
export const GATHER_SECONDS = 0.6;
// How long the sun stays out in sight once the rain has stopped, in seconds: while the wet draws back most plainly.
export const SUN_OUT_SECONDS = 12;
// How high the clouds float and the rain falls from, and the sun, in cells.
const CLOUD_HEIGHT = 6;
const SUN_HEIGHT = 7;
// And where the sun hangs from what the camera looks at, in cells: high in the top-right of the screen.
const [SUN_RIGHT, SUN_BACK] = [5.4, -4];
// The rain falls over this many cells round what the camera looks at, either way: past every edge of her screen, on a tall
// one too.
export const RAIN_REACH = CELLS_ACROSS / 2 + 5;
const DROPS = 1100;
const FALL_SPEED = 7;
// Where the clouds float, in cells to the screen's right of what the camera looks at and away up it, and how big each is:
// along the top of her screen, so they hide neither her nor much of the ground.
const CLOUDS: ReadonlyArray<readonly [number, number, number]> = [
  [-6.2, 3.1, 1.3],
  [-3.4, 3.7, 1.5],
  [-0.6, 3.2, 1.3],
  [2.2, 3.8, 1.6],
  [5, 3.2, 1.3],
  [7.8, 3.7, 1.5],
];

export interface Weather {
  readonly group: Group;
  readonly clouds: Group;
  readonly drops: InstancedMesh;
  readonly sun: Group;
  // How far the rainy sky has drawn over, 0 clear to 1: how grey the light is.
  readonly overcast: number;
  // Draws the weather at this many seconds of real time, raining or clear, over what the camera looks at (in cells from the
  // map's middle, which it is unless told). By night (how far fallen, 0 to 1) no sun comes out after the rain.
  update(seconds: number, raining: boolean, looking?: { readonly x: number; readonly z: number }, night?: number): void;
  // Whether anything is showing, so the drawing must go on between the meadow's ticks.
  busy(): boolean;
}

export function buildWeather(): Weather {
  const group = new Group();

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
  // Where each drop falls, scattered evenly over a square of the ground (a low-discrepancy spread, the same every time) that
  // repeats over the whole map, so as she walks the rain stays where it falls; and how far through its fall it starts.
  const side = 2 * RAIN_REACH;
  const dropX = Float32Array.from({ length: DROPS }, (_, k) => side * ((k * 0.754877666) % 1));
  const dropZ = Float32Array.from({ length: DROPS }, (_, k) => side * ((k * 0.569840291) % 1));
  const dropPhase = Float32Array.from({ length: DROPS }, (_, k) => (k * 0.618034) % 1);
  const matrices = drops.instanceMatrix.array as Float32Array;
  for (let k = 0; k < DROPS; k += 1) for (let one = 0; one < 16; one += 5) matrices[k * 16 + one] = 1;
  // The repeat of `at` nearest `middle`.
  const near = (at: number, middle: number): number => at + side * Math.round((middle - at) / side);
  group.add(clouds, drops);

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
  group.add(sun);

  let overcast = 0;
  let shining = 0;
  // Seconds the sun has still to stay out: set by the rain, spent under a clear sky.
  let sunLeft = 0;
  let last: number | undefined;

  function update(seconds: number, raining: boolean, looking: { readonly x: number; readonly z: number } = { x: 0, z: 0 }, night = 0): void {
    sun.position.set(looking.x + SUN_RIGHT, SUN_HEIGHT, looking.z + SUN_BACK);
    clouds.position.set(looking.x, 0, looking.z);
    const passed = last === undefined ? 0 : Math.min(0.1, Math.max(0, seconds - last));
    const step = passed / GATHER_SECONDS;
    last = seconds;
    overcast = Math.min(1, Math.max(0, overcast + (raining ? step : -step)));
    shining = Math.min(1, Math.max(0, shining + (!raining && sunLeft > 0 && night === 0 ? step : -step)));
    // Rain just come shows at once, thin, and gathers from there.
    if (raining && overcast === 0) overcast = 0.01;
    sunLeft = raining ? SUN_OUT_SECONDS : Math.max(0, sunLeft - passed);

    clouds.visible = drops.visible = overcast > 0;
    if (clouds.visible) {
      clouds.children.forEach((cloud, k) => {
        cloud.scale.setScalar(cloudSize[k]! * (0.4 + 0.6 * overcast));
        cloud.position.x = cloudX[k]! + Math.sin(seconds * 0.15 + k) * 0.4;
      });
      // The rain thickens as the clouds gather: only some of the drops fall at first.
      drops.count = Math.round(DROPS * overcast);
      for (let k = 0; k < drops.count; k += 1) {
        const fall = (dropPhase[k]! + (seconds * FALL_SPEED) / CLOUD_HEIGHT) % 1;
        matrices[k * 16 + 12] = near(dropX[k]!, looking.x);
        matrices[k * 16 + 13] = (CLOUD_HEIGHT - 0.5) * (1 - fall);
        matrices[k * 16 + 14] = near(dropZ[k]!, looking.z);
      }
      drops.instanceMatrix.needsUpdate = true;
    }

    sun.visible = shining > 0;
    if (sun.visible) {
      sun.scale.setScalar(0.4 + 0.6 * shining);
      halo.rotation.z = seconds * 0.4;
    }
  }

  update(0, false);
  return {
    group,
    clouds,
    drops,
    sun,
    get overcast() {
      return overcast;
    },
    update,
    busy: () => overcast > 0 || shining > 0 || sunLeft > 0,
  };
}
