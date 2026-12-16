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

/** What pnpm art lineup shoots into reference/: every accepted asset in every state at true relative scale, the small
 * ones again closer, and an in-game scene that mixes them. */
export function lineupShots(): { query: string; file: string }[] {
  return ["lineup", "lineup-close", "scene"].map((view) => ({ query: `view=${view}`, file: `${view}.png` }));
}

/** The in-game scene's things beyond its trees and forest edge: the research pass's counts for the prototype (about 50
 * animals and 300 plants on screen), in a lush meadow with a little of everything. */
export const SCENE_COUNTS: { kind: string; state: string; category: "animal" | "plant"; count: number }[] = [
  { kind: "spirit", state: "default", category: "animal", count: 1 },
  { kind: "rabbit", state: "default", category: "animal", count: 28 },
  { kind: "bee", state: "default", category: "animal", count: 21 },
  { kind: "grass-tuft", state: "lush", category: "plant", count: 150 },
  { kind: "grass-tuft", state: "grazed", category: "plant", count: 40 },
  { kind: "grass-tuft", state: "dry", category: "plant", count: 20 },
  { kind: "flower", state: "bloom", category: "plant", count: 26 },
  { kind: "flower", state: "bloom-pink", category: "plant", count: 20 },
  { kind: "flower", state: "bloom-violet", category: "plant", count: 18 },
  { kind: "flower", state: "bud", category: "plant", count: 10 },
  { kind: "flower", state: "seedling", category: "plant", count: 10 },
  { kind: "flower", state: "wilt", category: "plant", count: 6 },
];
