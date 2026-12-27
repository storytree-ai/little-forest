import { CircleGeometry, Color, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, Quaternion, Shape, ShapeGeometry, Vector3 } from "three";

import type { TimeOfDay } from "@little-forest/meadow/day";

import { moodLevel, nightfall } from "./forest-mood.ts";
import { AZIMUTH_DEGREES, ELEVATION_DEGREES } from "./meadow-stage.ts";

// The night sky (ADR-0044 D6, ADR-0048 D1): for the short night a crescent moon hangs high in the corner, and a few
// stars twinkle softly along the top of her screen, so night is plainly night, and friendly. The stars are out only over a
// forest that is well: a sick one's night has the moon alone. Rain clouds hide them all. They glow by themselves, whatever
// the light on the ground.

const HEIGHT = 7;
const STARS = 16;
const FADE_CLOUDS = 0.5;
// Along the top of the screen, in cells to its right and up it from its middle: where the moon hangs, and the band of stars.
const MOON = [6.6, 4.9] as const;
// How far down the screen an event's bars push it, in cells.
const LOWER = 0.9;
const [BAND_LEFT, BAND_WIDE, BAND_LOW, BAND_HIGH] = [-8, 13, 4, 6.4];

export interface NightSky {
  readonly group: Group;
  readonly moon: Group;
  readonly stars: InstancedMesh;
  // Draws it at this many seconds of real time, this time of day, over a forest of this health and this much of a rainy sky
  // (0 to 1), above what the camera looks at; as big and as high on the screen however much `nearer` an event brings the camera, and
  // `lower` down it, 0 to 1, clear of the event's bars.
  update(seconds: number, time: TimeOfDay, health: number, overcast: number, looking?: { readonly x: number; readonly y?: number; readonly z: number }, nearer?: number, lower?: number): void;
}

export function buildNightSky(): NightSky {
  const group = new Group();
  const [elevation, azimuth] = [(ELEVATION_DEGREES * Math.PI) / 180, (AZIMUTH_DEGREES * Math.PI) / 180];
  const toCamera = new Vector3(Math.cos(elevation) * Math.sin(azimuth), Math.sin(elevation), Math.cos(elevation) * Math.cos(azimuth));
  const right = new Vector3(Math.cos(azimuth), 0, -Math.sin(azimuth));
  const up = toCamera.clone().cross(right);
  const facing = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(right, up, toCamera));
  // The point HEIGHT over the ground seen there on the screen.
  const onScreen = (x: number, y: number): Vector3 => {
    const at = right.clone().multiplyScalar(x).addScaledVector(up, y);
    return at.addScaledVector(toCamera, (HEIGHT - at.y) / toCamera.y);
  };

  const moon = new Group();
  // A crescent: the moon's round edge, and a smaller round bitten out of it.
  const crescent = new Shape();
  const [size, bite, off] = [0.95, 0.8, 0.45];
  const meet = Math.acos((size ** 2 + off ** 2 - bite ** 2) / (2 * size * off));
  const inner = Math.atan2(size * Math.sin(meet), size * Math.cos(meet) - off);
  crescent.absarc(0, 0, size, meet, 2 * Math.PI - meet, false);
  crescent.absarc(off, 0, bite, -inner, inner, true);
  const glow = new MeshBasicMaterial({ color: "#dfe6ff", transparent: true, depthWrite: false });
  const face = new MeshBasicMaterial({ color: "#fff3c9", transparent: true, depthWrite: false });
  const halo = new Mesh(new CircleGeometry(1.5, 32), glow);
  const horned = new Mesh(new ShapeGeometry(crescent, 24).rotateZ(-0.5), face);
  horned.position.z = 0.05;
  horned.renderOrder = 1;
  moon.add(halo, horned);
  moon.quaternion.copy(facing);
  moon.position.copy(onScreen(...MOON));

  // Four soft points each, scattered evenly over their band (a low-discrepancy spread, the same every night).
  const point = new Shape();
  for (let k = 0; k < 8; k += 1) {
    const [turn, reach] = [(k * Math.PI) / 4, k % 2 === 0 ? 1 : 0.36];
    if (k === 0) point.moveTo(reach, 0);
    else point.lineTo(Math.cos(turn) * reach, Math.sin(turn) * reach);
  }
  const shine = new MeshBasicMaterial({ color: new Color("#fff8dc"), transparent: true, depthWrite: false });
  const stars = new InstancedMesh(new ShapeGeometry(point), shine, STARS);
  stars.frustumCulled = false;
  const starAt = Array.from({ length: STARS }, (_, k) =>
    onScreen(BAND_LEFT + BAND_WIDE * ((k * 0.754877666 + 0.3) % 1), BAND_LOW + (BAND_HIGH - BAND_LOW) * ((k * 0.569840291 + 0.6) % 1)),
  );
  group.add(moon, stars);
  group.visible = false;

  const [matrix, scale] = [new Matrix4(), new Vector3()];
  return {
    group,
    moon,
    stars,
    update(seconds, time, health, overcast, looking = { x: 0, z: 0 }, nearer = 1, lower = 0) {
      const out = nightfall(time) * Math.max(0, 1 - overcast / FADE_CLOUDS);
      group.visible = out > 0;
      if (!group.visible) return;
      group.scale.setScalar(1 / nearer);
      group.position.set(looking.x, looking.y ?? 0, looking.z).addScaledVector(up, (-LOWER * lower) / nearer);
      face.opacity = out;
      glow.opacity = 0.22 * out;
      const starry = out * moodLevel(health);
      stars.visible = starry > 0;
      if (!stars.visible) return;
      shine.opacity = starry;
      starAt.forEach((at, k) => {
        const twinkle = 0.12 + 0.06 * (k % 3) + 0.03 * Math.sin(seconds * 1.6 + k * 2.4);
        stars.setMatrixAt(k, matrix.compose(at, facing, scale.setScalar(twinkle)));
      });
      stars.instanceMatrix.needsUpdate = true;
    },
  };
}
