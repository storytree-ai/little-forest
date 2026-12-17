import { BufferGeometry, Color, Float32BufferAttribute } from "three";

// The meadow stands on an island, as storytree 0.2's pine-kit forests did in Mick's two pictures: a rounded, slightly
// uneven slab of ground whose grass gives way to pale sand at its rim, over thick sides of layered stone. Under the
// fixed camera its edge shows only in the screen's corners; the glade, the gap and the forest round them stand well
// inside it. In world cells, the meadow's middle at 0.
export const ISLAND_HALF = 9.6;
export const ISLAND_CORNER = 3;
// How deep the stone sides fall under the grass.
export const ISLAND_DEPTH = 1.3;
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

// The stone layers down the sides, top to bottom: each a band of blocks, a dark seam under it.
const LAYERS = 3;
const STONE = [new Color("#8b8a84"), new Color("#7a7974"), new Color("#6c6b68")];
const SEAM = new Color("#3e3f42");
const SAND_LIP = new Color("#cdc6ad");

// The island's sides: the outline dropped ISLAND_DEPTH, in layers of stone blocks with dark seams between them, a sandy
// lip at the top. Vertex colours, faces outward.
export function islandSidesGeometry(points = 360): BufferGeometry {
  const outline = islandOutline(points);
  const positions: number[] = [];
  const colours: number[] = [];
  const normals: number[] = [];
  // Heights down the side, each with its colour: a lip, then for each layer its face and a thin seam under it.
  const bands: { top: number; bottom: number; colour: (block: number) => Color }[] = [{ top: 0, bottom: -0.08, colour: () => SAND_LIP }];
  const layer = (ISLAND_DEPTH - 0.08) / LAYERS;
  for (let k = 0; k < LAYERS; k += 1) {
    const top = -0.08 - k * layer;
    bands.push({ top, bottom: top - layer + 0.06, colour: (block) => STONE[(block + k * 2) % STONE.length]! });
    bands.push({ top: top - layer + 0.06, bottom: top - layer, colour: () => SEAM });
  }
  // Blocks about 0.7 cells long, so each layer reads as laid stone.
  let along = 0;
  for (let i = 0; i < outline.length; i += 1) {
    const [ax, az] = outline[i]!;
    const [bx, bz] = outline[(i + 1) % outline.length]!;
    const length = Math.hypot(bx - ax, bz - az);
    const block = Math.floor((along + length / 2) / 0.7);
    along += length;
    // Outward: the edge's direction turned a quarter.
    const [nx, nz] = [(bz - az) / length, -(bx - ax) / length];
    for (const { top, bottom, colour } of bands) {
      const shade = colour(block);
      const corners = [
        [ax, top, az],
        [bx, top, bz],
        [ax, bottom, az],
        [bx, top, bz],
        [bx, bottom, bz],
        [ax, bottom, az],
      ];
      for (const corner of corners) {
        positions.push(...corner);
        colours.push(shade.r, shade.g, shade.b);
        normals.push(nx, 0, nz);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(normals, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colours, 3));
  return geometry;
}
