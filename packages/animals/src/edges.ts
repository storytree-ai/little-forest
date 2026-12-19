// The forest's edge for the animals that walk (ADR-0036 D1): her patch is a section of a wider forest, and an animal
// comes in out of it from a random spot anywhere along the edge of what she sees, and goes back out by the nearest
// edge. Under the fixed camera, which looks along the meadow's diagonal, that edge is a rectangle across her screen
// (u, from x - y) and down it (v, from x + y), drawn just past the screen's edges so an animal walks in from out of
// sight. Nothing marks it: it is only forest.
export const EDGE_ACROSS = 12;
export const EDGE_DOWN = 10;

export interface ForestEdge {
  // The point of the edge a share t (0 to 1) of the way round it, in meadow cells.
  along(t: number): { x: number; y: number };
  // The point of the edge nearest (x, y).
  nearest(x: number, y: number): { x: number; y: number };
  // Whether (x, y) is on the edge or past it.
  beyond(x: number, y: number): boolean;
  // The square of the meadow the edge stands in: cells from min to max on both axes.
  readonly reach: { min: number; max: number };
}

export function forestEdge(size: number): ForestEdge {
  const half = size / 2;
  const toCells = (u: number, v: number) => ({ x: half + (v + u) * Math.SQRT1_2, y: half + (v - u) * Math.SQRT1_2 });
  const across = (x: number, y: number) => (x - y) * Math.SQRT1_2;
  const down = (x: number, y: number) => (x + y - size) * Math.SQRT1_2;
  const [a, d] = [EDGE_ACROSS, EDGE_DOWN];
  const round = 4 * (a + d);
  const corner = (a + d) * Math.SQRT1_2;
  return {
    along(t) {
      // Round from the top left corner: along the top, down the right, back along the bottom, up the left.
      let s = (((t % 1) + 1) % 1) * round;
      if (s < 2 * a) return toCells(-a + s, -d);
      s -= 2 * a;
      if (s < 2 * d) return toCells(a, -d + s);
      s -= 2 * d;
      if (s < 2 * a) return toCells(a - s, d);
      s -= 2 * a;
      return toCells(-a, d - s);
    },
    nearest(x, y) {
      const [u, v] = [Math.min(a, Math.max(-a, across(x, y))), Math.min(d, Math.max(-d, down(x, y)))];
      // Inside, out to the nearer side; outside, the clamped point is already on the edge.
      if (Math.abs(u) < a && Math.abs(v) < d) return a - Math.abs(u) <= d - Math.abs(v) ? toCells(Math.sign(u || 1) * a, v) : toCells(u, Math.sign(v || 1) * d);
      return toCells(u, v);
    },
    beyond(x, y) {
      return Math.abs(across(x, y)) >= a - 1e-6 || Math.abs(down(x, y)) >= d - 1e-6;
    },
    reach: { min: Math.floor(half - corner) - 1, max: Math.ceil(half + corner) + 1 },
  };
}
