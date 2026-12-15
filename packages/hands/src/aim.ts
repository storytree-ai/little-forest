import { Plane, Raycaster, Vector2, Vector3, type Camera } from "three";

import type { Meadow } from "@little-forest/meadow/meadow";

// Where on the meadow a touch lands, and what she meant to touch there. Targets are generous: the nearest thing she
// planted within about 12-15 mm of her touch (about 55 CSS px on the Tab A9+) is hit, so a touch up to 10 mm off still
// finds it (Vatavu 2015; NN/g's 2 cm targets). Measured on the screen, where her finger is, not on the ground.
export const REACH_PX = 55;
// The height on a plant, in cells, that its distance from her touch is measured to: about the middle of a seedling.
const PLANT_MIDDLE = 0.25;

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
  const half = meadow.size / 2;

  return (x, y, width, height) => {
    ndc.set((x / width) * 2 - 1, 1 - (y / height) * 2);
    ray.setFromCamera(ndc, camera);
    if (ray.ray.intersectPlane(ground, hit) === null) return undefined;
    const target = { x: hit.x + half, y: hit.z + half, flower: -1 };
    if (target.x < 0 || target.y < 0 || target.x >= meadow.size || target.y >= meadow.size) return undefined;
    let nearest = REACH_PX;
    for (let flower = 0; flower < meadow.flowerCount; flower += 1) {
      seen.set(meadow.flowerX[flower]! - half, PLANT_MIDDLE, meadow.flowerY[flower]! - half).project(camera);
      const off = Math.hypot(((seen.x + 1) / 2) * width - x, ((1 - seen.y) / 2) * height - y);
      if (off <= nearest) {
        nearest = off;
        target.flower = flower;
      }
    }
    return target;
  };
}
