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

import { BEES_MOST, BUTTERFLY, HUNGRY, LEAVING, SETTLED, type Bees } from "@little-forest/animals/bees";

import type { ArtKinds } from "./art-kinds.ts";
import { beeMoves, poseBee } from "./bee-moves.ts";
import { butterflyMoves, poseButterfly } from "./butterfly-moves.ts";
import { coloured } from "./shapes.ts";

// The bees and butterflies as drawn, through the art seam: each kind's accepted asset, or a code-drawn one while there is
// none. They are the forest's background (Mick, voice.note_a9ce9328cb56: "almost a background thing that looks nice"):
// drawn in the smooth light the scenery and the rabbits take, so they sit in the scene rather than read as bright sprites
// over it, each with only a faint shadow. How each moves is its own (bee-moves.ts, butterfly-moves.ts), the butterflies a
// little higher. A hungry one (and one on its way out, which left because it was hungry) shows it without words: it flies
// low and slow, its nose drooping, its colours dulled to a sad grey. One instanced mesh for each kind and state.
export const BEE_KIND = "bee";
export const BUTTERFLY_KIND = "butterfly";

// Heights in cells: over a bloom's head (flowers stand about 0.8), or low and tired.
export const FLY_HEIGHT = 1.05;
export const BUTTERFLY_HEIGHT = 1.3;
export const HUNGRY_HEIGHT = 0.4;
// Drawn at its own size (the style sheet's 0.18 cells long): a little thing beside a bloom and a rabbit. It was drawn
// 1.8 times larger than its asset, and Mick found even the asset too large (2026-12-16).
// One that has gone further than this since the last tick, in cells, is flying; one that has not is hovering at its bloom.
const FLYING = 0.03;
export const HUNGRY_TINT = new Color("#a9adbd");

export interface DrawnBees {
  readonly group: Group;
  readonly flying: InstancedMesh;
  readonly hungry: InstancedMesh;
  readonly butterflies: InstancedMesh;
  readonly hungryButterflies: InstancedMesh;
  readonly shadows: InstancedMesh;
  // Draws the bees as they are, alpha of the way from their last tick to this one, at this many seconds of real time.
  // The butterfly with this id, if one is named, comes to her hand, there in the scene, and folds and opens its wings on it; named no
  // more, it flies back to where it is (ADR-0047 D2). A bee settled on her sits so on her hair, there in the scene (ADR-0052 D5).
  // Only how they are drawn: the bees are left as they are.
  place(bees: Bees, alpha: number, seconds: number, guest?: number, hand?: Vector3, hair?: Vector3): void;
}
// How long one takes to come to her hand or her hair, and to go back, in seconds; and how high over it it sits, in cells.
export const GUEST_FLIES = 2.6;
const ON_HAND = 0.05;
const ON_HAIR = -0.03;

