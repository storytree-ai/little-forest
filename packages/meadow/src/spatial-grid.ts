// A uniform grid over the meadow, one bucket per cell, each a chain of the things in it: "which things are near
// here" without looking at every thing. Rebuilt when the things move or are added, at the cost of the things alone, however
// big the map.
export interface SpatialGrid {
  rebuild(count: number, xs: Float32Array, ys: Float32Array): void;
  query(x: number, y: number, radius: number, found: (index: number) => void): void;
}

export function createSpatialGrid(size: number, capacity: number): SpatialGrid {
  const cells = size * size;
  // The first thing in each cell, and the next in the same cell after each; -1 for none.
  const first = new Int32Array(cells).fill(-1);
  const next = new Int32Array(capacity);
  const cellOf = new Int32Array(capacity);
  let held = 0;
  let xs: Float32Array = new Float32Array(0);
  let ys: Float32Array = new Float32Array(0);

  const clampCell = (value: number): number => Math.min(size - 1, Math.max(0, Math.floor(value)));

  return {
    rebuild(count, x, y) {
      xs = x;
      ys = y;
      for (let i = 0; i < held; i += 1) first[cellOf[i]!] = -1;
      held = count;
      // Backward, so each cell's chain runs in the things' own order.
      for (let i = count - 1; i >= 0; i -= 1) {
        const cell = clampCell(y[i]!) * size + clampCell(x[i]!);
        cellOf[i] = cell;
        next[i] = first[cell]!;
        first[cell] = i;
      }
    },
    query(x, y, radius, found) {
      const reach = radius * radius;
      for (let row = clampCell(y - radius); row <= clampCell(y + radius); row += 1) {
        for (let column = clampCell(x - radius); column <= clampCell(x + radius); column += 1) {
          const cell = row * size + column;
          for (let i = first[cell]!; i >= 0; i = next[i]!) {
            if ((xs[i]! - x) ** 2 + (ys[i]! - y) ** 2 <= reach) found(i);
          }
        }
      }
    },
  };
}
