import { Euler, Group, type InstancedMesh, Matrix4, Quaternion, Vector3, type Texture } from "three";

import { glade } from "@little-forest/meadow/meadow";

import type { ArtKinds } from "./art-kinds.ts";

// The meadow's still scenery, in storytree 0.2's look: boulders, stone heaps and a log or two lying in the grass, pines
// standing just inside the forest beyond the far sides of the edge, and ferns and bushes by the edge and beside the
// rocks. Set out once, seeded by the meadow's size and never by its seed, so a capture is repeatable and a start-over
// keeps it. All of it stands outside the glade, where she plants and the animals graze, and off the way to the gap; the
// tall pines only beyond the far sides, so under the fixed camera they stand behind the glade and hide nothing in it.
// Each kind is drawn through the art seam from its accepted asset, one InstancedMesh; a kind with no accepted asset is
// left out, never drawn as a code shape.
export const SCENERY_KINDS = ["boulder", "stone-heap", "log", "pine", "fern", "bush"] as const;
export type SceneryKind = (typeof SCENERY_KINDS)[number];
// The state each kind is drawn in: the pine full grown, the rest in their one state.
const STATE: Record<SceneryKind, string> = { boulder: "default", "stone-heap": "default", log: "default", pine: "grown", fern: "default", bush: "default" };

export interface SceneryPiece {
  readonly kind: SceneryKind;
  // Where it stands, in meadow cells, its turn about the vertical and its size against its asset's.
  readonly x: number;
  readonly y: number;
  readonly turn: number;
  readonly scale: number;
}

export interface Scenery {
  readonly group: Group;
  readonly meshes: Partial<Record<SceneryKind, InstancedMesh>>;
}

// Where each piece stands, in cells from the glade's low corner (lo) or high corner (hi), and which way a log lies.
// The far sides are the glade's low x (the gap's side, up and left on her screen) and low y (up and right); the near
// sides, its high x and y, show only low things.
const SPOTS: { kind: SceneryKind; from: [Corner, number, Corner, number]; lies?: number }[] = [
  // Beyond the low-y side (up and right): three pines, a fern at their feet and a log before them.
  { kind: "pine", from: ["lo", 4, "lo", -1.2] },
  { kind: "pine", from: ["lo", 5.8, "lo", -1.6] },
  { kind: "pine", from: ["lo", 7.6, "lo", -1.1] },
  { kind: "fern", from: ["lo", 4.9, "lo", -1] },
  { kind: "log", from: ["lo", 6.6, "lo", -0.8], lies: 0 },
  // Beyond the low-x side (up and left), short of the gap: a boulder.
  { kind: "boulder", from: ["lo", -0.8, "lo", 4] },
  // Beyond the high-x side (down and right): a boulder and a stone heap with a fern between them, a bush and a log.
  { kind: "boulder", from: ["hi", 1.2, "lo", 2.6] },
  { kind: "fern", from: ["hi", 1.1, "lo", 3.6] },
  { kind: "stone-heap", from: ["hi", 1.5, "lo", 4.6] },
  { kind: "bush", from: ["hi", 2, "lo", 3.4] },
  { kind: "log", from: ["hi", 1.2, "lo", 5.9], lies: Math.PI / 2 },
  // Beyond the high-y side (down and left), clear of the emblem tree: a stone heap, a boulder and a bush behind them.
  { kind: "stone-heap", from: ["lo", 5.6, "hi", 1.2] },
  { kind: "boulder", from: ["lo", 6.3, "hi", 0.9] },
  { kind: "bush", from: ["lo", 5.2, "hi", 1.9] },
];
type Corner = "lo" | "hi";

// The scenery of a meadow this many cells a side, each piece a little turned and sized by the seeded jitter.
export function sceneryPieces(size: number): SceneryPiece[] {
  const { min, max } = glade(size);
  const corner = { lo: min, hi: max };
  const random = mulberry32(size + 101);
  return SPOTS.map(({ kind, from: [cx, dx, cy, dy], lies }) => {
    const turn = lies === undefined ? random() * Math.PI * 2 : lies + (random() - 0.5) * 0.5;
    return { kind, x: corner[cx] + dx, y: corner[cy] + dy, turn, scale: 0.9 + random() * 0.2 };
  });
}

export function buildScenery(kinds: ArtKinds, ramp: Texture, meadowSize: number): Scenery {
  const group = new Group();
  const meshes: Partial<Record<SceneryKind, InstancedMesh>> = {};
  const pieces = sceneryPieces(meadowSize);
  const matrix = new Matrix4();
  const turn = new Quaternion();
  const euler = new Euler();
  const at = new Vector3();
  const scale = new Vector3();
  for (const kind of SCENERY_KINDS) {
    if (!kinds.has(kind, STATE[kind])) continue;
    const mine = pieces.filter((piece) => piece.kind === kind);
    const mesh = kinds.draw(kind, STATE[kind], mine.length, () => {
      throw new Error(`${kind} has no asset`);
    }, ramp);
    mine.forEach((piece, i) =>
      mesh.setMatrixAt(i, matrix.compose(at.set(piece.x - meadowSize / 2, 0, piece.y - meadowSize / 2), turn.setFromEuler(euler.set(0, piece.turn, 0)), scale.setScalar(piece.scale))),
    );
    mesh.frustumCulled = false;
    meshes[kind] = mesh;
    group.add(mesh);
  }
  return { group, meshes };
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
