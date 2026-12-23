// The water over the land (ADR-0039; research_d7bf9e6fe83a (c)): "virtual pipes" shallow water (O'Brien and Hodgins
// 1995; Mei, Decaudin and Hu 2007, "Fast Hydraulic Erosion Simulation and Visualization on GPU"), the model Timberborn's
// water is built on, written from the paper, on the meadow's own cells, on the CPU. Each cell holds a depth of water and
// a flow out to each of its four neighbours. Each step rain adds to every cell it falls on; each flow grows by gravity times the
// difference in water surface (ground and water) to that neighbour, damped a little and never below nothing; the flows
// out of a cell are scaled down where they would take more than it holds; each cell's depth changes by what flows in
// less what flows out; and drying takes a little off the top, and more off deep water where it sinks away. So water is kept, runs downhill, settles level in the
// hollows and spills over when one fills: rain pools in the low ground, and enough rain floods the land. The land's
// edge is closed, and so is the edge of the part of it told to run (ADR-0040 D5: water moves only near her): the rest
// stays as it stands, to the drop, till it is told to run again. Held cells are the stream's (meadow.ts): its bed's (SOURCE) never fall below their set
// surface, for its spring feeds them, and the land its water has run out over (KEPT) never dries; both carry away what
// runs into them over that surface, up to a set rate a second each, as a stream does down to its end. Rain heavier than
// that overfills them, so the stream floods its banks.

// One step of the water, in seconds: three to the meadow's tick.
export const FLOW_STEP = 1 / 30;
const GRAVITY = 9.81;
// Each step's flow keeps this much of the last (Lisyarus's damping), so the water settles rather than sloshing.
const FRICTION = 0.98;
// Water thinner than this is gone: well under one step's rain, or rain would be wiped as it fell (the research's trap).
const GONE = 1e-5;

// Deep water sinking away: `sinks` of what stands deeper than `over`, a second.
export interface Sinking {
  readonly over: number;
  readonly sinks: number;
}

// The part of the land the water runs in: cells from minX and minY up to maxX and maxY.
export interface FlowArea {
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
}

// What a cell is held as.
export const FREE = 0;
export const SOURCE = 1;
export const KEPT = 2;

export interface Flow {
  // How deep the water stands on each cell, in cells.
  readonly depth: Float32Array;
  // One step over land of these heights: rain falling at `rain` cells of depth a second on every cell, and drying
  // taking `drying` cells of depth a second off each, and deep water sinking away besides if told how. Told how much of
  // the rain falls on each cell, 0 to 1, each cell has that share of the rain and the rest of the drying and sinking.
  step(height: ArrayLike<number>, rain: number, drying: number, sinking?: Sinking, falling?: Float32Array): void;
  // Runs the water in this part of the land alone from now on (all of it, until told).
  within(area: FlowArea): void;
  // Holds these cells' water from now on, each as SOURCE or KEPT, at this surface, carrying away up to `carries` cells of
  // depth a second of what stands over it (all of it, by default): one of each for every cell, or each cell's own. The
  // arrays are read as they stand at every step.
  hold(held: Uint8Array, surface: number | Float32Array, carries?: number | Float32Array): void;
  // Dries all the water and stills every flow.
  clear(): void;
}

export function createFlow(size: number): Flow {
  const cells = size * size;
  const depth = new Float32Array(cells);
  const [left, right, up, down] = [0, 1, 2, 3].map(() => new Float32Array(cells)) as [Float32Array, Float32Array, Float32Array, Float32Array];
  let held: Uint8Array | undefined;
  let surface = new Float32Array(0);
  let carries = new Float32Array(0);
  let area: FlowArea = { minX: 0, minY: 0, maxX: size, maxY: size };

  function step(height: ArrayLike<number>, rain: number, drying: number, sinking?: Sinking, falling?: Float32Array): void {
    const pull = GRAVITY * FLOW_STEP;
    const { minX, minY, maxX, maxY } = area;
    for (let y = minY; y < maxY; y += 1) {
      for (let x = minX; x < maxX; x += 1) {
        const cell = y * size + x;
        const water = depth[cell]! + (falling === undefined ? rain : rain * falling[cell]!) * FLOW_STEP;
        depth[cell] = water;
        // A dry cell sends nothing anywhere.
        if (water === 0) {
          left[cell] = right[cell] = up[cell] = down[cell] = 0;
          continue;
        }
        const here = height[cell]! + water;
        let l = x > minX ? Math.max(0, FRICTION * left[cell]! + pull * (here - height[cell - 1]! - depth[cell - 1]!)) : 0;
        let r = x < maxX - 1 ? Math.max(0, FRICTION * right[cell]! + pull * (here - height[cell + 1]! - depth[cell + 1]!)) : 0;
        let u = y > minY ? Math.max(0, FRICTION * up[cell]! + pull * (here - height[cell - size]! - depth[cell - size]!)) : 0;
        let d = y < maxY - 1 ? Math.max(0, FRICTION * down[cell]! + pull * (here - height[cell + size]! - depth[cell + size]!)) : 0;
        const out = (l + r + u + d) * FLOW_STEP;
        if (out > water) {
          const share = water / out;
          l *= share;
          r *= share;
          u *= share;
          d *= share;
        }
        left[cell] = l;
        right[cell] = r;
        up[cell] = u;
        down[cell] = d;
      }
    }
    const dried = drying * FLOW_STEP;
    const over = sinking?.over ?? Infinity;
    const sunk = (sinking?.sinks ?? 0) * FLOW_STEP;
    for (let y = minY; y < maxY; y += 1) {
      for (let x = minX; x < maxX; x += 1) {
        const cell = y * size + x;
        const inflow = (x > minX ? right[cell - 1]! : 0) + (x < maxX - 1 ? left[cell + 1]! : 0) + (y > minY ? down[cell - size]! : 0) + (y < maxY - 1 ? up[cell + size]! : 0);
        const sunny = falling === undefined ? 1 : 1 - falling[cell]!;
        const ran = depth[cell]! + FLOW_STEP * (inflow - left[cell]! - right[cell]! - up[cell]! - down[cell]!);
        const holding = held === undefined ? FREE : held[cell]!;
        if (holding !== FREE) {
          const full = Math.max(0, surface[cell]! - height[cell]!);
          depth[cell] = holding === KEPT && ran < full ? Math.max(0, ran) : Math.max(full, ran - carries[cell]! * FLOW_STEP);
          continue;
        }
        const next = ran - dried * sunny;
        depth[cell] = next < GONE ? 0 : next > over ? next - (next - over) * sunk * sunny : next;
      }
    }
  }

  return {
    depth,
    step,
    within(part) {
      area = part;
    },
    hold(cells, at, most = Infinity) {
      const each = (value: number | Float32Array): Float32Array<ArrayBuffer> => (typeof value === "number" ? new Float32Array(cells.length).fill(value) : (value as Float32Array<ArrayBuffer>));
      [held, surface, carries] = [cells, each(at), each(most)];
    },
    clear() {
      for (const column of [depth, left, right, up, down]) column.fill(0);
    },
  };
}
