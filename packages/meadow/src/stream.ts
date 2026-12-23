import { nextTo, streamBed } from "./terrain.ts";
import { OPEN_ABOVE, STREAM_STEP, STREAM_SURFACE, streamIn, type WaterBody } from "./water.ts";

// Where the one stream runs (ADR-0040 D6, ADR-0041 D2 and D3; Mick, voice.note_9e9662fa0e0e: "Makes sense" to the drain
// following the stream). It opens on its first course, from its spring on the hill down its own bed (water.ts). Its water
// runs out over whatever land she has lowered below it, joined to it: low ground that keeps beside it is a pond, which it
// fills and runs on past; low ground that leads away, TURN_REACH cells or more from its first course, turns it, so it
// leaves its bed there and runs down there to its far end. Filled in again, it
// goes back. Its water drains wherever it ends: it holds level with the stream all the way and never rises over it, so
// a spring that always runs never floods the land. It moves by its end, a few steps at a time: back up a course it is
// leaving, then on down the new one no faster than the water has filled it.

// Low ground this far below the stream's water takes it: enough to stand as open water.
const LOW = OPEN_ABOVE + 0.01;
// How far from the first course's edge low ground reaches before it leads the stream away, in cells: past a pond she
// lowers beside it, and two or three lowered spots out in a line.
export const TURN_REACH = 5;
// How many points of its course the end moves each time the meadow looks at the water (twice a second).
const END_STEPS = 3;
// The new course keeps to ground at least this far below its water where it can, down the middle of her channel.
const DEEP = 0.15;
// How many times a new course is eased into bends; and how near two courses run together to be the same there, in cells,
// so when she leads her channel further the stream only runs on.
const EASED = 40;
const TOGETHER = 0.2;

export interface FirstCourse {
  readonly course: WaterBody;
  // Each cell of its bed, and the point of the course it is nearest.
  readonly bed: readonly { readonly cell: number; readonly at: number }[];
}

// One joined stretch of land lowered below the stream's water: its cells, the points of the first course whose bed it
// meets, and whether it leads the stream away.
export interface LowGround {
  readonly cells: readonly number[];
  readonly touches: readonly number[];
  readonly leadsAway: boolean;
}

export function firstCourse(size: number): FirstCourse {
  const course = streamIn(size);
  const { points } = course;
  const bed: { cell: number; at: number }[] = [];
  streamBed(size, course).forEach((is, cell) => {
    if (is === 0) return;
    const [x, y] = [(cell % size) + 0.5, Math.floor(cell / size) + 0.5];
    let at = 0;
    for (let k = 1; 2 * k < points.length; k += 1) if (Math.hypot(points[2 * k]! - x, points[2 * k + 1]! - y) < Math.hypot(points[2 * at]! - x, points[2 * at + 1]! - y)) at = k;
    bed.push({ cell, at });
  });
  return { course, bed };
}

// Whether the course runs level at this point of it: below its run down the spring's hill.
function runsLevel(course: WaterBody, at: number): boolean {
  return course.surfaces![at]! < STREAM_SURFACE + 1e-4;
}

// The land lowered below the stream's water and joined to its bed, where it runs level (the spring's banks hold).
export function lowGround({ course, bed }: FirstCourse, height: ArrayLike<number>, size: number, fromCourse: ArrayLike<number>): LowGround[] {
  const beds = new Map(bed.map(({ cell, at }) => [cell, at]));
  const level = (at: number): boolean => runsLevel(course, at);
  const low = (cell: number): boolean => !beds.has(cell) && height[cell]! < STREAM_SURFACE - LOW;
  const found: LowGround[] = [];
  const seen = new Set<number>();
  for (const { cell: from, at } of bed) {
    if (!level(at)) continue;
    for (const start of nextTo(from, size)) {
      if (seen.has(start) || !low(start)) continue;
      const cells = [start];
      const touches = new Set<number>();
      let leadsAway = false;
      seen.add(start);
      for (const cell of cells) {
        if (fromCourse[cell]! >= TURN_REACH) leadsAway = true;
        for (const next of nextTo(cell, size)) {
          const meets = beds.get(next);
          if (meets !== undefined && level(meets)) touches.add(meets);
          if (seen.has(next) || !low(next)) continue;
          seen.add(next);
          cells.push(next);
        }
      }
      found.push({ cells, touches: [...touches], leadsAway });
    }
  }
  return found;
}

// The stream's course over the land as she has shaped it: its first, or that as far as the first low ground that leads it
// away and then down the middle of it to its far end.
export function turnedCourse({ course, bed }: FirstCourse, lowered: readonly LowGround[], height: ArrayLike<number>, size: number): WaterBody {
  const gates = new Map(bed.filter(({ at }) => runsLevel(course, at)).map(({ cell, at }) => [cell, at]));
  let leaves: Way | undefined;
  for (const ground of lowered) {
    if (!ground.leadsAway) continue;
    const way = farthest(ground, gates, height, size);
    if (leaves === undefined || way.at < leaves.at) leaves = way;
  }
  if (leaves === undefined) return course;
  const { at, way } = leaves;
  const down = eased(evenly([course.points[2 * at]!, course.points[2 * at + 1]!, ...way]));
  return {
    points: [...course.points.slice(0, 2 * at + 2), ...down],
    radius: course.radius,
    surfaces: [...course.surfaces!.slice(0, at + 1), ...Array.from({ length: down.length / 2 }, () => STREAM_SURFACE)],
  };
}

