// What pnpm art render shoots for an asset, and how a view lays a row out: the stage renderer's plain arithmetic, which
// the tests can hold without a browser.

// Each tool's version alone (and, for modular scenery that declares a layout, framing a meadow and in a straight run),
// then both side by side, then, for an asset with growth states, every state of both, then the drawn version beside the
// line-up.
const VERSION_VIEWS = ["close", "game", "silhouette", "herd", "hop"] as const;
const TOOLS = ["blender", "sculta"] as const;

/** Each shot's query and its file in the asset's renders/ folder. */
export function renderShots(id: string, states: string[], layout?: Layout): { query: string; file: string }[] {
  const views = [...VERSION_VIEWS, ...(layout === undefined ? [] : ["frame", "run"])];
  const both = ["beside-close", "beside-game", ...(states.length > 1 ? ["states-close", "states-game"] : []), "lineup"];
  return [
    ...TOOLS.flatMap((tool) => views.map((view) => ({ query: `view=${view}&id=${id}&tool=${tool}`, file: `${id}-${tool}-${view}.png` }))),
    ...both.map((view) => ({ query: `view=${view}&id=${id}`, file: `${id}-${view}.png` })),
  ];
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
