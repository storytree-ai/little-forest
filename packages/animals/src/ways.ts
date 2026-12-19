import { PLANT_SPREAD, SHRUB, TREE, type Meadow, type PlantKind } from "@little-forest/meadow/meadow";
import { waterDistance } from "@little-forest/meadow/water";

// The ways round things (Mick's voice note, 2026-12-17): an animal on the ground goes round every solid thing, the
// forest's trees, rocks, logs and bushes, the shrubs and saplings the green grows (by the tree each grows into) and her
// ponds and rivers, never through one. Flowers, long grass and ferns are low and soft, and an animal passes among them.
//
// The ground the animals walk (a square of the meadow, all of it unless less is asked for) is read onto a fine grid,
// STEPS points to a cell's side, each blocked if it is within CLEARANCE of a solid
// thing's footprint; worked out again only when the meadow says where things stand has changed. A way is the straight
// line when that is clear, else the shortest way over the grid's open points (A*), pulled straight wherever a straight
// line is clear. A point is open only when CLEARANCE from everything, and a way only ever runs between open points
// closer than that, so no point along it is inside anything. The open points are told apart into the regions joined
// to each other, so a place shut off from an animal (ringed by water and trees) is known at once, never searched for.

export const STEPS = 4;
// How far an animal's middle keeps from a solid thing's edge, in cells: more than half a grid step's diagonal.
export const CLEARANCE = 0.25;
// How finely a straight line is looked along, in cells.
const LOOK = 0.1;
// The most grid points one search looks at before giving up: a way round a few things is found in far fewer.
const SEARCH_MOST = 6000;

export interface Ways {
  // Whether (x, y) is clear of every solid thing, by CLEARANCE.
  open(x: number, y: number): boolean;
  // The nearest open point to (x, y), itself if open; undefined with none on the meadow.
  nearestOpen(x: number, y: number): { x: number; y: number } | undefined;
  // Whether the straight line from (x, y) to (tx, ty) is open all along.
  clear(x: number, y: number, tx: number, ty: number): boolean;
  // The region of open ground joined to (x, y) (its nearest open point's), 0 with none: there is a way between two
  // points in the same region, and none between two in different ones.
  regionOf(x: number, y: number): number;
  // A way from (x, y) to (tx, ty): the points to make for in turn, the last of them (tx, ty) itself, or its nearest
  // open point if it is not open. If (x, y) is inside something, the way starts by stepping straight out of it.
  // undefined when there is no way there.
  way(x: number, y: number, tx: number, ty: number): number[] | undefined;
  // How many grid points the searches for ways have looked at, in all: the work they have done.
  looked(): number;
}

// The square of the meadow the ways run over: cells from min to max on both axes.
export interface WaysArea {
  readonly min: number;
  readonly max: number;
}

