import {
  CircleGeometry,
  ConeGeometry,
  DoubleSide,
  IcosahedronGeometry,
  type BufferGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Quaternion,
  type Texture,
  Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import type { ArtKinds } from "./art-kinds.ts";
import { AZIMUTH_DEGREES, ELEVATION_DEGREES } from "./meadow-stage.ts";
import { coloured } from "./shapes.ts";

// The forest spirit as drawn: a flat shadow of a little girl (ADR-0032 D7, ADR-0037), her outline in one unlit shade of
// the dusky violet spirit-shadow, no light, shading or highlight on it, that stands facing the camera and runs about.
// Its outline comes through the art seam in four poses, one shown at a time: "stand", and the run's three frames,
// played over and over while it moves. Standing, its face (+X) is turned to the camera; running, its flat side is, its
// +X the way it goes across the screen. Either way it leans back square to the camera's line of sight, so no
// thickness shows under the high camera: a drawing on the forest, not a figure in it. Planting
// (ADR-0032 D3), it kneels in its standing pose: it bows toward the ground in front of it and crouches, patting the
// seed in with a few quick dips, then stands again.
export const SPIRIT_KIND = "spirit";
export const SPIRIT_POSES = ["stand", "run-a", "run-b", "run-c"] as const;
export type SpiritPose = (typeof SPIRIT_POSES)[number];
const RUN: readonly SpiritPose[] = ["run-a", "run-b", "run-c"];

// Its one shade: the palette's spirit-shadow, a dusky violet darker than every green and ground (ADR-0035), kept
// equal by a test.
const SHADE = "#4b4378";
// How much nearer the camera than its feet it is drawn, in cells.
const FEET_NEARER = 0.3;
// Its placeholder head's radius and height, in cells.
const HEAD = 0.17;
const HEAD_AT = 0.46;
// Drawn a little larger than its figure, so she finds it at a glance: about a cell tall.
export const SPIRIT_SCALE = 1.3;
// How far it leans back from the camera, in radians: as high as the camera looks down, so it lies square to its sight.
const LEAN_BACK = (ELEVATION_DEGREES * Math.PI) / 180;
// The run's frames a second: a cartoon's few, a stride about every third of a second.
const RUN_FRAMES = 10;
// How high each run frame bounces it, in cells: off the ground passing, higher in flight.
const BOUNCE: Partial<Record<SpiritPose, number>> = { "run-b": 0.03, "run-c": 0.07 };
// Planting: how far it bows toward the camera at the deepest (radians), how low it crouches (a share of its height),
// and how many pats it dips through the gesture, each a little deeper.
const PLANT_BOW = 0.6;
const PLANT_CROUCH = 0.18;
const PLANT_PATS = 3;
const PLANT_PAT = 0.07;

export interface ForestSpirit {
  readonly group: Group;
  readonly poses: Readonly<Record<SpiritPose, InstancedMesh>>;
  readonly shadow: Mesh;
  // Puts it at (x, y) in meadow cells at this many seconds of real time, running on its way somewhere or standing, or
  // planting, this far through its gesture (0 to 1; -1 for not).
  place(x: number, y: number, seconds: number, running: boolean, planting?: number): void;
}

export function buildForestSpirit(kinds: ArtKinds, _ramp: Texture, meadowSize: number): ForestSpirit {
  // One flat shade for every pose, seen from either side: a shadow has no light on it.
  const shade = new MeshBasicMaterial({ color: SHADE, side: DoubleSide });
  // Lying back, its head is over the ground behind it, where a flower there would poke through: drawn at the depth of
  // its feet (a little nearer the camera, clear of the ground), it sorts like a drawing standing where its feet are.
  shade.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      "#include <project_vertex>",
      `#include <project_vertex>
      vec4 feet = modelViewMatrix * instanceMatrix * vec4( 0.0, 0.0, 0.0, 1.0 );
      feet.z += ${FEET_NEARER.toFixed(2)};
      feet = projectionMatrix * feet;
      gl_Position.z = feet.z / feet.w * gl_Position.w;`,
    );
  };
  const poses = Object.fromEntries(
    SPIRIT_POSES.map((pose) => {
      const mesh: InstancedMesh = new InstancedMesh(kinds.geometry(SPIRIT_KIND, pose, spiritGeometry), shade, 1);
      mesh.userData.fromAsset = kinds.has(SPIRIT_KIND, pose);
      mesh.frustumCulled = false;
      return [pose, mesh];
    }),
  ) as Record<SpiritPose, InstancedMesh>;
  const shadow = new Mesh(new CircleGeometry(0.2, 16).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: "#2f4f1f", transparent: true, opacity: 0.28, depthWrite: false }));
  const group = new Group();
  group.add(shadow, ...Object.values(poses));

  const half = meadowSize / 2;
  const azimuth = (AZIMUTH_DEGREES * Math.PI) / 180;
  const right = new Vector3(Math.cos(azimuth), 0, -Math.sin(azimuth));
  const up = new Vector3(0, 1, 0);
  const lean = new Quaternion().setFromAxisAngle(right, -LEAN_BACK);
  // Standing, +X to the camera; running, +X to the screen's right (or, turned round, its left) and +Z to the camera.
  const facing = {
    stand: new Quaternion().setFromAxisAngle(up, azimuth - Math.PI / 2).premultiply(lean),
    right: new Quaternion().setFromAxisAngle(up, azimuth).premultiply(lean),
    left: new Quaternion().setFromAxisAngle(up, azimuth + Math.PI).premultiply(lean),
  };
  const matrix = new Matrix4();
  const at = new Vector3();
  const size = new Vector3().setScalar(SPIRIT_SCALE);
  const bow = new Quaternion();
  const kneel = new Quaternion();
  let last: { x: number; y: number; seconds: number } | undefined;
  // How long it has been running, in seconds, and which way across the screen.
  let ran = 0;
  let goingLeft = false;

  function place(x: number, y: number, seconds: number, running: boolean, planting = -1): void {
    if (running && last !== undefined) {
      ran += Math.max(0, seconds - last.seconds);
      const across = (x - last.x) * right.x + (y - last.y) * right.z;
      if (Math.abs(across) > 1e-4) goingLeft = across < 0;
    } else if (!running) ran = 0;
    last = { x, y, seconds };
    const pose: SpiritPose = running ? RUN[Math.floor(ran * RUN_FRAMES) % RUN.length]! : "stand";
    for (const each of SPIRIT_POSES) poses[each].visible = each === pose;
    at.set(x - half, BOUNCE[pose] ?? 0, y - half);
    let turn = pose === "stand" ? facing.stand : goingLeft ? facing.left : facing.right;
    size.setScalar(SPIRIT_SCALE);
    if (!running && planting >= 0) {
      // Eased into and out of, the pats on top.
      const deep = Math.sin(Math.PI * Math.min(1, planting));
      const pat = Math.abs(Math.sin(Math.PI * PLANT_PATS * Math.min(1, planting)));
      turn = kneel.copy(facing.stand).premultiply(bow.setFromAxisAngle(right, PLANT_BOW * deep));
      size.y = SPIRIT_SCALE * (1 - PLANT_CROUCH * deep - PLANT_PAT * deep * pat);
    }
    poses[pose].setMatrixAt(0, matrix.compose(at, turn, size));
    poses[pose].instanceMatrix.needsUpdate = true;
    shadow.position.set(at.x, 0.1, at.z);
  }

  place(half, half, 0, false);
  return { group, poses, shadow, place };
}

