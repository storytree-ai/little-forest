import { Color, Euler, Group, InstancedMesh, Matrix4, Quaternion, SphereGeometry, type Texture, Vector3 } from "three";

import { type Frog, LEAVING, SAD } from "@little-forest/animals/frogs";

import { type ArtKinds, type Joint, posePart } from "./art-kinds.ts";
import { LEAF_HIGH } from "./lilies.ts";
import { coloured } from "./shapes.ts";

// The frogs as drawn (animals' frogs.ts), through the art seam. A frog sits on its lily's leaf, breathing, and now and then puffs
// its throat out and in; it hops in one long leap, its hind legs stretching out behind it and folding again as it comes down;
// between pads it floats low, its eyes and back out of the water, and one that dives from her goes right under. One whose water has gone sits flat, its head down and its green
// dulled, till it goes.
export const FROG_KIND = "frog";
const FROGS_DRAWN = 24;
export const FROG_PARTS = ["throat", "hindl", "hindr"] as const;
export const FROG_JOINTS: Readonly<Record<(typeof FROG_PARTS)[number], Joint>> = {
  throat: { at: [0.1, 0.165, 0] },
  hindl: { at: [-0.15, 0.1, -0.13] },
  hindr: { at: [-0.15, 0.1, 0.13] },
};
export const LEAP_HIGH = 0.42;
const FLOATS = 0.12;
// And under, this much lower: none of it shows, for the water is drawn solid.
const DIVES = 0.45;
const DULLED = new Color("#a9adbd");
const TURNS = 12;
// How many times it puffs in a croak, a second, and how much bigger its throat then is.
const PUFFS = 1.4;
const PUFFED = 0.85;

export interface DrawnFrogs {
  readonly group: Group;
  readonly frogs: InstancedMesh;
  place(frogs: readonly Frog[], alpha: number, seconds: number): void;
}

// How each was last drawn: which way it faced, how sad it looked, and how high it last sat.
interface Was {
  faces: number;
  sad: number;
  sat: number;
  seconds: number;
}

// `surface` gives the water's height at (x, y) in meadow cells, or the ground's where none stands; `wet` whether any does.
export function buildFrogs(kinds: ArtKinds, ramp: Texture, meadowSize: number, surface: (x: number, y: number) => number = () => 0, wet: (x: number, y: number) => boolean = () => false): DrawnFrogs {
  const drawn = kinds.draw(FROG_KIND, "default", FROGS_DRAWN, frogGeometry, ramp, "smooth");
  drawn.count = 0;
  drawn.visible = false;
  drawn.frustumCulled = false;
  const group = new Group();
  group.add(drawn);
  const half = meadowSize / 2;
  const matrix = new Matrix4();
  const at = new Vector3();
  const size = new Vector3(1, 1, 1);
  const turn = new Quaternion();
  const part = new Quaternion();
  const euler = new Euler(0, 0, 0, "YZX");
  const colour = new Color();
  const all = new Map<number, Was>();

  // How high it sits at (x, y): on its leaf, in the water, or on the ground.
  const sits = (x: number, y: number, on: boolean): number => surface(x, y) + (on ? LEAF_HIGH : wet(x, y) ? -FLOATS : 0);

  function place(frogs: readonly Frog[], alpha: number, seconds: number): void {
    const count = Math.min(frogs.length, FROGS_DRAWN);
    if (all.size > 2 * FROGS_DRAWN) for (const id of all.keys()) if (!frogs.some((frog) => frog.id === id)) all.delete(id);
    for (let k = 0; k < count; k += 1) {
      const frog = frogs[k]!;
      const [x, y] = [frog.lastX + (frog.x - frog.lastX) * alpha, frog.lastY + (frog.y - frog.lastY) * alpha];
      const hop = frog.hop > 0 ? frog.lastHop + (frog.hop - frog.lastHop) * alpha : 0;
      let was = all.get(frog.id);
      if (was === undefined) all.set(frog.id, (was = { faces: -frog.heading, sad: 0, sat: sits(x, y, frog.pad !== undefined && hop === 0), seconds: -Infinity }));
      const passed = Math.max(0, seconds - was.seconds);
      was.seconds = seconds;
      const round = Math.PI * 2;
      const away = was.faces + frog.heading;
      was.faces = -frog.heading + (away - round * Math.round(away / round)) * Math.exp(-passed * TURNS);
      const under = frog.lastUnder + (frog.under - frog.lastUnder) * alpha;
      const sad = frog.state === SAD || frog.state === LEAVING ? 1 : 0;
      was.sad = sad + (was.sad - sad) * Math.exp(-passed * 2);
      let up: number;
      if (hop > 0) up = was.sat + (sits(frog.to.x, frog.to.y, frog.pad !== undefined) - was.sat) * hop + LEAP_HIGH * 4 * hop * (1 - hop);
      else up = was.sat = sits(x, y, frog.pad !== undefined);
      const own = seconds + frog.id * 1.7;
      const pitch = hop > 0 ? 0.5 * Math.cos(Math.PI * hop) : 0.03 * Math.sin(own * 2.2) - 0.2 * was.sad;
      drawn.setMatrixAt(k, matrix.compose(at.set(x - half, up - (hop > 0 ? 0 : 0.02 * was.sad) - DIVES * under, y - half), turn.setFromEuler(euler.set(0, was.faces, pitch)), size));
      const puff = frog.croak > 0 ? Math.sin((frog.croak + 0.1 * alpha) * Math.PI * PUFFS) ** 2 : 0;
      posePart(drawn, "throat", k, part.identity(), 1 + PUFFED * puff);
      // Pushing off, its legs go back and down and stretch out behind; coming down they fold under it again.
      const stretched = hop > 0 ? smooth(hop / 0.22) * (1 - smooth((hop - 0.55) / 0.42)) : 0;
      part.setFromEuler(euler.set(0, 0, -2.5 * stretched));
      posePart(drawn, "hindl", k, part);
      posePart(drawn, "hindr", k, part);
      drawn.setColorAt(k, colour.setRGB(1, 1, 1).lerp(DULLED, was.sad));
    }
    drawn.count = count;
    drawn.visible = count > 0;
    drawn.instanceMatrix.needsUpdate = true;
    if (drawn.instanceColor) drawn.instanceColor.needsUpdate = true;
  }

  return { group, frogs: drawn, place };
}

// A plain frog, while there is no accepted asset.
export function frogGeometry(): ReturnType<typeof coloured> {
  return coloured(new SphereGeometry(0.2, 12, 8).scale(1.25, 0.8, 1).translate(0, 0.16, 0), "#9bcf6a");
}

function smooth(t: number): number {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
}
