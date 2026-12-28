import { type Area, glade, type Footprint, MEADOW_SIZE } from "@little-forest/meadow/meadow";
import { type River, rockAt } from "@little-forest/meadow/river";

import { CROWN_RADIUS, EMBLEM_AT } from "./emblem-tree.ts";
import { buildFlatPieces, type FlatPieces, type FlatSources } from "./flattened.ts";
import { illness } from "./plant-moves.ts";
import { islandEdge } from "./island.ts";

// The meadow's still scenery, as in Mick's two pictures of storytree 0.2's pine-kit forest: pines in small groves,
// grey boulders and stone heaps, ferns, low bushes and a few logs scattered naturally over the land round the glade.
// A fresh game opens on a forest (ADR-0032 D1): groves stand on every side of the glade and run on past every edge of
// her screen, so her patch reads as a section of a wider forest.
// Each is one of the bought kit's pieces flattened to pictures by the art factory (ADR-0031), drawn on its card with
// its own shape for the shadow (flattened.ts).
// Round where she starts it is set out once, never by the meadow's seed, so a capture is repeatable and a start-over keeps
// it. On the bigger map (ADR-0040 D5) the forest runs on past that, from its own seed, WOOD cells square at a time as she
// comes near: thick with groves in one, open in the next. By where she starts, all of it stands outside the glade, where she plants and the animals graze; the tall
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
  // A stone laid in the river for the animals to cross by: in nothing's way.
  readonly step?: boolean;
}

// The groves: where each stands, in cells across her screen (u, rightward) and down it (v, toward her) from the
// meadow's middle, and how many pines it has. The camera shows about 11 cells either way across and 9 up and down, and
// the glade is the diamond |u| + |v| <= 7.1.
const GROVES: { at: [number, number]; pines: number }[] = [
  // Beyond the far sides, up the screen: up the left and along the top, one cut by its edge.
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
  // Beyond the left, and past its edge.
  { at: [-9, 4.4], pines: 3 },
  { at: [-12, 0.8], pines: 3 },
  { at: [-12, -6.8], pines: 3 },
  { at: [-11.8, 6.2], pines: 3 },
];
// The rocks: where each boulder and stone heap stands, in cells from the glade's low corner. Set by hand, as 0.2 set
// its rocks beside its pine groves, in the ring round the glade that the fixed camera sees: by the groves at the far
// sides, and along the near sides, clear of the emblem tree. None stands under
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
// Each kind's size on the island against its flattened picture's (flatten.json's): Mick's pictures' boulders and
// stone heaps stand bigger beside their pines than their pictures' pebbles.
export const KIND_SCALE: Record<SceneryKind, number> = { pine: 1, boulder: 1.6, "stone-heap": 1.3, log: 1, fern: 1, bush: 1 };
// Each kind's footprint (meadow.ts) at its size on the island and a scale of 1: the ground under it, where nothing else
// is set out, planted or made, roughly half its picture's width at the ground. The animals go round all of it but the
// ferns, which are soft. Pieces stand at up to MOST_SCALE.
const FOOTPRINT: Record<SceneryKind, number> = { pine: 0.42, boulder: 0.4, "stone-heap": 0.5, log: 0.5, fern: 0.3, bush: 0.5 };
const MOST_SCALE = 1.15;

// A piece's footprint, by its kind and size; and whether it is a stone's, which not even short grass grows through.
export function footprint(piece: SceneryPiece): Footprint & { readonly stone: boolean } {
  return { stone: piece.kind === "boulder" || piece.kind === "stone-heap", x: piece.x, y: piece.y, radius: (FOOTPRINT[piece.kind] * piece.scale) / KIND_SCALE[piece.kind], solid: piece.kind !== "fern" && piece.step !== true, shelter: piece.kind === "pine" || piece.kind === "bush" };
}

export function ofStone(thing: Footprint): boolean {
  return "stone" in thing && thing.stone === true;
}

// What of it a flood clears, as it clears every plant that is not a tree (ADR-0046 D5): the ferns and bushes, and nothing else.
export function floodClears(kind: SceneryKind): boolean {
  return kind === "fern" || kind === "bush";
}
// How far gone in a flood one standing at (x, y) is, given how far each place is (the meadow's washed): as far as the worst of
// the ground under it, so that none stands with its edge in the water.
const FLOOD_REACH = 0.25;
export function washedAt(washed: (x: number, y: number) => number, x: number, y: number): number {
  return Math.max(washed(x, y), washed(x - FLOOD_REACH, y), washed(x + FLOOD_REACH, y), washed(x, y - FLOOD_REACH), washed(x, y + FLOOD_REACH));
}
const CLEARED_BY_FLOOD = new Set(SCENERY_KINDS.filter(floodClears).flatMap((kind) => PIECES[kind]));

