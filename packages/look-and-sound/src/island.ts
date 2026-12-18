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

// The island's top, at the ground's height: a fan from the middle out to the rim's inner line, and a strip from there
// to the edge, each corner carrying how far across the rim it stands (0 inside it, 1 at the edge), so the ground's
// shader lays the sand by it without working out the edge itself.
export function islandTopGeometry(points = 360): BufferGeometry {
  const inner = islandOutline(points, -RIM_CELLS);
  const outer = islandOutline(points);
  const positions: number[] = [0, 0, 0];
  const rim: number[] = [0];
  for (const [x, z] of inner) positions.push(x, 0, z), rim.push(0);
  for (const [x, z] of outer) positions.push(x, 0, z), rim.push(1);
  const index: number[] = [];
  for (let k = 0; k < points; k += 1) {
    const next = (k + 1) % points;
    const [a, b, c, d] = [1 + k, 1 + next, 1 + points + k, 1 + points + next];
    // Wound so each faces up.
    index.push(0, b, a, a, b, c, b, d, c);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(positions.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  geometry.setAttribute("rim", new Float32BufferAttribute(rim, 1));
  geometry.setIndex(index);
  return geometry;
}
