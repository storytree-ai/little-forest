import { forestGap, GAP_WIDTH } from "@little-forest/animals/gap";
import { glade } from "@little-forest/meadow/meadow";

import { CROWN_RADIUS, EMBLEM_AT } from "./emblem-tree.ts";
import { buildFlatPieces, type FlatPieces, type FlatSources } from "./flattened.ts";
import { edgeShrubs } from "./forest-edge.ts";
import { islandEdge } from "./island.ts";

// The meadow's still scenery, as in Mick's two pictures of storytree 0.2's pine-kit forest: pines in small groves,
// grey boulders and stone heaps, ferns, low bushes and a few logs scattered naturally over the island round the glade.
// Each is one of the bought kit's pieces flattened to pictures by the art factory (ADR-0031), drawn on its card with
// its own shape for the shadow (flattened.ts); the art factory's earlier rebuilds of them are no longer drawn here.
// Set out once, seeded by the meadow's size and never by its seed, so a capture is repeatable and a start-over keeps
// it. All of it stands outside the glade, where she plants and the animals graze, and off the way to the gap; the tall
// pines only beyond the far sides, so under the fixed camera they stand behind the glade and hide nothing in it.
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

// The groves: where each stands beyond the far sides, in cells from the glade's low corner, and how many pines it has.
// The far sides are the glade's low x (the gap's side, up and left on her screen) and low y (up and right).
const GROVES: { at: [number, number]; pines: number }[] = [
  // Beyond the low-x side, up and left on her screen: by its far end, either side of the gap's way, and at its corner.
  { at: [-2.4, 2.1], pines: 3 },
  { at: [-2.3, 8.9], pines: 3 },
  { at: [-1.9, 12.4], pines: 4 },
  // Beyond the low-y side, up and right: along it and at its corner.
  { at: [2.6, -2.2], pines: 3 },
  { at: [7.5, -2.1], pines: 4 },
  { at: [12, -1.7], pines: 3 },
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
  { kind: "stone-heap", at: [6.3, -2] },
  { kind: "boulder", at: [11.7, 3] },
  { kind: "stone-heap", at: [11.6, 4.6] },
  { kind: "boulder", at: [11.4, 5.9] },
  { kind: "boulder", at: [5.9, 11.4] },
  { kind: "stone-heap", at: [1.5, 11.6] },
];
// Each kind's size on the island against its flattened picture's (the style sheet's): Mick's pictures' boulders and
// stone heaps stand bigger beside their pines than the style sheet's pebbles.
const KIND_SCALE: Record<SceneryKind, number> = { pine: 1, boulder: 1.6, "stone-heap": 1.3, log: 1, fern: 1, bush: 1 };
// How many of each other low thing is scattered over the island round the glade, at the density of Mick's pictures.
const SCATTER: [SceneryKind, number][] = [
  ["log", 3],
  ["bush", 8],
  ["fern", 14],
];

// The scenery of a meadow this many cells a side: its pine groves, its rocks and its scattered low things.
export function sceneryPieces(size: number): SceneryPiece[] {
  const { min } = glade(size);
  const random = mulberry32(size + 101);
  // Each kind's pieces in turn, so every one of them is seen.
  const used: Partial<Record<SceneryKind, number>> = {};
  const pick = (kind: SceneryKind) => PIECES[kind][(used[kind] = (used[kind] ?? -1) + 1) % PIECES[kind].length]!;
  const pieces: SceneryPiece[] = [];
  for (const { at, pines } of GROVES) {
    for (let k = 0; k < pines; k += 1) {
      // Round the grove's middle, each pine a little over a cell from the next.
      const angle = (k / pines) * Math.PI * 2 + random() * 0.8;
      const reach = k === 0 && pines > 3 ? 0 : 0.75 + random() * 0.35;
      const [x, y] = [min + at[0] + Math.cos(angle) * reach, min + at[1] + Math.sin(angle) * reach];
      if (fits(size, x, y, 0.6, pieces, 0.9)) pieces.push({ kind: "pine", id: pick("pine"), x, y, scale: 0.85 + random() * 0.3 });
    }
  }
  for (const { kind, at } of ROCKS) {
    const [x, y] = [min + at[0], min + at[1]];
    if (fits(size, x, y, 1.1, pieces, 0.85)) pieces.push({ kind, id: pick(kind), x, y, scale: KIND_SCALE[kind] * (0.85 + random() * 0.3) });
  }
  for (const [kind, count] of SCATTER) {
    let placed = 0;
    for (let tries = 0; placed < count && tries < 400; tries += 1) {
      // Over the band the fixed camera sees, which looks along the meadow's diagonal: across her screen with x - y, up
      // and down it with x + y, and a little past its edges, so a piece now and then is cut by one as in a picture.
      const [u, v] = [(random() - 0.5) * 26, -10 + random() * 19];
      const [x, y] = [size / 2 + (v + u) / 2, size / 2 + (v - u) / 2];
      if (!fits(size, x, y, 1.1, pieces, kind === "fern" ? 0.6 : 0.85)) continue;
      pieces.push({ kind, id: pick(kind), x, y, scale: KIND_SCALE[kind] * (0.85 + random() * 0.3) });
      placed += 1;
    }
  }
  return pieces;
}

// Whether a piece can stand here: on the island clear of its rim, this far clear of the glade, off the way to the
// gap, out from under the emblem tree, and apart from what already stands.
function fits(size: number, x: number, y: number, clear: number, pieces: readonly SceneryPiece[], apart: number): boolean {
  const { min, max } = glade(size);
  const gap = forestGap(size);
  const half = size / 2;
  if (islandEdge(x - half, y - half) > -1) return false;
  if (x > min - clear && x < max + clear && y > min - clear && y < max + clear) return false;
  if (x < gap.x + 1 && x > gap.outsideX - 3 && Math.abs(y - gap.y) < GAP_WIDTH / 2 + 0.6) return false;
  if (Math.hypot(x - EMBLEM_AT.x, y - EMBLEM_AT.y) < CROWN_RADIUS + 0.9) return false;
  return pieces.every((piece) => Math.hypot(piece.x - x, piece.y - y) >= apart);
}

// The scenery and the forest edge's shrubs, drawn from the flattened pieces: one instanced card (and shape) a piece.
export function buildScenery(sources: FlatSources, meadowSize: number): FlatPieces {
  const half = meadowSize / 2;
  return buildFlatPieces(
    [...edgeShrubs(meadowSize), ...sceneryPieces(meadowSize)].map(({ id, x, y, scale }) => ({ id, x: x - half, z: y - half, scale })),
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
