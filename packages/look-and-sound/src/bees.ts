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

import { BEES_MOST, BUTTERFLY, HUNGRY, LEAVING, type Bees } from "@little-forest/animals/bees";

import type { ArtKinds } from "./art-kinds.ts";
import { beeMoves, poseBee } from "./bee-moves.ts";
import { coloured } from "./shapes.ts";

// The bees and butterflies as drawn, through the art seam: the accepted bee asset, or a code-drawn bee while there is
// none, and a code-drawn butterfly. They are the forest's background (Mick, voice.note_a9ce9328cb56: "almost a
// background thing that looks nice"): drawn in the smooth light the scenery and the rabbits take, so they sit in the
// scene rather than read as bright sprites over it, each with only a faint shadow. A bee beats its wings, sways over its
// bloom, leans along its way as it flies, and hangs low and tired when hungry (bee-moves.ts); a butterfly drifts a little higher, bobbing slowly, its wings
// beating. A hungry one (and one on its way out, which left because it was hungry) shows it without words: it flies
// low and slow, its nose drooping, its colours dulled to a sad grey. One instanced mesh for each kind and state.
export const BEE_KIND = "bee";
export const BUTTERFLY_KIND = "butterfly";

// Heights in cells: over a bloom's head (flowers stand about 0.8), or low and tired.
export const FLY_HEIGHT = 1.05;
export const BUTTERFLY_HEIGHT = 1.3;
export const HUNGRY_HEIGHT = 0.4;
// Drawn at its own size (the style sheet's 0.18 cells long): a little thing beside a bloom and a rabbit. It was drawn
// 1.8 times larger than its asset, and Mick found even the asset too large (2026-12-16).
// A bee that has gone further than this since the last tick, in cells, is flying; one that has not is hovering.
const FLYING = 0.03;
// A hungry butterfly bobs slowly, its nose down.
const HUNGRY_BOB = 0.03;
const HUNGRY_BOB_SPEED = 2.5;
const DROOP = -0.5;
// A butterfly's lazier bob, and its wingbeat: its span closes to WINGS_SHUT of open and opens again, FLAP times a second
// round.
const BUTTERFLY_BOB = 0.12;
const BUTTERFLY_BOB_SPEED = 2.2;
const FLAP = 9;
const WINGS_SHUT = 0.45;
export const HUNGRY_TINT = new Color("#a9adbd");

export interface DrawnBees {
  readonly group: Group;
  readonly flying: InstancedMesh;
  readonly hungry: InstancedMesh;
  readonly butterflies: InstancedMesh;
  readonly hungryButterflies: InstancedMesh;
  readonly shadows: InstancedMesh;
  // Draws the bees as they are, alpha of the way from their last tick to this one, at this many seconds of real time.
  place(bees: Bees, alpha: number, seconds: number): void;
}

