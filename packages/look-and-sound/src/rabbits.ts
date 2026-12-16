import {
  CircleGeometry,
  Color,
  CylinderGeometry,
  Euler,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  Quaternion,
  Vector3,
  type BufferGeometry,
  type Texture,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import { HUNGRY, LEAVING, RABBITS_MOST, type Rabbits } from "@little-forest/animals/rabbits";

import type { ArtKinds } from "./art-kinds.ts";
import { AZIMUTH_DEGREES, ELEVATION_DEGREES } from "./meadow-stage.ts";
import { coloured } from "./shapes.ts";

// The rabbits as drawn, through the art seam: the accepted rabbit asset (Mick's pick, the Sculta one), or a code-drawn
// rabbit while there is none. A rabbit doing well hops in little arcs and, where it munches, nibbles with its nose
// down in the grass. A hungry rabbit (and one on its way out, which left because it was hungry) shows it without
// words: thin, nose down sniffing at bare ground, its colours dulled to a sad grey, and over it a thought bubble with
// an empty bowl in it. One instanced mesh for each, and a soft shadow under every rabbit so she sees it leave the
// ground when it hops.
export const RABBIT_KIND = "rabbit";
export const THOUGHT_KIND = "hunger-thought";

// A hop's top, in cells.
export const HOP_HEIGHT = 0.22;
// Nibbling: the nose dips this far (radians) and bobs this much, this fast.
const NIBBLE = -0.3;
const NIBBLE_BOB = 0.12;
const NIBBLE_SPEED = 9;
// Hungry: nose to the ground, a quick little sniff; narrower and a touch lower.
const SNIFF = -0.45;
const SNIFF_BOB = 0.05;
const SNIFF_SPEED = 14;
const THIN = 0.7;
const SAGS = 0.9;
export const HUNGRY_TINT = new Color("#c4c0cc");
// The thought bubble floats over the ears, bobbing slowly.
export const THOUGHT_HEIGHT = 1.2;
const THOUGHT_BOB = 0.04;

export interface DrawnRabbits {
  readonly group: Group;
  readonly grazing: InstancedMesh;
  readonly hungry: InstancedMesh;
  readonly thoughts: InstancedMesh;
  readonly shadows: InstancedMesh;
  // Draws the rabbits as they are, alpha of the way from their last tick to this one, at this many seconds of real time.
  place(rabbits: Rabbits, alpha: number, seconds: number): void;
}

// Room for the game's most rabbits, or for `most` (the performance harness's crowd).
export function buildRabbits(kinds: ArtKinds, ramp: Texture, meadowSize: number, most = RABBITS_MOST): DrawnRabbits {
  const grazing = kinds.draw(RABBIT_KIND, "default", most, rabbitGeometry, ramp);
  const hungry = kinds.draw(RABBIT_KIND, "hungry", most, () => grazing.geometry, ramp);
  const thoughts = kinds.draw(THOUGHT_KIND, "default", most, thoughtGeometry, ramp);
  const shadows = new InstancedMesh(
    new CircleGeometry(0.24, 14).rotateX(-Math.PI / 2),
    new MeshBasicMaterial({ color: "#2f4f1f", transparent: true, opacity: 0.25, depthWrite: false }),
    most,
  );
  for (const mesh of [grazing, hungry, thoughts, shadows]) {
    mesh.count = 0;
    mesh.frustumCulled = false;
  }
  const group = new Group();
  group.add(shadows, grazing, hungry, thoughts);

  const half = meadowSize / 2;
  const matrix = new Matrix4();
  const at = new Vector3();
  const turn = new Quaternion();
  const euler = new Euler(0, 0, 0, "YZX");
  const size = new Vector3();
  const flat = new Vector3(1, 1, 1);

  function place(rabbits: Rabbits, alpha: number, seconds: number): void {
    let well = 0;
    let sad = 0;
    for (let rabbit = 0; rabbit < rabbits.count; rabbit += 1) {
      const x = rabbits.lastX[rabbit]! + (rabbits.x[rabbit]! - rabbits.lastX[rabbit]!) * alpha - half;
      const z = rabbits.lastY[rabbit]! + (rabbits.y[rabbit]! - rabbits.lastY[rabbit]!) * alpha - half;
      const phase = rabbits.id[rabbit]! * 1.7;
      const low = rabbits.state[rabbit] === HUNGRY || rabbits.state[rabbit] === LEAVING;
      const hop = rabbits.hop[rabbit]!;
      // A hungry rabbit's hops are half as high.
      const lift = Math.sin(Math.PI * hop) * HOP_HEIGHT * (low ? 0.5 : 1);
      const nose = low ? SNIFF + SNIFF_BOB * Math.sin(seconds * SNIFF_SPEED + phase) : rabbits.munching[rabbit] === 1 ? NIBBLE + NIBBLE_BOB * Math.sin(seconds * NIBBLE_SPEED + phase) : 0;
      turn.setFromEuler(euler.set(0, -rabbits.heading[rabbit]!, nose));
      // Stretched a little long in the air, as a hop does.
      const stretch = 1 + 0.12 * Math.sin(Math.PI * hop);
      matrix.compose(at.set(x, lift, z), turn, low ? size.set(stretch, SAGS, THIN) : size.set(stretch, 1, 1));
      if (low) {
        hungry.setMatrixAt(sad, matrix);
        hungry.setColorAt(sad, HUNGRY_TINT);
        thoughts.setMatrixAt(sad, matrix.compose(at.set(x, THOUGHT_HEIGHT + THOUGHT_BOB * Math.sin(seconds * 2 + phase), z), turn.identity(), flat));
        sad += 1;
      } else {
        grazing.setMatrixAt(well, matrix);
        well += 1;
      }
      shadows.setMatrixAt(rabbit, matrix.compose(at.set(x, 0.02, z), turn.identity(), size.setScalar(1 / (1 + 2 * lift))));
    }
    grazing.count = well;
    hungry.count = sad;
    thoughts.count = sad;
    shadows.count = rabbits.count;
    for (const mesh of [grazing, hungry, thoughts, shadows]) mesh.instanceMatrix.needsUpdate = true;
    if (hungry.instanceColor) hungry.instanceColor.needsUpdate = true;
  }

  return { group, grazing, hungry, thoughts, shadows, place };
}

// A round little rabbit, three quarters of a cell long, its feet at the origin and its face at +X: a fawn body and
// head, cream belly and tail, two tall ears pink inside, dark eyes and a pink nose.
export function rabbitGeometry(): BufferGeometry {
  return mergeGeometries([
    coloured(new IcosahedronGeometry(0.2, 1).scale(1.25, 0.95, 0.95).translate(-0.06, 0.2, 0), "#c8a27c"),
    coloured(new IcosahedronGeometry(0.15, 1).scale(1.1, 0.7, 0.8).translate(-0.02, 0.12, 0), "#f3e6d3"),
    coloured(new IcosahedronGeometry(0.13, 1).translate(0.17, 0.34, 0), "#c8a27c"),
    coloured(new IcosahedronGeometry(0.07, 0).translate(-0.3, 0.22, 0), "#f3e6d3"),
    ...[-1, 1].map((side) => coloured(new IcosahedronGeometry(0.05, 1).scale(0.6, 2.6, 1).rotateX(side * -0.25).translate(0.12, 0.54, side * 0.06), "#c8a27c", 1)),
    ...[-1, 1].map((side) => coloured(new IcosahedronGeometry(0.028, 0).scale(0.6, 2.8, 1).rotateX(side * -0.25).translate(0.14, 0.54, side * 0.06), "#f2a7a0", 1)),
    ...[-1, 1].map((side) => coloured(new IcosahedronGeometry(0.022, 0).translate(0.26, 0.38, side * 0.06), "#332421")),
    coloured(new IcosahedronGeometry(0.02, 0).translate(0.3, 0.33, 0), "#e7848a"),
  ])!;
}

// The empty-tummy thought: a white puff of a bubble, with two little puffs trailing down to the rabbit, and in front
// of it an empty bowl, its bare inside showing. Unturned by the rabbit's heading: it always faces the fixed camera.
export function thoughtGeometry(): BufferGeometry {
  const azimuth = (AZIMUTH_DEGREES * Math.PI) / 180;
  const elevation = (ELEVATION_DEGREES * Math.PI) / 180;
  const camera = new Vector3(Math.cos(elevation) * Math.sin(azimuth), Math.sin(elevation), Math.cos(elevation) * Math.cos(azimuth));
  // The bowl sits on the bubble's face, toward the camera, so it shows in the bubble's middle.
  const bowl = camera.clone().multiplyScalar(0.26);
  return mergeGeometries([
    coloured(new IcosahedronGeometry(0.28, 1).scale(1, 0.85, 1), "#ffffff"),
    coloured(new IcosahedronGeometry(0.07, 0).translate(0.06, -0.33, 0.06), "#ffffff"),
    coloured(new IcosahedronGeometry(0.04, 0).translate(0.1, -0.46, 0.1), "#ffffff"),
    coloured(new CylinderGeometry(0.16, 0.09, 0.09, 12, 1, true).translate(bowl.x, bowl.y, bowl.z), "#9a7652"),
    coloured(new CylinderGeometry(0.09, 0.09, 0.01, 12).translate(bowl.x, bowl.y - 0.04, bowl.z), "#6b4a35"),
  ])!;
}
