import { BufferGeometry, Float32BufferAttribute } from "three";

// The meadow's land: a rounded, slightly uneven slab of ground whose grass gives way to pale sand at its rim. Her
// patch is a section of a wider forest (ADR-0032 D1), so the land runs on well past every edge of the screen under the
// fixed camera and its rim is never seen; it stays inside the meadow's 48 cells, whose field tints its grass. In world
// cells, the meadow's middle at 0.
export const ISLAND_HALF = 21;
export const ISLAND_CORNER = 6;
// How wide the sandy rim is, inside the edge.
export const RIM_CELLS = 1.1;

// The edge's drift in and out along its length, as slow waves round the middle: [amplitude in cells, waves round, phase].
const WOBBLE: ReadonlyArray<readonly [number, number, number]> = [
  [0.28, 3, 0.7],
  [0.16, 5, 2.1],
  [0.07, 11, 4.4],
];

function wobble(x: number, z: number): number {
  const angle = Math.atan2(z, x);
  return WOBBLE.reduce((sum, [amplitude, waves, phase]) => sum + amplitude * Math.sin(angle * waves + phase), 0);
}

// How far a point is from the island's edge, in cells: negative inside, positive past it. A rounded square's distance
// with the wobble added, near enough a true distance for the rim's width.
export function islandEdge(x: number, z: number): number {
  const inner = ISLAND_HALF - ISLAND_CORNER;
  const qx = Math.abs(x) - inner;
  const qz = Math.abs(z) - inner;
  const outside = Math.hypot(Math.max(qx, 0), Math.max(qz, 0));
  return outside + Math.min(Math.max(qx, qz), 0) - ISLAND_CORNER - wobble(x, z);
}

// The island's edge as a closed line, walked round at this many points, each found by stepping out from the middle;
// or, given a level, the line that far from the edge (negative: inside it).
export function islandOutline(points = 360, level = 0): [number, number][] {
  return Array.from({ length: points }, (_, k) => {
    const angle = (k / points) * Math.PI * 2;
    const [dx, dz] = [Math.cos(angle), Math.sin(angle)];
    let [inside, outside] = [0, ISLAND_HALF * 2];
    for (let step = 0; step < 40; step += 1) {
      const r = (inside + outside) / 2;
      if (islandEdge(dx * r, dz * r) < level) inside = r;
      else outside = r;
    }
    return [dx * inside, dz * inside];
  });
}

// The island's top: a grid of LAND_VERTICES vertices a cell each way over the land (research_d7bf9e6fe83a (a): finer
// than the cells, so a dug hole has sides and a floor), every square with a corner on the land kept, each vertex
// carrying how far across the rim it stands (0 inside it, 1 at the edge and past it), so the ground's shader lays the
// sand by it without working out the edge itself. Flat until the land's heights shape it (meadow-stage.ts), with a
// place for how far each vertex is dug below the natural land and how far it lies in a hollow.
export const LAND_VERTICES = 3;
// How far either way of the middle the grid runs, in cells: just past the land's farthest edge.
export const LAND_REACH = ISLAND_HALF + 1;

export function islandTopGeometry(perCell = LAND_VERTICES): BufferGeometry {
  const side = Math.round(2 * LAND_REACH * perCell) + 1;
  const positions: number[] = [];
  const rim: number[] = [];
  const edge: number[] = [];
  for (let j = 0; j < side; j += 1) {
    for (let i = 0; i < side; i += 1) {
      const [x, z] = [-LAND_REACH + i / perCell, -LAND_REACH + j / perCell];
      const away = islandEdge(x, z);
      positions.push(x, 0, z);
      rim.push(Math.min(1, Math.max(0, (away + RIM_CELLS) / RIM_CELLS)));
      edge.push(away);
    }
  }
  const index: number[] = [];
  for (let j = 0; j + 1 < side; j += 1) {
    for (let i = 0; i + 1 < side; i += 1) {
      const [a, b, c, d] = [j * side + i, (j + 1) * side + i, j * side + i + 1, (j + 1) * side + i + 1];
      if (Math.min(edge[a]!, edge[b]!, edge[c]!, edge[d]!) >= 0) continue;
      // Wound so each faces up.
      index.push(a, b, c, c, b, d);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(positions.map((_, k) => (k % 3 === 1 ? 1 : 0)), 3));
  geometry.setAttribute("rim", new Float32BufferAttribute(rim, 1));
  geometry.setAttribute("dug", new Float32BufferAttribute(new Float32Array(side * side), 1));
  geometry.setAttribute("hollow", new Float32BufferAttribute(new Float32Array(side * side), 1));
  geometry.setIndex(index);
  return geometry;
}
