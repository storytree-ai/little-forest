import { forestGap, GAP_WIDTH } from "@little-forest/animals/gap";
import { glade, type Footprint } from "@little-forest/meadow/meadow";

import { CROWN_RADIUS, EMBLEM_AT } from "./emblem-tree.ts";
import { buildFlatPieces, type FlatPieces, type FlatSources } from "./flattened.ts";
import { islandEdge } from "./island.ts";

// The meadow's still scenery, as in Mick's two pictures of storytree 0.2's pine-kit forest: pines in small groves,
// grey boulders and stone heaps, ferns, low bushes and a few logs scattered naturally over the land round the glade.
// A fresh game opens on a forest (ADR-0032 D1): groves stand on every side of the glade and run on past every edge of
// her screen, so her patch reads as a section of a wider forest.
// Each is one of the bought kit's pieces flattened to pictures by the art factory (ADR-0031), drawn on its card with
// its own shape for the shadow (flattened.ts); the art factory's earlier rebuilds of them are no longer drawn here.
// Set out once, seeded by the meadow's size and never by its seed, so a capture is repeatable and a start-over keeps
// it. All of it stands outside the glade, where she plants and the animals graze, and off the way to the gap; the tall
// pines on the near sides stand off the glade's near corner, so under the fixed camera they hide nothing in it.
export const SCENERY_KINDS = ["pine", "boulder", "stone-heap", "log", "fern", "bush"] as const;
export type SceneryKind = (typeof SCENERY_KINDS)[number];

// The flattened pieces of each kind (flattened/flattened.json).
export const PIECES: Record<SceneryKind, readonly string[]> = {
  pine: ["pine-01", "pine-02", "pine-03", "pine-04"],
  boulder: ["boulder-01", "boulder-02", "boulder-03", "boulder-08", "boulder-09"],
  "stone-heap": ["stone-heap-04", "stone-heap-05", "stone-heap-06", "stone-heap-07"],
  log: ["log-01", "log-02"],
  fern: ["fern-01", "fern-02", "fern-03"],
  bush: ["bush-01", "bush-02", "bush-03"],
};

export interface SceneryPiece {
  readonly kind: SceneryKind;
  // Which flattened piece it is.
  readonly id: string;
  // Where it stands, in meadow cells, and its size against its picture's.
  readonly x: number;
  readonly y: number;
  readonly scale: number;
}

// The groves: where each stands, in cells across her screen (u, rightward) and down it (v, toward her) from the
// meadow's middle, and how many pines it has. The camera shows about 11 cells either way across and 9 up and down, and
// the glade is the diamond |u| + |v| <= 7.1; the way to the gap leaves it up and left.
const GROVES: { at: [number, number]; pines: number }[] = [
  // Beyond the far sides, up the screen: either side of the gap's way and along the top, one cut by its edge.
  { at: [-9.8, -1.6], pines: 4 },
  { at: [-8.6, -8.1], pines: 3 },
  { at: [-2.8, -8.2], pines: 3 },
  { at: [0.6, -9.4], pines: 3 },
  { at: [3.8, -7.4], pines: 4 },
  { at: [7.4, -5.9], pines: 4 },
  { at: [5.8, -9.9], pines: 3 },
  // Beyond the right, its middle and past its edge.
  { at: [9.6, -1.8], pines: 4 },
  { at: [9.2, 3.4], pines: 3 },
  { at: [12, 0.6], pines: 3 },
  { at: [11.9, -5.4], pines: 3 },
  // Beyond the near sides, down the screen, off the glade's near corner, some cut by the bottom edge.
  { at: [6.3, 7.4], pines: 3 },
  { at: [9.4, 8.6], pines: 3 },
  { at: [2.4, 9.6], pines: 3 },
  { at: [-3.4, 9.7], pines: 3 },
  { at: [-7.8, 8.6], pines: 3 },
  // Beyond the left, below the gap's way and past its edge.
  { at: [-9, 4.4], pines: 3 },
  { at: [-12, 0.8], pines: 3 },
  { at: [-12, -6.8], pines: 3 },
  { at: [-11.8, 6.2], pines: 3 },
];
// The rocks: where each boulder and stone heap stands, in cells from the glade's low corner. Set by hand, as 0.2 set
// its rocks beside its pine groves, in the ring round the glade that the fixed camera sees: by the groves at the far
// sides and either side of the way to the gap, and along the near sides, clear of the emblem tree. None stands under
// the tray at the right of her screen or in the strip at its bottom where her wrists rest.
const ROCKS: { kind: "boulder" | "stone-heap"; at: [number, number] }[] = [
  { kind: "stone-heap", at: [-1.3, 8.3] },
  { kind: "boulder", at: [-1.4, 3.4] },
  { kind: "stone-heap", at: [4.6, -1.6] },
  { kind: "boulder", at: [5.6, -2.6] },
  { kind: "stone-heap", at: [6.5, -1.9] },
  { kind: "boulder", at: [11.7, 3] },
  { kind: "stone-heap", at: [11.6, 4.6] },
  { kind: "boulder", at: [11.4, 5.9] },
  { kind: "boulder", at: [5.9, 11.4] },
  { kind: "stone-heap", at: [1.5, 11.6] },
];
// Each kind's size on the island against its flattened picture's (the style sheet's): Mick's pictures' boulders and
// stone heaps stand bigger beside their pines than the style sheet's pebbles.
const KIND_SCALE: Record<SceneryKind, number> = { pine: 1, boulder: 1.6, "stone-heap": 1.3, log: 1, fern: 1, bush: 1 };
// Each kind's footprint (meadow.ts) at its size on the island and a scale of 1: the ground under it, where nothing else
// is set out, planted or made, roughly half its picture's width at the ground. The animals go round all of it but the
// ferns, which are soft. Pieces stand at up to MOST_SCALE.
const FOOTPRINT: Record<SceneryKind, number> = { pine: 0.42, boulder: 0.4, "stone-heap": 0.5, log: 0.5, fern: 0.3, bush: 0.5 };
const MOST_SCALE = 1.15;

