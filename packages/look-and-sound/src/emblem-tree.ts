import { BufferAttribute, type BufferGeometry, Color, CylinderGeometry, DynamicDrawUsage, Euler, Group, IcosahedronGeometry, InstancedMesh, Matrix4, Quaternion, type Texture, Vector3 } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import { MEADOW_SIZE } from "@little-forest/meadow/meadow";

import { type ArtKinds, posePart } from "./art-kinds.ts";
import { moodLevel } from "./forest-mood.ts";
import { coloured } from "./shapes.ts";

// The emblem tree: one big old tree at the meadow's edge that a parent can point at, drawn from the art factory's asset
// (art/assets/emblem-tree). Balanced, it is full and green, and its boughs sway one after another. As the forest wobbles
// its boughs bow and its crown hangs its head; its leaves dry to straw a few at a time and hang on their stalks; half of
// them draw in to nothing, baring the twigs, and the rest curl up into small soft clumps at the boughs' ends, while dry leaves drift down and lie a while on the grass. So "the tree
// is sad, what does the meadow need?" can be asked without a word. It reads the same smoothed health as the light, and
// all of it follows from that health alone, little by little, so it never jumps and comes back the way it went.

// Where it stands, in meadow cells: just outside the near-left side of the forest edge, low on the left of her screen,
// beside the meadow rather than over it. On a bigger map (ADR-0040 D5) it stands in the same spot by where she starts. Once
// she has walked out of sight of it, it shows in the corner of her screen as well (emblem-badge.ts).
export const EMBLEM_AT = { x: 22.6, y: 30.4 } as const;
export const emblemAt = (size: number): { x: number; y: number } => ({ x: EMBLEM_AT.x + (size - MEADOW_SIZE) / 2, y: EMBLEM_AT.y + (size - MEADOW_SIZE) / 2 });
export const EMBLEM_KIND = "emblem-tree";
// The parts that turn about their joints: its five boughs, and the crown over them.
export const BOUGHS = ["bougha", "boughb", "boughc", "boughd", "boughe"] as const;
export const CROWN = "crown";
// The middle of its crown above the ground, and the crown's reach, in cells; its outermost leaves go a little past that.
export const CROWN_HEIGHT = 1.9;
export const CROWN_RADIUS = 1.05;
// Its footprint (meadow.ts), the ground under its trunk and low crown where nothing else goes in, in cells.
export const EMBLEM_FOOTPRINT = 0.8;

// How far a wobbling tree's boughs bow and its crown hangs, and how much further each leaf hangs from its stalk (radians).
const BOW = 0.8;
const HANG = 0.6;
const LIMP = 0.3;
// The way its crown hangs: aside, and a little toward her.
const ASIDE = new Vector3(1, 0, -0.35).normalize();
// A balanced tree's boughs sway this far (radians), this fast.
const SWAY = 0.045;
const SWAY_SPEED = 1.3;
// Of every STAY_OF leaves of a bough one stays, dry, and the rest draw in to nothing (make.py makes those that stay round).
const STAY_OF = 2;
// A leaf that stays curls up into a soft clump: this much smaller across (some more, some less), this many times as thick for its width,
// and drawn this much of the way in to its bough's middle, so that a bough's clumps sit together as one.
const CURL = 0.36;
const UNEVEN = 0.3;
const PLUMP = 4.2;
const GATHER = 0.25;
// Falling leaves: at most this many at once, each this long from the tree to the grass, resting there and gone.
const FALLERS = 14;
const FALL_SECONDS = 6.5;
const LANDS = 0.68;
// A falling leaf's half length, and how wide it is for that.
const FALLER_SIZE = 0.1;
const FALLER_WIDTH = 0.5;

// Its wood, by the palette's name, which never dries; and what each of its greens dries to, a leaf in shade or in the
// light: the ground's own straw and a darker one (the kit has no yellow; its sand and dirt read as stones, not a tree).
const WOOD = "#8a6446";
const [STRAW, STRAW_SHADE] = ["#cfc48c", "#b59a5a"];
export const DRIES: Readonly<Record<string, string>> = { "#5a7f4c": STRAW_SHADE, "#4f8a3c": STRAW_SHADE, "#6aa84f": STRAW, "#8cc46a": STRAW };

const smooth = (t: number): number => {
  const at = Math.min(1, Math.max(0, t));
  return at * at * (3 - 2 * at);
};

export interface EmblemPose {
  // How far it droops (0 balanced to 1 wobbling), and its boughs' sway now (radians) for one this far round (radians).
  readonly droop: number;
  sway(round: number): number;
}

