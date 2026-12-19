import { Plane, Raycaster, Vector2, Vector3, type Camera } from "three";

import type { Meadow, PlantKind } from "@little-forest/meadow/meadow";

// Where on the meadow a touch lands, and what she meant to touch there. Targets are generous: the nearest thing she
// planted within about 12-15 mm of her touch (about 55 CSS px on the Tab A9+) is hit, so a touch up to 10 mm off still
// finds it (Vatavu 2015; NN/g's 2 cm targets). Measured on the screen, where her finger is, not on the ground.
export const REACH_PX = 55;
// The heights on a plant, in cells, that its distance from her touch is measured to: anywhere from about the middle of
// a seedling up its stem to near its top as far as it has grown, a flower's head, a shrub's crown, a tree's canopy, the
// tips of long grass (ADR-0032 D3), so a touch on any of it is a touch on the plant.
const PLANT_MIDDLE = 0.25;
const PLANT_TOP = [0.5, 0.65, 2.1, 0.45] as const;

export interface Aim {
  // The point on the ground she touched, in meadow cells.
  x: number;
  y: number;
  // The plant she touched, or -1 for free ground.
  flower: number;
}

// Aims through the stage's camera; the ground is the plane y = 0, centred on the meadow's middle.
export function createAim(camera: Camera, meadow: Meadow): (x: number, y: number, width: number, height: number) => Aim | undefined {
  const ray = new Raycaster();
  const ground = new Plane(new Vector3(0, 1, 0), 0);
  const ndc = new Vector2();
  const hit = new Vector3();
  const seen = new Vector3();
  const top = new Vector3();
  const half = meadow.size / 2;

  return (x, y, width, height) => {
    ndc.set((x / width) * 2 - 1, 1 - (y / height) * 2);
    ray.setFromCamera(ndc, camera);
    if (ray.ray.intersectPlane(ground, hit) === null) return undefined;
    const target = { x: hit.x + half, y: hit.z + half, flower: -1 };
    if (target.x < 0 || target.y < 0 || target.x >= meadow.size || target.y >= meadow.size) return undefined;
    let nearest = REACH_PX;
    for (let flower = 0; flower < meadow.flowerCount; flower += 1) {
      const [fx, fz] = [meadow.flowerX[flower]! - half, meadow.flowerY[flower]! - half];
      const high = Math.max(PLANT_MIDDLE, PLANT_TOP[meadow.flowerKind[flower] as PlantKind] * meadow.flowerGrowth[flower]!);
      seen.set(fx, PLANT_MIDDLE, fz).project(camera);
      top.set(fx, high, fz).project(camera);
      const off = toSegment(x, y, ((seen.x + 1) / 2) * width, ((1 - seen.y) / 2) * height, ((top.x + 1) / 2) * width, ((1 - top.y) / 2) * height);
      if (off <= nearest) {
        nearest = off;
        target.flower = flower;
      }
    }
    return target;
  };
}

// How far (x, y) is from the segment from (ax, ay) to (bx, by).
function toSegment(x: number, y: number, ax: number, ay: number, bx: number, by: number): number {
  const [dx, dy] = [bx - ax, by - ay];
  const length = dx * dx + dy * dy;
  const t = length === 0 ? 0 : Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / length));
  return Math.hypot(ax + dx * t - x, ay + dy * t - y);
}
