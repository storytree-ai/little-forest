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

import { BEES_MOST, HUNGRY, LEAVING, type Bees } from "@little-forest/animals/bees";

import type { ArtKinds } from "./art-kinds.ts";
import { coloured } from "./shapes.ts";

// The bees as drawn, through the art seam: the accepted bee asset, or a code-drawn bee while there is none. A bee doing
// well hovers over the flowers, bobbing quickly, facing the way it flies. A hungry bee (and one on its way out, which
// left because it was hungry) shows it without words: it flies low and slow, its nose drooping, its colours dulled to
// a sad grey. One instanced mesh for each, and a soft shadow under every bee so she can see where it flies.
export const BEE_KIND = "bee";

// Heights in cells: over a bloom's head (flowers stand about 0.8), or low and tired.
export const FLY_HEIGHT = 1.05;
export const HUNGRY_HEIGHT = 0.4;
// Drawn at its own size (the style sheet's 0.18 cells long): a little thing beside a bloom and a rabbit. It was drawn
// 1.8 times larger than its asset, and Mick found even the asset too large (2026-12-16).
// A well bee bobs quickly; a hungry one slowly, its nose down.
const BOB = 0.05;
const BOB_SPEED = 8;
const HUNGRY_BOB_SPEED = 2.5;
const DROOP = -0.5;
export const HUNGRY_TINT = new Color("#9aa0b8");

export interface DrawnBees {
  readonly group: Group;
  readonly flying: InstancedMesh;
  readonly hungry: InstancedMesh;
  readonly shadows: InstancedMesh;
  // Draws the bees as they are, alpha of the way from their last tick to this one, at this many seconds of real time.
  place(bees: Bees, alpha: number, seconds: number): void;
}

// Room for the game's most bees, or for `most` (the performance harness's crowd).
export function buildBees(kinds: ArtKinds, ramp: Texture, meadowSize: number, most = BEES_MOST): DrawnBees {
  const flying = kinds.draw(BEE_KIND, "default", most, beeGeometry, ramp);
  // A hungry bee is the same bee, wings and all, unless its asset draws a hungry state of its own.
  const hungry = kinds.draw(BEE_KIND, kinds.has(BEE_KIND, "hungry") ? "hungry" : "default", most, () => flying.geometry, ramp);
  const shadows = new InstancedMesh(
    new CircleGeometry(0.06, 12).rotateX(-Math.PI / 2),
    new MeshBasicMaterial({ color: "#2f4f1f", transparent: true, opacity: 0.25, depthWrite: false }),
    most,
  );
  for (const mesh of [flying, hungry, shadows]) {
    mesh.count = 0;
    mesh.frustumCulled = false;
  }
  const group = new Group();
  group.add(shadows, flying, hungry);

  const half = meadowSize / 2;
  const matrix = new Matrix4();
  const at = new Vector3();
  const turn = new Quaternion();
  const euler = new Euler(0, 0, 0, "YZX");
  const unscaled = new Vector3(1, 1, 1);

  function place(bees: Bees, alpha: number, seconds: number): void {
    let well = 0;
    let sad = 0;
    for (let bee = 0; bee < bees.count; bee += 1) {
      const x = bees.lastX[bee]! + (bees.x[bee]! - bees.lastX[bee]!) * alpha - half;
      const z = bees.lastY[bee]! + (bees.y[bee]! - bees.lastY[bee]!) * alpha - half;
      const phase = bees.id[bee]! * 1.7;
      const low = bees.state[bee] === HUNGRY || bees.state[bee] === LEAVING;
      const height = low ? HUNGRY_HEIGHT + BOB * 0.6 * Math.sin(seconds * HUNGRY_BOB_SPEED + phase) : FLY_HEIGHT + BOB * Math.sin(seconds * BOB_SPEED + phase);
      turn.setFromEuler(euler.set(0, -bees.heading[bee]!, low ? DROOP : 0));
      matrix.compose(at.set(x, height, z), turn, unscaled);
      if (low) {
        hungry.setMatrixAt(sad, matrix);
        hungry.setColorAt(sad, HUNGRY_TINT);
        sad += 1;
      } else {
        flying.setMatrixAt(well, matrix);
        well += 1;
      }
      shadows.setMatrixAt(bee, matrix.compose(at.set(x, 0.1, z), turn.identity(), unscaled));
    }
    flying.count = well;
    hungry.count = sad;
    shadows.count = bees.count;
    for (const mesh of [flying, hungry, shadows]) mesh.instanceMatrix.needsUpdate = true;
    if (hungry.instanceColor) hungry.instanceColor.needsUpdate = true;
  }

  return { group, flying, hungry, shadows, place };
}

// A plump little bee, 0.18 cells long as the style sheet sizes it, its face at +X: a gold body with two dark bands, a dark head with
// bright eyes, and two pale wings that flutter by their sway.
export function beeGeometry(): BufferGeometry {
  const band = (at: number) => coloured(new CylinderGeometry(0.072, 0.072, 0.025, 10).rotateZ(Math.PI / 2).translate(at, 0.08, 0), "#3a2a1a");
  return mergeGeometries([
    coloured(new IcosahedronGeometry(0.075, 1).scale(1.3, 1, 1).translate(-0.01, 0.08, 0), "#f4c430"),
    band(-0.03),
    band(0.03),
    coloured(new IcosahedronGeometry(0.05, 1).translate(0.1, 0.09, 0), "#3a2a1a"),
    ...[-1, 1].map((side) => coloured(new IcosahedronGeometry(0.016, 0).translate(0.14, 0.1, side * 0.025), "#ffffff")),
    ...[-1, 1].map((side) => coloured(new IcosahedronGeometry(0.05, 0).scale(1, 0.25, 0.6).translate(-0.01, 0.16, side * 0.045), "#eaf4ff", 0.6)),
  ])!.scale(0.72, 0.72, 0.72);
}