export function emblemPose(health: number, seconds: number): EmblemPose {
  const level = moodLevel(health);
  return {
    droop: 1 - level,
    sway: (round) => SWAY * level * (Math.sin(seconds * SWAY_SPEED - round) * 0.8 + Math.sin(seconds * SWAY_SPEED * 2.3 - 1.6 * round + 1) * 0.2),
  };
}

// How dry a leaf is, how much of its size it has and how far it is curled up into a clump (0 flat to 1), on a tree this far
// drooped: each in its turn (0 first to 1 last).
export function leafPose(droop: number, turn: number, stays: boolean): { dry: number; size: number; curled: number } {
  return {
    curled: stays ? smooth(droop / 0.8) : 0,
    dry: smooth((droop - 0.45 * turn) / 0.5),
    size: stays ? 1 - (CURL + UNEVEN * (turn - 0.5)) * smooth(droop) : 1 - smooth((droop - 0.2 - 0.4 * turn) / 0.4),
  };
}

// One leaf of a drawn part: its corners, their middle, the way its flat face looks, the stalk it hangs by, the level way it
// points, and its turn.
interface Leaf {
  readonly corners: number[];
  readonly middle: Vector3;
  readonly face: Vector3;
  readonly stalk: Vector3;
  // From its stalk to where its stalk is once it is curled up.
  readonly gather: Vector3;
  readonly limp: Vector3;
  readonly turn: number;
  readonly stays: boolean;
}

interface Leafy {
  readonly geometry: BufferGeometry;
  readonly leaves: Leaf[];
  // Its corners as the asset has them, fresh and dry.
  readonly at: Float32Array;
  readonly facing: Float32Array;
  readonly green: Float32Array;
  readonly dry: Float32Array;
  readonly give: Float32Array;
}

export interface EmblemTree {
  readonly group: Group;
  // Its still wood, its moving parts riding on it (art-kinds.ts).
  readonly body: InstancedMesh;
  readonly leaves: InstancedMesh;
  // How much of its leaf is on it (1 full), and how much of that is dry (0 to 1), as last drawn.
  readonly fullness: number;
  readonly dryness: number;
  // Draws it for this health at this many seconds of real time.
  update(health: number, seconds: number): void;
}

const hex = (colours: ArrayLike<number>, corner: number): string => `#${new Color(colours[corner * 3]!, colours[corner * 3 + 1]!, colours[corner * 3 + 2]!).getHexString()}`;

// Which closed shape each triangle is of, by its first triangle's number: triangles with a corner at one spot are one shape.
export function closedShapes(at: ArrayLike<number>): number[] {
  const parent = Array.from({ length: at.length / 9 }, (_, t) => t);
  const root = (t: number): number => {
    while (parent[t] !== t) t = parent[t] = parent[parent[t]!]!;
    return t;
  };
  const spots = new Map<string, number>();
  for (let corner = 0; corner < at.length / 3; corner += 1) {
    const spot = [0, 1, 2].map((c) => Math.round(at[corner * 3 + c]! * 1e4)).join();
    const triangle = Math.floor(corner / 3);
    if (spots.has(spot)) parent[root(triangle)] = root(spots.get(spot)!);
    else spots.set(spot, triangle);
  }
  return parent.map((_, triangle) => root(triangle));
}

// A part's own copy of its geometry, to be bent leaf by leaf, each leaf a shape touching no other.
function leafy(source: BufferGeometry, taken: { leaves: number }): Leafy {
  const geometry = source.clone();
  for (const name of ["position", "normal", "color", "sway"]) (geometry.getAttribute(name) as BufferAttribute | undefined)?.setUsage(DynamicDrawUsage);
  const copy = (name: string): Float32Array => Float32Array.from(geometry.getAttribute(name)?.array ?? []);
  const [at, facing, green, give] = [copy("position"), copy("normal"), copy("color"), copy("sway")];
  const dry = green.slice();

  const root = closedShapes(at);
  const shapes = new Map<number, number[]>();
  for (let corner = 0; corner < at.length / 3; corner += 1) {
    const dries = DRIES[hex(green, corner)];
    if (dries === undefined) continue;
    new Color(dries).toArray(dry, corner * 3);
    const shape = root[Math.floor(corner / 3)]!;
    if (!shapes.has(shape)) shapes.set(shape, []);
    shapes.get(shape)!.push(corner);
  }

  const point = (corner: number): Vector3 => new Vector3().fromArray(at, corner * 3);
  const mean = (corners: number[]): Vector3 => corners.reduce((sum, corner) => sum.add(point(corner)), new Vector3()).divideScalar(corners.length);
  const middle = mean([...shapes.values()].flat());
  const leaves = [...shapes.values()].map((corners, k): Leaf => {
    const stalk = corners.map(point).reduce((nearest, spot) => (spot.distanceTo(middle) < nearest.distanceTo(middle) ? spot : nearest));
    const own = mean(corners);
    // A flat shape's corner nearest its middle is the top or the foot of its thin way.
    const face = corners.map((corner) => point(corner).sub(own)).reduce((least, spot) => (spot.lengthSq() < least.lengthSq() ? spot : least)).normalize();
    const out = own.clone().sub(middle).setY(0);
    // Turned about this, what points out swings down.
    const limp = out.lengthSq() < 1e-6 ? new Vector3(1, 0, 0) : new Vector3(out.z, 0, -out.x).normalize();
    const turn = (taken.leaves * 0.618) % 1;
    taken.leaves += 1;
    return { corners, middle: own, face, stalk, gather: middle.clone().sub(own).multiplyScalar(GATHER * (1 - CURL)), limp, turn, stays: k % STAY_OF === 1 };
  });
  return { geometry, leaves, at, facing, green, dry, give };
}

