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

// Her rain and sun as seen: when the spirit rains, a puffy cloud gathers over the spot and rain streaks fall from it;
// when it shines, a warm sun beams over the spot and a warm disc of light lies on the ground. Each shows for a moment
// and goes, so cause and effect are immediate; what lasts is in the meadow (wetter, greener, drier ground). The
// newest act shows; there is one cloud and one sun, never a crowd of them.

// How long rain or sun shows, in seconds.
export const WEATHER_SECONDS = 2.5;
// How high the cloud and the sun float, in cells, and how wide the rain falls and the warm disc lies.
const SKY = 2.6;
const REACH = 1.6;
const DROPS = 28;
const FALL_SPEED = 3.2;
// A moment to gather and to clear, in seconds.
const GATHER = 0.3;

export interface Weather {
  readonly group: Group;
  readonly cloud: Group;
  readonly drops: InstancedMesh;
  readonly sun: Group;
  readonly glow: Mesh;
  rain(x: number, y: number, seconds: number): void;
  shine(x: number, y: number, seconds: number): void;
  // Draws the weather at this many seconds of real time.
  update(seconds: number): void;
  // Whether anything is showing, so the drawing must go on between the meadow's ticks.
  busy(seconds: number): boolean;
}

export function buildWeather(meadowSize: number): Weather {
  const half = meadowSize / 2;
  const group = new Group();

  const cloud = new Group();
  const puffs = mergeGeometries(
    [
      [0, 0, 0, 0.62],
      [0.55, -0.08, 0.1, 0.45],
      [-0.55, -0.1, -0.05, 0.48],
      [0.2, 0.25, -0.2, 0.42],
      [-0.2, 0.2, 0.25, 0.4],
    ].map(([x, y, z, r]) => new IcosahedronGeometry(r, 1).translate(x!, y!, z!)),
  );
  cloud.add(new Mesh(puffs, new MeshToonMaterial({ color: "#f4f7fb" })));
  const drops = new InstancedMesh(new ConeGeometry(0.035, 0.28, 4).rotateX(Math.PI), new MeshBasicMaterial({ color: "#6fb6ef" }), DROPS);
  drops.frustumCulled = false;
  // Where each drop falls, around the cloud's middle, and how far through its fall it starts.
  const dropX = Float32Array.from({ length: DROPS }, (_, k) => Math.cos(k * 2.4) * REACH * Math.sqrt((k + 0.5) / DROPS));
  const dropZ = Float32Array.from({ length: DROPS }, (_, k) => Math.sin(k * 2.4) * REACH * Math.sqrt((k + 0.5) / DROPS));
  const dropPhase = Float32Array.from({ length: DROPS }, (_, k) => (k * 0.618) % 1);
  group.add(cloud, drops);

  // The sun faces the fixed camera: a round yellow face with rays about it.
  const sun = new Group();
  const face = new Mesh(new CircleGeometry(0.45, 20), new MeshBasicMaterial({ color: "#ffd23f" }));
  const rays = mergeGeometries(
    Array.from({ length: 10 }, (_, k) => {
      const turn = (k * Math.PI * 2) / 10;
      return new ConeGeometry(0.1, 0.3, 3).translate(0, 0.65, 0).rotateZ(turn);
    }),
  );
  const halo = new Mesh(rays, new MeshBasicMaterial({ color: "#ffb02e" }));
  sun.add(halo, face);
  const elevation = (ELEVATION_DEGREES * Math.PI) / 180;
  const azimuth = (AZIMUTH_DEGREES * Math.PI) / 180;
  const toCamera = new Vector3(Math.cos(elevation) * Math.sin(azimuth), Math.sin(elevation), Math.cos(elevation) * Math.cos(azimuth));
  sun.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), toCamera);
  const glow = new Mesh(new CircleGeometry(REACH + 0.4, 28).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: "#ffe066", transparent: true, opacity: 0.35, depthWrite: false }));
  group.add(sun, glow);

  let rainAt = { x: 0, y: 0, seconds: -Infinity };
  let shineAt = { x: 0, y: 0, seconds: -Infinity };
  const matrix = new Matrix4();
  const at = new Vector3();
  const upright = new Quaternion();
  const one = new Vector3(1, 1, 1);

  // How far through its show an act is at this time: its size, gathering in and clearing away; 0 when not showing.
  function shown(since: number): number {
    if (since < 0 || since > WEATHER_SECONDS) return 0;
    return Math.min(1, since / GATHER, (WEATHER_SECONDS - since) / GATHER);
  }

  function update(seconds: number): void {
    const raining = seconds - rainAt.seconds;
    const cloudSize = shown(raining);
    cloud.visible = drops.visible = cloudSize > 0;
    if (cloud.visible) {
      cloud.position.set(rainAt.x - half, SKY, rainAt.y - half);
      cloud.scale.setScalar(0.4 + 0.6 * cloudSize);
      for (let k = 0; k < DROPS; k += 1) {
        const fall = (dropPhase[k]! + (raining * FALL_SPEED) / SKY) % 1;
        drops.setMatrixAt(k, matrix.compose(at.set(rainAt.x - half + dropX[k]!, (SKY - 0.3) * (1 - fall), rainAt.y - half + dropZ[k]!), upright, one));
      }
      drops.instanceMatrix.needsUpdate = true;
    }

    const shining = seconds - shineAt.seconds;
    const sunSize = shown(shining);
    sun.visible = glow.visible = sunSize > 0;
    if (sun.visible) {
      sun.position.set(shineAt.x - half, SKY, shineAt.y - half);
      sun.scale.setScalar(0.4 + 0.6 * sunSize);
      halo.rotation.z = shining * 0.8;
      glow.position.set(shineAt.x - half, 0.14, shineAt.y - half);
      glow.scale.setScalar(sunSize);
    }
  }

  update(0);
  return {
    group,
    cloud,
    drops,
    sun,
    glow,
    rain(x, y, seconds) {
      rainAt = { x, y, seconds };
    },
    shine(x, y, seconds) {
      shineAt = { x, y, seconds };
    },
    update,
    busy: (seconds) => shown(seconds - rainAt.seconds) > 0 || shown(seconds - shineAt.seconds) > 0,
  };
}