// A piece's footprint, by its kind and size.
export function footprint(piece: SceneryPiece): Footprint {
  return { x: piece.x, y: piece.y, radius: (FOOTPRINT[piece.kind] * piece.scale) / KIND_SCALE[piece.kind], solid: piece.kind !== "fern" };
}

// How many of each other low thing is scattered over the land round the glade, at the density of Mick's pictures.
const SCATTER: [SceneryKind, number][] = [
  ["log", 4],
  ["bush", 14],
  ["fern", 22],
];

// The scenery of a meadow this many cells a side: its pine groves, its rocks and its scattered low things.
export function sceneryPieces(size: number): SceneryPiece[] {
  const { min } = glade(size);
  const random = mulberry32(size + 101);
  const across = Math.SQRT1_2;
  // Each kind's pieces in turn, so every one of them is seen.
  const used: Partial<Record<SceneryKind, number>> = {};
  const pick = (kind: SceneryKind) => PIECES[kind][(used[kind] = (used[kind] ?? -1) + 1) % PIECES[kind].length]!;
  const pieces: SceneryPiece[] = [];
  for (const { at, pines } of GROVES) {
    for (let k = 0; k < pines; k += 1) {
      // Round the grove's middle, each pine a little over a cell from the next; a bigger grove has one in its middle.
      const angle = (k / pines) * Math.PI * 2 + random() * 0.8;
      const reach = pines > 3 ? (k === 0 ? 0 : 0.95 + random() * 0.15) : 0.7 + random() * 0.3;
      const [u, v] = at;
      const [x, y] = [size / 2 + (v + u) * across + Math.cos(angle) * reach, size / 2 + (v - u) * across + Math.sin(angle) * reach];
      if (fits(size, x, y, 0.6, pieces, "pine")) pieces.push({ kind: "pine", id: pick("pine"), x, y, scale: 0.85 + random() * 0.3 });
    }
  }
  for (const { kind, at } of ROCKS) {
    const [x, y] = [min + at[0], min + at[1]];
    if (fits(size, x, y, 1.1, pieces, kind)) pieces.push({ kind, id: pick(kind), x, y, scale: KIND_SCALE[kind] * (0.85 + random() * 0.3) });
  }
  for (const [kind, count] of SCATTER) {
    let placed = 0;
    for (let tries = 0; placed < count && tries < 400; tries += 1) {
      // Over the band the fixed camera sees, which looks along the meadow's diagonal: across her screen with x - y, up
      // and down it with x + y, and a little past its edges, so a piece now and then is cut by one as in a picture.
      const [u, v] = [(random() - 0.5) * 32, -13 + random() * 26];
      const [x, y] = [size / 2 + (v + u) / 2, size / 2 + (v - u) / 2];
      if (!fits(size, x, y, 1.1, pieces, kind)) continue;
      pieces.push({ kind, id: pick(kind), x, y, scale: KIND_SCALE[kind] * (0.85 + random() * 0.3) });
      placed += 1;
    }
  }
  return pieces;
}

// Whether a piece can stand here: on the island clear of its rim, this far clear of the glade, off the way to the
// gap, out from under the emblem tree, and its footprint, at the most its size can be, clear of what already stands.
function fits(size: number, x: number, y: number, clear: number, pieces: readonly SceneryPiece[], kind: SceneryKind): boolean {
  const { min, max } = glade(size);
  const gap = forestGap(size);
  const half = size / 2;
  if (islandEdge(x - half, y - half) > -1) return false;
  if (x > min - clear && x < max + clear && y > min - clear && y < max + clear) return false;
  if (x < gap.x + 1 && x > gap.outsideX - 3 && Math.abs(y - gap.y) < GAP_WIDTH / 2 + 0.6) return false;
  if (Math.hypot(x - EMBLEM_AT.x, y - EMBLEM_AT.y) < CROWN_RADIUS + 0.9) return false;
  const radius = FOOTPRINT[kind] * MOST_SCALE;
  return pieces.every((piece) => Math.hypot(piece.x - x, piece.y - y) >= footprint(piece).radius + radius);
}

// The scenery, drawn from the flattened pieces: one instanced card (and shape) a piece.
export function buildScenery(sources: FlatSources, meadowSize: number): FlatPieces {
  const half = meadowSize / 2;
  return buildFlatPieces(
    sceneryPieces(meadowSize).map(({ id, x, y, scale }) => ({ id, x: x - half, z: y - half, scale })),
    sources,
  );
}

export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
