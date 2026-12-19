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

// The land's gentle heights and the water that comes by itself (ADR-0038 D5; Mick, voice.note_07a3646ccda7: "when it
// rains ... the water drips down into you know natural topology"): every ground cell has a height, so the land has low
// hollows and slight rises, the same in every game, as the dirt patches are. Rain runs down to the lowest connected
// ground and pools there (meadow.ts), and a thin stream flows in from the land's edge at the left of her screen to just
// short of the glade, its channel a gentle valley. In world cells from the meadow's middle, as dirt.ts's.

// The stream: thin, a point every STREAM_STEP along its course, which runs from the land's edge (beyond the left of
// her screen, u -26 across it and v -5 down it) to just off the glade's left corner, meandering gently, between the
// groves on that side.
export const STREAM_RADIUS = 0.42;
const STREAM_FROM = [-26, -5] as const;
const STREAM_TO = [-6.5, -3.5] as const;
const STREAM_STEP = 0.5;
export const STREAM_COURSE: readonly number[] = (() => {
  const length = Math.hypot(STREAM_TO[0] - STREAM_FROM[0], STREAM_TO[1] - STREAM_FROM[1]);
  const steps = Math.ceil(length / STREAM_STEP);
  const points: number[] = [];
  for (let step = 0; step <= steps; step += 1) {
    const t = step / steps;
    const u = STREAM_FROM[0] + (STREAM_TO[0] - STREAM_FROM[0]) * t;
    const v = STREAM_FROM[1] + (STREAM_TO[1] - STREAM_FROM[1]) * t + 0.5 * Math.sin(t * Math.PI * 3) * Math.sin(Math.PI * t);
    points.push((u + v) * Math.SQRT1_2, (v - u) * Math.SQRT1_2);
  }
  return points;
})();

// The stream in a meadow this many cells a side, in its cells.
export function streamIn(size: number): WaterBody {
  return { points: STREAM_COURSE.map((at) => at + size / 2), radius: STREAM_RADIUS };
}

// How high the land stands at (x, z), about 0.1 in its lowest hollows to 0.8 on its rises: slow waves over the land,
// and the stream's valley.
export function heightAt(x: number, z: number): number {
  const waves = 0.5 + 0.2 * Math.sin(x * 0.43 + 0.6) * Math.sin(z * 0.39 + 1.9) + 0.12 * Math.sin((x + z) * 0.21 + 2.4) + 0.07 * Math.sin((x - z) * 0.57 + 0.3);
  const fromStream = nearestOnCourse({ points: STREAM_COURSE, radius: STREAM_RADIUS }, x, z).distance;
  return waves - 0.3 * Math.exp(-((fromStream / 2.2) ** 2));
}

// Rain's pools (meadow.ts): each hollow fills its lowest connected cells first, a cell of water at a time, POOL_FILL
// cells' worth a second while it rains, so one spell of rain is a few cells; and never past POOL_MOST cells, so the
// water stays thin and rain kept up never floods the forest. Each pooled cell is a little disc of water POOL_CELL wide
// (radius), so the cells of a pool run together. Left alone a pool dries very, very slowly, POOL_DRY cells' worth a
// second (a cell every two minutes), SUN_DRYING times as fast under her sun: a rain now and then keeps it.
export const POOL_CELL = 0.7;
export const POOL_FILL = 0.4;
export const POOL_MOST = 5;
export const POOL_DRY = 1 / 120;
export const SUN_DRYING = 3;
// A hollow is low ground on the land (inside HOLLOW_HALF of its middle either way), lower than the eight cells round it
// and clear of the stream's valley floor by HOLLOW_CLEAR.
export const HOLLOW_HALF = 19;
const HOLLOW_CLEAR = 1.5;

// The hollows of a meadow whose cells stand at these heights: its cells lower than all eight round them.
export function hollowsOf(height: ArrayLike<number>, size: number): number[] {
  const stream = streamIn(size);
  const hollows: number[] = [];
  for (let y = 1; y < size - 1; y += 1) {
    for (let x = 1; x < size - 1; x += 1) {
      if (Math.abs(x + 0.5 - size / 2) > HOLLOW_HALF || Math.abs(y + 0.5 - size / 2) > HOLLOW_HALF) continue;
      const here = height[y * size + x]!;
      let low = true;
      for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) if ((dx !== 0 || dy !== 0) && height[(y + dy) * size + x + dx]! <= here) low = false;
      if (low && waterDistance([stream], x + 0.5, y + 0.5) > HOLLOW_CLEAR) hollows.push(y * size + x);
    }
  }
  return hollows;
}

// The cells a hollow's pool covers when it holds this many: from the hollow, each next the lowest cell beside those
// already covered that is on the land and `free`, so the water fills the lowest connected ground first.
export function poolCells(height: ArrayLike<number>, size: number, hollow: number, count: number, free: (cell: number) => boolean): number[] {
  const covered: number[] = [];
  if (count <= 0 || !free(hollow)) return covered;
  const seen = new Set<number>([hollow]);
  const edge: number[] = [hollow];
  while (covered.length < count && edge.length > 0) {
    let lowest = 0;
    for (let k = 1; k < edge.length; k += 1) if (height[edge[k]!]! < height[edge[lowest]!]!) lowest = k;
    const cell = edge.splice(lowest, 1)[0]!;
    covered.push(cell);
    const [x, y] = [cell % size, Math.floor(cell / size)];
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) {
      const [i, j] = [x + dx, y + dy];
      const next = j * size + i;
      if (i < 0 || j < 0 || i >= size || j >= size || seen.has(next)) continue;
      seen.add(next);
      if (free(next)) edge.push(next);
    }
  }
  return covered;
}
