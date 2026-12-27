import { Color, Euler, Group, InstancedMesh, Matrix4, Quaternion, SphereGeometry, type Texture, Vector3 } from "three";

import { type Fish, SWIMMING } from "@little-forest/animals/fish";

import { type ArtKinds, type Joint, posePart } from "./art-kinds.ts";
import { towardCamera } from "./meadow-stage.ts";
import { coloured } from "./shapes.ts";

// The fish as drawn (animals' fish.ts), through the art seam. A fish swims just under the top of the water, seen through it with
// the water's blue over it, its tail beating as fast as it goes; it leaps out in an arc, its own colours bright, and goes in nose
// first. One whose water is going hangs at the top of it, dull and hardly moving, and then sinks from sight.
export const FISH_KIND = "fish";
const FISH_DRAWN = 24;
export const FISH_JOINT: Joint = { at: [-0.08, 0.095, 0] };
export const FISH_LEAPS_HIGH = 0.6;
// How far under the water its underside swims. The water is drawn solid, so it is drawn nearer the camera by enough to be in front
// of it, which under this camera moves it nowhere on her screen.
export const SWIMS_UNDER = 0.13;
const NEARER = 0.17;
const THROUGH_WATER = new Color(0.78, 0.92, 1.06);
const DULLED = new Color("#8d95ab");
const FRY = 0.35;
const TURNS = 7;

export interface DrawnFish {
  readonly group: Group;
  readonly fish: InstancedMesh;
  place(fish: readonly Fish[], alpha: number, seconds: number): void;
}

interface Was {
  faces: number;
  beat: number;
  sad: number;
  seconds: number;
}

// `surface` gives the water's height at (x, y) in meadow cells, or the ground's where none stands.
export function buildFish(kinds: ArtKinds, ramp: Texture, meadowSize: number, surface: (x: number, y: number) => number = () => 0): DrawnFish {
  const drawn = kinds.draw(FISH_KIND, "default", FISH_DRAWN, fishGeometry, ramp, "smooth");
  drawn.count = 0;
  drawn.visible = false;
  drawn.frustumCulled = false;
  const group = new Group();
  group.add(drawn);
  const half = meadowSize / 2;
  const nearer = towardCamera().multiplyScalar(NEARER);
  const matrix = new Matrix4();
  const at = new Vector3();
  const size = new Vector3();
  const turn = new Quaternion();
  const part = new Quaternion();
  const euler = new Euler(0, 0, 0, "YZX");
  const colour = new Color();
  const all = new Map<number, Was>();

  function place(fish: readonly Fish[], alpha: number, seconds: number): void {
    let count = 0;
    if (all.size > 2 * FISH_DRAWN) for (const id of all.keys()) if (!fish.some((one) => one.id === id)) all.delete(id);
    for (const one of fish) {
      if (count === FISH_DRAWN) break;
      const [goneX, goneY] = [one.x - one.lastX, one.y - one.lastY];
      const [x, y] = [one.lastX + goneX * alpha, one.lastY + goneY * alpha];
      let was = all.get(one.id);
      if (was === undefined) all.set(one.id, (was = { faces: -one.heading, beat: one.id, sad: 0, seconds }));
      const passed = Math.min(0.2, Math.max(0, seconds - was.seconds));
      was.seconds = seconds;
      const round = Math.PI * 2;
      const away = was.faces + one.heading;
      const off = away - round * Math.round(away / round);
      was.faces = -one.heading + off * Math.exp(-passed * TURNS);
      const sad = one.state === SWIMMING ? 0 : 1;
      was.sad = sad + (was.sad - sad) * Math.exp(-passed * 2);
      const leap = one.leap > 0 ? one.lastLeap + (one.leap - one.lastLeap) * alpha : 0;
      const pace = Math.hypot(goneX, goneY) * 10;
      // Faster as it swims, turns or leaps.
      was.beat += passed * (2.2 + 13 * Math.min(1, pace) + 6 * Math.min(1, Math.abs(off)) + (leap > 0 ? 14 : 0)) * (1 - 0.6 * was.sad);
      const beat = Math.sin(was.beat);
      // Out of the water its colours are its own again.
      const out = Math.min(1, 8 * leap * (1 - leap));
      const up = FISH_LEAPS_HIGH * 4 * leap * (1 - leap) - SWIMS_UNDER * (1 - out) + 0.05 * was.sad - 0.25 * one.sunk + 0.006 * Math.sin(seconds * 1.6 + one.id);
      const pitch = leap > 0 ? 0.95 * Math.cos(Math.PI * leap) : 0;
      const own = (0.94 + 0.05 * (one.id % 3)) * (FRY + (1 - FRY) * one.growth) * (1 - one.sunk);
      at.set(x - half, surface(x, y) + up, y - half).add(nearer);
      drawn.setMatrixAt(count, matrix.compose(at, turn.setFromEuler(euler.set(0, was.faces + 0.09 * beat * (0.3 + Math.min(1, pace)), pitch)), size.setScalar(Math.max(0.001, own))));
      posePart(drawn, "tail", count, part.setFromEuler(euler.set(0, -0.5 * beat * (0.45 + 0.55 * Math.min(1, pace + leap)), 0)));
      drawn.setColorAt(count, colour.copy(THROUGH_WATER).lerp(WHITE, out).lerp(DULLED, was.sad));
      count += 1;
    }
    drawn.count = count;
    drawn.visible = count > 0;
    drawn.instanceMatrix.needsUpdate = true;
    if (drawn.instanceColor) drawn.instanceColor.needsUpdate = true;
  }

  return { group, fish: drawn, place };
}
const WHITE = new Color(1, 1, 1);

// A plain fish, while there is no accepted asset.
export function fishGeometry(): ReturnType<typeof coloured> {
  return coloured(new SphereGeometry(0.1, 10, 7).scale(2.2, 0.8, 1).translate(0, 0.08, 0), "#f2b33d");
}
