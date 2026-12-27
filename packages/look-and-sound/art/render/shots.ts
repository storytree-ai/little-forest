// What pnpm art render shoots for an asset, how a view lays a row out and how a herd is spread: the stage renderer's
// plain arithmetic, which the tests can hold without a browser.

import type { SceneryKind } from "../../src/scenery.ts";

// Each tool's version alone (and, for an asset with growth states, every state of it beside the rabbit; for modular
// scenery that declares a layout, framing a meadow and in a straight run), then both side by side, then, for an asset
// with growth states, every state of both, then the drawn version beside the line-up.
const VERSION_VIEWS = ["close", "game", "silhouette", "herd", "hop"] as const;
const TOOLS = ["blender", "sculta"] as const;

/** Each shot's query and its file in the asset's renders/ folder. */
export function renderShots(id: string, states: string[], layout?: Layout): { query: string; file: string }[] {
  const growing = states.length > 1;
  const alone = [...VERSION_VIEWS, ...(growing ? ["growth"] : []), ...(layout === undefined ? [] : ["frame", "run"])];
  const both = ["beside-close", "beside-game", ...(growing ? ["states-close", "states-game"] : []), "lineup"];
  return [
    ...TOOLS.flatMap((tool) => alone.map((view) => ({ query: `view=${view}&id=${id}&tool=${tool}`, file: `${id}-${tool}-${view}.png` }))),
    ...both.map((view) => ({ query: `view=${view}&id=${id}`, file: `${id}-${view}.png` })),
  ];
}

/** Refuses a browser that draws through OpenGL, by the renderer's name as WebGL gives it: on the Mint box's NVIDIA
 * driver Chrome's OpenGL path now and then leaves whole things out of a page, though every buffer it was given is right
 * and it reports no error. Its Vulkan path draws every page the same. */
export function holdSteady(renderer: string): void {
  if (renderer.includes("OpenGL")) throw new Error(`Chrome is drawing with ${renderer}, which leaves things out of pictures: it must draw through Vulkan`);
}

/** Whether a browser draws in software (SwiftShader), by the renderer's name as WebGL gives it. */
export function drawsInSoftware(renderer: string): boolean {
  return renderer.includes("SwiftShader");
}

/** Which way each of an asset's flat states faces, by state, as its asset.json declares it (a paper-thin drawing: the
 * spirit). A state it does not name is not flat. */
export type Faces = Record<string, "+X" | "+Z">;

/** The turn about y, radians, a view stands a state at: a flat one square to the camera (at this azimuth, degrees from
 * +z towards +x), as the game stands it, for any other turn shows its edge; any other the turn the view gives it. */
export function facingTurn(record: { faces?: Faces }, state: string, azimuth: number, turn: number): number {
  const faces = record.faces?.[state];
  if (faces === undefined) return turn;
  return (azimuth * Math.PI) / 180 - (faces === "+X" ? Math.PI / 2 : 0);
}

/** Things of these widths in a row, a gap apart, centred on 0: each one's centre along the row, and the row's length. */
export function rowAlong(widths: number[], gap: number): { centres: number[]; total: number } {
  const total = widths.reduce((sum, width) => sum + width, 0) + gap * Math.max(0, widths.length - 1);
  let along = -total / 2;
  const centres = widths.map((width) => {
    const centre = along + width / 2;
    along += width + gap;
    return centre;
  });
  return { centres, total };
}

/** The painted scenery (src/scenery.ts's kinds) that stands beside the assets in each line-up, one piece of each named. */
export const LINEUP_SCENERY = {
  lineup: ["pine", "bush", "fern", "boulder", "stone-heap", "log"],
  "lineup-close": ["bush", "fern", "boulder"],
} as const satisfies Record<string, readonly SceneryKind[]>;

/** What pnpm art lineup shoots into reference/: every accepted asset in every state and the painted scenery, each as big
 * as the game draws it, the small ones again closer, and an in-game scene that mixes them. */
export function lineupShots(): { query: string; file: string }[] {
  return ["lineup", "lineup-close", "scene"].map((view) => ({ query: `view=${view}`, file: `${view}.png` }));
}

/** The in-game scene's things beyond its trees and scenery: the research pass's counts for the prototype (about 50
 * animals and 300 plants on screen), in a lush meadow with a little of everything. */
export const SCENE_COUNTS: { kind: string; state: string; category: "animal" | "plant"; count: number }[] = [
  { kind: "spirit", state: "stand", category: "animal", count: 1 },
  { kind: "rabbit", state: "default", category: "animal", count: 28 },
  { kind: "bee", state: "default", category: "animal", count: 21 },
  { kind: "grass-tuft", state: "lush", category: "plant", count: 150 },
  { kind: "grass-tuft", state: "grazed", category: "plant", count: 40 },
  { kind: "grass-tuft", state: "dry", category: "plant", count: 20 },
  { kind: "flower", state: "bloom", category: "plant", count: 32 },
  { kind: "flower", state: "bloom-pink", category: "plant", count: 20 },
  { kind: "flower", state: "bloom-violet", category: "plant", count: 18 },
  { kind: "flower", state: "bud", category: "plant", count: 10 },
  { kind: "flower", state: "seedling", category: "plant", count: 10 },
];