// Room for the game's most bees, or for `most` (the performance harness's crowd); each flies over the land at the height
// `ground` gives at its (x, y) in meadow cells.
export function buildBees(kinds: ArtKinds, ramp: Texture, meadowSize: number, most = BEES_MOST, ground: (x: number, y: number) => number = () => 0): DrawnBees {
  const flying = kinds.draw(BEE_KIND, "default", most, beeGeometry, ramp, "smooth");
  // A hungry bee is the same bee, wings and all, unless its asset draws a hungry state of its own.
  const hungry = kinds.draw(BEE_KIND, kinds.has(BEE_KIND, "hungry") ? "hungry" : "default", most, () => flying.geometry, ramp, "smooth");
  const butterflies = kinds.draw(BUTTERFLY_KIND, "default", most, butterflyGeometry, ramp, "smooth");
  const hungryButterflies = kinds.draw(BUTTERFLY_KIND, "default", most, () => butterflies.geometry, ramp, "smooth");
  grey(hungryButterflies);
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

  const [beesMove, butterfliesMove] = [beeMoves(), butterflyMoves()];
  const here = new Set<number>();
  // Those on her, or on their way there or back, by id: how far, 0 to 1, and where what they sit on was last.
  const guesting = new Map<number, { share: number; readonly on: Vector3; over: number }>();
  let before: number | undefined;

  function place(bees: Bees, alpha: number, seconds: number, guest?: number, hand?: Vector3, hair?: Vector3): void {
    const passed = before === undefined ? 0 : Math.min(0.1, Math.max(0, seconds - before));
    before = seconds;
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
      here.add(bees.id[bee]!);
      const on = bees.id[bee] === guest ? hand : bees.state[bee] === SETTLED ? hair : undefined;
      let sits = guesting.get(bees.id[bee]!);
      if (sits === undefined && on !== undefined) guesting.set(bees.id[bee]!, (sits = { share: 0, on: new Vector3(), over: 0 }));
      if (sits !== undefined) {
        if (on !== undefined) {
          sits.on.copy(on);
          sits.over = on === hand ? ON_HAND : ON_HAIR;
        }
        sits.share = Math.min(1, Math.max(0, sits.share + ((on === undefined ? -1 : 1) * passed) / GUEST_FLIES));
        if (on === undefined && sits.share === 0) guesting.delete(bees.id[bee]!);
      }
      const share = sits?.share ?? 0;
      const to = share * share * (3 - 2 * share);
      const does = share === 1 ? "sit" : share > 0 ? "fly" : low ? "want" : Math.hypot(goneX, goneY) > FLYING ? "fly" : "hover";
      const pose = (butterfly ? butterfliesMove : beesMove).pose(bees.id[bee]!, does, bees.heading[bee]!, seconds);
      const [ahead, across] = [Math.cos(bees.heading[bee]!), Math.sin(bees.heading[bee]!)];
      x += ahead * pose.along - across * pose.aside;
      z += across * pose.along + ahead * pose.aside;
      const well = butterfly ? BUTTERFLY_HEIGHT : FLY_HEIGHT;
      let up = floor + well + (HUNGRY_HEIGHT - well) * pose.low + pose.up;
      if (to > 0) {
        x += (sits!.on.x - x) * to;
        z += (sits!.on.z - z) * to;
        // Over the flowers in between, and down onto her.
        up += (sits!.on.y + sits!.over - up) * to + 0.35 * Math.sin(Math.PI * to);
      }
      turn.setFromEuler(euler.set(pose.roll, -pose.faces, pose.pitch));
      into[mesh]!.setMatrixAt(index, matrix.compose(at.set(x, up, z), turn, unscaled));
      (butterfly ? poseButterfly : poseBee)(into[mesh]!, index, pose);
      if (low) into[mesh]!.setColorAt(index, HUNGRY_TINT);
      placed[mesh]! += 1;
      shadows.setMatrixAt(bee, matrix.compose(at.set(x, floor + 0.1, z), turn.identity(), unscaled));
    }
    for (const id of guesting.keys()) if (!here.has(id)) guesting.delete(id);
    beesMove.keep(here);
    butterfliesMove.keep(here);
    // An empty mesh still costs the renderer its setting up, for each of its parts and again in the shadows.
    into.forEach((mesh, k) => {
      mesh.count = placed[k]!;
      mesh.visible = placed[k]! > 0;
    });
    shadows.count = bees.count;
    for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = true;
    for (const mesh of [hungry, hungryButterflies]) if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  return { group, flying, hungry, butterflies, hungryButterflies, shadows, place };
}

// Takes most of the colour out of a mesh and its parts, and lightens it a little. A hungry butterfly wears it under its tint,
// which alone would leave blue wings a vivid navy, and any darker grey a dark dot on the ground.
const GREYED = 0.8;
const LIFTED = 1.5;
function grey(mesh: InstancedMesh): void {
  for (const each of [mesh, ...Object.values(mesh.userData.parts as Record<string, InstancedMesh>)]) {
    each.geometry = each.geometry.clone();
    const colours = each.geometry.getAttribute("color");
    for (let k = 0; k < colours.count; k += 1) {
      const [r, g, b] = [colours.getX(k), colours.getY(k), colours.getZ(k)];
      const bright = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      colours.setXYZ(k, (r + (bright - r) * GREYED) * LIFTED, (g + (bright - g) * GREYED) * LIFTED, (b + (bright - b) * GREYED) * LIFTED);
    }
  }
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
// Z), in warm colours that sit among the flowers: about a third of a cell across.
export function butterflyGeometry(): BufferGeometry {
  const wing = (along: number, across: number, size: number, hex: string, side: number) =>
    coloured(new CircleGeometry(size, 10).scale(0.8, 1, 1).rotateX(-Math.PI / 2).translate(along, 0.03 + across * 0.25, side * across), hex, 0.6);
  return mergeGeometries([
    coloured(new CylinderGeometry(0.012, 0.009, 0.13, 6).rotateZ(Math.PI / 2), "#4a3526"),
    coloured(new IcosahedronGeometry(0.018, 0).translate(0.07, 0, 0), "#4a3526"),
    ...[-1, 1].flatMap((side) => [wing(0.025, 0.09, 0.08, "#ef9f4c", side), wing(-0.045, 0.07, 0.06, "#f7d27a", side)]),
  ])!;
}
