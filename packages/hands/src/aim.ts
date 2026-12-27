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

// The land's heights a touch is looked for between, in cells over or under the slope where she is (ADR-0046 D1): over the highest
// hill in sight, in the mountains too, and under the deepest hollow; and how finely, in cells along the ray, before closing in on the ground.
const ABOVE = 8;
const BELOW = -7;
const MARCH = 0.1;

// Aims through the stage's camera onto the land as it stands (the meadow's heights), centred on the meadow's middle: the
// first point down the ray under the ground, closed in on, so a touch on a hill's near side lands on it. Where the view has
// `moved` over the land since she touched (ADR-0040 D5, in cells), it aims at what was under her finger then.
export function createAim(camera: Camera, meadow: Meadow): (x: number, y: number, width: number, height: number, moved?: { readonly x: number; readonly y: number }) => Aim | undefined {
  const ray = new Raycaster();
  const top = new Plane(new Vector3(0, 1, 0), 0);
  const ndc = new Vector2();
  const hit = new Vector3();
  const seen = new Vector3();
  const high = new Vector3();
  const half = meadow.size / 2;
  // How far over the ground the point the ray reaches at `along` is.
  const over = (along: number): number => {
    ray.ray.at(along, hit);
    return hit.y - meadow.heightAt(hit.x + half, hit.z + half);
  };

  return (x, y, width, height, moved = { x: 0, y: 0 }) => {
    ndc.set((x / width) * 2 - 1, 1 - (y / height) * 2);
    ray.setFromCamera(ndc, camera);
    ray.ray.origin.x -= moved.x;
    ray.ray.origin.z -= moved.y;
    const slope = meadow.slopeAt(meadow.focus.y);
    // The view goes up and down the slope with her too.
    const climbed = slope - meadow.slopeAt(meadow.focus.y - moved.y);
    ray.ray.origin.y -= climbed;
    top.constant = -(slope + ABOVE);
    if (ray.ray.intersectPlane(top, hit) === null) return undefined;
    let [above, below] = [ray.ray.origin.distanceTo(hit), Infinity];
    const step = MARCH / Math.max(0.1, -ray.ray.direction.y);
    for (let along = above; hit.y > slope + BELOW; along += step) {
      if (over(along) <= 0) {
        below = along;
        break;
      }
      above = along;
    }
    if (below === Infinity) return undefined;
    for (let k = 0; k < 20; k += 1) {
      const middle = (above + below) / 2;
      if (over(middle) > 0) above = middle;
      else below = middle;
    }
    ray.ray.at(below, hit);
    const target = { x: hit.x + half, y: hit.z + half, flower: -1 };
    if (target.x < 0 || target.y < 0 || target.x >= meadow.size || target.y >= meadow.size) return undefined;
    let nearest = REACH_PX;
    for (let flower = 0; flower < meadow.flowerCount; flower += 1) {
      const [fx, fz] = [meadow.flowerX[flower]! - half + moved.x, meadow.flowerY[flower]! - half + moved.y];
      const tall = Math.max(PLANT_MIDDLE, PLANT_TOP[meadow.flowerKind[flower] as PlantKind] * meadow.flowerGrowth[flower]!);
      const ground = meadow.heightAt(meadow.flowerX[flower]!, meadow.flowerY[flower]!) + climbed;
      seen.set(fx, ground + PLANT_MIDDLE, fz).project(camera);
      high.set(fx, ground + tall, fz).project(camera);
      const off = toSegment(x, y, ((seen.x + 1) / 2) * width, ((1 - seen.y) / 2) * height, ((high.x + 1) / 2) * width, ((1 - high.y) / 2) * height);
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
