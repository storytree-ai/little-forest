// The water she makes (ADR-0032): little ponds and stretches of river, each a course of points with a width, so a pond
// is one point and its radius, and a river a meandering line of points, narrower. The meadow marks the cells they cover
// as open water and feeds the ground round them; the ground's drawing paints them from the same shapes, so what is
// drawn is what the meadow holds. In meadow cells.
//
// How she makes each with taps alone (drag is hard for her): the water control, then a tap. Away from any water, the
// tap makes a pond there; within RIVER_REACH of water she made, a river runs from that water to her tap. So a pond is
// one tap, and a river is a pond and then a tap beside it, and each tap further on runs the river on.

export interface WaterBody {
  // Its course, x and y in turn: one point for a pond, many along a river, from its source to its end.
  readonly points: readonly number[];
  // How far either side of its course the water reaches.
  readonly radius: number;
}

// A little pond: about a dirt patch across.
export const POND_RADIUS = 1.3;
// A river: narrower, running from water she made to her tap up to this far from it, with a gentle meander of up to
// MEANDER cells either side, a point every RIVER_STEP along it.
export const RIVER_RADIUS = 0.55;
export const RIVER_REACH = 7;
export const MEANDER = 0.5;
const RIVER_STEP = 0.5;
// Water keeps clear of every footprint (a plant's, full grown, or a still thing's), and at least this clear of where
// any stands, beyond its own edge: a pond shrinks to keep it clear, down to POND_LEAST, and a river stops short; with no
// room, there is no water.
export const PLANT_CLEAR = 0.45;
export const POND_LEAST = 0.7;
const RIVER_LEAST = 1;
// The most ponds and rivers the meadow holds, so the forest stays a forest.
export const WATERS_MOST = 24;

// How far (x, y) lies from the water's edge: negative inside it.
export function waterDistance(waters: readonly WaterBody[], x: number, y: number): number {
  let nearest = Infinity;
  for (const body of waters) nearest = Math.min(nearest, nearestOnCourse(body, x, y).distance - body.radius);
  return nearest;
}

// The point on a body's course nearest (x, y), and how far it is.
export function nearestOnCourse(body: WaterBody, x: number, y: number): { x: number; y: number; distance: number } {
  const { points } = body;
  let best = { x: points[0]!, y: points[1]!, distance: Math.hypot(x - points[0]!, y - points[1]!) };
  for (let k = 2; k + 1 < points.length; k += 2) {
    const [ax, ay, bx, by] = [points[k - 2]!, points[k - 1]!, points[k]!, points[k + 1]!];
    const [dx, dy] = [bx - ax, by - ay];
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    const [px, py] = [ax + t * dx, ay + t * dy];
    const distance = Math.hypot(x - px, y - py);
    if (distance < best.distance) best = { x: px, y: py, distance };
  }
  return best;
}

// The nearest point of the water's edge to (x, y), and how far it is (negative inside the water); undefined with none.
export function nearestShore(waters: readonly WaterBody[], x: number, y: number): { x: number; y: number; distance: number; body: number } | undefined {
  let found: { x: number; y: number; distance: number; body: number } | undefined;
  waters.forEach((body, k) => {
    const on = nearestOnCourse(body, x, y);
    const distance = on.distance - body.radius;
    if (found !== undefined && distance >= found.distance) return;
    const away = on.distance || 1;
    found = { x: on.x + ((x - on.x) / away) * body.radius, y: on.y + ((y - on.y) / away) * body.radius, distance, body: k };
  });
  return found;
}

// How far water keeps clear of a footprint this wide.
function clearOf(radius: number): number {
  return Math.max(PLANT_CLEAR, radius);
}

// A pond at (x, y), shrunk to keep clear of the footprints at `plants` (x, y and radius in turn); undefined with no
// room for one.
export function pond(x: number, y: number, plants: readonly number[]): WaterBody | undefined {
  let radius = POND_RADIUS;
  for (let k = 0; k + 2 < plants.length; k += 3) radius = Math.min(radius, Math.hypot(plants[k]! - x, plants[k + 1]! - y) - clearOf(plants[k + 2]!));
  return radius < POND_LEAST ? undefined : { points: [x, y], radius };
}

// A river from the body `from` to (x, y): rising just inside that water, meandering gently, and stopping short of any
// footprint in its way (x, y and radius in turn); undefined if too short to be a river.
export function river(from: WaterBody, x: number, y: number, plants: readonly number[]): WaterBody | undefined {
  const on = nearestOnCourse(from, x, y);
  const into = Math.max(0, from.radius - RIVER_RADIUS);
  const away = on.distance || 1;
  const [sx, sy] = [on.x + ((x - on.x) / away) * into, on.y + ((y - on.y) / away) * into];
  const length = Math.hypot(x - sx, y - sy);
  const steps = Math.max(4, Math.ceil(length / RIVER_STEP));
  // Bends: about one every four cells, the meander falling to nothing at both its ends.
  const bends = Math.max(1, Math.round(length / 4));
  const [nx, ny] = [-(y - sy) / (length || 1), (x - sx) / (length || 1)];
  const points: number[] = [];
  for (let step = 0; step <= steps; step += 1) {
    const t = step / steps;
    const off = MEANDER * Math.sin(Math.PI * t * bends) * Math.sin(Math.PI * t);
    const [px, py] = [sx + (x - sx) * t + nx * off, sy + (y - sy) * t + ny * off];
    let clear = true;
    for (let k = 0; k + 2 < plants.length; k += 3) if (Math.hypot(plants[k]! - px, plants[k + 1]! - py) < RIVER_RADIUS + clearOf(plants[k + 2]!)) clear = false;
    if (!clear) break;
    points.push(px, py);
  }
  if (points.length < 4) return undefined;
  const run = Math.hypot(points.at(-2)! - sx, points.at(-1)! - sy);
  return run < RIVER_LEAST ? undefined : { points, radius: RIVER_RADIUS };
}