// How many of each other low thing is scattered over the land round the glade, at the density of Mick's pictures.
const SCATTER: [SceneryKind, number][] = [
  ["log", 4],
  ["bush", 14],
  ["fern", 22],
];

// The scenery round where she starts, in a meadow this many cells a side: its pine groves, its rocks and its scattered low
// things.
export function sceneryPieces(size: number): SceneryPiece[] {
  if (size > MEADOW_SIZE) {
    const off = (size - MEADOW_SIZE) / 2;
    return sceneryPieces(MEADOW_SIZE).map((piece) => ({ ...piece, x: piece.x + off, y: piece.y + off }));
  }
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

// Whether a piece can stand here: on the island clear of its rim, this far clear of the glade, out from under the
// emblem tree, and its footprint, at the most its size can be, clear of what already stands.
function fits(size: number, x: number, y: number, clear: number, pieces: readonly SceneryPiece[], kind: SceneryKind): boolean {
  const { min, max } = glade(size);
  const half = size / 2;
  if (islandEdge(x - half, y - half) > -1) return false;
  if (x > min - clear && x < max + clear && y > min - clear && y < max + clear) return false;
  if (Math.hypot(x - EMBLEM_AT.x, y - EMBLEM_AT.y) < CROWN_RADIUS + 0.9) return false;
  const radius = FOOTPRINT[kind] * MOST_SCALE;
  return pieces.every((piece) => Math.hypot(piece.x - x, piece.y - y) >= footprint(piece).radius + radius);
}

// The bigger map's woods are set out this many cells square at a time, each piece's middle at least WOOD_EDGE inside, so
// none ever stands in one of the next wood's. How many groves a wood has, thick, and open; and the share of them open.
const WOOD = 12;
const WOOD_EDGE = 0.7;
const THICK = [3, 5] as const;
const OPEN = [0, 1] as const;
const OPEN_SHARE = 0.35;
// How many of each other thing a wood has, at most, about as many as stand round where she starts.
const WOOD_SCATTER: [SceneryKind, number][] = [
  ["stone-heap", 1],
  ["boulder", 1],
  ["log", 1],
  ["bush", 4],
  ["fern", 6],
];
// The land round where she starts, whose scenery is its own, reaches this far across her screen and down it from the
// map's middle, in cells either way.
const START_ACROSS = 14;
const START_DOWN = 11.7;

// How far everything keeps from the river's banks, but for the rocks, which lie along them; how many rocks more than elsewhere a
// wood high in the mountains has; and how the stones of a crossing are laid: this far apart across it, about this big.
const RIVER_CLEAR = 0.35;
const MOUNTAIN_ROCKS = 16;
const MOUNTAIN_ROCK_BIG = 1.5;
const STONES_APART = 0.8;
const STONE_SCALE = 1.15;

// The stones across the river, a line of them bank to bank at each crossing, each a little out of line.
function crossingStones(river: River, seed: number): SceneryPiece[] {
  const random = mulberry32(seed ^ 0x51ed270b);
  return river.crossings.flatMap(({ x, y, acrossX, acrossY, half }) => {
    const many = Math.ceil((2 * half) / STONES_APART) + 1;
    return Array.from({ length: many }, (_, k): SceneryPiece => {
      const [off, aside] = [(k - (many - 1) / 2) * STONES_APART, (random() - 0.5) * 0.4];
      return { kind: "boulder", id: PIECES.boulder[Math.floor(random() * PIECES.boulder.length)]!, x: x + acrossX * off - acrossY * aside, y: y + acrossY * off + acrossX * aside, scale: STONE_SCALE * (0.85 + random() * 0.3), step: true };
    });
  });
}

// The forest's scenery over any cells of a map this big, from this seed: whatever stands on them, the same each time. By its
// river, if it has one, nothing stands in the channel but the crossings' stones, and its mountains are rocky.
export function sceneryRound(size: number, seed: number, river?: River): (area: Area) => SceneryPiece[] {
  const dry = (piece: SceneryPiece): boolean => river === undefined || !river.bed(piece.x, piece.y, footprint(piece).radius + RIVER_CLEAR);
  const start = sceneryPieces(size).filter(dry);
  const stones = river === undefined ? [] : crossingStones(river, seed);
  if (size <= MEADOW_SIZE) return () => start;
  const woods = new Map<number, SceneryPiece[]>();
  const side = Math.ceil(size / WOOD);

  function wood(column: number, row: number): SceneryPiece[] {
    const random = mulberry32(seed ^ Math.imul(column + 1, 0x27d4eb2f) ^ Math.imul(row + 1, 0x165667b1));
    const [left, top] = [column * WOOD, row * WOOD];
    const pieces: SceneryPiece[] = [];
    const pick = (kind: SceneryKind): string => PIECES[kind][Math.floor(random() * PIECES[kind].length)]!;
    const free = (x: number, y: number, kind: SceneryKind, big = 1): boolean => {
      if (x < left + WOOD_EDGE || y < top + WOOD_EDGE || x > left + WOOD - WOOD_EDGE || y > top + WOOD - WOOD_EDGE) return false;
      const [u, v] = [x - size / 2, y - size / 2];
      if (Math.abs(u - v) * Math.SQRT1_2 < START_ACROSS && Math.abs(u + v) * Math.SQRT1_2 < START_DOWN) return false;
      const wide = FOOTPRINT[kind] * MOST_SCALE * big;
      return pieces.every((piece) => Math.hypot(piece.x - x, piece.y - y) >= footprint(piece).radius + wide);
    };
    const [fewest, most] = random() < OPEN_SHARE ? OPEN : THICK;
    const groves = fewest + Math.floor(random() * (most - fewest + 1));
    for (let grove = 0; grove < groves; grove += 1) {
      const [x, y, pines] = [left + 1.8 + random() * (WOOD - 3.6), top + 1.8 + random() * (WOOD - 3.6), 3 + Math.floor(random() * 2)];
      for (let k = 0; k < pines; k += 1) {
        const angle = (k / pines) * Math.PI * 2 + random() * 0.8;
        const reach = pines > 3 ? (k === 0 ? 0 : 0.95 + random() * 0.1) : 0.7 + random() * 0.3;
        const [px, py] = [x + Math.cos(angle) * reach, y + Math.sin(angle) * reach];
        if (free(px, py, "pine")) pieces.push({ kind: "pine", id: pick("pine"), x: px, y: py, scale: 0.85 + random() * 0.3 });
      }
    }
    for (const [kind, count] of WOOD_SCATTER) {
      for (let k = 0; k < count; k += 1) {
        const [x, y] = [left + random() * WOOD, top + random() * WOOD];
        if (random() < 0.75 && free(x, y, kind)) pieces.push({ kind, id: pick(kind), x, y, scale: KIND_SCALE[kind] * (0.85 + random() * 0.3) });
      }
    }
    // Rocks, thicker the higher, and some of them bigger.
    const high = river === undefined ? 0 : rockAt(river, left + WOOD / 2, top + WOOD / 2);
    for (let k = 0; k < Math.round(high * MOUNTAIN_ROCKS); k += 1) {
      const [x, y, kind] = [left + random() * WOOD, top + random() * WOOD, random() < 0.7 ? "boulder" : "stone-heap"] as const;
      const big = 1 + random() ** 2 * (MOUNTAIN_ROCK_BIG - 1);
      if (free(x, y, kind, big)) pieces.push({ kind, id: pick(kind), x, y, scale: KIND_SCALE[kind] * (0.85 + random() * 0.3) * big });
    }
    return pieces.filter(dry);
  }

  return ({ minX, minY, maxX, maxY }) => {
    const found = [...start, ...stones];
    for (let row = Math.max(0, Math.floor(minY / WOOD)); row < Math.min(side, Math.ceil(maxY / WOOD)); row += 1) {
      for (let column = Math.max(0, Math.floor(minX / WOOD)); column < Math.min(side, Math.ceil(maxX / WOOD)); column += 1) {
        const key = row * side + column;
        if (!woods.has(key)) woods.set(key, wood(column, row));
        found.push(...woods.get(key)!);
      }
    }
    return found.filter((piece) => piece.x >= minX && piece.y >= minY && piece.x < maxX && piece.y < maxY);
  };
}

// The scenery, drawn from the flattened pieces: one instanced card (and shape) a piece.
export interface Scenery extends Omit<FlatPieces, "drown"> {
  // Sets out what stands on these cells of the map, drawing what of it can be in her sight (stand it on the land after);
  // and all that stands there.
  over(area: Area): SceneryPiece[];
  // Draws its ferns and bushes as far gone in a flood as `washed` gives at their (x, y) in meadow cells (the meadow's washed),
  // slumping, then gone; and gives how many of all that stands on the cells set out last are gone.
  flood(washed: (x: number, y: number) => number): number;
  // The trees and all else that would hide her door at the foot of her home at (x, y) step aside for it (ADR-0048 D4), this share of the
  // way, as they are next set out (over): whether any does. None is lost. Given no home, all stand where they were.
  makeRoom(home?: { readonly x: number; readonly y: number }, share?: number): boolean;
  // Another forest, from this seed, with this river.
  reseed(seed: number, river?: River): void;
}

// How far to the side of her home, across the screen, something of each kind keeps to leave her door in sight, and how far
// before it down the screen it would still hide it, in cells at a scale of 1.
const HIDES: Record<SceneryKind, readonly [aside: number, before: number]> = { pine: [0.95, 2.7], boulder: [0.6, 1.3], "stone-heap": [0.6, 1.3], log: [0.75, 1.1], fern: [0.5, 1], bush: [0.75, 1.5] };

// Where a piece stands once it has stepped this share of the way aside from before her home; itself, if it hides nothing.
export function steppedAside(piece: SceneryPiece, home: { readonly x: number; readonly y: number }, share = 1): SceneryPiece {
  const [dx, dy] = [piece.x - home.x, piece.y - home.y];
  const [across, down] = [(dx - dy) * Math.SQRT1_2, (dx + dy) * Math.SQRT1_2];
  const [aside, before] = HIDES[piece.kind];
  const most = aside * (piece.scale / KIND_SCALE[piece.kind]);
  if (piece.step === true || down <= 0.02 || down > before || Math.abs(across) >= most) return piece;
  const by = ((across < 0 ? -most : most) - across) * share * Math.SQRT1_2;
  return { ...piece, x: piece.x + by, y: piece.y - by };
}

// Room for this many of each piece at once on a bigger map; and how far from the middle of the cells set out a piece is
// drawn, in cells across her screen or down it: past its edges on any screen, for its shadow and for how far the camera
// strays from that middle.
const ROOM = 160;
const DRAWN_ROUND = 18;

export function buildScenery(sources: FlatSources, meadowSize: number, seed = 0, river?: River): Scenery {
  const half = meadowSize / 2;
  const placed = ({ id, x, y, scale }: SceneryPiece) => ({ id, x: x - half, z: y - half, scale });
  const big = meadowSize > MEADOW_SIZE;
  let round = sceneryRound(meadowSize, seed, river);
  const flat = buildFlatPieces(big ? [] : sceneryPieces(meadowSize).map(placed), sources, big ? ROOM : 0);
  let [home, share]: [{ readonly x: number; readonly y: number } | undefined, number] = [undefined, 1];
  let set: SceneryPiece[] = big ? [] : round({ minX: 0, minY: 0, maxX: meadowSize, maxY: meadowSize });
  return {
    ...flat,
    flood(washed) {
      flat.drown((x, z) => {
        const lost = washedAt(washed, x + half, z + half);
        return lost <= 0 ? 0 : lost >= 1 ? 1 : Math.min(0.99, illness(lost));
      }, (id) => CLEARED_BY_FLOOD.has(id));
      return set.reduce((gone, { kind, x, y }) => gone + (floodClears(kind) && washedAt(washed, x, y) >= 1 ? 1 : 0), 0);
    },
    over(area) {
      const pieces = (set = home === undefined ? round(area) : round(area).map((piece) => steppedAside(piece, home!, share)));
      const [x, y] = [(area.minX + area.maxX) / 2, (area.minY + area.maxY) / 2];
      const near = ({ x: px, y: py }: SceneryPiece): boolean => Math.abs(px - x - py + y) * Math.SQRT1_2 < DRAWN_ROUND && Math.abs(px - x + py - y) * Math.SQRT1_2 < DRAWN_ROUND;
      if (big || home !== undefined) flat.place(pieces.filter((piece) => !big || near(piece)).map(placed));
      return pieces;
    },
    makeRoom(at, by = 1) {
      [home, share] = [at, by];
      return at !== undefined && set.some((piece) => steppedAside(piece, at) !== piece);
    },
    reseed(fresh, its) {
      round = sceneryRound(meadowSize, fresh, its);
    },
  };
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
