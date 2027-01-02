import { Plane, Raycaster, Vector2, Vector3, type Camera } from "three";

import type { Meadow } from "@little-forest/meadow/meadow";

// Where on the meadow a touch lands: the ground she touched, whatever stands there (ADR-0057 D4).
export interface Aim {
  // The point on the ground she touched, in meadow cells.
  x: number;
  y: number;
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
    const target = { x: hit.x + half, y: hit.z + half };
    if (target.x < 0 || target.y < 0 || target.x >= meadow.size || target.y >= meadow.size) return undefined;
    return target;
  };
}