// Room for the game's most bees, or for `most` (the performance harness's crowd); each flies over the land at the height
// `ground` gives at its (x, y) in meadow cells.
export function buildBees(kinds: ArtKinds, ramp: Texture, meadowSize: number, most = BEES_MOST, ground: (x: number, y: number) => number = () => 0): DrawnBees {
  const flying = kinds.draw(BEE_KIND, "default", most, beeGeometry, ramp, "smooth");
  // A hungry bee is the same bee, wings and all, unless its asset draws a hungry state of its own.
  const hungry = kinds.draw(BEE_KIND, kinds.has(BEE_KIND, "hungry") ? "hungry" : "default", most, () => flying.geometry, ramp, "smooth");
  const butterflies = kinds.draw(BUTTERFLY_KIND, "default", most, butterflyGeometry, ramp, "smooth");
  const hungryButterflies = kinds.draw(BUTTERFLY_KIND, "default", most, () => butterflies.geometry, ramp, "smooth");
  const shadows = new InstancedMesh(
    new CircleGeometry(0.06, 12).rotateX(-Math.PI / 2),
    new MeshBasicMaterial({ color: "#2f4f1f", transparent: true, opacity: 0.14, depthWrite: false }),
    most,
  );
  const meshes = [flying, hungry, butterflies, hungryButterflies, shadows];
  for (const mesh of meshes) {
    mesh.count = 0;
    mesh.frustumCulled = false;
  }
  const group = new Group();
  group.add(shadows, flying, hungry, butterflies, hungryButterflies);

  const half = meadowSize / 2;
  const matrix = new Matrix4();
  const at = new Vector3();
  const turn = new Quaternion();
  const euler = new Euler(0, 0, 0, "YZX");
  const unscaled = new Vector3(1, 1, 1);
  const span = new Vector3(1, 1, 1);

  const moves = beeMoves();
  const here = new Set<number>();

  function place(bees: Bees, alpha: number, seconds: number): void {
    // How many of each mesh are placed so far: bees well and hungry, butterflies well and hungry.
    const placed = [0, 0, 0, 0];
    const into = [flying, hungry, butterflies, hungryButterflies];
    here.clear();
    for (let bee = 0; bee < bees.count; bee += 1) {
      const goneX = bees.x[bee]! - bees.lastX[bee]!;
      const goneY = bees.y[bee]! - bees.lastY[bee]!;
      let x = bees.lastX[bee]! + goneX * alpha - half;
      let z = bees.lastY[bee]! + goneY * alpha - half;
      const floor = ground(x + half, z + half);
      const low = bees.state[bee] === HUNGRY || bees.state[bee] === LEAVING;
      const butterfly = bees.kind[bee] === BUTTERFLY;
      const mesh = (butterfly ? 2 : 0) + (low ? 1 : 0);
      const index = placed[mesh]!;
      if (butterfly) {
        const phase = bees.id[bee]! * 1.7;
        const height = low ? HUNGRY_HEIGHT + HUNGRY_BOB * Math.sin(seconds * HUNGRY_BOB_SPEED + phase) : BUTTERFLY_HEIGHT + BUTTERFLY_BOB * Math.sin(seconds * BUTTERFLY_BOB_SPEED + phase);
        turn.setFromEuler(euler.set(0, -bees.heading[bee]!, low ? DROOP : 0));
        // Its wings beat, slowly when it is hungry.
        span.z = WINGS_SHUT + (1 - WINGS_SHUT) * Math.abs(Math.cos(seconds * (low ? FLAP / 3 : FLAP) + phase));
        into[mesh]!.setMatrixAt(index, matrix.compose(at.set(x, floor + height, z), turn, span));
      } else {
        here.add(bees.id[bee]!);
        const pose = moves.pose(bees.id[bee]!, low ? "want" : Math.hypot(goneX, goneY) > FLYING ? "fly" : "hover", bees.heading[bee]!, seconds);
        const [ahead, across] = [Math.cos(bees.heading[bee]!), Math.sin(bees.heading[bee]!)];
        x += ahead * pose.along - across * pose.aside;
        z += across * pose.along + ahead * pose.aside;
        const height = FLY_HEIGHT + (HUNGRY_HEIGHT - FLY_HEIGHT) * pose.low + pose.up;
        turn.setFromEuler(euler.set(pose.roll, -pose.faces, pose.pitch));
        into[mesh]!.setMatrixAt(index, matrix.compose(at.set(x, floor + height, z), turn, unscaled));
        poseBee(into[mesh]!, index, pose);
      }
      if (low) into[mesh]!.setColorAt(index, HUNGRY_TINT);
      placed[mesh]! += 1;
      shadows.setMatrixAt(bee, matrix.compose(at.set(x, floor + 0.1, z), turn.identity(), unscaled));
    }
    moves.keep(here);
    into.forEach((mesh, k) => (mesh.count = placed[k]!));
    shadows.count = bees.count;
    for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = true;
    for (const mesh of [hungry, hungryButterflies]) if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  return { group, flying, hungry, butterflies, hungryButterflies, shadows, place };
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

// A little butterfly, its face at +X: a slim dark body, and two pairs of soft wings spread flat either side of it (along
// Z, which its wingbeat closes), in warm colours that sit among the flowers: about a third of a cell across.
export function butterflyGeometry(): BufferGeometry {
  const wing = (along: number, across: number, size: number, hex: string, side: number) =>
    coloured(new CircleGeometry(size, 10).scale(0.8, 1, 1).rotateX(-Math.PI / 2).translate(along, 0.03 + across * 0.25, side * across), hex, 0.6);
  return mergeGeometries([
    coloured(new CylinderGeometry(0.012, 0.009, 0.13, 6).rotateZ(Math.PI / 2), "#4a3526"),
    coloured(new IcosahedronGeometry(0.018, 0).translate(0.07, 0, 0), "#4a3526"),
    ...[-1, 1].flatMap((side) => [wing(0.025, 0.09, 0.08, "#ef9f4c", side), wing(-0.045, 0.07, 0.06, "#f7d27a", side)]),
  ])!;
}