/**
 * How a modular piece of scenery tiles, as its asset.json declares it: each state runs along its z, its meadow side to
 * +X, and takes its pitch in cells along that z. The run repeats, the corner closes a corner, the opening is the way
 * through (the forest edge: edge every 2 cells, edge-corner 1, gap 3).
 */
export interface Layout {
  pitch: Record<string, number>;
  run: string;
  corner: string;
  opening: string;
}

export interface Piece {
  state: string;
  x: number;
  z: number;
  /** Its turn about y, radians. */
  turn: number;
}

/**
 * A meadow framed on its four sides, at game scale: a corner at each corner, the opening in the middle of the side at
 * -x between a run each side, the other sides filled with runs (and corners where a run no longer fits), every piece
 * turned so its +X faces the meadow.
 */
export function framePieces(layout: Layout): Piece[] {
  const { pitch, run, corner, opening } = layout;
  const across = 3 * pitch[run]!; // along x
  const deep = pitch[opening]! + 2 * pitch[run]!; // along z
  const x = across / 2 + pitch[corner]! / 2;
  const z = deep / 2 + pitch[corner]! / 2;
  const pieces: Piece[] = [-x, x].flatMap((x) => [-z, z].map((z) => ({ state: corner, x, z, turn: 0 })));
  const side = (states: string[], start: [number, number], along: [number, number], turn: number) => {
    let at = 0;
    for (const state of states) {
      const middle = at + pitch[state]! / 2;
      pieces.push({ state, x: start[0] + along[0] * middle, z: start[1] + along[1] * middle, turn });
      at += pitch[state]!;
    }
  };
  side([run, opening, run], [-x, -deep / 2], [0, 1], 0);
  side(fill(layout, across), [-across / 2, -z], [1, 0], -Math.PI / 2);
  side(fill(layout, deep), [x, -deep / 2], [0, 1], Math.PI);
  side(fill(layout, across), [-across / 2, z], [1, 0], Math.PI / 2);
  return pieces;
}

/** One straight run along z, closer, to look for seams: run, run, opening, run, run, centred on 0. */
export function runPieces(layout: Layout): { pieces: Piece[]; total: number } {
  const states = [layout.run, layout.run, layout.opening, layout.run, layout.run];
  const { centres, total } = rowAlong(states.map((state) => layout.pitch[state]!), 0);
  return { pieces: states.map((state, i) => ({ state, x: 0, z: centres[i]!, turn: 0 })), total };
}

// Runs while one fits in the length, then corners.
function fill(layout: Layout, length: number): string[] {
  const states: string[] = [];
  let left = length;
  for (const state of [layout.run, layout.corner]) {
    while (layout.pitch[state]! <= left + 1e-9) {
      states.push(state);
      left -= layout.pitch[state]!;
    }
  }
  return states;
}

/** The growth view's row, left to right: every state of the asset in its order, then the rabbit, for scale. */
export function growthRow<T extends { id: string; states: string[] }>(subject: T, rabbit: T | undefined): { record: T; state: string }[] {
  const row = subject.states.map((state) => ({ record: subject, state }));
  if (rabbit !== undefined && rabbit.id !== subject.id) row.push({ record: rabbit, state: rabbit.states[0]! });
  return row;
}

export type Spread = "meadow" | "scatter";

/** How a herd is spread and how many: a plant at meadow density, one in every cell of 20 by 20 as the meadow plants
 * its grass; an animal scattered, 40 of them. Either may be asked for (&spread, &count). */
export function herdOf(record: { category: string }, asked: { spread?: Spread; count?: number } = {}): { spread: Spread; count: number } {
  const spread = asked.spread ?? (record.category === "animal" ? "scatter" : "meadow");
  return { spread, count: asked.count ?? (spread === "meadow" ? 400 : 40) };
}

/** One spot in each cell of the smallest square around the middle that holds count, row by row, each nudged within
 * its cell and turned, as src/meadow-plants.ts stands a tuft in every cell. The same spots every time. */
export function meadowSpread(count: number): { x: number; z: number; turn: number }[] {
  const size = Math.ceil(Math.sqrt(count));
  const random = seeded(size);
  return Array.from({ length: count }, (_, cell) => ({
    x: (cell % size) + 0.2 + random() * 0.6 - size / 2,
    z: Math.floor(cell / size) + 0.2 + random() * 0.6 - size / 2,
    turn: random() * Math.PI * 2,
  }));
}

export function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
