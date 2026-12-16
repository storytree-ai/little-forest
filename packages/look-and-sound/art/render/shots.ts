// What pnpm art render shoots for an asset, and how a view lays a row out: the stage renderer's plain arithmetic, which
// the tests can hold without a browser.

// Each tool's version alone, then both side by side, then, for an asset with growth states, every state of both, then
// the drawn version beside the line-up.
const VERSION_VIEWS = ["close", "game", "silhouette", "herd", "hop"] as const;
const TOOLS = ["blender", "sculta"] as const;

/** Each shot's query and its file in the asset's renders/ folder. */
export function renderShots(id: string, states: string[]): { query: string; file: string }[] {
  const both = ["beside-close", "beside-game", ...(states.length > 1 ? ["states-close", "states-game"] : []), "lineup"];
  return [
    ...TOOLS.flatMap((tool) => VERSION_VIEWS.map((view) => ({ query: `view=${view}&id=${id}&tool=${tool}`, file: `${id}-${tool}-${view}.png` }))),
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
