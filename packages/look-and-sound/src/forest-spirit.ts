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
// Its outline comes through the art seam in nine poses, one shown at a time: "stand"; the run's three frames, played
// over and over while it moves; and its dances' frames (ADR-0040 D2). Standing or dancing, its face (+X) is turned to
// the camera; running, its flat side is, its +X the way it last went across the screen. Either way it leans back square
// to the camera's line of sight, so no thickness shows under the high camera: a drawing on the forest, not a figure in
// it. Every pose is a drawn frame, never a squashed standing one.
export const SPIRIT_KIND = "spirit";
export const SPIRIT_POSES = ["stand", "run-a", "run-b", "run-c", "twirl", "stamp", "crouch", "leap", "sway"] as const;
export type SpiritPose = (typeof SPIRIT_POSES)[number];
const RUN: readonly SpiritPose[] = ["run-a", "run-b", "run-c"];
// The poses drawn facing the camera; the rest are side on.
export const FACING_POSES: ReadonlySet<SpiritPose> = new Set(["stand", "twirl", "stamp", "crouch", "leap", "sway"]);

// Each of her powers is a dance of its own, told apart by its shape and its motion alone, four beats long; the power
// works halfway through a beat (hands' spirit.ts), as the stamp lands or the leap leaves the ground:
// - green, a twirl: she spins round and round with her arms out, a turn a beat;
// - dig (lowering), a stamp: one knee up, then down low onto that foot, then the other, pressing the land down;
// - raise, a leap: crouched low, then springing up with her arms flung high, higher each time, drawing the land up;
// - rain, a sway: her arms up over to one side, then the other, leaning like a tree in the wind.
export type SpiritDance = "green" | "dig" | "raise" | "rain";
const DANCE_BEATS = 4;
const HOP = 0.05;
const LEAP = 0.2;
const LEAP_MORE = 0.1;
const SWAY = 0.24;

export interface DanceFrame {
  readonly pose: SpiritPose;
  // Turned about: its back to the camera (its mirror image, in one flat shade), or side on facing left.
  readonly turned: boolean;
  // How high off the ground, in cells; and how far it leans to the screen's right, in radians.
  readonly lift: number;
  readonly lean: number;
}

// The frame of a dance this far through it (0 to 1).
export function danceFrame(dance: SpiritDance, through: number): DanceFrame {
  const along = Math.min(DANCE_BEATS - 1e-6, Math.max(0, through * DANCE_BEATS));
  const beat = Math.floor(along);
  const t = along - beat;
  const odd = beat % 2 === 1;
  const arc = (from: number): number => Math.sin((Math.PI * (t - from)) / 0.5);
  switch (dance) {
    case "green": {
      const quarter = Math.floor(t * 4);
      return { pose: quarter % 2 === 0 ? "twirl" : "run-b", turned: quarter >= 2, lift: HOP * Math.sin(Math.PI * t), lean: 0 };
    }
    case "dig":
      return t < 0.5 ? { pose: "stamp", turned: odd, lift: HOP * arc(0), lean: 0 } : { pose: "crouch", turned: odd, lift: 0, lean: 0 };
    case "raise":
      return t < 0.5 ? { pose: "crouch", turned: false, lift: 0, lean: 0 } : { pose: "leap", turned: false, lift: (LEAP + LEAP_MORE * beat) * arc(0.5), lean: 0 };
    case "rain":
      // Drawn, her arms are over to the screen's right; she leans the way they go.
      return { pose: "sway", turned: odd, lift: 0, lean: (odd ? -1 : 1) * SWAY * Math.sin(Math.PI * t) };
  }
}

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

export interface ForestSpirit {
  readonly group: Group;
  readonly poses: Readonly<Record<SpiritPose, InstancedMesh>>;
  readonly shadow: Mesh;
  // Puts it at (x, y) in meadow cells at this many seconds of real time, running on its way somewhere or standing, or
  // dancing this dance, this far through it (0 to 1).
  place(x: number, y: number, seconds: number, running: boolean, dance?: SpiritDance, through?: number): void;
}

// It stands on the land at the height `ground` gives at its (x, y) in meadow cells.
export function buildForestSpirit(kinds: ArtKinds, _ramp: Texture, meadowSize: number, ground: (x: number, y: number) => number = () => 0): ForestSpirit {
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
  const about = new Quaternion().setFromAxisAngle(up, Math.PI);
  const toCamera = new Vector3().crossVectors(right, up).applyQuaternion(lean);
  const leaning = new Quaternion();
  const turn = new Quaternion();
  const matrix = new Matrix4();
  const at = new Vector3();
  const size = new Vector3().setScalar(SPIRIT_SCALE);
  let last: { x: number; y: number; seconds: number } | undefined;
  // How long it has been running, in seconds, and which way across the screen.
  let ran = 0;
  let goingLeft = false;

  function place(x: number, y: number, seconds: number, running: boolean, dance?: SpiritDance, through = 0): void {
    if (running && last !== undefined) {
      ran += Math.max(0, seconds - last.seconds);
      const across = (x - last.x) * right.x + (y - last.y) * right.z;
      if (Math.abs(across) > 1e-4) goingLeft = across < 0;
    } else if (!running) ran = 0;
    last = { x, y, seconds };
    const step = running || dance === undefined ? undefined : danceFrame(dance, through);
    const pose: SpiritPose = running ? RUN[Math.floor(ran * RUN_FRAMES) % RUN.length]! : (step?.pose ?? "stand");
    for (const each of SPIRIT_POSES) poses[each].visible = each === pose;
    const floor = ground(x, y);
    at.set(x - half, floor + (step?.lift ?? BOUNCE[pose] ?? 0), y - half);
    if (FACING_POSES.has(pose)) {
      turn.copy(facing.stand);
      if (step?.turned) turn.multiply(about);
    } else turn.copy((step?.turned ?? goingLeft) ? facing.left : facing.right);
    if (step !== undefined && step.lean !== 0) turn.premultiply(leaning.setFromAxisAngle(toCamera, -step.lean));
    poses[pose].setMatrixAt(0, matrix.compose(at, turn, size));
    poses[pose].instanceMatrix.needsUpdate = true;
    shadow.position.set(at.x, floor + 0.1, at.z);
  }

  place(half, half, 0, false);
  return { group, poses, shadow, place };
}

// The placeholder while there is no accepted asset, in every pose: the first, round ghost, about 0.6 cells tall, its
// feet at the origin, facing the camera, nothing on its crown (ADR-0038 D1).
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
  ];
  return mergeGeometries(parts)!;
}

// A small sphere on the head's face: across it by dx, at height y.
function onHead(face: Vector3, side: Vector3, dx: number, y: number, radius: number): BufferGeometry {
  const out = Math.sqrt(Math.max(0, HEAD ** 2 - dx ** 2 - (y - HEAD_AT) ** 2));
  const at = new Vector3().addScaledVector(side, dx).addScaledVector(face, out);
  return new IcosahedronGeometry(radius, 0).translate(at.x, y, at.z);
}