export function createWays(meadow: Meadow, area: WaysArea = { min: 0, max: meadow.size }): Ways {
  const origin = Math.max(0, area.min);
  const end = Math.min(meadow.size, area.max);
  const side = Math.round((end - origin) * STEPS);
  const blocked = new Uint8Array(side * side);
  // Each open point's region (0 for a blocked one), and the flood's frontier.
  const region = new Int32Array(side * side);
  const flood = new Int32Array(side * side);
  // A*'s working: each point's cost so far, the point it came from, the search it was last reached and done in, and
  // the frontier as a binary heap.
  const cost = new Float64Array(side * side);
  const from = new Int32Array(side * side);
  const seen = new Uint32Array(side * side);
  const done = new Uint32Array(side * side);
  let search = 0;
  let lookedInAll = 0;
  const heap: number[] = [];
  const heapCost: number[] = [];
  let read = -1;

  const toPoint = (value: number): number => Math.min(side - 1, Math.max(0, Math.round((value - origin) * STEPS - 0.5)));
  const at = (point: number): number => origin + (point + 0.5) / STEPS;

  function stamp(x: number, y: number, radius: number): void {
    const reach = radius + CLEARANCE;
    if (x + reach < origin || y + reach < origin || x - reach > end || y - reach > end) return;
    for (let j = toPoint(y - reach); j <= toPoint(y + reach); j += 1) {
      for (let i = toPoint(x - reach); i <= toPoint(x + reach); i += 1) if (Math.hypot(at(i) - x, at(j) - y) < reach) blocked[j * side + i] = 1;
    }
  }

  function refresh(): void {
    if (read === meadow.changes) return;
    read = meadow.changes;
    blocked.fill(0);
    for (const thing of meadow.still) if (thing.solid !== false) stamp(thing.x, thing.y, thing.radius);
    for (let plant = 0; plant < meadow.flowerCount; plant += 1) {
      const kind = meadow.flowerKind[plant] as PlantKind;
      if (kind === SHRUB || kind === TREE) stamp(meadow.flowerX[plant]!, meadow.flowerY[plant]!, PLANT_SPREAD[kind]);
    }
    for (const body of meadow.allWater) {
      let [minX, minY, maxX, maxY] = [Infinity, Infinity, -Infinity, -Infinity];
      for (let k = 0; k + 1 < body.points.length; k += 2) {
        [minX, maxX] = [Math.min(minX, body.points[k]!), Math.max(maxX, body.points[k]!)];
        [minY, maxY] = [Math.min(minY, body.points[k + 1]!), Math.max(maxY, body.points[k + 1]!)];
      }
      const reach = body.radius + CLEARANCE;
      for (let j = toPoint(minY - reach); j <= toPoint(maxY + reach); j += 1) {
        for (let i = toPoint(minX - reach); i <= toPoint(maxX + reach); i += 1) if (waterDistance([body], at(i), at(j)) < CLEARANCE) blocked[j * side + i] = 1;
      }
    }
    // The regions: each open point not yet in one floods a new one, over its open neighbours, diagonals too.
    region.fill(0);
    let regions = 0;
    for (let first = 0; first < side * side; first += 1) {
      if (blocked[first] === 1 || region[first] !== 0) continue;
      regions += 1;
      region[first] = regions;
      let [head, tail] = [0, 0];
      flood[tail++] = first;
      while (head < tail) {
        const point = flood[head++]!;
        const [i, j] = [point % side, Math.floor(point / side)];
        for (let nj = Math.max(0, j - 1); nj <= Math.min(side - 1, j + 1); nj += 1) {
          for (let ni = Math.max(0, i - 1); ni <= Math.min(side - 1, i + 1); ni += 1) {
            const next = nj * side + ni;
            if (blocked[next] === 1 || region[next] !== 0) continue;
            region[next] = regions;
            flood[tail++] = next;
          }
        }
      }
    }
  }

  function openPoint(x: number, y: number): boolean {
    if (x < origin || y < origin || x >= end || y >= end) return false;
    return blocked[toPoint(y) * side + toPoint(x)] === 0;
  }

  // Whether the straight line between two points is open all along.
  function clear(ax: number, ay: number, bx: number, by: number): boolean {
    const steps = Math.ceil(Math.hypot(bx - ax, by - ay) / LOOK);
    for (let step = 0; step <= steps; step += 1) {
      const t = steps === 0 ? 0 : step / steps;
      if (!openPoint(ax + (bx - ax) * t, ay + (by - ay) * t)) return false;
    }
    return true;
  }

  // The nearest open grid point to (x, y), ring by ring outward.
  function nearest(x: number, y: number): number {
    const [ci, cj] = [toPoint(x), toPoint(y)];
    for (let ring = 0; ring < side; ring += 1) {
      let best = -1;
      let bestOff = Infinity;
      for (let j = cj - ring; j <= cj + ring; j += 1) {
        for (let i = ci - ring; i <= ci + ring; i += 1) {
          if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== ring || i < 0 || j < 0 || i >= side || j >= side) continue;
          if (blocked[j * side + i] === 1) continue;
          const off = Math.hypot(at(i) - x, at(j) - y);
          if (off < bestOff) [best, bestOff] = [j * side + i, off];
        }
      }
      if (best >= 0) return best;
    }
    return -1;
  }

  function push(point: number, priority: number): void {
    heap.push(point);
    heapCost.push(priority);
    let k = heap.length - 1;
    while (k > 0) {
      const parent = (k - 1) >> 1;
      if (heapCost[parent]! <= heapCost[k]!) break;
      [heap[parent], heap[k]] = [heap[k]!, heap[parent]!];
      [heapCost[parent], heapCost[k]] = [heapCost[k]!, heapCost[parent]!];
      k = parent;
    }
  }

  function pop(): number {
    const top = heap[0]!;
    const last = heap.pop()!;
    const lastCost = heapCost.pop()!;
    if (heap.length > 0) {
      heap[0] = last;
      heapCost[0] = lastCost;
      let k = 0;
      for (;;) {
        const [l, r] = [2 * k + 1, 2 * k + 2];
        let least = k;
        if (l < heap.length && heapCost[l]! < heapCost[least]!) least = l;
        if (r < heap.length && heapCost[r]! < heapCost[least]!) least = r;
        if (least === k) break;
        [heap[least], heap[k]] = [heap[k]!, heap[least]!];
        [heapCost[least], heapCost[k]] = [heapCost[k]!, heapCost[least]!];
        k = least;
      }
    }
    return top;
  }

  // The shortest way over the open grid points from one to the other, as points from start to goal; undefined with none.
  function astar(start: number, goal: number): number[] | undefined {
    search += 1;
    heap.length = heapCost.length = 0;
    const [gi, gj] = [goal % side, Math.floor(goal / side)];
    const guess = (point: number): number => Math.hypot((point % side) - gi, Math.floor(point / side) - gj);
    cost[start] = 0;
    from[start] = -1;
    seen[start] = search;
    push(start, guess(start));
    let looked = 0;
    while (heap.length > 0 && looked < SEARCH_MOST) {
      const point = pop();
      if (done[point] === search) continue;
      done[point] = search;
      looked += 1;
      lookedInAll += 1;
      if (point === goal) {
        const points: number[] = [];
        for (let k = goal; k >= 0; k = from[k]!) points.push(k);
        return points.reverse();
      }
      const [i, j] = [point % side, Math.floor(point / side)];
      for (let dj = -1; dj <= 1; dj += 1) {
        for (let di = -1; di <= 1; di += 1) {
          if (di === 0 && dj === 0) continue;
          const [ni, nj] = [i + di, j + dj];
          if (ni < 0 || nj < 0 || ni >= side || nj >= side) continue;
          const next = nj * side + ni;
          if (blocked[next] === 1 || done[next] === search) continue;
          const step = cost[point]! + (di !== 0 && dj !== 0 ? Math.SQRT2 : 1);
          if (seen[next] === search && cost[next]! <= step) continue;
          seen[next] = search;
          cost[next] = step;
          from[next] = point;
          push(next, step + guess(next));
        }
      }
    }
    return undefined;
  }

  return {
    open(x, y) {
      refresh();
      return openPoint(x, y);
    },
    nearestOpen(x, y) {
      refresh();
      if (openPoint(x, y)) return { x, y };
      const point = nearest(x, y);
      return point < 0 ? undefined : { x: at(point % side), y: at(Math.floor(point / side)) };
    },
    clear(x, y, tx, ty) {
      refresh();
      return clear(x, y, tx, ty);
    },
    regionOf(x, y) {
      refresh();
      const point = openPoint(x, y) ? toPoint(y) * side + toPoint(x) : nearest(x, y);
      return point < 0 ? 0 : region[point]!;
    },
    way(x, y, tx, ty) {
      refresh();
      const way: number[] = [];
      // Out of whatever it stands in, straight to the nearest open point.
      if (!openPoint(x, y)) {
        const out = nearest(x, y);
        if (out < 0) return undefined;
        [x, y] = [at(out % side), at(Math.floor(out / side))];
        way.push(x, y);
      }
      if (!openPoint(tx, ty)) {
        const there = nearest(tx, ty);
        if (there < 0) return undefined;
        [tx, ty] = [at(there % side), at(Math.floor(there / side))];
      }
      if (clear(x, y, tx, ty)) return [...way, tx, ty];
      if (region[toPoint(y) * side + toPoint(x)] !== region[toPoint(ty) * side + toPoint(tx)]) return undefined;
      const points = astar(toPoint(y) * side + toPoint(x), toPoint(ty) * side + toPoint(tx));
      if (points === undefined) return undefined;
      // Pulled straight: from each point, on along the grid's way as far as it can see clear. Neighbouring grid points
      // are always clear of each other.
      const xs = [x, ...points.map((point) => at(point % side)), tx];
      const ys = [y, ...points.map((point) => at(Math.floor(point / side))), ty];
      let k = 0;
      while (k < xs.length - 1) {
        let far = k + 1;
        while (far + 1 < xs.length && clear(xs[k]!, ys[k]!, xs[far + 1]!, ys[far + 1]!)) far += 1;
        way.push(xs[far]!, ys[far]!);
        k = far;
      }
      return way;
    },
    looked() {
      return lookedInAll;
    },
  };
}
