import {
  BufferAttribute,
  CircleGeometry,
  Color,
  ConeGeometry,
  IcosahedronGeometry,
  type BufferGeometry,
  type InstancedMesh,
  Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Quaternion,
  type Texture,
  Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import type { ArtKinds } from "./art-kinds.ts";
import { AZIMUTH_DEGREES } from "./meadow-stage.ts";

// The forest spirit as drawn: a little child-like spirit, a pale round head with a leaf sprouting from it over a soft
// teardrop body, two dark eyes turned toward the camera, and a shadow on the ground under it so she can see how high
// it floats. Drawn through the art seam: an accepted "spirit" asset takes over from this code-drawn figure.
export const SPIRIT_KIND = "spirit";

// It bobs gently while it hovers, in cells and radians a second.
const BOB = 0.04;
const BOB_SPEED = 2.2;
// Drawn a little larger than its figure, so she finds it at a glance: about a cell tall.
export const SPIRIT_SCALE = 1.3;
// Its head's radius and height, in cells.
const HEAD = 0.17;
const HEAD_AT = 0.46;

export interface ForestSpirit {
  readonly group: Group;
  readonly body: InstancedMesh;
  readonly shadow: Mesh;
  // Stands it over (x, y) in meadow cells, lift cells off the ground, at this many seconds of real time.
  place(x: number, y: number, lift: number, seconds: number): void;
}

export function buildForestSpirit(kinds: ArtKinds, ramp: Texture, meadowSize: number): ForestSpirit {
  const body = kinds.draw(SPIRIT_KIND, "default", 1, spiritGeometry, ramp);
  body.frustumCulled = false;
  const shadow = new Mesh(new CircleGeometry(0.22, 16).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: "#2f4f1f", transparent: true, opacity: 0.28, depthWrite: false }));
  const group = new Group();
  group.add(shadow, body);

  const half = meadowSize / 2;
  const matrix = new Matrix4();
  const at = new Vector3();
  const facing = new Quaternion();
  const size = new Vector3().setScalar(SPIRIT_SCALE);

  function place(x: number, y: number, lift: number, seconds: number): void {
    at.set(x - half, lift + BOB * Math.sin(seconds * BOB_SPEED), y - half);
    body.setMatrixAt(0, matrix.compose(at, facing, size));
    body.instanceMatrix.needsUpdate = true;
    shadow.position.set(at.x, 0.1, at.z);
    // The shadow shrinks a little the higher it floats.
    shadow.scale.setScalar(1 / (1 + lift));
  }

  place(half, half, 0.35, 0);
  return { group, body, shadow, place };
}

// The figure, about 0.75 cells tall, its feet at the origin, facing the camera.
export function spiritGeometry(): BufferGeometry {
  const toward = (AZIMUTH_DEGREES * Math.PI) / 180;
  const face = new Vector3(Math.sin(toward), 0, Math.cos(toward));
  const side = new Vector3(face.z, 0, -face.x);
  const parts = [
    // A soft teardrop body, wider at the hem, pale mint.
    coloured(new ConeGeometry(0.17, 0.36, 8, 1).translate(0, 0.18, 0), "#cfeed6"),
    coloured(new IcosahedronGeometry(0.15, 1).scale(1, 0.6, 1).translate(0, 0.06, 0), "#bfe6c8"),
    // A round, pale head.
    coloured(new IcosahedronGeometry(HEAD, 1).translate(0, HEAD_AT, 0), "#fff4e2"),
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

// One flat colour over a part, as the game's toon material reads it, with no sway (the spirit moves whole).
function coloured(geometry: BufferGeometry, hex: string): BufferGeometry {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  flat.deleteAttribute("uv");
  flat.computeVertexNormals();
  const { r, g, b } = new Color(hex);
  const count = flat.getAttribute("position").count;
  flat.setAttribute("color", new BufferAttribute(Float32Array.from({ length: count * 3 }, (_, i) => [r, g, b][i % 3]!), 3));
  flat.setAttribute("sway", new BufferAttribute(new Float32Array(count), 1));
  return flat;
}