// The placeholder while there is no accepted asset, in every pose: the first, round ghost, about 0.75 cells tall, its
// feet at the origin, facing the camera.
export function spiritGeometry(): BufferGeometry {
  const toward = (AZIMUTH_DEGREES * Math.PI) / 180;
  const face = new Vector3(Math.sin(toward), 0, Math.cos(toward));
  const side = new Vector3(face.z, 0, -face.x);
  const parts = [
    // A soft teardrop body, wider at the hem, lavender.
    coloured(new ConeGeometry(0.17, 0.36, 8, 1).translate(0, 0.18, 0), "#b79be0"),
    coloured(new IcosahedronGeometry(0.15, 1).scale(1, 0.6, 1).translate(0, 0.06, 0), "#a98bd6"),
    // A round head, of a piece with the body.
    coloured(new IcosahedronGeometry(HEAD, 1).translate(0, HEAD_AT, 0), "#b79be0"),
    // Rosy cheeks and two dark eyes, turned toward the camera.
    ...[-1, 1].map((k) => coloured(onHead(face, side, k * 0.065, 0.47, 0.021), "#2b2b33")),
    ...[-1, 1].map((k) => coloured(onHead(face, side, k * 0.1, 0.41, 0.024), "#f6b8b0")),
    // A leaf sprouting from its crown, the forest it tends.
    coloured(new ConeGeometry(0.07, 0.22, 4, 1).scale(1, 1, 0.35).rotateZ(-0.5).translate(0.05, 0.69, 0), "#5fb547"),
    coloured(new ConeGeometry(0.012, 0.1, 3, 1).translate(0, 0.62, 0), "#4f8f2f"),
  ];
  return mergeGeometries(parts)!;
}

// A small sphere on the head's face: across it by dx, at height y.
function onHead(face: Vector3, side: Vector3, dx: number, y: number, radius: number): BufferGeometry {
  const out = Math.sqrt(Math.max(0, HEAD ** 2 - dx ** 2 - (y - HEAD_AT) ** 2));
  const at = new Vector3().addScaledVector(side, dx).addScaledVector(face, out);
  return new IcosahedronGeometry(radius, 0).translate(at.x, y, at.z);
}
