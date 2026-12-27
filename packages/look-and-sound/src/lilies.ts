import { Color, Euler, Group, InstancedMesh, Matrix4, Quaternion, SphereGeometry, type Texture, Vector3 } from "three";

import type { Lily } from "@little-forest/meadow/lilies";
import type { Area } from "@little-forest/meadow/meadow";

import { type ArtKinds, posePart } from "./art-kinds.ts";
import { coloured } from "./shapes.ts";

// The water lilies as drawn (meadow's lilies.ts), through the art seam: a leaf lying on the water, rocking a little on it, that opens
// out from a small one as it grows, and its flower opening on it. One whose water has gone droops: its leaf pales to straw and
// shrivels where it lies, and its flower bows and shuts.
export const LILY_KIND = "lily";
export const LILIES_DRAWN = 128;
// How high over the water a frog sits on one.
export const LEAF_HIGH = 0.035;
// What a withered leaf's colours are drawn by: greens go to straw.
const WITHERED = new Color(1.75, 1.05, 0.7);
const SHRIVELLED = 0.7;
const SPROUTS_AT = 0.25;

export interface DrawnLilies {
  readonly group: Group;
  readonly leaves: InstancedMesh;
  // Draws those on the land living round her.
  place(lilies: readonly Lily[], live: Area, seconds: number): void;
}

// `surface` gives the water's height at (x, y) in meadow cells, or the ground's where none stands.
export function buildLilies(kinds: ArtKinds, ramp: Texture, meadowSize: number, surface: (x: number, y: number) => number = () => 0): DrawnLilies {
  const leaves = kinds.draw(LILY_KIND, "default", LILIES_DRAWN, lilyGeometry, ramp, "smooth");
  leaves.count = 0;
  leaves.visible = false;
  leaves.frustumCulled = false;
  const group = new Group();
  group.add(leaves);
  const half = meadowSize / 2;
  const matrix = new Matrix4();
  const at = new Vector3();
  const size = new Vector3();
  const turn = new Quaternion();
  const euler = new Euler(0, 0, 0, "YXZ");
  const bow = new Quaternion();
  const colour = new Color();

  function place(lilies: readonly Lily[], { minX, minY, maxX, maxY }: Area, seconds: number): void {
    let count = 0;
    for (const { id, x, y, growth, flower, health } of lilies) {
      if (count === LILIES_DRAWN) break;
      if (x < minX || y < minY || x >= maxX || y >= maxY) continue;
      const own = seconds + id * 1.7;
      const grown = SPROUTS_AT + (1 - SPROUTS_AT) * (1 - (1 - growth) ** 2);
      // No two are quite one size.
      const wide = grown * (0.86 + 0.09 * (id % 4)) * (SHRIVELLED + (1 - SHRIVELLED) * health);
      const rocks = 0.035 * health;
      turn.setFromEuler(euler.set(rocks * Math.sin(own * 0.9), id * 2.4, rocks * Math.sin(own * 1.15 + 1)));
      leaves.setMatrixAt(count, matrix.compose(at.set(x - half, surface(x, y) + 0.004 + 0.008 * health * Math.sin(own * 1.1), y - half), turn, size.setScalar(wide)));
      posePart(leaves, "flower", count, bow.setFromEuler(euler.set(0, 0, -1.2 * (1 - health))), Math.max(0.001, flower * (0.55 + 0.45 * health)));
      leaves.setColorAt(count, colour.setRGB(1, 1, 1).lerp(WITHERED, 1 - health));
      count += 1;
    }
    leaves.count = count;
    leaves.visible = count > 0;
    leaves.instanceMatrix.needsUpdate = true;
    if (leaves.instanceColor) leaves.instanceColor.needsUpdate = true;
  }

  return { group, leaves, place };
}

// A plain round leaf, while there is no accepted asset.
export function lilyGeometry(): ReturnType<typeof coloured> {
  return coloured(new SphereGeometry(0.33, 14, 6).scale(1, 0.06, 1).translate(0, 0.02, 0), "#4f8a3c");
}