const spot = new Vector3();
const round = new Vector3();
const hang = new Quaternion();

// Bends a part's leaves to a tree this far drooped; how much leaf is left on it, and how much of that is dry, by area.
function bend(part: Leafy, droop: number): { left: number; dry: number; whole: number } {
  const [position, normal, colour, sway] = ["position", "normal", "color", "sway"].map((name) => part.geometry.getAttribute(name) as BufferAttribute | undefined);
  const sum = { left: 0, dry: 0, whole: 0 };
  for (const { corners, middle, face, stalk, gather, limp, turn, stays } of part.leaves) {
    const { dry, size, curled } = leafPose(droop, turn, stays);
    hang.setFromAxisAngle(limp, LIMP * dry);
    for (const corner of corners) {
      // Curling up, it thickens about its middle, and its light goes round it as round a ball.
      round.fromArray(part.at, corner * 3).sub(middle);
      round.addScaledVector(face, round.dot(face) * (PLUMP - 1) * curled);
      spot.copy(round).add(middle).sub(stalk).applyQuaternion(hang).multiplyScalar(size).add(stalk).addScaledVector(gather, curled).toArray(position!.array, corner * 3);
      spot.fromArray(part.facing, corner * 3).lerp(round.normalize(), curled).normalize().applyQuaternion(hang).toArray(normal!.array, corner * 3);
      for (let c = corner * 3; c < corner * 3 + 3; c += 1) colour!.array[c] = part.green[c]! + (part.dry[c]! - part.green[c]!) * dry;
    }
    const area = corners.length * size * size;
    sum.whole += corners.length;
    sum.left += area;
    sum.dry += area * dry;
  }
  // A wobbling tree hangs still and heavy: it gives less in the wind.
  if (sway !== undefined) part.give.forEach((give, k) => (sway.array[k] = give * (1 - 0.8 * droop)));
  for (const attribute of [position, normal, colour, sway]) if (attribute !== undefined) attribute.needsUpdate = true;
  return sum;
}

// One of its own leaves, small, narrow, dry, level and about its middle, to fall.
function fallen({ geometry, leaves, at, dry }: Leafy): BufferGeometry {
  const { corners, face } = leaves.at(-1)!;
  const leaf = geometry.clone();
  const pick = (from: ArrayLike<number>): BufferAttribute => new BufferAttribute(Float32Array.from(corners.flatMap((corner) => [0, 1, 2].map((c) => from[corner * 3 + c]!))), 3);
  leaf.setAttribute("position", pick(at));
  leaf.setAttribute("normal", pick(geometry.getAttribute("normal").array));
  leaf.setAttribute("color", pick(dry));
  leaf.setAttribute("sway", new BufferAttribute(new Float32Array(corners.length), 1));
  leaf.applyQuaternion(new Quaternion().setFromUnitVectors(face, new Vector3(0, 1, 0)));
  leaf.center();
  leaf.computeBoundingSphere();
  const scale = FALLER_SIZE / leaf.boundingSphere!.radius;
  return leaf.scale(scale, scale, scale * FALLER_WIDTH);
}

// A plain tree to stand until the asset is there: a trunk and one round of leaf.
function plainTree(): BufferGeometry {
  const trunk = coloured(new CylinderGeometry(0.17, 0.26, CROWN_HEIGHT, 8).toNonIndexed().translate(0, CROWN_HEIGHT / 2, 0), WOOD);
  return mergeGeometries([trunk, coloured(new IcosahedronGeometry(CROWN_RADIUS, 1).translate(0, CROWN_HEIGHT, 0), "#6aa84f")].map((shape) => shape.deleteAttribute("uv")))!;
}

