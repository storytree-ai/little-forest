// What pnpm art render shoots for an asset, and how the stage renderer lays out a row of things: pure, so `pnpm test`
// holds them without a browser.

export const TOOLS = ["blender", "sculta"] as const;
// Each tool's version alone; growth only for an asset with more than one state.
const VERSION_VIEWS = ["close", "game", "silhouette", "herd", "hop"] as const;

interface Asset {
  id: string;
  states: string[];
}

/** The renders of one asset, each a renderer query and its file name in assets/<id>/renders/: each tool's version
 * alone (and its growth states in a row, if it has several), then both side by side, then the drawn version beside
 * the line-up. */
export function shotsFor(asset: Asset): { query: string; file: string }[] {
  const views = asset.states.length > 1 ? [...VERSION_VIEWS, "growth"] : VERSION_VIEWS;
  return [
    ...TOOLS.flatMap((tool) => views.map((view) => ({ query: `view=${view}&id=${asset.id}&tool=${tool}`, file: `${asset.id}-${tool}-${view}.png` }))),
    ...["beside-close", "beside-game", "lineup"].map((view) => ({ query: `view=${view}&id=${asset.id}`, file: `${asset.id}-${view}.png` })),
  ];
}

/** The growth view's row, left to right: every state of the asset in its order, then the rabbit, for scale. */
export function growthRow<T extends Asset>(subject: T, rabbit: T | undefined): { record: T; state: string }[] {
  const row = subject.states.map((state) => ({ record: subject, state }));
  if (rabbit !== undefined && rabbit.id !== subject.id) row.push({ record: rabbit, state: rabbit.states[0]! });
  return row;
}

/** Things of the given widths in a row along the screen, gap apart and centred on 0: each one's middle, and the row's
 * whole width. */
export function rowLayout(widths: number[], gap: number): { middles: number[]; total: number } {
  const total = widths.reduce((sum, width) => sum + width, 0) + gap * Math.max(0, widths.length - 1);
  let along = -total / 2;
  const middles = widths.map((width) => {
    const middle = along + width / 2;
    along += width + gap;
    return middle;
  });
  return { middles, total };
}
