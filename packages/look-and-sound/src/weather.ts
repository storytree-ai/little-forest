import {
  CircleGeometry,
  ConeGeometry,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshToonMaterial,
  Quaternion,
  Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import { AZIMUTH_DEGREES, ELEVATION_DEGREES } from "./meadow-stage.ts";

// The forest's weather as seen: while it rains, puffy clouds drift across the whole sky and rain streaks fall over all
// the forest in sight; while the sun shines, a big warm sun beams down and a warm light lies over all the ground. It
// gathers in and clears away over a moment as the weather comes and goes, so cause and effect are plain; what lasts is
// in the meadow (wetter, greener, drier ground).

// How long the weather takes to gather in, or to clear, in seconds.
export const GATHER_SECONDS = 0.6;
// How far either way of the forest's middle the rain falls and the warm light lies, in cells: past the ground the
// camera shows (about 12 cells either way at any screen shape).
const REACH = 15;
// How high the clouds float and the rain falls from, and the sun, in cells.
const CLOUD_HEIGHT = 6;
const SUN_HEIGHT = 7;
const DROPS = 420;
const FALL_SPEED = 7;
// Where the clouds float (x, z from the forest's middle), and how big each is: a band across the top of the screen,
// so they hide little of the forest while the rain falls over all of it.
const CLOUDS: ReadonlyArray<readonly [number, number, number]> = [
  [-3.6, 2.2, 1.5],
  [-0.3, -1.5, 1.3],
  [2.6, -3.8, 1.5],
  [-4.1, 5.5, 1.2],
  [6.6, -4.2, 1.3],
  [-0.3, 1, 1.1],
  [2.6, -1.2, 1.2],
];

export type Sky = "clear" | "rain" | "sun";

export interface Weather {
  readonly group: Group;
  readonly clouds: Group;
  readonly drops: InstancedMesh;
  readonly sun: Group;
  readonly glow: Mesh;
  // Draws the weather at this many seconds of real time, under the forest's sky now.
  update(seconds: number, sky: Sky): void;
  // Whether anything is showing, so the drawing must go on between the meadow's ticks.
  busy(): boolean;
}

export function buildWeather(_meadowSize: number): Weather {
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
  for (const [x, z, size] of CLOUDS) {
    const cloud = new Mesh(puffs, cloudColour);
    cloud.position.set(x, CLOUD_HEIGHT, z);
    clouds.add(cloud);
    cloudSize.push(size);
  }
  const drops = new InstancedMesh(new ConeGeometry(0.05, 0.42, 4).rotateX(Math.PI), new MeshBasicMaterial({ color: "#6fb6ef" }), DROPS);
  drops.frustumCulled = false;
  // Where each drop falls, scattered evenly over the forest (a low-discrepancy spread, the same every time), and how
  // far through its fall it starts.
  const dropX = Float32Array.from({ length: DROPS }, (_, k) => -REACH + 2 * REACH * ((k * 0.754877666) % 1));
  const dropZ = Float32Array.from({ length: DROPS }, (_, k) => -REACH + 2 * REACH * ((k * 0.569840291) % 1));
  const dropPhase = Float32Array.from({ length: DROPS }, (_, k) => (k * 0.618034) % 1);
  // Under the rain the whole forest's light cools and dims a little.
  const greyness = new MeshBasicMaterial({ color: "#56677a", transparent: true, opacity: 0, depthWrite: false });
  const grey = new Mesh(new CircleGeometry(REACH * Math.SQRT2, 40).rotateX(-Math.PI / 2), greyness);
  grey.position.y = 0.14;
  group.add(clouds, drops, grey);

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
  const azimuth = (AZIMUTH_DEGREES * Math.PI) / 180;
  const toCamera = new Vector3(Math.cos(elevation) * Math.sin(azimuth), Math.sin(elevation), Math.cos(elevation) * Math.cos(azimuth));
  sun.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), toCamera);
  sun.position.set(5.4, SUN_HEIGHT, -4);
  const warmth = new MeshBasicMaterial({ color: "#ffe066", transparent: true, opacity: 0, depthWrite: false });
  const glow = new Mesh(new CircleGeometry(REACH * Math.SQRT2, 40).rotateX(-Math.PI / 2), warmth);
  glow.position.y = 0.14;
  group.add(sun, glow);

  let raining = 0;
  let shining = 0;
  let last: number | undefined;
  const matrix = new Matrix4();
  const at = new Vector3();
  const upright = new Quaternion();
  const one = new Vector3(1, 1, 1);

  function update(seconds: number, sky: Sky): void {
    const step = last === undefined ? 0 : Math.min(0.1, Math.max(0, seconds - last)) / GATHER_SECONDS;
    last = seconds;
    raining = Math.min(1, Math.max(0, raining + (sky === "rain" ? step : -step)));
    shining = Math.min(1, Math.max(0, shining + (sky === "sun" ? step : -step)));
    // A sky just chosen shows at once, small, and gathers from there.
    if (sky === "rain" && raining === 0) raining = 0.01;
    if (sky === "sun" && shining === 0) shining = 0.01;

    clouds.visible = drops.visible = grey.visible = raining > 0;
    if (clouds.visible) {
      greyness.opacity = 0.16 * raining;
      clouds.children.forEach((cloud, k) => {
        cloud.scale.setScalar(cloudSize[k]! * (0.4 + 0.6 * raining));
        cloud.position.x = CLOUDS[k]![0] + Math.sin(seconds * 0.15 + k) * 0.4;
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
      warmth.opacity = 0.22 * shining;
    }
  }

  update(0, "clear");
  return {
    group,
    clouds,
    drops,
    sun,
    glow,
    update,
    busy: () => raining > 0 || shining > 0,
  };
}