export function buildEmblemTree(meadowSize: number, kinds: ArtKinds, ramp: Texture): EmblemTree {
  const group = new Group();
  group.position.set(emblemAt(meadowSize).x - meadowSize / 2, 0, emblemAt(meadowSize).y - meadowSize / 2);
  const body = kinds.draw(EMBLEM_KIND, "default", 1, plainTree, ramp, "smooth");
  body.frustumCulled = false;
  group.add(body);
  const moving = body.userData.parts as Record<string, InstancedMesh>;
  // Each tree bends a copy of its own: the forest's and the corner's are never drawn at quite the same moment.
  const taken = { leaves: 0 };
  const parts = new Map([["", body] as const, ...Object.entries(moving)].map(([name, mesh]) => {
    const part = leafy(mesh.geometry, taken);
    mesh.geometry = part.geometry;
    return [name, part] as const;
  }));
  // Which way each bough goes from the trunk, level, and how far round that is.
  const boughs = BOUGHS.filter((name) => name in moving).map((name) => {
    const out = parts.get(name)!.leaves.reduce((sum, leaf) => sum.add(leaf.stalk), new Vector3()).setY(0).normalize();
    return { name, bow: new Vector3(out.z, 0, -out.x), round: Math.atan2(out.z, out.x) };
  });
  const hangs = new Vector3(ASIDE.z, 0, -ASIDE.x);

  const leaves = new InstancedMesh(fallen(parts.get(CROWN) ?? parts.get("")!), body.material, FALLERS);
  leaves.count = 0;
  leaves.frustumCulled = false;
  group.add(leaves);

  const matrix = new Matrix4();
  const at = new Vector3();
  const size = new Vector3();
  const turn = new Quaternion();
  const nod = new Quaternion();
  const euler = new Euler();
  const upright = new Vector3(0, 1, 0);
  let bent = -1;
  let [fullness, dryness] = [1, 0];

  function update(health: number, seconds: number): void {
    const { droop, sway } = emblemPose(health, seconds);
    // A change too small to see waits, so a steady forest's tree costs nothing to bend.
    if (Math.abs(droop - bent) > 0.002 || (droop !== bent && (droop === 0 || droop === 1))) {
      bent = droop;
      const sums = [...parts.values()].map((part) => bend(part, droop));
      const total = (of: "left" | "dry" | "whole"): number => sums.reduce((sum, part) => sum + part[of], 0);
      fullness = total("left") / total("whole");
      dryness = total("left") > 0 ? total("dry") / total("left") : 1;
    }
    body.setMatrixAt(0, matrix.identity());
    body.instanceMatrix.needsUpdate = true;
    for (const { name, bow, round } of boughs) {
      // Up and down, and a little from side to side after it.
      turn.setFromAxisAngle(bow, BOW * droop + sway(round)).multiply(nod.setFromAxisAngle(upright, 0.8 * sway(round + 0.9)));
      posePart(body, name, 0, turn);
    }
    posePart(body, CROWN, 0, turn.setFromAxisAngle(hangs, HANG * droop + 0.8 * sway(2)));

    leaves.count = Math.min(FALLERS, Math.ceil((FALLERS + 1) * droop));
    for (let k = 0; k < leaves.count; k += 1) {
      const through = (k * 0.618 + seconds / FALL_SECONDS) % 1;
      const fall = Math.min(1, through / LANDS);
      const about = k * 2.4;
      const reach = CROWN_RADIUS * (0.5 + 0.5 * ((k * 0.37) % 1));
      const [drift, tumble] = [Math.sin(seconds * 1.7 + k) * 0.25 * fall * (1 - fall) * 4, 1 - smooth((fall - 0.7) / 0.3)];
      at.set(Math.cos(about) * reach * (1 + 0.3 * fall) + drift, (1.5 + 0.3 * ((k * 0.53) % 1)) * (1 - fall) + 0.04, Math.sin(about) * reach * (1 + 0.3 * fall) + drift * 0.5);
      turn.setFromEuler(euler.set(Math.sin(seconds * 3 + k) * 0.8 * tumble, about + 3 * fall, Math.cos(seconds * 2.5 + k) * 0.6 * tumble));
      // It comes loose little by little, lies a while, and is gone the same way; and one more or fewer falls the same way too.
      const whole = smooth(through / 0.08) * (1 - smooth((through - 0.9) / 0.1)) * smooth(((FALLERS + 1) * droop - k) / 2);
      leaves.setMatrixAt(k, matrix.compose(at, turn, size.setScalar(whole)));
    }
    leaves.instanceMatrix.needsUpdate = true;
  }

  update(1, 0);
  return {
    group,
    body,
    leaves,
    get fullness() {
      return fullness;
    },
    get dryness() {
      return dryness;
    },
    update,
  };
}