// The way through low ground to the cell furthest along it from the bed, keeping to its deeper middle (Dijkstra's shortest
// paths): the point of the first course it leaves from, and the middles of its cells, x and y in turn.
interface Way {
  readonly at: number;
  readonly way: number[];
}
function farthest({ cells }: LowGround, gates: ReadonlyMap<number, number>, height: ArrayLike<number>, size: number): Way {
  const inside = new Set(cells);
  const best = new Map<number, { cost: number; length: number; from: number }>();
  const done = new Set<number>();
  const crossing = (cell: number): number => 0.3 + 1 / (0.1 + STREAM_SURFACE - height[cell]!);
  const gateOf = (cell: number): number => Math.min(...nextTo(cell, size).map((next) => gates.get(next) ?? Infinity));
  for (const cell of cells) if (gateOf(cell) < Infinity) best.set(cell, { cost: crossing(cell), length: 0, from: -1 });
  let end = -1;
  const deep = (cell: number): boolean => height[cell]! < STREAM_SURFACE - DEEP;
  for (;;) {
    let here = -1;
    for (const [cell, { cost }] of best) if (!done.has(cell) && (here < 0 || cost < best.get(here)!.cost)) here = cell;
    if (here < 0) break;
    done.add(here);
    const { cost, length } = best.get(here)!;
    if (end < 0 || (deep(here) && !deep(end)) || (deep(here) === deep(end) && length > best.get(end)!.length)) end = here;
    for (const next of nextTo(here, size)) {
      if (!inside.has(next) || done.has(next)) continue;
      const on = cost + crossing(next);
      if (on < (best.get(next)?.cost ?? Infinity)) best.set(next, { cost: on, length: length + 1, from: here });
    }
  }
  const way: number[] = [];
  let first = end;
  for (let cell = end; cell >= 0; cell = best.get(cell)!.from) {
    way.unshift((cell % size) + 0.5, Math.floor(cell / size) + 0.5);
    first = cell;
  }
  return { at: gateOf(first), way };
}

// A line's points eased toward their neighbours' middle, over and over, its ends kept: the cells' corners become bends.
function eased(line: readonly number[]): number[] {
  let points = [...line];
  for (let pass = 0; pass < EASED; pass += 1) points = points.map((at, k) => (k < 2 || k >= points.length - 2 ? at : (points[k - 2]! + 2 * at + points[k + 2]!) / 4));
  return points;
}

// A line's points STREAM_STEP apart along it, after its first.
function evenly(line: readonly number[]): number[] {
  const points: number[] = [];
  let owed = STREAM_STEP;
  for (let k = 0; k + 3 < line.length; k += 2) {
    const [ax, ay, bx, by] = [line[k]!, line[k + 1]!, line[k + 2]!, line[k + 3]!];
    const length = Math.hypot(bx - ax, by - ay);
    let along = owed;
    for (; along <= length; along += STREAM_STEP) points.push(ax + ((bx - ax) * along) / length, ay + ((by - ay) * along) / length);
    owed = along - length;
  }
  return points;
}

// How many of a course's points another follows, from the spring, no further than this from each.
export function followed(course: WaterBody, other: WaterBody, off = 0): number {
  const [a, b] = [course.points, other.points];
  let k = 0;
  while (2 * k < Math.min(a.length, b.length) && Math.hypot(a[2 * k]! - b[2 * k]!, a[2 * k + 1]! - b[2 * k + 1]!) <= off) k += 1;
  return k;
}

// The stream with its end moved a little toward the course it is bound for: back to where the two part, then on down it
// as far as there is water.
export function moveEnd(stream: WaterBody, bound: WaterBody, watered: (x: number, y: number) => boolean): WaterBody {
  const [parts, runs, whole] = [followed(stream, bound, TOGETHER), stream.points.length / 2, bound.points.length / 2];
  const cut = (course: WaterBody, count: number): WaterBody => ({ points: course.points.slice(0, 2 * count), radius: course.radius, surfaces: course.surfaces!.slice(0, count) });
  if (runs > parts) {
    const count = Math.max(parts, runs - END_STEPS);
    return count === whole ? bound : cut(stream, count);
  }
  let count = runs;
  while (count < Math.min(whole, runs + END_STEPS) && watered(bound.points[2 * count]!, bound.points[2 * count + 1]!)) count += 1;
  return count === whole ? bound : count === runs ? stream : cut(bound, count);
}
