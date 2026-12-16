// What the stage renderer draws and what shoot.ts screenshots, kept free of the browser so the tests can hold it.

/** What of an asset.json the plan reads. */
export interface Planned {
  id: string;
  category: string;
  states: string[];
}

// Each tool's version alone, then both side by side, then the drawn version beside the line-up.
const VERSION_VIEWS = ["close", "game", "silhouette", "herd", "hop"] as const;
const STATE_VIEWS = ["states-close", "states-game"] as const;
const TOOLS = ["blender", "sculta"] as const;

/** The renders of one asset, each a query for render/index.html and the file it is saved as in its renders/. A
 * many-state asset also shows its states side by side, close up and at game scale, in each tool. */
export function shotsFor(record: Planned): { query: string; file: string }[] {
  const views = record.states.length > 1 ? [...VERSION_VIEWS, ...STATE_VIEWS] : VERSION_VIEWS;
  return [
    ...TOOLS.flatMap((tool) => views.map((view) => ({ query: `view=${view}&id=${record.id}&tool=${tool}`, file: `${record.id}-${tool}-${view}.png` }))),
    ...["beside-close", "beside-game", "lineup"].map((view) => ({ query: `view=${view}&id=${record.id}`, file: `${record.id}-${view}.png` })),
  ];
}

export type Spread = "meadow" | "scatter";

/** How a herd is spread and how many: a plant at meadow density, one in every cell of 20 by 20 as the meadow plants
 * its grass; an animal scattered, 40 of them. Either may be asked for (&spread, &count). */
export function herdOf(record: Planned, asked: { spread?: Spread; count?: number } = {}): { spread: Spread; count: number } {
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

/** Where along the screen each of count states stands, left to right, centred: apart by a little more than the
 * asset's size in cells. */
export function statesRow(count: number, cells: number): number[] {
  const apart = Math.max(0.4, cells) * 1.4;
  return Array.from({ length: count }, (_, i) => (i - (count - 1) / 2) * apart);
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
